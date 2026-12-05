import userModel from "../models/user.model.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import tokenBlacklistModel from "../models/blacklist.model.js";
import InterviewReport from "../models/interviewReport.model.js";
import MockInterview from "../models/mockInterview.model.js";
import nodemailer from "nodemailer";

const normalizeEmail = (email) => String(email || "").trim().toLowerCase();
const validEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
export const getOwnerEmail = () => normalizeEmail(process.env.SMTP_USER);
const isOwnerAccount = (email) => {
  const ownerEmail = getOwnerEmail();
  return Boolean(ownerEmail) && ownerEmail === normalizeEmail(email);
};
const maskEmail = (email) => {
  const [localPart, domain] = email.split("@");
  return `${localPart.slice(0, 1)}${"*".repeat(Math.max(2, localPart.length - 1))}@${domain}`;
};
const createTransport = () => {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    const error = new Error("Email service is not configured.");
    error.code = "EMAIL_CONFIG_MISSING";
    throw error;
  }
  const port = Number(process.env.SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    const error = new Error("SMTP_PORT must be a valid port number.");
    error.code = "EMAIL_CONFIG_INVALID";
    throw error;
  }
  const secureSetting = String(process.env.SMTP_SECURE || "").trim().toLowerCase();
  if (secureSetting && !["true", "false"].includes(secureSetting)) {
    const error = new Error("SMTP_SECURE must be true or false.");
    error.code = "EMAIL_CONFIG_INVALID";
    throw error;
  }
  const secure = secureSetting ? secureSetting === "true" : port === 465;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST, port, secure,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
  });
};
const verificationMailFailureMessage = (error) => {
  const code = error?.code;
  const responseCode = Number(error?.responseCode);
  if (code === "EMAIL_CONFIG_MISSING" || code === "EMAIL_CONFIG_INVALID") {
    return "Verification email is not configured correctly on the backend. Check SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, and SMTP_PASS in the deployment settings.";
  }
  if (code === "EAUTH" || responseCode === 535 || responseCode === 534) {
    const isGoogleSmtp = /gmail|google/i.test(process.env.SMTP_HOST || "");
    return isGoogleSmtp
      ? "Google rejected the SMTP login. Verify the deployment SMTP_USER and use a Google App Password for SMTP_PASS."
      : "The email provider rejected the SMTP login. Verify SMTP_USER and SMTP_PASS in the deployment settings.";
  }
  if (["EDNS", "ENOTFOUND", "ECONNECTION", "ECONNREFUSED", "ETIMEDOUT", "ESOCKET"].includes(code)) {
    return "The backend could not connect to the email provider. Verify SMTP_HOST, the SMTP port/security pair, and that the provider permits SMTP connections.";
  }
  if ([550, 553].includes(responseCode)) {
    return "The email provider rejected the sender or recipient. Verify SMTP_FROM is an approved sender address and the recipient address is valid.";
  }
  return "The verification email could not be sent. Check the email provider and backend deployment logs, then try again.";
};
export const sendVerificationEmail = async (user, rawToken) => {
  const configuredFrontend = process.env.FRONTEND_URL || process.env.CLIENT_URL;
  const frontend = (configuredFrontend || "https://gen-ai-two-steel.vercel.app").replace(/\/$/, "");
  const link = `${frontend}/verify-email?token=${encodeURIComponent(rawToken)}`;
  const info = await sendApplicationEmail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: user.email,
    subject: "Verify your email address",
    text: `Hi ${user.username}, please verify your email by opening this link: ${link}. This link expires in 24 hours.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto"><h2>Verify your email</h2><p>Hi ${user.username.replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}, thanks for registering.</p><p>Please verify your email address to activate your account.</p><a href="${link}" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none">Verify Email</a><p>This link expires in 24 hours.</p></div>`,
    acceptedRecipient: user.email,
  });
  console.info("Verification email accepted by SMTP provider.", {
    acceptedCount: info.accepted?.length || 0,
    rejectedCount: info.rejected?.length || 0,
  });
};
export const sendApplicationEmail = async ({ acceptedRecipient, ...message }) => {
  const info = await createTransport().sendMail(message);
  if (acceptedRecipient && !info.accepted?.some(
    recipient => String(recipient).toLowerCase() === acceptedRecipient.toLowerCase(),
  )) {
    const error = new Error("SMTP provider did not accept the recipient.");
    error.code = "EENVELOPE";
    throw error;
  }
  return info;
};
const issueAuth = async (user, res) => {
  const token = jwt.sign({
    id: user._id,
    username: user.username,
    tokenVersion: user.tokenVersion || 0,
  }, process.env.JWT_SECRET_KEY, { expiresIn: "1d" });
  res.cookie("token", token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: process.env.NODE_ENV === "production" ? "none" : "lax", maxAge: 86400000 });
  return {
    token,
    user: {
      id: user._id,
      username: user.username,
      email: user.email,
      role: user.role,
      credits: user.credits,
    },
  };
};

export const registerController = async (req, res) => {
  try {
    const username = String(req.body?.username || "").trim();
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || "");
    if (!username || !email || !password) return res.status(400).json({ message: "Please provide username, email, and password." });
    if (!validEmail(email)) return res.status(400).json({ message: "Please enter a valid email address." });
    if (password.length < 8) return res.status(400).json({ message: "Password must be at least 8 characters long." });
    if (username.length < 2) return res.status(400).json({ message: "Username must contain at least 2 characters." });
    if (await userModel.findOne({ $or: [{ username }, { email }] })) return res.status(409).json({ message: "An account already exists with this username or email." });

    const rawToken = crypto.randomBytes(32).toString("hex");
    const user = await userModel.create({
      username, email, password: await bcrypt.hash(password, 12), isEmailVerified: false,
      role: isOwnerAccount(email) ? "admin" : "user",
      emailVerificationToken: crypto.createHash("sha256").update(rawToken).digest("hex"),
      emailVerificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000),
      emailVerificationLastSentAt: new Date(),
    });
    try {
      await sendVerificationEmail(user, rawToken);
    } catch (mailError) {
      console.error("Verification email failed:", {
        code: mailError.code,
        responseCode: mailError.responseCode,
      });
      return res.status(503).json({
        message: `${verificationMailFailureMessage(mailError)} You can retry from the login page.`,
      });
    }
    return res.status(201).json({
      success: true,
      message: `Registration successful. Verification email sent to ${maskEmail(email)}. Check your inbox and spam folder.`,
    });
  } catch (error) {
    console.error("Registration error:", error);
    return res.status(500).json({ message: "Registration failed. Please try again." });
  }
};

export const resendVerificationEmailController = async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  if (!validEmail(email)) {
    return res.status(400).json({ message: "Enter a valid email address." });
  }

  const genericMessage = "If an unverified account exists for that address, a verification email will be sent. Check your inbox and spam folder.";
  try {
    const user = await userModel.findOne({ email })
      .select("+emailVerificationToken +emailVerificationExpires +emailVerificationLastSentAt");
    if (!user || user.isEmailVerified) {
      return res.status(200).json({ success: true, message: genericMessage });
    }

    const cooldownMs = 60 * 1000;
    const lastSentAt = user.emailVerificationLastSentAt?.getTime() || 0;
    if (Date.now() - lastSentAt < cooldownMs) {
      return res.status(200).json({ success: true, message: genericMessage });
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    user.emailVerificationToken = crypto.createHash("sha256").update(rawToken).digest("hex");
    user.emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    user.emailVerificationLastSentAt = new Date();
    await user.save();

    try {
      await sendVerificationEmail(user, rawToken);
    } catch (mailError) {
      console.error("Verification email resend failed:", {
        code: mailError.code,
        responseCode: mailError.responseCode,
      });
    }
    return res.status(200).json({ success: true, message: genericMessage });
  } catch (error) {
    console.error("Verification email resend failed:", {
      code: error.code,
      responseCode: error.responseCode,
    });
    return res.status(500).json({ success: false, message: "Could not process the verification email request." });
  }
};

export const requestPasswordResetController = async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  if (!validEmail(email)) return res.status(400).json({ message: "Enter a valid email address." });

  const genericMessage = "If an account exists for that address, a password reset link will be sent.";
  try {
    const user = await userModel.findOne({ email, isActive: true })
      .select("+passwordResetRequestedAt");
    if (!user) return res.status(200).json({ success: true, message: genericMessage });

    const cooldownMs = 60 * 1000;
    if (Date.now() - (user.passwordResetRequestedAt?.getTime() || 0) < cooldownMs) {
      return res.status(200).json({ success: true, message: genericMessage });
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const hashedToken = crypto.createHash("sha256").update(rawToken).digest("hex");
    user.passwordResetToken = hashedToken;
    user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000);
    user.passwordResetRequestedAt = new Date();
    await user.save();

    const frontend = (process.env.FRONTEND_URL || process.env.CLIENT_URL || "https://gen-ai-two-steel.vercel.app").replace(/\/$/, "");
    const link = `${frontend}/reset-password?token=${encodeURIComponent(rawToken)}`;
    try {
      await sendApplicationEmail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: user.email,
        subject: "Reset your password",
        text: `Use this link to reset your password. It expires in one hour: ${link}`,
        html: `<p>A password reset was requested for your account.</p><p><a href="${link}">Reset password</a></p><p>This link expires in one hour. If you did not request it, ignore this email.</p>`,
        acceptedRecipient: user.email,
      });
    } catch (mailError) {
      console.error("Password reset email failed:", { code: mailError.code, responseCode: mailError.responseCode });
    }
    return res.status(200).json({ success: true, message: genericMessage });
  } catch (error) {
    console.error("Password reset request failed:", error.message);
    return res.status(500).json({ success: false, message: "Could not process the password reset request." });
  }
};

export const resetPasswordController = async (req, res) => {
  const token = String(req.body?.token || "");
  const password = String(req.body?.password || "");
  if (!token || token.length > 200) return res.status(400).json({ message: "A valid reset token is required." });
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ message: "Password must be between 8 and 128 characters." });
  }

  try {
    const hashedToken = crypto.createHash("sha256").update(token).digest("hex");
    const user = await userModel.findOne({
      passwordResetToken: hashedToken,
      passwordResetExpires: { $gt: new Date() },
      isActive: true,
    }).select("+passwordResetToken +passwordResetExpires");
    if (!user) return res.status(400).json({ message: "This password reset link is invalid or expired. Request a new one." });

    user.password = await bcrypt.hash(password, 12);
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    user.passwordResetRequestedAt = undefined;
    await user.save();
    return res.status(200).json({ success: true, message: "Password updated. You can now sign in." });
  } catch (error) {
    console.error("Password reset failed:", error.message);
    return res.status(500).json({ success: false, message: "Could not reset your password." });
  }
};

export const verifyEmailController = async (req, res) => {
  try {
    const rawToken = String(req.body?.token || req.query.token || "");
    if (!rawToken) return res.status(400).json({ message: "Verification token is missing." });
    const hashed = crypto.createHash("sha256").update(rawToken).digest("hex");
    const user = await userModel.findOne({ emailVerificationToken: hashed, emailVerificationExpires: { $gt: new Date() } }).select("+emailVerificationToken +emailVerificationExpires");
    if (!user) return res.status(400).json({ message: "Verification link is invalid or expired. Please register again or request a new link." });
    user.isEmailVerified = true;
    user.emailVerificationToken = undefined;
    user.emailVerificationExpires = undefined;
    user.emailVerificationLastSentAt = undefined;
    await user.save();
    return res.status(200).json({ success: true, message: "Email verified successfully. You can now log in." });
  } catch (error) {
    console.error("Email verification error:", error);
    return res.status(500).json({ message: "Email verification failed." });
  }
};

export const getProfileController = async (req, res) => {
  try {
    const user = await userModel.findById(req.user.id)
      .select("+profile.resumeText profile.resumeFileName profile.resumeUpdatedAt");
    if (!user) return res.status(404).json({ message: "User not found." });

    return res.status(200).json({
      success: true,
      profile: {
        hasResume: Boolean(user.profile?.resumeText),
        resumeFileName: user.profile?.resumeFileName || "",
        resumeUpdatedAt: user.profile?.resumeUpdatedAt || null,
      },
    });
  } catch (error) {
    console.error("Profile fetch failed:", error);
    return res.status(500).json({ message: "Could not load your profile." });
  }
};

export const updateProfileResumeController = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "Choose a PDF resume to upload." });
    }
    if (req.file.mimetype !== "application/pdf") {
      return res.status(400).json({ message: "Please upload a PDF resume." });
    }

    let extracted;
    try {
      const { getDocumentProxy, extractText } = await import("unpdf");
      const pdf = await getDocumentProxy(Uint8Array.from(req.file.buffer));
      extracted = await extractText(pdf, { mergePages: true });
    } catch (error) {
      console.warn("Resume PDF could not be parsed:", error.message);
      return res.status(400).json({ message: "This PDF could not be read. Upload a valid text-based PDF resume." });
    }
    const resumeText = String(extracted.text || "").trim();
    if (!resumeText) {
      return res.status(400).json({ message: "No readable text was found in that PDF. Upload a text-based resume." });
    }

    const resumeFileName = String(req.file.originalname || "resume.pdf")
      .replace(/[\\/\0]/g, "_")
      .slice(0, 120);
    const user = await userModel.findByIdAndUpdate(
      req.user.id,
      {
        $set: {
          "profile.resumeText": resumeText,
          "profile.resumeFileName": resumeFileName,
          "profile.resumeUpdatedAt": new Date(),
        },
      },
      { new: true, runValidators: true },
    ).select("profile.resumeFileName profile.resumeUpdatedAt");

    if (!user) return res.status(404).json({ message: "User not found." });
    return res.status(200).json({
      success: true,
      message: "Resume profile saved.",
      profile: {
        hasResume: true,
        resumeFileName: user.profile.resumeFileName,
        resumeUpdatedAt: user.profile.resumeUpdatedAt,
      },
    });
  } catch (error) {
    console.error("Profile resume upload failed:", error);
    return res.status(500).json({ message: "Could not save your resume profile." });
  }
};

export const loginController = async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || "");
    if (!validEmail(email) || !password) return res.status(400).json({ message: "Enter a valid email and password." });
    const user = await userModel.findOne({ email });
    if (!user || !(await bcrypt.compare(password, user.password))) return res.status(401).json({ message: "Invalid email or password." });
    if (!user.isActive) return res.status(403).json({ message: "This account is currently disabled. Contact support for assistance." });
    if (isOwnerAccount(email) && user.role !== "admin") {
      user.role = "admin";
      await user.save();
    }
    // Existing accounts created before verification was introduced are grandfathered in.
    // New registrations explicitly store isEmailVerified=false and must verify first.
    const legacyUser = await userModel.collection.findOne({ _id: user._id }, { projection: { isEmailVerified: 1 } });
    if (legacyUser && legacyUser.isEmailVerified === undefined) {
      await userModel.updateOne({ _id: user._id }, { $set: { isEmailVerified: true } });
      user.isEmailVerified = true;
    }
    if (!user.isEmailVerified) return res.status(403).json({ message: "Please verify your email address before logging in." });
    const auth = await issueAuth(user, res);
    return res.status(200).json({ success: true, message: "Login successful.", ...auth });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({ message: "Login failed. Please try again." });
  }
};

export const logoutController = async (req, res) => {
  try {
    const token = req.cookies?.token || req.headers.authorization?.split(" ")[1];
    if (token) await tokenBlacklistModel.updateOne({ token }, { $setOnInsert: { token } }, { upsert: true });
    res.clearCookie("token", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: process.env.NODE_ENV === "production" ? "none" : "lax" });
    return res.status(200).json({ message: "User logged out successfully." });
  } catch (error) {
    console.error("Logout error:", error);
    return res.status(500).json({ message: "Logout failed." });
  }
};

export const getMeController = async (req, res) => {
  const user = await userModel.findById(req.user.id);
  if (!user) return res.status(404).json({ message: "User not found." });
  return res.status(200).json({ success: true, user: { id: user._id, username: user.username, email: user.email, isEmailVerified: user.isEmailVerified, role: user.role, credits: user.credits } });
};


export const deleteAccountController = async (req, res) => {
  try {
    const userId = req.user.id;
    const token = req.cookies?.token || (req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.slice(7)
      : null);

    // Payment documents are intentionally retained for accounting and compliance.
    // Delete the user's resume/profile and personal interview content.
    await Promise.all([
      InterviewReport.deleteMany({ user: userId }),
      MockInterview.deleteMany({ user: userId }),
    ]);
    if (token) await tokenBlacklistModel.create({ token });
    await userModel.deleteOne({ _id: userId });
    res.clearCookie("token");
    return res.status(200).json({
      success: true,
      message: "Account deleted. Payment history has been retained for records.",
    });
  } catch (error) {
    console.error("Account deletion failed:", error.message);
    return res.status(500).json({ success: false, message: "Could not delete your account." });
  }
};
