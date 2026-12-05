import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema({
  audience: { type: String, enum: ["admin", "user"], required: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: "users", index: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  body: { type: String, required: true, trim: true, maxlength: 1000 },
  href: { type: String, trim: true, maxlength: 300 },
  readAt: { type: Date, default: null, index: true },
}, { timestamps: true });

notificationSchema.index({ audience: 1, user: 1, readAt: 1, createdAt: -1 });
export default mongoose.model("Notification", notificationSchema);
