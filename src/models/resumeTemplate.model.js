import mongoose from "mongoose";

const resumeTemplateSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  layout: { type: String, enum: ["modern", "classic", "sidebar"], required: true },
  previewImage: { type: Buffer, required: true },
  imageMimeType: { type: String, enum: ["image/png", "image/jpeg", "image/webp"], required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "users", required: true },
}, { timestamps: true });

export default mongoose.model("ResumeTemplate", resumeTemplateSchema);
