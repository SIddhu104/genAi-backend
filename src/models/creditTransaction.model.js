import mongoose from "mongoose";

const creditTransactionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "users", required: true, index: true },
  amount: { type: Number, required: true },
  balanceAfter: { type: Number, required: true, min: 0 },
  type: { type: String, enum: ["grant", "purchase", "usage", "refund", "adjustment"], required: true },
  feature: { type: String, trim: true, maxlength: 80 },
  description: { type: String, trim: true, maxlength: 300 },
  reference: { type: String, trim: true, sparse: true, unique: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "users" },
}, { timestamps: true });

export default mongoose.model("CreditTransaction", creditTransactionSchema);
