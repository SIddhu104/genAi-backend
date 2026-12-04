import mongoose from "mongoose";

const supportMessageSchema = new mongoose.Schema({
  sender: { type: String, enum: ["user", "admin"], required: true },
  name: { type: String, trim: true, maxlength: 100 },
  body: { type: String, required: true, trim: true, maxlength: 5000 },
  createdAt: { type: Date, default: Date.now },
}, { _id: true });

const supportTicketSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "users", index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
  subject: { type: String, required: true, trim: true, maxlength: 160 },
  status: { type: String, enum: ["open", "in-progress", "closed"], default: "open", index: true },
  messages: { type: [supportMessageSchema], validate: value => value.length <= 100 },
  lastMessageAt: { type: Date, default: Date.now, index: true },
}, { timestamps: true });

supportTicketSchema.index({ status: 1, lastMessageAt: -1 });
export default mongoose.model("SupportTicket", supportTicketSchema);
