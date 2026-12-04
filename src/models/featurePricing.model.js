import mongoose from "mongoose";

const featurePricingSchema = new mongoose.Schema({
  key: { type: String, enum: ["interview_report", "resume_creation", "mock_interview", "mock_evaluation"], required: true, unique: true },
  label: { type: String, required: true, trim: true, maxlength: 100 },
  credits: { type: Number, required: true, min: 0 },
  enabled: { type: Boolean, default: true },
}, { timestamps: true });

export default mongoose.model("FeaturePricing", featurePricingSchema);
