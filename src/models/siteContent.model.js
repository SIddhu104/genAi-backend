import mongoose from "mongoose";

export const DEFAULT_RESUME_FORMAT = {
  title: "Modern ATS Resume",
  body: "Use a clean, single-column, ATS-friendly resume. Put contact details first, followed by a concise professional summary, key skills, reverse-chronological work experience, education, and relevant projects. Use clear section headings, concise achievement bullets, consistent dates, and no tables, icons, graphics, or invented details.",
};

const siteContentSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, enum: ["about", "terms", "privacy", "resume-format"] },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  body: { type: String, required: true, maxlength: 30000 },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "users" },
}, { timestamps: true });

export default mongoose.model("SiteContent", siteContentSchema);
