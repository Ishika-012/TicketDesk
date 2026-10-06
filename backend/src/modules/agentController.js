const mongoose = require("mongoose");
const Ticket = require("../models/Ticket");
const { addReply, updateTicketStatus, getTicketThread } = require("./ticket");

const getAssignedTickets = async (req, res) => {
  try {
    const tickets = await Ticket.find({ assignedTo: req.user._id })
      .select("-emailReplyToken")
      .populate("category", "name")
      .populate("requester", "fullName email phone")
      .populate("assignedTo", "fullName email phone role")
      .sort({ updatedAt: -1 });

    res.status(200).json({
      message: "Assigned tickets fetched successfully",
      tickets
    });
  } catch (error) {
    console.error("Get assigned tickets error:", error);
    res.status(500).json({ message: "Failed to fetch assigned tickets" });
  }
};

const getAssignedTicketById = async (req, res) => {
  try {
    const { ticketId } = req.params;

    if (!mongoose.isValidObjectId(ticketId)) {
      return res.status(400).json({ message: "Invalid ticket ID" });
    }

    const ticket = await Ticket.findOne({
      _id: ticketId,
      assignedTo: req.user._id
    })
      .select("-emailReplyToken")
      .populate("category", "name")
      .populate("requester", "fullName email phone")
      .populate("assignedTo", "fullName email phone role");

    if (!ticket) {
      return res.status(404).json({ message: "Assigned ticket not found" });
    }

    const conversation = await getTicketThread(ticket, req.user);
    res.status(200).json({ message: "Ticket fetched successfully", ticket, conversation });
  } catch (error) {
    console.error("Get assigned ticket error:", error);
    res.status(500).json({ message: "Failed to fetch ticket" });
  }
};

const updateAssignedTicketStatus = async (req, res) => {
  return updateTicketStatus(req, res);
};

module.exports = {
  getAssignedTickets,
  getAssignedTicketById,
  updateAssignedTicketStatus,
};
