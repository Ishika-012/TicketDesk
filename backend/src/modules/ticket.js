const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const Ticket = require("../models/Ticket");
const TicketMessage = require("../models/TicketMessage");
const TicketActivity = require("../models/TicketActivity");
const Counter = require("../models/Counter");
const Category = require("../models/Category");
const User = require("../models/User");
const {
  emitTicketListChanged,
  emitTicketUpdated,
  emitStaffTicketUpdated,
} = require("../utils/ticketSockets");
const { queueTicketEmail } = require("./ticketEmail");
const { findTicketReplyEmailRecipient } = require("../utils/ticketEmailRecipient");

const uploadDirectory = path.join(__dirname, "../../uploads/tickets");
fs.mkdirSync(uploadDirectory, { recursive: true });

const getTicketNumber = async () => {
  const year = new Date().getFullYear();
  const counter = await Counter.findOneAndUpdate(
    { key: `ticket-${year}` },
    { $inc: { seq: 1 } },
    { returnDocument: "after", upsert: true, setDefaultsOnInsert: true }
  );
  return `TKT-${year}-${String(counter.seq).padStart(6, "0")}`;
};

const getCategory = async (value) => {
  if (mongoose.isValidObjectId(value)) {
  const category = await Category.findOne({ _id: value, isActive: true });
    if (category) return category;
  }

  if (typeof value === "string" && value.trim()) {
    return Category.findOne({ name: value.trim(), isActive: true });
  }

  return null;
};

const describeActor = (user) => ({
  actorName: user.fullName,
  actorRole: user.role,
});

const addActivity = async (ticket, user, {
  action,
  oldValue = null,
  newValue = null,
  details = "",
  isPublic = true,
  metadata = {},
  session,
}) => TicketActivity.create([{
    ticketId: ticket._id,
    actorId: user._id,
    ...describeActor(user),
    action,
    oldValue,
    newValue,
    metadata: { ...metadata, ...(details ? { details } : {}) },
    isPublic,
    createdAt: new Date(),
  }], session ? { session } : undefined).then(([activity]) => activity);

const saveUploadMetadata = (files = []) =>
  files.map((file) => ({
    storageName: file.filename,
    originalName: path.basename(file.originalname.replace(/\\/g, "/")),
    mimeType: file.mimetype,
    size: file.size,
  }));

const removeUploadedFiles = (files = []) => {
  for (const file of files) {
    fs.promises.unlink(file.path).catch((error) => {
      if (error.code !== "ENOENT") console.error("Ticket attachment cleanup failed:", error);
    });
  }
};

const populateTicket = (query) =>
  query
    .select("-emailReplyToken")
    .populate("category", "name description")
    .populate("requester", "fullName email phone")
    .populate("assignedTo", "fullName email phone role");

const getTicketThread = async (ticket, user) => {
  const messageVisibility = user.role === "Customer" ? { type: "public" } : {};
  const activityVisibility = user.role === "Customer" ? { isPublic: true } : {};
  const [messages, activities] = await Promise.all([
    TicketMessage.find({ ticketId: ticket._id, ...messageVisibility })
      .sort({ createdAt: 1, _id: 1 })
      .lean(),
    TicketActivity.find({ ticketId: ticket._id, ...activityVisibility })
      .sort({ createdAt: 1, _id: 1 })
      .lean(),
  ]);

  const conversation = [
    ...messages.map((message) => ({
      ...message,
      message: message.body,
      authorName: message.senderName,
      authorRole: message.senderRole,
      isPublic: message.type === "public",
      subject: message.emailSubject || (message.isInitialDescription ? ticket.subject : null),
      kind: "reply",
    })),
    ...activities.map((activity, index) => {
      const statusValues = ["Open", "In Progress", "Pending", "Resolved", "Closed", "Reopened"];
      return {
        ...activity,
        kind: "event",
        actor: activity.actorId,
        fromStatus: statusValues.includes(activity.oldValue) ? activity.oldValue : null,
        toStatus: statusValues.includes(activity.newValue) ? activity.newValue : null,
        details: activity.metadata?.details || "",
        timelineKey: `${activity.action}-${new Date(activity.createdAt).toISOString()}-${index}`,
      };
    }),
  ];

  return conversation.sort((left, right) =>
    new Date(left.createdAt) - new Date(right.createdAt) ||
    String(left._id || left.timelineKey).localeCompare(String(right._id || right.timelineKey))
  );
};

const notifyTicketEmail = async (options) => {
  try {
    await queueTicketEmail(options);
  } catch (error) {
    console.error("[ticket-email] Could not queue ticket email:", error);
  }
};

const createTicket = async (req, res) => {
  const { subject, description, category, priority = "Medium" } = req.body;
  const normalizedSubject = typeof subject === "string" ? subject.trim() : "";
  const normalizedDescription = typeof description === "string" ? description.trim() : "";
  const allowedPriorities = ["Low", "Medium", "High", "Urgent"];
  const uploads = req.files || [];

  if (!normalizedSubject || normalizedSubject.length > 200) {
    removeUploadedFiles(uploads);
    return res.status(400).json({ message: "Subject is required and must be at most 200 characters" });
  }
  if (!normalizedDescription || normalizedDescription.length > 5000) {
    removeUploadedFiles(uploads);
    return res.status(400).json({ message: "Description is required and must be at most 5000 characters" });
  }
  if (!allowedPriorities.includes(priority)) {
    removeUploadedFiles(uploads);
    return res.status(400).json({ message: "Priority must be Low, Medium, High or Urgent" });
  }

  let ticketPersisted = false;
  const session = await mongoose.startSession();
  try {
    const selectedCategory = await getCategory(category);
    if (!selectedCategory) {
      removeUploadedFiles(uploads);
      return res.status(400).json({ message: "Select a valid ticket category" });
    }

    const createdAt = new Date();
    const ticketNumber = await getTicketNumber();
    let ticket;
    await session.withTransaction(async () => {
      [ticket] = await Ticket.create([{
        ticketNumber,
        subject: normalizedSubject,
        description: normalizedDescription,
        category: selectedCategory._id,
        priority,
        status: "Open",
        requester: req.user._id,
        requesterEmail: req.user.email,
        assignedTo: null,
        lastMessageAt: createdAt,
        createdAt,
        updatedAt: createdAt,
      }], { session });
      await TicketMessage.create([{
        ticketId: ticket._id,
        senderId: req.user._id,
        senderEmail: req.user.email,
        senderName: req.user.fullName,
        senderRole: req.user.role,
        type: "public",
        body: normalizedDescription,
        isInitialDescription: true,
        attachments: saveUploadMetadata(uploads),
        source: "web",
        createdAt,
      }], { session });
      await addActivity(ticket, req.user, {
        action: "Ticket created",
        newValue: "Open",
        details: "Initial ticket description",
        session,
      });
    });
    ticketPersisted = true;

    const responseTicket = await populateTicket(Ticket.findById(ticket._id));
    emitTicketListChanged({ requesterId: req.user._id });
    await notifyTicketEmail({
      ticket,
      to: ticket.requesterEmail,
      message: `We received your support request: ${ticket.subject}`,
      direction: "outbound",
      event: "Ticket created",
      dedupeKey: `ticket-created:${ticket._id}`,
    });
    return res.status(201).json({
      message: "Ticket created successfully",
      ticket: responseTicket,
      ticketId: ticket._id,
      ticketNumber: ticket.ticketNumber,
      status: ticket.status,
    });
  } catch (error) {
    if (!ticketPersisted) removeUploadedFiles(uploads);
    console.error("Create ticket error:", error);
    return res.status(500).json({ message: "Failed to create ticket" });
  } finally {
    await session.endSession();
  }
};

const getMyTickets = async (req, res) => {
  try {
    const tickets = await populateTicket(
      Ticket.find({ requester: req.user._id }).sort({ updatedAt: -1 })
    );
    return res.status(200).json({ message: "Tickets fetched successfully", tickets });
  } catch (error) {
    console.error("Get my tickets error:", error);
    return res.status(500).json({ message: "Failed to fetch tickets" });
  }
};

const getAllTickets = async (req, res) => {
  try {
    const tickets = await populateTicket(Ticket.find().sort({ updatedAt: -1 }));
    return res.status(200).json({ message: "All tickets fetched successfully", tickets });
  } catch (error) {
    console.error("Get all tickets error:", error);
    return res.status(500).json({ message: "Failed to fetch tickets" });
  }
};

const getTicketById = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.ticketId)) {
    return res.status(400).json({ message: "Invalid ticket ID" });
  }

  try {
    const ticket = await populateTicket(Ticket.findById(req.params.ticketId));
    if (!ticket) return res.status(404).json({ message: "Ticket not found" });
    const conversation = await getTicketThread(ticket, req.user);
    return res.status(200).json({ message: "Ticket fetched successfully", ticket, conversation });
  } catch (error) {
    console.error("Get ticket error:", error);
    return res.status(500).json({ message: "Failed to fetch ticket" });
  }
};

const getMyTicketById = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.ticketId)) {
    return res.status(400).json({ message: "Invalid ticket ID" });
  }

  try {
    const ticket = await populateTicket(Ticket.findOne({
      _id: req.params.ticketId,
      requester: req.user._id,
    }));
    if (!ticket) return res.status(404).json({ message: "Ticket not found" });
    const conversation = await getTicketThread(ticket, req.user);
    return res.status(200).json({ ticket, conversation });
  } catch (error) {
    console.error("Get customer ticket error:", error);
    return res.status(500).json({ message: "Failed to fetch ticket" });
  }
};

const canViewTicket = (ticket, user) =>
  user.role === "Admin" ||
  ticket.requester.toString() === user._id.toString() ||
  (user.role === "Agent" && ticket.assignedTo?.toString() === user._id.toString());

const getTicketConversation = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.ticketId)) {
    return res.status(400).json({ message: "Invalid ticket ID" });
  }
  const before = req.query.before === undefined ? null : Number(req.query.before);
  const limit = req.query.limit === undefined ? 50 : Number(req.query.limit);
  if (
    (before !== null && (!Number.isInteger(before) || before < 0)) ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100
  ) {
    return res.status(400).json({ message: "Invalid conversation pagination parameters" });
  }

  try {
    const ticket = await Ticket.findById(req.params.ticketId).select("requester assignedTo");
    if (!ticket || !canViewTicket(ticket, req.user)) {
      return res.status(404).json({ message: "Ticket not found" });
    }

    const items = await getTicketThread(ticket, req.user);

    const end = before === null ? items.length : Math.min(before, items.length);
    const start = Math.max(0, end - limit);
    return res.status(200).json({
      items: items.slice(start, end),
      hasMore: start > 0,
      nextBefore: start,
      total: items.length,
    });
  } catch (error) {
    console.error("Get ticket conversation error:", error);
    return res.status(500).json({ message: "Failed to load ticket conversation" });
  }
};

const addReply = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.ticketId)) {
    removeUploadedFiles(req.files);
    return res.status(400).json({ message: "Invalid ticket ID" });
  }

  const message = typeof req.body.message === "string" ? req.body.message.trim() : "";
  const isPublic = req.body.isPublic !== false && req.body.isPublic !== "false";
  if (!isPublic && req.user.role === "Customer") {
    removeUploadedFiles(req.files);
    return res.status(403).json({ message: "Customers cannot create internal notes" });
  }
  if (!message || message.length > 5000) {
    removeUploadedFiles(req.files);
    return res.status(400).json({ message: "Reply is required and must be at most 5000 characters" });
  }

  let replyPersisted = false;
  const session = await mongoose.startSession();
  try {
    let ticket;
    let savedMessage;
    const createdAt = new Date();
    await session.withTransaction(async () => {
      ticket = await Ticket.findById(req.params.ticketId).session(session);
      if (!ticket || !canViewTicket(ticket, req.user)) {
        const error = new Error("Ticket not found");
        error.status = 404;
        throw error;
      }
      if (ticket.status === "Closed" && !isPublic) {
        const error = new Error("Internal notes cannot be added to a closed ticket");
        error.status = 409;
        throw error;
      }

      const fromStatus = ticket.status;
      let toStatus = fromStatus;
      if (isPublic && ["Resolved", "Closed"].includes(ticket.status)) {
        toStatus = "Reopened";
        ticket.status = toStatus;
      } else if (isPublic && req.user.role === "Customer" && ticket.status === "Pending") {
        toStatus = "Open";
        ticket.status = toStatus;
      } else if (isPublic && ["Agent", "Admin"].includes(req.user.role) && ticket.status === "Pending") {
        toStatus = "In Progress";
        ticket.status = toStatus;
      }
      if (fromStatus !== toStatus) {
        ticket.resolvedAt = null;
        ticket.closedAt = null;
      }
      ticket.lastMessageAt = createdAt;
      await ticket.save({ session });
      [savedMessage] = await TicketMessage.create([{
        ticketId: ticket._id,
        senderId: req.user._id,
        senderEmail: req.user.email,
        senderName: req.user.fullName,
        senderRole: req.user.role,
        type: isPublic ? "public" : "internal",
        body: message,
        attachments: saveUploadMetadata(req.files),
        source: "web",
        createdAt,
      }], { session });
      if (fromStatus !== toStatus) {
        await addActivity(ticket, req.user, {
          action: toStatus === "Reopened" ? "Ticket reopened by reply" : "Ticket status changed",
          oldValue: fromStatus,
          newValue: toStatus,
          details: toStatus === "Reopened" ? "Reopened when a new public reply was added" : "",
          session,
        });
      }
    });
    replyPersisted = true;

    if (isPublic) {
      emitTicketUpdated(ticket._id, "reply");
      emitTicketListChanged({ requesterId: ticket.requester, assignedToId: ticket.assignedTo });
    } else {
      emitStaffTicketUpdated(ticket._id, ticket.assignedTo);
      emitTicketListChanged({ assignedToId: ticket.assignedTo });
    }
    if (isPublic) {
      try {
        const recipient = await findTicketReplyEmailRecipient(ticket, req.user);
        if (recipient?.email) {
          await notifyTicketEmail({
            ticket,
            to: recipient.email,
            message: `${req.user.fullName} replied:\n\n${message}`,
            direction: "outbound",
            event: req.user.role === "Customer" ? "New customer reply" : "Support team reply",
            dedupeKey: `ticket-reply:${ticket._id}:${savedMessage._id}`,
          });
        } else {
          console.warn(
            `[ticket-email] No eligible reply recipient for ${ticket.ticketNumber}; skipped notification to avoid emailing the sender/requester.`,
          );
        }
      } catch (emailError) {
        console.error("[ticket-email] Could not prepare reply notification:", emailError);
      }
    }

    const populatedTicketDoc = await populateTicket(Ticket.findById(ticket._id));
    return res.status(201).json({ message: "Reply added successfully", ticket: populatedTicketDoc });
  } catch (error) {
    if (!replyPersisted) removeUploadedFiles(req.files);
    if (error.status) return res.status(error.status).json({ message: error.message });
    console.error("Add ticket reply error:", error);
    return res.status(500).json({ message: "Failed to add reply" });
  } finally {
    await session.endSession();
  }
};

const transitions = {
  Customer: {
    Open: ["Closed"],
    "In Progress": ["Closed"],
    Pending: ["Closed"],
    Resolved: ["Closed", "Reopened"],
    Reopened: ["Closed"],
    Closed: ["Reopened"],
  },
  Agent: {
    Open: ["In Progress", "Pending", "Resolved", "Closed"],
    Reopened: ["In Progress", "Pending", "Resolved", "Closed"],
    "In Progress": ["Pending", "Resolved", "Closed"],
    Pending: ["In Progress", "Resolved", "Closed"],
    Resolved: ["Closed", "Reopened"],
    Closed: ["Reopened"],
  },
  Admin: {
    Open: ["In Progress", "Pending", "Resolved", "Closed"],
    Reopened: ["Open", "In Progress", "Pending", "Resolved", "Closed"],
    "In Progress": ["Open", "Pending", "Resolved", "Closed"],
    Pending: ["Open", "In Progress", "Resolved", "Closed"],
    Resolved: ["Open", "Reopened", "Closed"],
    Closed: ["Open", "Reopened"],
  },
};

const updateTicketStatus = async (req, res) => {
  const { ticketId } = req.params;
  const { status, reason = "" } = req.body;
  if (!mongoose.isValidObjectId(ticketId)) return res.status(400).json({ message: "Invalid ticket ID" });
  if (!["Open", "In Progress", "Pending", "Resolved", "Closed", "Reopened"].includes(status)) {
    return res.status(400).json({ message: "Invalid ticket status" });
  }
  if (status === "Reopened" && (typeof reason !== "string" || reason.trim().length < 5 || reason.trim().length > 500)) {
    return res.status(400).json({ message: "A reason of 5 to 500 characters is required to reopen a ticket" });
  }

  const session = await mongoose.startSession();
  try {
    let updatedId;
    let updatedTicketDoc;
    await session.withTransaction(async () => {
      const ticket = await Ticket.findById(ticketId).session(session);
      if (!ticket) {
        const error = new Error("Ticket not found");
        error.status = 404;
        throw error;
      }

      const isRequester = ticket.requester.toString() === req.user._id.toString();
      const isAssignedStaff = ticket.assignedTo?.toString() === req.user._id.toString();
      const allowed = (transitions[req.user.role]?.[ticket.status] || []).includes(status);

      if (
        (req.user.role === "Customer" && !isRequester) ||
        (req.user.role === "Agent" && !isAssignedStaff) ||
        (req.user.role === "Agent" && !["In Progress", "Pending", "Resolved", "Closed", "Reopened"].includes(status)) ||
        (req.user.role === "Customer" && !["Closed", "Reopened"].includes(status)) ||
        !allowed
      ) {
        const error = new Error(`You are not authorized to change this ticket from ${ticket.status} to ${status}`);
        error.status = 403;
        throw error;
      }

      const previousStatus = ticket.status;
      const statusChangedAt = new Date();
      ticket.status = status;
      if (status === "Resolved") {
        ticket.resolvedAt = statusChangedAt;
        ticket.closedAt = null;
      } else if (status === "Closed") {
        ticket.closedAt = statusChangedAt;
      } else {
        ticket.resolvedAt = null;
        ticket.closedAt = null;
      }
      await ticket.save({ session });
      await addActivity(ticket, req.user, {
        action: status === "Closed" ? "Ticket closed" : status === "Reopened" ? "Ticket reopened" : "Status updated",
        oldValue: previousStatus,
        newValue: status,
        details: reason.trim(),
        session,
      });

      updatedId = ticket._id;
      updatedTicketDoc = ticket;
    });

    emitTicketUpdated(updatedId, "status");
    emitTicketListChanged({ requesterId: updatedTicketDoc.requester, assignedToId: updatedTicketDoc.assignedTo });
    if (req.user.role !== "Customer") {
      await notifyTicketEmail({
        ticket: updatedTicketDoc,
        to: updatedTicketDoc.requesterEmail,
        message: `The support team changed your ticket status to ${updatedTicketDoc.status}.${reason.trim() ? `\n\nReason: ${reason.trim()}` : ""}`,
        direction: "outbound",
        event: `Ticket ${status.toLowerCase()}`,
        dedupeKey: `ticket-status:${updatedTicketDoc._id}:${Date.now()}`,
      });
    }
    const ticket = await populateTicket(Ticket.findById(updatedId));
    return res.status(200).json({
      message: "Ticket status updated successfully",
      ticket,
    });
  } catch (error) {
    console.error("Update ticket status error:", error);
    return res.status(error.status || 500).json({
      message: error.status ? error.message : "Failed to update ticket status",
    });
  } finally {
    await session.endSession();
  }
};

const updateTicketPriority = async (req, res) => {
  const { ticketId } = req.params;
  const { priority } = req.body;
  const allowedPriorities = ["Low", "Medium", "High", "Urgent"];
  if (!mongoose.isValidObjectId(ticketId)) return res.status(400).json({ message: "Invalid ticket ID" });
  if (!allowedPriorities.includes(priority)) {
    return res.status(400).json({ message: "Priority must be Low, Medium, High or Urgent" });
  }

  const session = await mongoose.startSession();
  try {
    let ticket;
    let previousPriority;
    await session.withTransaction(async () => {
      ticket = await Ticket.findById(ticketId).session(session);
      if (!ticket) {
        const error = new Error("Ticket not found");
        error.status = 404;
        throw error;
      }
      const isAssignedAgent = req.user.role === "Agent" &&
        ticket.assignedTo?.toString() === req.user._id.toString();
      if (req.user.role !== "Admin" && !isAssignedAgent) {
        const error = new Error("Only an administrator or the assigned agent can change priority");
        error.status = 403;
        throw error;
      }

      previousPriority = ticket.priority;
      if (previousPriority === priority) return;
      ticket.priority = priority;
      await ticket.save({ session });
      await addActivity(ticket, req.user, {
        action: "Priority updated",
        oldValue: previousPriority,
        newValue: priority,
        details: `Priority changed from ${previousPriority} to ${priority}`,
        session,
      });
    });

    if (previousPriority === priority) {
      const unchangedTicket = await populateTicket(Ticket.findById(ticketId));
      return res.status(200).json({ message: "Ticket priority is unchanged", ticket: unchangedTicket });
    }
    emitTicketUpdated(ticket._id, "priority");
    emitTicketListChanged({ requesterId: ticket.requester, assignedToId: ticket.assignedTo });
    const updatedTicket = await populateTicket(Ticket.findById(ticket._id));
    return res.status(200).json({ message: "Ticket priority updated successfully", ticket: updatedTicket });
  } catch (error) {
    console.error("Update ticket priority error:", error);
    return res.status(error.status || 500).json({ message: error.status ? error.message : "Failed to update ticket priority" });
  } finally {
    await session.endSession();
  }
};

const downloadAttachment = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.ticketId)) {
    return res.status(400).json({ message: "Invalid ticket ID" });
  }
  try {
    const ticket = await Ticket.findById(req.params.ticketId);
    if (!ticket || !canViewTicket(ticket, req.user)) return res.status(404).json({ message: "Attachment not found" });

    const messages = await TicketMessage.find({
      ticketId: ticket._id,
      ...(req.user.role === "Customer" ? { type: "public" } : {}),
      "attachments.storageName": req.params.storageName,
    }).select("attachments");
    const attachment = messages.flatMap((message) => message.attachments)
      .find((file) => file.storageName === req.params.storageName);
    if (!attachment || path.basename(attachment.storageName) !== attachment.storageName) {
      return res.status(404).json({ message: "Attachment not found" });
    }

    return res.download(
      path.join(uploadDirectory, attachment.storageName),
      attachment.originalName,
      (error) => {
        if (error && !res.headersSent) {
          console.error("Download ticket attachment error:", error);
          res.status(error.code === "ENOENT" ? 404 : 500).json({ message: "Could not download attachment" });
        }
      }
    );
  } catch (error) {
    console.error("Download attachment error:", error);
    return res.status(500).json({ message: "Could not download attachment" });
  }
};

const uploadOptions = {
  directory: uploadDirectory,
  maxFiles: 5,
  maxFileSize: 5 * 1024 * 1024,
  allowedTypes: {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".txt": "text/plain",
  },
};

const createCategory = async (req, res) => {
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  const description = typeof req.body.description === "string" ? req.body.description.trim() : "";
  if (name.length < 2 || name.length > 60 || description.length > 300) {
    return res.status(400).json({ message: "Category name must be 2-60 characters and description at most 300 characters" });
  }
  try {
    const category = await Category.findOneAndUpdate(
      { name, isActive: false },
      { $set: { description, isActive: true }, $setOnInsert: { name } },
      { returnDocument: "after", upsert: true, runValidators: true, setDefaultsOnInsert: true },
    );
    return res.status(201).json({ message: "Category created or restored", category });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "Category already exists" });
    console.error("Create category error:", error);
    return res.status(500).json({ message: "Failed to create category" });
  }
};

const updateCategory = async (req, res) => {
  const { categoryId } = req.params;
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  const description = typeof req.body.description === "string" ? req.body.description.trim() : "";
  if (!mongoose.isValidObjectId(categoryId)) return res.status(400).json({ message: "Invalid category ID" });
  if (name.length < 2 || name.length > 60 || description.length > 300) {
    return res.status(400).json({ message: "Category name must be 2-60 characters and description at most 300 characters" });
  }

  try {
    const updates = { name, description };
    if (typeof req.body.isActive === "boolean") updates.isActive = req.body.isActive;
    const category = await Category.findByIdAndUpdate(
      categoryId,
      { $set: updates },
      { returnDocument: "after", runValidators: true },
    );
    if (!category) return res.status(404).json({ message: "Category not found" });
    return res.status(200).json({ message: "Category updated", category });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "A category with this name already exists" });
    console.error("Update category error:", error);
    return res.status(500).json({ message: "Failed to update category" });
  }
};

const archiveCategory = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.categoryId)) {
    return res.status(400).json({ message: "Invalid category ID" });
  }
  try {
    const category = await Category.findByIdAndUpdate(
      req.params.categoryId,
      { $set: { isActive: false } },
      { returnDocument: "after" },
    );
    if (!category) return res.status(404).json({ message: "Category not found" });
    return res.status(200).json({ message: "Category archived", category });
  } catch (error) {
    console.error("Archive category error:", error);
    return res.status(500).json({ message: "Failed to archive category" });
  }
};

const seedDefaultCategories = async () => {
  const defaults = ["Technical Support", "Billing", "Account", "General"];
  await Promise.all(defaults.map((name) =>
    Category.updateOne({ name }, { $setOnInsert: { name, description: "" } }, { upsert: true })
  ));
};

module.exports = {
  createTicket,
  getMyTickets,
  getAllTickets,
  getTicketById,
  getMyTicketById,
  getTicketConversation,
  getTicketThread,
  addReply,
  updateTicketStatus,
  updateTicketPriority,
  downloadAttachment,
  createCategory,
  updateCategory,
  archiveCategory,
  seedDefaultCategories,
  uploadOptions,
};
