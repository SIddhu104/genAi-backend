import mongoose from "mongoose";

const siteContentSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, enum: ["about", "terms", "privacy"] },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  body: { type: String, required: true, maxlength: 30000 },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "users" },
}, { timestamps: true });

export default mongoose.model("SiteContent", siteContentSchema);
