import Notification from "../models/notification.model.js";
import mongoose from "mongoose";
import userModel from "../models/user.model.js";

export const listNotifications = async (req, res) => {
  const currentUser = await userModel.findById(req.user.id).select("role");
  if (!currentUser) return res.status(401).json({ message: "Account no longer exists." });
  const filter = currentUser.role === "admin"
    ? { audience: "admin" }
    : { audience: "user", user: req.user.id };
  const notifications = await Notification.find(filter).sort({ createdAt: -1 }).limit(50).lean();
  const unreadCount = await Notification.countDocuments({ ...filter, readAt: null });
  return res.status(200).json({ success: true, notifications, unreadCount });
};

export const markNotificationRead = async (req, res) => {
  const { notificationId } = req.params;
  if (!mongoose.isValidObjectId(notificationId)) return res.status(400).json({ message: "Invalid notification ID." });
  const currentUser = await userModel.findById(req.user.id).select("role");
  if (!currentUser) return res.status(401).json({ message: "Account no longer exists." });
  const filter = currentUser.role === "admin"
    ? { _id: notificationId, audience: "admin" }
    : { _id: notificationId, audience: "user", user: req.user.id };
  const notification = await Notification.findOneAndUpdate(filter, { $set: { readAt: new Date() } }, { new: true });
  if (!notification) return res.status(404).json({ message: "Notification not found." });
  return res.status(200).json({ success: true, notification });
};
