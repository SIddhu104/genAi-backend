import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import ExcelJS from "exceljs";
import userModel from "../models/user.model.js";
import Plan from "../models/plan.model.js";
import SiteContent from "../models/siteContent.model.js";
import ResumeTemplate from "../models/resumeTemplate.model.js";
import SupportTicket from "../models/supportTicket.model.js";
import CreditTransaction from "../models/creditTransaction.model.js";
import FeaturePricing from "../models/featurePricing.model.js";
import Notification from "../models/notification.model.js";
import Announcement from "../models/announcement.model.js";
import { DEFAULT_FEATURE_COSTS } from "../services/credits.service.js";
import { getOwnerEmail, sendApplicationEmail, sendVerificationEmail } from "./auth.controller.js";

const publicContent = {
  about: {
    title: "About Interview Studio",
    body: "Interview Studio helps candidates prepare with personalized interview practice and career tools. Update this page with accurate information about your team, service, and contact details.",
  },
  terms: {
    title: "Terms and Conditions",
    body: "These starter terms are for product setup only and are not legal advice. By using Interview Studio, you agree to use the service lawfully and keep your account credentials secure. AI-generated material may contain errors and should be reviewed before use. Credits are consumed when a paid feature is successfully used. Purchases, refunds, availability, and account termination are subject to applicable law. Replace this template with terms reviewed for your business and jurisdiction.",
  },
  privacy: {
    title: "Privacy Policy",
    body: "This starter privacy notice is not legal advice. Interview Studio processes account details, resumes, interview inputs, support messages, and payment references to provide the service. AI providers may process submitted prompts to generate results. Do not upload sensitive information you do not want processed. Payment card details are handled by Stripe and are not stored by this application. Contact the site administrator to ask about access, correction, or deletion of personal data. Replace this template with a notice reviewed for your business, providers, retention practices, and jurisdiction.",
  },
};
const validId = id => mongoose.isValidObjectId(id);
const featureKeys = Object.keys(DEFAULT_FEATURE_COSTS);
const RESUME_TEMPLATE_LAYOUTS = ["modern", "classic", "sidebar"];
const MAX_RESUME_TEMPLATES = 12;
const MAX_RESUME_TEMPLATE_IMAGE_SIZE = 1024 * 1024;

const resumeTemplateResponse = template => {
  const image = Buffer.isBuffer(template.previewImage)
    ? template.previewImage
    : Buffer.from(template.previewImage?.buffer || template.previewImage || []);
  return {
    _id: String(template._id),
    name: template.name,
    layout: template.layout,
    previewImage: `data:${template.imageMimeType};base64,${image.toString("base64")}`,
    createdAt: template.createdAt,
  };
};

const isValidResumeTemplateImage = (buffer, mimeType) => {
  if (mimeType === "image/png") {
    return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
  if (mimeType === "image/jpeg") {
    return buffer.length >= 3 && buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255;
  }
  return mimeType === "image/webp"
    && buffer.length >= 12
    && buffer.toString("ascii", 0, 4) === "RIFF"
    && buffer.toString("ascii", 8, 12) === "WEBP";
};

export const getPublicContent = async (req, res) => {
  const { key } = req.params;
  if (!Object.hasOwn(publicContent, key)) {
    return res.status(404).json({ success: false, message: "Page not found." });
  }
  try {
    const saved = await SiteContent.findOne({ key }).select("key title body updatedAt");
    return res.status(200).json({ success: true, content: saved || { key, ...publicContent[key] } });
  } catch (error) {
    console.error("Public content fetch failed:", error.message);
    return res.status(500).json({ success: false, message: "Could not load this page." });
  }
};

export const getAdminContent = async (req, res) => {
  const content = await Promise.all(Object.keys(publicContent).map(async key => {
    const saved = await SiteContent.findOne({ key }).select("key title body updatedAt");
    return saved || { key, ...publicContent[key] };
  }));
  return res.status(200).json({ success: true, content });
};

export const updateAdminContent = async (req, res) => {
  const { key } = req.params;
  const title = String(req.body?.title || "").trim();
  const body = String(req.body?.body || "").trim();
  if (!Object.hasOwn(publicContent, key)) return res.status(404).json({ message: "Page not found." });
  if (!title || title.length > 120 || !body || body.length > 30000) {
    return res.status(400).json({ message: "Provide a page title and body within the allowed length." });
  }
  const content = await SiteContent.findOneAndUpdate(
    { key },
    { $set: { title, body, updatedBy: req.user.id } },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
  );
  return res.status(200).json({ success: true, content });
};

export const getResumeTemplates = async (req, res) => {
  const templates = await ResumeTemplate.find()
    .sort({ createdAt: -1 })
    .limit(MAX_RESUME_TEMPLATES)
    .lean();
  return res.status(200).json({ success: true, templates: templates.map(resumeTemplateResponse) });
};

export const getAdminResumeTemplates = async (req, res) => {
  const templates = await ResumeTemplate.find()
    .sort({ createdAt: -1 })
    .limit(MAX_RESUME_TEMPLATES)
    .lean();
  return res.status(200).json({ success: true, templates: templates.map(resumeTemplateResponse) });
};

export const createAdminResumeTemplate = async (req, res) => {
  const name = String(req.body?.name || "").trim();
  const layout = String(req.body?.layout || "");
  const image = req.file;

  if (!name || name.length > 100) {
    return res.status(400).json({ success: false, message: "Template name must be between 1 and 100 characters." });
  }
  if (!RESUME_TEMPLATE_LAYOUTS.includes(layout)) {
    return res.status(400).json({ success: false, message: "Choose a supported resume layout." });
  }
  if (!image) {
    return res.status(400).json({ success: false, message: "Upload a PNG, JPEG, or WebP template preview image." });
  }
  if (image.size > MAX_RESUME_TEMPLATE_IMAGE_SIZE) {
    return res.status(413).json({ success: false, message: "Template preview images must be 1 MB or smaller." });
  }
  if (!isValidResumeTemplateImage(image.buffer, image.mimetype)) {
    return res.status(400).json({ success: false, message: "The uploaded file must be a valid PNG, JPEG, or WebP image." });
  }
  if (await ResumeTemplate.countDocuments() >= MAX_RESUME_TEMPLATES) {
    return res.status(409).json({ success: false, message: `You can add up to ${MAX_RESUME_TEMPLATES} resume templates. Delete one before adding another.` });
  }

  const template = await ResumeTemplate.create({
    name,
    layout,
    previewImage: image.buffer,
    imageMimeType: image.mimetype,
    createdBy: req.user.id,
  });
  return res.status(201).json({ success: true, template: resumeTemplateResponse(template) });
};

export const deleteAdminResumeTemplate = async (req, res) => {
  if (!validId(req.params.templateId)) {
    return res.status(400).json({ success: false, message: "Invalid resume template ID." });
  }
  const template = await ResumeTemplate.findByIdAndDelete(req.params.templateId);
  if (!template) {
    return res.status(404).json({ success: false, message: "Resume template not found." });
  }
  return res.status(200).json({ success: true, message: "Resume template deleted." });
};

export const getAdminUsers = async (req, res) => {
  const requestedPage = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
  const search = String(req.query.search || "").trim().slice(0, 100);
  const role = String(req.query.role || "");
  if (role && !["user", "admin"].includes(role)) {
    return res.status(400).json({ message: "Role must be user or admin." });
  }
  const filter = {
    ...(role ? { role } : {}),
    ...(search ? { $or: [
      { username: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } },
      { email: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } },
      ...(mongoose.isValidObjectId(search) ? [{ _id: new mongoose.Types.ObjectId(search) }] : []),
    ] } : {}),
  };
  const total = await userModel.countDocuments(filter);
  const page = Math.min(requestedPage, Math.max(1, Math.ceil(total / limit)));
  const users = await userModel.find(filter).select("username email role credits isActive isEmailVerified createdAt")
    .sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean();
  return res.status(200).json({ success: true, users, page, limit, total });
};

export const createAdminUser = async (req, res) => {
  const username = String(req.body?.username || "").trim();
  const email = String(req.body?.email || "").trim().toLowerCase();
  const role = req.body?.role === undefined ? "user" : req.body.role;
  if (!["user", "admin"].includes(role)) {
    return res.status(400).json({ message: "Role must be user or admin." });
  }
  if (username.length < 2 || username.length > 40 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return res.status(400).json({ message: "Provide a username (2–40 characters) and a valid email address." });
  }
  const existing = await userModel.findOne({ $or: [{ email }, { username }] });
  if (existing) return res.status(409).json({ message: "An account already exists with that username or email." });

  const rawToken = crypto.randomBytes(32).toString("hex");
  const user = await userModel.create({
    username,
    email,
    role,
    password: await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 12),
    isEmailVerified: false,
    emailVerificationToken: crypto.createHash("sha256").update(rawToken).digest("hex"),
    emailVerificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000),
    emailVerificationLastSentAt: new Date(),
  });
  try {
    await sendVerificationEmail(user, rawToken);
  } catch (error) {
    console.error("Admin-created user verification email failed:", { code: error.code, responseCode: error.responseCode });
    const message = role === "admin"
      ? "Administrator account created, but the verification message could not be sent. The admin can request a resend from the login page."
      : "User created but the verification message could not be sent. The user can request a resend from the login page.";
    return res.status(201).json({
      success: true,
      message,
      user: { id: user._id, username, email, role: user.role, credits: user.credits, isEmailVerified: false },
    });
  }
  return res.status(201).json({
    success: true,
    message: role === "admin" ? "Administrator account created. A verification email was sent." : "User created. A verification email was sent.",
    user: { id: user._id, username, email, role: user.role, credits: user.credits, isEmailVerified: false },
  });
};

export const updateAdminUser = async (req, res) => {
  const { userId } = req.params;
  if (!validId(userId)) return res.status(400).json({ message: "Invalid user ID." });
  const updates = {};
  const allowedFields = ["username", "email", "role", "isActive"];
  for (const key of allowedFields) {
    if (Object.hasOwn(req.body || {}, key)) updates[key] = req.body[key];
  }
  if (Object.hasOwn(req.body || {}, "featureAccess")) {
    updates.featureAccess = req.body.featureAccess;
  }
  if (updates.featureAccess !== undefined &&
      (!Array.isArray(updates.featureAccess) || updates.featureAccess.some(key => !featureKeys.includes(key)))) {
    return res.status(400).json({ message: "User feature access contains an unsupported feature." });
  }
  if (Object.hasOwn(req.body || {}, "email")) updates.email = String(req.body.email).trim().toLowerCase();
  if (updates.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(updates.email)) {
    return res.status(400).json({ message: "Enter a valid email address." });
  }
  if (updates.role && !["user", "admin"].includes(updates.role)) {
    return res.status(400).json({ message: "Role must be user or admin." });
  }
  if (updates.username && (String(updates.username).trim().length < 2 || String(updates.username).length > 40)) {
    return res.status(400).json({ message: "Username must be between 2 and 40 characters." });
  }
  if (updates.isActive !== undefined && typeof updates.isActive !== "boolean") {
    return res.status(400).json({ message: "Account status must be boolean." });
  }
  if (userId === req.user.id && (updates.role === "user" || updates.isActive === false)) {
    return res.status(400).json({ message: "You cannot revoke your own admin access or disable your account." });
  }
  const existingUser = await userModel.findById(userId).select("role isActive");
  if (!existingUser) return res.status(404).json({ message: "User not found." });
  const willNoLongerBeAdmin = existingUser.role === "admin" &&
    (updates.role === "user" || updates.isActive === false) &&
    await userModel.countDocuments({ role: "admin", isActive: true }) <= 1;
  if (willNoLongerBeAdmin) return res.status(409).json({ message: "The last active admin cannot be demoted or disabled." });
  const user = await userModel.findByIdAndUpdate(
    userId,
    { $set: updates, ...(updates.isActive === false ? { $inc: { tokenVersion: 1 } } : {}) },
    { new: true, runValidators: true },
  ).select("username email role credits isActive isEmailVerified createdAt");
  if (!user) return res.status(404).json({ message: "User not found." });
  return res.status(200).json({ success: true, user });
};

export const deleteAdminUser = async (req, res) => {
  const { userId } = req.params;
  if (!validId(userId)) return res.status(400).json({ message: "Invalid user ID." });
  if (userId === req.user.id) return res.status(400).json({ message: "You cannot delete your own account." });
  const user = await userModel.findById(userId).select("role");
  if (!user) return res.status(404).json({ message: "User not found." });
  if (user.role === "admin" && await userModel.countDocuments({ role: "admin", isActive: true }) <= 1) {
    return res.status(409).json({ message: "The last active admin cannot be deleted." });
  }
  await userModel.deleteOne({ _id: userId });
  return res.status(200).json({ success: true, message: "User deleted." });
};

export const exportAdminUsers = async (req, res) => {
  const users = await userModel.find().select("username email role credits isActive isEmailVerified createdAt").lean();
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Users");
  worksheet.columns = [
    { header: "User ID", key: "id", width: 26 },
    { header: "Username", key: "username", width: 24 },
    { header: "Email", key: "email", width: 36 },
    { header: "Role", key: "role", width: 14 },
    { header: "Credits", key: "credits", width: 12 },
    { header: "Active", key: "active", width: 12 },
    { header: "EmailVerified", key: "emailVerified", width: 16 },
    { header: "CreatedAt", key: "createdAt", width: 24 },
  ];
  worksheet.addRows(users.map(user => ({
    id: String(user._id),
    username: user.username,
    email: user.email,
    role: user.role,
    credits: user.credits,
    active: user.isActive,
    emailVerified: user.isEmailVerified,
    createdAt: user.createdAt,
  })));
  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", 'attachment; filename="users.xlsx"');
  return res.status(200).send(buffer);
};

export const sendAdminEmail = async (req, res) => {
  const to = String(req.body?.to || "").trim().toLowerCase();
  const subject = String(req.body?.subject || "").trim();
  const body = String(req.body?.message || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to) ||
      !subject || subject.length > 160 || !body || body.length > 10000) {
    return res.status(400).json({ message: "Provide a valid recipient, subject, and message up to 10,000 characters." });
  }
  try {
    await sendApplicationEmail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject,
      text: `${body}\n\n— Interview Studio`,
      acceptedRecipient: to,
    });
    return res.status(200).json({ success: true, message: "Email accepted by the mail provider." });
  } catch (error) {
    console.error("Admin email delivery failed:", { code: error.code, responseCode: error.responseCode });
    return res.status(502).json({ success: false, message: "The email could not be sent. Check SMTP configuration and the recipient address." });
  }
};

export const listPlans = async (req, res) => {
  const plans = await Plan.find({ active: true }).select("name description credits features priceMinor currency").sort({ priceMinor: 1 }).lean();
  return res.status(200).json({ success: true, plans });
};

export const listAdminPlans = async (req, res) => {
  const plans = await Plan.find().sort({ createdAt: -1 }).lean();
  return res.status(200).json({ success: true, plans });
};

export const createPlan = async (req, res) => {
  const name = String(req.body?.name || "").trim();
  const description = String(req.body?.description || "").trim();
  const credits = Number(req.body?.credits);
  const priceMinor = Number(req.body?.priceMinor);
  const currency = String(req.body?.currency || "inr").toLowerCase();
  const features = req.body?.features === undefined ? featureKeys : req.body.features;
  if (!name || name.length > 80 || !Number.isInteger(credits) || credits < 1 ||
      !Number.isInteger(priceMinor) || priceMinor < 50 || !["inr", "usd", "eur", "gbp"].includes(currency) ||
      !Array.isArray(features) || features.some(key => !featureKeys.includes(key))) {
    return res.status(400).json({ message: "Provide a plan name, positive credit amount, valid price (minor currency units), and supported currency." });
  }
  const plan = await Plan.create({ name, description, credits, features, priceMinor, currency, active: req.body?.active !== false });
  return res.status(201).json({ success: true, plan });
};

export const updatePlan = async (req, res) => {
  if (!validId(req.params.planId)) return res.status(400).json({ message: "Invalid plan ID." });
  const updates = {};
  for (const field of ["name", "description", "credits", "features", "priceMinor", "currency", "active"]) {
    if (Object.hasOwn(req.body || {}, field)) updates[field] = req.body[field];
  }
  if (updates.currency) updates.currency = String(updates.currency).toLowerCase();
  if (updates.features !== undefined &&
      (!Array.isArray(updates.features) || updates.features.some(key => !featureKeys.includes(key)))) {
    return res.status(400).json({ message: "Plan contains an unsupported feature." });
  }
  if (updates.name !== undefined && (!String(updates.name).trim() || String(updates.name).length > 80)) {
    return res.status(400).json({ message: "Plan name must be between 1 and 80 characters." });
  }
  if (updates.credits !== undefined && (!Number.isInteger(Number(updates.credits)) || Number(updates.credits) < 1)) {
    return res.status(400).json({ message: "Plan credits must be a positive whole number." });
  }
  if (updates.priceMinor !== undefined && (!Number.isInteger(Number(updates.priceMinor)) || Number(updates.priceMinor) < 50)) {
    return res.status(400).json({ message: "Plan price must be at least 50 minor currency units." });
  }
  const plan = await Plan.findByIdAndUpdate(req.params.planId, { $set: updates }, { new: true, runValidators: true });
  if (!plan) return res.status(404).json({ message: "Plan not found." });
  return res.status(200).json({ success: true, plan });
};

export const deletePlan = async (req, res) => {
  if (!validId(req.params.planId)) return res.status(400).json({ message: "Invalid plan ID." });
  const plan = await Plan.findById(req.params.planId);
  if (!plan) return res.status(404).json({ message: "Plan not found." });
  await Payment.updateMany(
    { plan: plan._id, $or: [{ planName: { $exists: false } }, { planName: "" }] },
    { $set: { planName: plan.name } },
  );
  await plan.deleteOne();
  return res.status(200).json({ success: true, message: "Plan deleted permanently." });
};

export const listFeaturePricing = async (req, res) => {
  const saved = await FeaturePricing.find().lean();
  const pricingByKey = new Map(saved.map(item => [item.key, item]));
  const features = Object.entries(DEFAULT_FEATURE_COSTS).map(([key, fallback]) => ({
    key,
    ...fallback,
    enabled: true,
    ...(pricingByKey.get(key) || {}),
  }));
  return res.status(200).json({ success: true, features });
};

export const updateFeaturePricing = async (req, res) => {
  const { featureKey } = req.params;
  if (!Object.hasOwn(DEFAULT_FEATURE_COSTS, featureKey)) {
    return res.status(404).json({ message: "AI feature not found." });
  }
  const credits = Number(req.body?.credits);
  const enabled = req.body?.enabled;
  if (!Number.isInteger(credits) || credits < 0 || credits > 10000 || typeof enabled !== "boolean") {
    return res.status(400).json({ message: "Set a whole-number credit cost and enabled status." });
  }
  const feature = await FeaturePricing.findOneAndUpdate(
    { key: featureKey },
    { $set: { label: DEFAULT_FEATURE_COSTS[featureKey].label, credits, enabled } },
    { new: true, upsert: true, runValidators: true },
  );
  return res.status(200).json({ success: true, feature });
};

export const submitContactMessage = async (req, res) => {
  const name = String(req.body?.name || "").trim();
  const email = String(req.body?.email || "").trim().toLowerCase();
  const subject = String(req.body?.subject || "").trim();
  const body = String(req.body?.message || "").trim();
  if (!name || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ||
      !subject || subject.length > 160 || !body || body.length > 5000) {
    return res.status(400).json({ message: "Provide your name, a valid email, a subject, and a message up to 5,000 characters." });
  }
  const ticket = await SupportTicket.create({
    name, email, subject, user: req.user?.id,
    messages: [{ sender: "user", name, body }],
  });
  await Notification.create({ audience: "admin", title: "New contact message", body: `${name} (${email}) sent: ${subject}`, href: "/admin?section=ContactInbox" });
  const supportEmail = getOwnerEmail();
  if (supportEmail) {
    try {
      await sendApplicationEmail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: supportEmail,
        subject: `Contact request #${ticket._id}: ${subject}`,
        text: `From: ${name} (${email})\n\n${body}\n\nReply to this message in the admin support inbox.`,
      });
    } catch (error) {
      console.error("Support notification email failed:", { code: error.code, responseCode: error.responseCode, ticketId: String(ticket._id) });
    }
  }
  return res.status(201).json({ success: true, message: "Your message has been received. Our team will reply by email.", ticketId: ticket._id });
};

export const listSupportTickets = async (req, res) => {
  const filter = req.query.status && ["open", "in-progress", "closed"].includes(req.query.status)
    ? { status: req.query.status } : {};
  const tickets = await SupportTicket.find(filter).select("-messages.body").sort({ lastMessageAt: -1 }).limit(200).lean();
  return res.status(200).json({ success: true, tickets });
};

export const getSupportTicket = async (req, res) => {
  if (!validId(req.params.ticketId)) return res.status(400).json({ message: "Invalid ticket ID." });
  const ticket = await SupportTicket.findById(req.params.ticketId).lean();
  if (!ticket) return res.status(404).json({ message: "Ticket not found." });
  return res.status(200).json({ success: true, ticket });
};

export const updateSupportTicket = async (req, res) => {
  if (!validId(req.params.ticketId)) return res.status(400).json({ message: "Invalid ticket ID." });
  const status = req.body?.status;
  if (!["open", "in-progress", "closed"].includes(status)) return res.status(400).json({ message: "Invalid ticket status." });
  const ticket = await SupportTicket.findByIdAndUpdate(req.params.ticketId, { $set: { status } }, { new: true }).select("-messages.body");
  if (!ticket) return res.status(404).json({ message: "Ticket not found." });
  return res.status(200).json({ success: true, ticket });
};

export const replyToSupportTicket = async (req, res) => {
  if (!validId(req.params.ticketId)) return res.status(400).json({ message: "Invalid ticket ID." });
  const body = String(req.body?.message || "").trim();
  if (!body || body.length > 5000) return res.status(400).json({ message: "Reply must be between 1 and 5,000 characters." });
  const ticket = await SupportTicket.findById(req.params.ticketId);
  if (!ticket) return res.status(404).json({ message: "Ticket not found." });
  await sendApplicationEmail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: ticket.email,
    subject: `Re: ${ticket.subject}`,
    text: `${body}\n\n— Interview Studio Support`,
    acceptedRecipient: ticket.email,
  });
  ticket.messages.push({ sender: "admin", name: "Interview Studio Support", body });
  ticket.status = "in-progress";
  ticket.lastMessageAt = new Date();
  await ticket.save();
  if (ticket.user) await Notification.create({ audience: "user", user: ticket.user, title: "Support replied", body: `A reply was sent regarding: ${ticket.subject}`, href: "/contact" });
  return res.status(200).json({ success: true, ticket });
};

export const getCreditHistory = async (req, res) => {
  const userId = req.params.userId || req.user.id;
  if (!validId(userId)) return res.status(400).json({ message: "Invalid user ID." });
  const user = await userModel.findById(userId).select("credits");
  if (!user) return res.status(404).json({ message: "User not found." });
  const transactions = await CreditTransaction.find({ user: userId }).sort({ createdAt: -1 }).limit(100).lean();
  return res.status(200).json({ success: true, credits: user?.credits || 0, transactions });
};

export const grantUserCredits = async (req, res) => {
  const { userId } = req.params;
  const amount = Number(req.body?.amount);
  const description = String(req.body?.description || "Admin credit adjustment").trim().slice(0, 300);
  if (!validId(userId)) return res.status(400).json({ message: "Invalid user ID." });
  if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > 100000) {
    return res.status(400).json({ message: "Credit adjustment must be a non-zero whole number up to 100,000 in either direction." });
  }
  const session = await mongoose.startSession();
  let balance;
  try {
    await session.withTransaction(async () => {
      const filter = amount < 0 ? { _id: userId, credits: { $gte: Math.abs(amount) } } : { _id: userId };
      const user = await userModel.findOneAndUpdate(filter, { $inc: { credits: amount } }, { new: true, session }).select("credits");
      if (!user) throw new Error("User not found or has insufficient credits.");
      await CreditTransaction.create([{
        user: userId, amount, balanceAfter: user.credits, type: "adjustment", description, createdBy: req.user.id,
      }], { session });
      balance = user.credits;
    });
  } catch (error) {
    return res.status(400).json({ message: error.message });
  } finally {
    await session.endSession();
  }
  return res.status(200).json({ success: true, credits: balance });
};


export const sendAdminVerificationEmail = async (req, res) => {
  const { userId } = req.params;
  if (!validId(userId)) return res.status(400).json({ message: "Invalid user ID." });
  const user = await userModel.findById(userId).select("+emailVerificationToken +emailVerificationExpires +emailVerificationLastSentAt");
  if (!user) return res.status(404).json({ message: "User not found." });
  if (user.isEmailVerified) return res.status(409).json({ message: "This email address is already verified." });
  const rawToken = crypto.randomBytes(32).toString("hex");
  user.emailVerificationToken = crypto.createHash("sha256").update(rawToken).digest("hex");
  user.emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
  user.emailVerificationLastSentAt = new Date();
  await user.save();
  try {
    await sendVerificationEmail(user, rawToken);
    return res.status(200).json({ success: true, message: `Verification email sent to ${user.email}.` });
  } catch (error) {
    console.error("Admin verification email failed:", { code: error.code, responseCode: error.responseCode });
    return res.status(502).json({ success: false, message: "Verification email could not be sent. Check SMTP configuration." });
  }
};


export const listAnnouncements = async (req, res) => {
  const announcements = await Announcement.find({ active: true }).select("title body createdAt").sort({ createdAt: -1 }).limit(20).lean();
  return res.status(200).json({ success: true, announcements });
};

export const listAdminAnnouncements = async (req, res) => {
  const announcements = await Announcement.find().sort({ createdAt: -1 }).limit(100).lean();
  return res.status(200).json({ success: true, announcements });
};

export const createAnnouncement = async (req, res) => {
  const title = String(req.body?.title || "").trim();
  const body = String(req.body?.body || "").trim();
  const active = req.body?.active !== false;
  if (!title || title.length > 160 || !body || body.length > 5000) {
    return res.status(400).json({ message: "Announcement title and body are required (up to 5,000 characters)." });
  }
  const announcement = await Announcement.create({ title, body, active, createdBy: req.user.id });
  if (active) {
    const recipients = await userModel.find({ isActive: true, role: "user" }).select("_id").lean();
    if (recipients.length) await Notification.insertMany(recipients.map(({ _id }) => ({
      audience: "user", user: _id, title: "New announcement", body: title, href: "/",
    })));
  }
  return res.status(201).json({ success: true, announcement });
};

export const updateAnnouncement = async (req, res) => {
  if (!validId(req.params.announcementId)) return res.status(400).json({ message: "Invalid announcement ID." });
  const updates = {};
  for (const field of ["title", "body", "active"]) { if (Object.hasOwn(req.body || {}, field)) updates[field] = req.body[field]; }
  if (updates.title !== undefined && (!String(updates.title).trim() || String(updates.title).length > 160)) return res.status(400).json({ message: "Title must be 1–160 characters." });
  if (updates.body !== undefined && (!String(updates.body).trim() || String(updates.body).length > 5000)) return res.status(400).json({ message: "Body must be 1–5,000 characters." });
  const announcement = await Announcement.findByIdAndUpdate(req.params.announcementId, { $set: updates }, { new: true, runValidators: true });
  if (!announcement) return res.status(404).json({ message: "Announcement not found." });
  return res.status(200).json({ success: true, announcement });
};

export const deleteAnnouncement = async (req, res) => {
  if (!validId(req.params.announcementId)) return res.status(400).json({ message: "Invalid announcement ID." });
  const result = await Announcement.deleteOne({ _id: req.params.announcementId });
  if (!result.deletedCount) return res.status(404).json({ message: "Announcement not found." });
  return res.status(200).json({ success: true, message: "Announcement deleted." });
};


export const listAdminPayments = async (req, res) => {
  const Payment = (await import("../models/payment.model.js")).default;
  const payments = await Payment.find().populate("user", "username email").populate("plan", "name").sort({ createdAt: -1 }).limit(500).lean();
  return res.status(200).json({ success: true, payments });
};
