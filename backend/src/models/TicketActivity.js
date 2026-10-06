const mongoose = require("mongoose");

const ticketActivitySchema = new mongoose.Schema(
  {
    ticketId: { type: mongoose.Schema.Types.ObjectId, ref: "Ticket", required: true, index: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    actorName: { type: String, required: true, trim: true },
    actorRole: { type: String, enum: ["Customer", "Agent", "Admin"], required: true },
    action: { type: String, required: true, maxlength: 100 },
    oldValue: { type: mongoose.Schema.Types.Mixed, default: null },
    newValue: { type: mongoose.Schema.Types.Mixed, default: null },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    isPublic: { type: Boolean, default: true, index: true },
    legacyId: { type: String, default: undefined, unique: true, sparse: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

ticketActivitySchema.index({ ticketId: 1, createdAt: 1 });

module.exports = mongoose.model("TicketActivity", ticketActivitySchema);
