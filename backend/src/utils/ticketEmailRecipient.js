const User = require("../models/User");

const findTicketReplyEmailRecipient = async (ticket, sender) => {
  const senderEmail = String(sender.email || "").toLowerCase();
  const requesterEmail = String(ticket.requesterEmail || "").toLowerCase();

  if (sender.role === "Customer") {
    let recipient = ticket.assignedTo
      ? await User.findOne({
        _id: ticket.assignedTo,
        role: { $in: ["Agent", "Admin"] },
      }).select("email role")
      : null;

    if (
      !recipient?.email ||
      [senderEmail, requesterEmail].includes(recipient.email.toLowerCase())
    ) {
      recipient = await User.findOne({
        role: "Admin",
        email: { $nin: [senderEmail, requesterEmail] },
      }).select("email role");
    }

    return recipient?.email &&
      ![senderEmail, requesterEmail].includes(recipient.email.toLowerCase())
      ? recipient
      : null;
  }

  if (sender.role === "Agent" || sender.role === "Admin") {
    const recipient = await User.findOne({
      _id: ticket.requester,
      role: "Customer",
    }).select("email role");
    return recipient?.email && recipient.email.toLowerCase() !== senderEmail
      ? recipient
      : null;
  }

  return null;
};

module.exports = { findTicketReplyEmailRecipient };
