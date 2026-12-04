import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true, trim: true, minlength: 2, maxlength: 40 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ },
  password: { type: String, required: true },
  isEmailVerified: { type: Boolean, default: false },
  role: { type: String, enum: ["user", "admin"], default: "user", index: true },
  credits: { type: Number, min: 0, default: 50 },
  featureAccess: {
    type: [String],
    enum: ["interview_report", "resume_creation", "mock_interview", "mock_evaluation"],
    default: ["interview_report", "mock_interview", "mock_evaluation"],
  },
  isActive: { type: Boolean, default: true },
  tokenVersion: { type: Number, default: 0 },
  emailVerificationToken: { type: String, select: false },
  emailVerificationExpires: { type: Date, select: false },
  emailVerificationLastSentAt: { type: Date, select: false },
  passwordResetToken: { type: String, select: false },
  passwordResetExpires: { type: Date, select: false },
  passwordResetRequestedAt: { type: Date, select: false },
  profile: {
    resumeText: { type: String, select: false },
    resumeFileName: { type: String, trim: true },
    resumeUpdatedAt: Date
  }
}, { timestamps: true });

export default mongoose.model('users', userSchema);
