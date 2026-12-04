import jwt from "jsonwebtoken";
import tokenBlacklistModel from "../models/blacklist.model.js";
import userModel from "../models/user.model.js";

const authUser = async (req, res, next) => {
  let token = req.cookies?.token;

  if (!token && req.headers.authorization) {
    const parts = req.headers.authorization.split(" ");
    if (parts.length === 2 && parts[0] === "Bearer") {
      token = parts[1];
    }
  }

  if (!token) return res.status(401).json({ message: "Token not provided" });

  try {
    const isTokenBlacklist = await tokenBlacklistModel.exists({ token });
    if (isTokenBlacklist) return res.status(401).json({ message: "Token is invalid." });

    const decoded = jwt.verify(token, process.env.JWT_SECRET_KEY);
    const user = await userModel.findById(decoded.id).select("isActive tokenVersion");
    if (!user || !user.isActive || (decoded.tokenVersion || 0) !== (user.tokenVersion || 0)) {
      return res.status(401).json({ message: "Session is invalid. Please sign in again." });
    }

    req.user = decoded;
    return next();
  } catch (error) {
    if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
      return res.status(401).json({ message: "Token is invalid." });
    }
    console.error("Authentication check failed:", error.message);
    return res.status(500).json({ message: "Could not verify your session." });
  }
};

export default authUser;