import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "users", required: true, index: true },
  plan: { type: mongoose.Schema.Types.ObjectId, ref: "Plan", required: true },
  planName: { type: String, trim: true, maxlength: 80, default: "" },
  stripeSessionId: { type: String, required: true, unique: true },
  amountMinor: { type: Number, required: true, min: 0 },
  currency: { type: String, required: true },
  credits: { type: Number, required: true, min: 1 },
  status: { type: String, enum: ["paid"], default: "paid" },
}, { timestamps: true });

export default mongoose.model("Payment", paymentSchema);
