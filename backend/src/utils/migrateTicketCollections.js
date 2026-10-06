const Ticket = require("../models/Ticket");
const TicketMessage = require("../models/TicketMessage");
const TicketActivity = require("../models/TicketActivity");
const User = require("../models/User");
const Category = require("../models/Category");

const migrateTicketCollections = async () => {
  const legacyTickets = Ticket.collection.find({
    $or: [
      { replies: { $exists: true, $ne: [] } },
      { activity: { $exists: true, $ne: [] } },
      { attachments: { $exists: true, $ne: [] } },
      { lastMessageAt: { $exists: false } },
    ],
  });

  let migrated = 0;
  for await (const ticket of legacyTickets) {
    const replies = ticket.replies || [];
    const activity = ticket.activity || [];
    const authorIds = [...new Set([
      ticket.requester?.toString(),
      ...replies.map((reply) => reply.author?.toString()),
    ].filter(Boolean))];
    const authors = authorIds.length
      ? await User.find({ _id: { $in: authorIds } }).select("_id email fullName").lean()
      : [];
    const emailById = new Map(authors.map((author) => [author._id.toString(), author.email]));
    const authorById = new Map(authors.map((author) => [author._id.toString(), author]));
    const messages = [...replies];
    messages.unshift({
      _id: `initial-${ticket._id}`,
      author: ticket.requester,
      authorName: authorById.get(ticket.requester?.toString())?.fullName || "Ticket requester",
      authorRole: "Customer",
      message: ticket.description,
      isPublic: true,
      attachments: ticket.attachments || [],
      createdAt: ticket.createdAt || new Date(),
      initialDescription: true,
    });

    for (const reply of messages) {
      const legacyId = `ticket:${ticket._id}:message:${reply._id}`;
      await TicketMessage.updateOne(
        { legacyId },
        {
          $setOnInsert: {
            ticketId: ticket._id,
            senderId: reply.author || ticket.requester,
            senderEmail: reply.emailSender || emailById.get(reply.author?.toString()) || ticket.requesterEmail || undefined,
            senderName: reply.authorName || "Ticket requester",
            senderRole: reply.authorRole || "Customer",
            type: reply.isPublic === false ? "internal" : "public",
            body: reply.message || ticket.description,
            attachments: reply.attachments || [],
            source: reply.emailMessageId ? "email" : "web",
            emailMessageId: reply.emailMessageId || undefined,
            emailRfcMessageId: reply.emailRfcMessageId || undefined,
            emailInReplyTo: reply.emailInReplyTo || undefined,
            emailReferences: reply.emailReferences || undefined,
            emailSubject: reply.emailSubject || undefined,
            emailAuthenticationResults: reply.emailAuthenticationResults || undefined,
            emailOriginalBody: reply.emailOriginalBody || undefined,
            emailReceivedAt: reply.emailReceivedAt || undefined,
            legacyId,
            isInitialDescription: reply.initialDescription === true,
            createdAt: reply.createdAt || ticket.createdAt || new Date(),
            updatedAt: reply.createdAt || ticket.createdAt || new Date(),
          },
        },
        { upsert: true, timestamps: false },
      );
    }

    for (const [index, event] of activity.entries()) {
      const legacyId = `ticket:${ticket._id}:activity:${index}:${event.action}:${new Date(event.createdAt || ticket.createdAt || Date.now()).getTime()}`;
      await TicketActivity.updateOne(
        { legacyId },
        {
          $setOnInsert: {
            ticketId: ticket._id,
            actorId: event.actor || ticket.requester,
            actorName: event.actorName || "System",
            actorRole: event.actorRole || "Customer",
            action: event.action || "Ticket activity",
            oldValue: event.fromStatus || undefined,
            newValue: event.toStatus || undefined,
            metadata: { details: event.details || "" },
            isPublic: event.isPublic !== false,
            legacyId,
            createdAt: event.createdAt || ticket.createdAt || new Date(),
          },
        },
        { upsert: true },
      );
    }

    await Ticket.collection.updateOne(
      { _id: ticket._id },
      {
        $unset: { replies: "", activity: "", attachments: "" },
        $set: {
          lastMessageAt: messages.reduce(
            (latest, item) => new Date(item.createdAt || ticket.createdAt || 0) > latest
              ? new Date(item.createdAt || ticket.createdAt || 0)
              : latest,
            new Date(ticket.createdAt || 0),
          ),
          ...(ticket.status === "Resolved" && !ticket.resolvedAt
            ? { resolvedAt: ticket.updatedAt || ticket.createdAt || new Date() }
            : {}),
          ...(ticket.status === "Closed" && !ticket.closedAt
            ? { closedAt: ticket.updatedAt || ticket.createdAt || new Date() }
            : {}),
        },
      },
    );
    migrated += 1;
  }

  await Category.updateMany({ isActive: { $exists: false } }, { $set: { isActive: true } });
  await Ticket.updateMany(
    { status: "Resolved", resolvedAt: null },
    [{ $set: { resolvedAt: { $ifNull: ["$updatedAt", "$createdAt"] } } }],
    { updatePipeline: true },
  );
  await Ticket.updateMany(
    { status: "Closed", closedAt: null },
    [{ $set: { closedAt: { $ifNull: ["$updatedAt", "$createdAt"] } } }],
    { updatePipeline: true },
  );
  if (migrated) console.info(`[migration] Moved conversation data for ${migrated} tickets into separate collections.`);
};

module.exports = migrateTicketCollections;
