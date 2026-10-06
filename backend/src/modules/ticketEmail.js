const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const Ticket = require("../models/Ticket");
const TicketMessage = require("../models/TicketMessage");
const TicketActivity = require("../models/TicketActivity");
const EmailEvent = require("../models/EmailEvent");
const User = require("../models/User");
const { enqueueEmailJob, isEmailConfigured } = require("../utils/emailQueue");
const { renderTicketEmail } = require("../utils/emailTemplates");
const { emitTicketListChanged, emitTicketUpdated } = require("../utils/ticketSockets");
const { findTicketReplyEmailRecipient } = require("../utils/ticketEmailRecipient");

const uploadOptions = {
  directory: path.join(__dirname, "../../uploads/tickets"),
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

const getReplyAddress = (ticketNumber) => {
  const mailbox = parseEmailAddress(process.env.TICKET_REPLY_ADDRESS || "");
  const ticket = typeof ticketNumber === "object" ? ticketNumber : null;
  const number = ticket?.ticketNumber || ticketNumber;
  const token = ticket?.emailReplyToken;
  if (!mailbox || !token) return undefined;
  const [localPart, domain] = mailbox.split("@");
  return `${localPart}+${number}-${token}@${domain}`;
};

const ensureTicketReplyToken = async (ticket) => {
  const token = ticket.emailReplyToken || crypto.randomBytes(24).toString("hex");
  if (!ticket.emailReplyToken) {
    await Ticket.updateOne(
      {
        _id: ticket._id,
        emailReplyToken: null,
      },
      { $set: { emailReplyToken: token } },
    );
  }
  const current = await Ticket.findById(ticket._id).select("emailReplyToken");
  if (!current?.emailReplyToken) throw new Error("Could not create a secure email reply address");
  ticket.emailReplyToken = current.emailReplyToken;
  return current.emailReplyToken;
};

const queueTicketEmail = async ({
  ticket,
  to,
  message,
  direction,
  dedupeKey,
  event = "Ticket update",
  threadWithTicket = true,
}) => {
  if (!isEmailConfigured()) {
    console.error("[ticket-email] Ticket email not queued: Google Apps Script settings are missing.");
    return;
  }
  if (threadWithTicket && process.env.TICKET_REPLY_ADDRESS?.trim()) await ensureTicketReplyToken(ticket);
  const replyTo = threadWithTicket ? getReplyAddress(ticket) : undefined;
  if (threadWithTicket && !replyTo) {
    console.error("[ticket-email] Inbound replies require TICKET_REPLY_ADDRESS to be configured.");
  }

  await enqueueEmailJob({
    to,
    subject: `[${ticket.ticketNumber}] ${ticket.subject}`,
    text: `${message}\n\nTicket: ${ticket.ticketNumber}\nSubject: ${ticket.subject}\nStatus: ${ticket.status}`,
    html: renderTicketEmail({
      ticketNumber: ticket.ticketNumber,
      subject: ticket.subject,
      message,
      status: ticket.status,
    }),
    replyTo,
    type: "ticket-conversation",
    delivery: "apps-script",
    dedupeKey,
    metadata: { ticketId: ticket._id.toString(), direction, threadWithTicket },
  });
};

const parseEmailAddress = (value = "") => {
  const match = String(value).match(/<([^<>]+)>/);
  const email = (match ? match[1] : value).trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
};

const cleanQuotedReply = (body = "") => {
  const lines = String(body).replace(/\r\n?/g, "\n").split("\n");
  const quoteStart = lines.findIndex((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) return false;
    if (
      /^-{2,}\s*original message\s*-{2,}$/i.test(trimmed) ||
      /^begin forwarded message\s*:/i.test(trimmed) ||
      /^On .{1,300}\bwrote:\s*$/i.test(trimmed)
    ) return true;
    return /^From:\s*\S/i.test(trimmed) &&
      lines.slice(index + 1, index + 5).some((nextLine) => /^(Sent|Date|To|Subject):\s*\S/i.test(nextLine.trim()));
  });
  const latestLines = lines.slice(0, quoteStart < 0 ? lines.length : quoteStart);
  return latestLines
    .filter((line) => !/^\s*>/.test(line))
    .join("\n")
    .trim();
};

const hasPassingDmarc = (authenticationResults = "", senderEmail = "") => {
  const results = String(authenticationResults);
  const senderDomain = parseEmailAddress(senderEmail).split("@")[1];
  const authenticatedDomain = results.match(/\bheader\.from\s*=\s*([a-z0-9.-]+)/i)?.[1]?.toLowerCase();
  return /^mx\.google\.com\s*;/i.test(results) &&
    /(?:^|[;\s])dmarc\s*=\s*pass(?:[;\s]|$)/i.test(results) &&
    Boolean(senderDomain && authenticatedDomain === senderDomain);
};

const matchesFileSignature = (buffer, extension) => {
  if (extension === ".pdf") return buffer.subarray(0, 5).toString() === "%PDF-";
  if (extension === ".png") return buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (extension === ".jpg" || extension === ".jpeg") {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (extension === ".txt") return !buffer.includes(0) && !buffer.toString("utf8").includes("\ufffd");
  return false;
};

const saveInboundAttachments = async (attachments = []) => {
  const accepted = [];
  await fs.promises.mkdir(uploadOptions.directory, { recursive: true });
  try {
    for (const item of attachments.slice(0, uploadOptions.maxFiles)) {
      const originalName = path.basename(String(item.name || "attachment").replace(/\\/g, "/"));
      const extension = path.extname(originalName).toLowerCase();
      const mimeType = item.mimeType;
      if (uploadOptions.allowedTypes[extension] !== mimeType) continue;
      if (typeof item.data !== "string" || !/^[A-Za-z0-9+/]*={0,2}$/.test(item.data)) continue;
      const buffer = Buffer.from(item.data, "base64");
      if (buffer.length > uploadOptions.maxFileSize) continue;
      if (!matchesFileSignature(buffer, extension)) continue;
      const storageName = `${crypto.randomUUID()}${extension}`;
      await fs.promises.writeFile(path.join(uploadOptions.directory, storageName), buffer, { flag: "wx" });
      accepted.push({
        storageName,
        originalName,
        mimeType,
        size: buffer.length,
      });
    }
    return accepted;
  } catch (error) {
    await Promise.all(accepted.map((file) => fs.promises.unlink(path.join(uploadOptions.directory, file.storageName))));
    throw error;
  }
};

const notifyConversationRecipient = async (ticket, sender, message) => {
  try {
    const recipient = await findTicketReplyEmailRecipient(ticket, sender);
    if (recipient?.email) {
      await queueTicketEmail({
        ticket,
        to: recipient.email,
        message: `New email reply from ${sender.fullName}:\n\n${message.body}`,
        direction: "inbound",
        event: "New ticket reply",
        dedupeKey: `ticket-email-reply:${ticket._id}:${message.emailMessageId}`,
      });
    } else {
      console.warn(
        `[ticket-email] No eligible reply recipient for ${ticket.ticketNumber}; skipped notification to avoid emailing the sender/requester.`,
      );
    }
  } catch (error) {
    console.error("[ticket-email] Could not queue inbound reply notification:", error);
  }
};

const processInboundEmail = async (email) => {
  if (!email.messageId || !email.to || !email.from) throw new Error("Inbound message is missing required fields");
  const replyMailbox = parseEmailAddress(process.env.TICKET_REPLY_ADDRESS || "");
  if (!replyMailbox) {
    console.warn("[ticket-email] Inbound replies require TICKET_REPLY_ADDRESS to be configured.");
    return { ignored: true };
  }
  const [mailboxLocalPart, mailboxDomain] = replyMailbox.split("@");
  const recipients = (Array.isArray(email.to) ? email.to : [email.to]).map(parseEmailAddress);
  const replyAddress = recipients
    .map((address) => {
      const [localPart, domain] = address.split("@");
      if (domain !== mailboxDomain || !localPart.startsWith(`${mailboxLocalPart}+`)) return null;
      return localPart.slice(mailboxLocalPart.length + 1).match(/^(TKT-\d{4}-\d{6})-([a-f0-9]{48})$/i);
    })
    .find(Boolean);
  if (!replyAddress) {
    console.warn("[ticket-email] Inbound message did not target a ticket reply address.");
    return { ignored: true };
  }
  const ticketNumber = replyAddress[1].toUpperCase();
  const suppliedToken = replyAddress[2].toLowerCase();

  const senderEmail = parseEmailAddress(email.from);
  if (!senderEmail) throw new Error("Inbound email has an invalid sender address");
  const authenticationResults = String(email.authenticationResults || "").slice(0, 4000);
  if (!hasPassingDmarc(authenticationResults, senderEmail)) {
    console.warn(`[ticket-email] Rejected inbound message ${email.messageId}: sender DMARC did not pass.`);
    return { ignored: true, reason: "sender-authentication-failed" };
  }
  const [ticket, sender] = await Promise.all([
    Ticket.findOne({ ticketNumber }),
    User.findOne({ email: senderEmail }),
  ]);
  if (!ticket || !sender) {
    console.warn(`[ticket-email] Ignored inbound message for ${ticketNumber}: ticket or sender was not found.`);
    return { ignored: true };
  }
  const savedToken = ticket.emailReplyToken || "";
  const suppliedTokenBuffer = Buffer.from(suppliedToken);
  const savedTokenBuffer = Buffer.from(savedToken);
  if (
    suppliedTokenBuffer.length !== savedTokenBuffer.length ||
    !crypto.timingSafeEqual(suppliedTokenBuffer, savedTokenBuffer)
  ) {
    console.warn(`[ticket-email] Ignored inbound message for ${ticketNumber}: invalid reply address.`);
    return { ignored: true };
  }

  const isRequester = ticket.requester.toString() === sender._id.toString() &&
    ticket.requesterEmail.toLowerCase() === senderEmail;
  const isAuthorizedStaff = sender.role === "Admin" ||
    (sender.role === "Agent" && ticket.assignedTo?.toString() === sender._id.toString());
  if (!isRequester && !isAuthorizedStaff) {
    console.warn(`[ticket-email] Rejected inbound message from unauthorized sender for ${ticketNumber}.`);
    return { ignored: true };
  }
  if (!email.messageId) throw new Error("Inbound email is missing its message ID");
  const existingEmailMessage = await TicketMessage.findOne({ emailMessageId: email.messageId }).select("_id");
  if (existingEmailMessage) {
    return { duplicate: true };
  }

  const originalBody = String(email.text || "").slice(0, 20000);
  const body = cleanQuotedReply(originalBody);
  if (!body) {
    console.warn(`[ticket-email] Ignored empty or quoted-only inbound message for ${ticketNumber}.`);
    return { ignored: true };
  }
  const message = body.slice(0, 5000);
  const attachments = await saveInboundAttachments(email.attachments || []);
  const createdAt = email.date ? new Date(email.date) : new Date();
  if (!Number.isFinite(createdAt.getTime())) throw new Error("Inbound email has an invalid timestamp");
  const receivedAt = email.receivedAt ? new Date(email.receivedAt) : createdAt;
  if (!Number.isFinite(receivedAt.getTime())) throw new Error("Inbound email has an invalid received timestamp");
  const originalStatus = ticket.status;
  let toStatus = originalStatus;
  if (["Resolved", "Closed"].includes(originalStatus)) {
    toStatus = "Reopened";
  } else if (isRequester && originalStatus === "Pending") {
    toStatus = "Open";
  } else if (isAuthorizedStaff && originalStatus === "Pending") {
    toStatus = "In Progress";
  }
  const reply = {
    ticketId: ticket._id,
    senderId: sender._id,
    senderEmail,
    senderName: sender.fullName,
    senderRole: sender.role,
    type: "public",
    body: message,
    attachments,
    source: "email",
    emailMessageId: email.messageId,
    emailRfcMessageId: String(email.rfcMessageId || "").slice(0, 998) || undefined,
    emailInReplyTo: String(email.inReplyTo || "").slice(0, 998) || undefined,
    emailReferences: String(email.references || "").slice(0, 4000) || undefined,
    emailSubject: String(email.subject || "").slice(0, 250),
    emailAuthenticationResults: authenticationResults,
    emailOriginalBody: originalBody,
    emailReceivedAt: receivedAt,
    createdAt,
  };
  const session = await Ticket.startSession();
  let resultMessage;
  try {
    await session.withTransaction(async () => {
      const current = await Ticket.findOne({ _id: ticket._id, status: originalStatus }).session(session);
      if (!current) throw new Error("Ticket changed while processing the inbound email; retry the webhook");
      current.status = toStatus;
      current.lastMessageAt = createdAt;
      if (email.threadId) {
        current.providerThreadId = String(email.threadId);
      }
      if (reply.emailRfcMessageId) {
        current.emailLastMessageId = reply.emailRfcMessageId;
        current.emailReferences = [...new Set([
          ...(current.emailReferences || "").split(/\s+/),
          String(email.references || "").replace(/[\r\n]+/g, " "),
          reply.emailRfcMessageId,
        ].flatMap((value) => value.split(/\s+/)).filter(Boolean))]
          .slice(-20)
          .join(" ")
          .slice(-4000);
      }
      if (toStatus === "Reopened" || toStatus === "Open" || toStatus === "In Progress") {
        current.resolvedAt = null;
        current.closedAt = null;
      }
      await current.save({ session });
      [resultMessage] = await TicketMessage.create([reply], { session });
      if (toStatus !== originalStatus) {
        await TicketActivity.create([{
          ticketId: ticket._id,
          actorId: sender._id,
          actorName: sender.fullName,
          actorRole: sender.role,
          action: toStatus === "Reopened" ? "Ticket reopened by email reply" : "Ticket status changed",
          oldValue: originalStatus,
          newValue: toStatus,
          metadata: { details: toStatus === "Reopened" ? "Reopened when a new public email reply was received" : "" },
          createdAt,
        }], { session });
      }
      await EmailEvent.create([{
        providerMessageId: email.messageId,
        providerThreadId: email.threadId || current.providerThreadId || null,
        messageId: String(email.rfcMessageId || "") || undefined,
        ticketId: ticket._id,
        direction: "inbound",
        status: "processed",
        processedAt: new Date(),
      }], { session });
    });
  } catch (error) {
    await Promise.all(attachments.map((file) => fs.promises.unlink(path.join(uploadOptions.directory, file.storageName))));
    if (error.code === 11000 && await TicketMessage.exists({ emailMessageId: email.messageId })) {
      return { duplicate: true };
    }
    throw error;
  } finally {
    await session.endSession();
  }

  const updatedTicket = await Ticket.findById(ticket._id);
  console.info(`[ticket-email] Processed inbound message ${email.messageId} for ${ticketNumber}.`);
  emitTicketUpdated(updatedTicket._id, "reply");
  emitTicketListChanged({ requesterId: updatedTicket.requester, assignedToId: updatedTicket.assignedTo });
  await notifyConversationRecipient(updatedTicket, sender, resultMessage);
  return { received: true };
};

const receiveEmailFromAppsScript = async (req, res) => {
  const secret = process.env.GOOGLE_APPS_SCRIPT_SECRET;
  if (!secret) return res.status(503).json({ message: "Apps Script inbound email is not configured" });
  const suppliedSecret = req.get("x-ticket-email-secret") || "";
  const expected = Buffer.from(secret);
  const supplied = Buffer.from(suppliedSecret);
  if (expected.length !== supplied.length || !crypto.timingSafeEqual(expected, supplied)) {
    return res.status(401).json({ message: "Unauthorized inbound email request" });
  }

  try {
    const result = await processInboundEmail(req.body);
    if (result.ignored && req.body.messageId) {
      try {
        await EmailEvent.create({
          providerMessageId: req.body.messageId,
          messageId: String(req.body.rfcMessageId || "") || undefined,
          direction: "inbound",
          status: "ignored",
          error: result.reason || null,
          processedAt: new Date(),
        });
      } catch (eventError) {
        if (eventError.code !== 11000) throw eventError;
      }
    }
    if (result.duplicate) console.info(`[ticket-email] Ignored duplicate inbound message ${req.body.messageId}.`);
    if (result.ignored) console.info(`[ticket-email] Ignored unrelated or unauthorized inbound message ${req.body.messageId || "without message ID"}.`);
    return res.status(200).json({ ok: true, ...result });
  } catch (error) {
    console.error("Apps Script inbound ticket email processing failed:", error);
    if (req.body.messageId) {
      try {
        await EmailEvent.create({
          providerMessageId: req.body.messageId,
          messageId: String(req.body.rfcMessageId || "") || undefined,
          direction: "inbound",
          status: "failed",
          error: error.message.slice(0, 2000),
          processedAt: new Date(),
        });
      } catch (eventError) {
        if (eventError.code !== 11000) {
          console.error("[ticket-email] Could not persist failed email event:", eventError);
        }
      }
    }
    return res.status(500).json({ message: "Inbound email processing failed" });
  }
};

module.exports = {
  getReplyAddress,
  queueTicketEmail,
  receiveEmailFromAppsScript,
  cleanQuotedReply,
  hasPassingDmarc,
};
