const mongoose = require("mongoose");

const ticketSchema = new mongoose.Schema(
  {
    ticketNumber: { type: String, required: true, unique: true },
    emailReplyToken: { type: String, default: null },
    providerThreadId: { type: String, default: null },
    emailLastMessageId: { type: String, default: null },
    emailReferences: { type: String, default: null },
    emailThreadSubject: { type: String, default: null },
    subject: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    category: { type: mongoose.Schema.Types.ObjectId, ref: "Category", required: true },
    priority: {
      type: String,
      enum: ["Low", "Medium", "High", "Urgent"],
      default: "Medium",
    },
    status: {
      type: String,
      enum: ["Open", "In Progress", "Pending", "Resolved", "Closed", "Reopened"],
      default: "Open",
    },
    requester: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, alias: "requesterId" },
    requesterEmail: { type: String, required: true, lowercase: true, trim: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    assignedAt: { type: Date, default: null },
    lastMessageAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

module.exports = mongoose.model("Ticket", ticketSchema);
