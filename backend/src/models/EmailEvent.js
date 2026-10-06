const mongoose = require("mongoose");

const emailEventSchema = new mongoose.Schema(
  {
    providerMessageId: { type: String, default: undefined },
    providerThreadId: { type: String, default: null },
    messageId: { type: String, default: null },
    ticketId: { type: mongoose.Schema.Types.ObjectId, ref: "Ticket", default: null, index: true },
    direction: { type: String, enum: ["inbound", "outbound"], required: true },
    status: {
      type: String,
      enum: ["queued", "sent", "processed", "failed", "ignored", "retrying"],
      required: true,
    },
    error: { type: String, default: null, maxlength: 2000 },
    processedAt: { type: Date, default: null },
    dedupeKey: { type: String, default: undefined, unique: true, sparse: true },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true },
);

emailEventSchema.index({ providerMessageId: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model("EmailEvent", emailEventSchema);
