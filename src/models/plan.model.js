import mongoose from "mongoose";

const planSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  description: { type: String, trim: true, maxlength: 500, default: "" },
  credits: { type: Number, required: true, min: 1 },
  features: {
    type: [String],
    enum: ["interview_report", "resume_creation", "mock_interview", "mock_evaluation"],
    default: ["interview_report", "resume_creation", "mock_interview", "mock_evaluation"],
  },
  priceMinor: { type: Number, required: true, min: 50 },
  currency: { type: String, enum: ["inr", "usd", "eur", "gbp"], default: "inr" },
  active: { type: Boolean, default: true, index: true },
}, { timestamps: true });

export default mongoose.model("Plan", planSchema);
