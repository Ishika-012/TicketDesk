const mongoose = require("mongoose");

const attachmentSchema = new mongoose.Schema(
  {
    storageName: { type: String, required: true },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
  },
  { _id: false },
);

const ticketMessageSchema = new mongoose.Schema(
  {
    ticketId: { type: mongoose.Schema.Types.ObjectId, ref: "Ticket", required: true, index: true },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    senderEmail: { type: String, lowercase: true, trim: true, default: null },
    senderName: { type: String, required: true, trim: true },
    senderRole: { type: String, enum: ["Customer", "Agent", "Admin"], required: true },
    type: { type: String, enum: ["public", "internal"], default: "public", index: true },
    body: { type: String, required: true, trim: true, maxlength: 5000 },
    isInitialDescription: { type: Boolean, default: false },
    attachments: { type: [attachmentSchema], default: [] },
    source: { type: String, enum: ["web", "email"], default: "web", index: true },
    emailMessageId: { type: String, default: undefined },
    emailRfcMessageId: { type: String, default: null },
    emailInReplyTo: { type: String, default: null },
    emailReferences: { type: String, default: null },
    emailSubject: { type: String, default: null, maxlength: 250 },
    emailAuthenticationResults: { type: String, default: null, maxlength: 4000 },
    emailOriginalBody: { type: String, default: null, maxlength: 20000 },
    emailReceivedAt: { type: Date, default: null },
    legacyId: { type: String, default: undefined, unique: true, sparse: true },
  },
  { timestamps: true },
);

ticketMessageSchema.index({ ticketId: 1, createdAt: 1 });
ticketMessageSchema.index({ emailMessageId: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model("TicketMessage", ticketMessageSchema);
