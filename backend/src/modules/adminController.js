const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const Agent = require("../models/Agent");
const { emitTicketListChanged, emitTicketUpdated, refreshTicketRoomAccess } = require("../utils/ticketSockets");
const Ticket = require("../models/Ticket");
const TicketActivity = require("../models/TicketActivity");
const User = require("../models/User");
const { queueTicketEmail } = require("./ticketEmail");

// Admin creates the login account and its agent-specific record together.
const createAgent = async (req, res) => {
  const { fullName, email, phone, password } = req.body;

  if (![fullName, email, phone, password].every((value) => typeof value === "string" && value.trim())) {
    return res.status(400).json({ message: "Full name, email, phone and password are required" });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const normalizedPhone = phone.trim();
  const session = await mongoose.startSession();

  try {
    let createdUser;

    await session.withTransaction(async () => {
      const existingUser = await User.findOne({
        $or: [{ email: normalizedEmail }, { phone: normalizedPhone }]
      }).session(session);

      if (existingUser) {
        const error = new Error(existingUser.email === normalizedEmail
          ? "An account with this email already exists"
          : "An account with this phone number already exists");
        error.status = 409;
        throw error;
      }

      const hashedPassword = await bcrypt.hash(password, 10);
      const [user] = await User.create([{
        fullName: fullName.trim(),
        email: normalizedEmail,
        phone: normalizedPhone,
        password: hashedPassword,
        role: "Agent",
        isEmailVerified: true,
        isPhoneVerified: true
      }], { session });

      await Agent.create([{ userId: user._id }], { session });
      createdUser = user;
    });

    res.status(201).json({
      message: "Agent created successfully",
      agent: {
        userId: createdUser._id,
        fullName: createdUser.fullName,
        email: createdUser.email,
        phone: createdUser.phone,
        assignedTicketCount: 0
      }
    });
  } catch (error) {
    console.error("Create agent error:", error);
    res.status(error.status || 500).json({
      message: error.status ? error.message : "Failed to create agent"
    });
  } finally {
    await session.endSession();
  }
};

// The ticketId is included because the admin is selecting staff for one ticket.
const getAvailableAgents = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const ticket = await Ticket.findById(ticketId).select("assignedTo status");

    if (!ticket) {
      return res.status(404).json({ message: "Ticket not found" });
    }

    if (["Resolved", "Closed"].includes(ticket.status)) {
      return res.status(400).json({ message: "A resolved or closed ticket cannot be assigned" });
    }

    const agents = await Agent.find().populate("userId", "fullName email phone");

    const administrators = await User.find({ role: "Admin" }).select("fullName email phone role");
    const ticketCounts = await Ticket.aggregate([
      { $match: { assignedTo: { $ne: null }, status: { $nin: ["Resolved", "Closed"] } } },
      { $group: { _id: "$assignedTo", count: { $sum: 1 } } },
    ]);
    const assignedTicketCounts = new Map(
      ticketCounts.map(({ _id, count }) => [_id.toString(), count]),
    );
    const currentAssignee = ticket.assignedTo
      ? await User.findById(ticket.assignedTo).select("fullName email phone role")
      : null;

    const staff = [
      ...agents.map((agent) => ({
        _id: agent._id,
        userId: agent.userId?._id,
        fullName: agent.userId?.fullName,
        email: agent.userId?.email,
        role: "Agent",
        assignedTicketCount: assignedTicketCounts.get(agent.userId?._id?.toString()) || 0
      })),
      ...administrators.map((admin) => ({
        _id: admin._id,
        userId: admin._id,
        fullName: admin.fullName,
        email: admin.email,
        role: admin.role,
        assignedTicketCount: assignedTicketCounts.get(admin._id.toString()) || 0
      }))
    ];
    if (currentAssignee && !staff.some((entry) => entry.userId?.toString() === currentAssignee._id.toString())) {
      staff.push({
        _id: currentAssignee._id,
        userId: currentAssignee._id,
        fullName: currentAssignee.fullName,
        email: currentAssignee.email,
        role: currentAssignee.role,
        assignedTicketCount: assignedTicketCounts.get(currentAssignee._id.toString()) || 0
      });
    }

    res.status(200).json({
      message: "Assignment staff fetched successfully",
      agents: staff.filter((member) => member.role === "Agent"),
      staff
    });
  } catch (error) {
    console.error("Get available agents error:", error);
    res.status(500).json({ message: "Failed to fetch available agents" });
  }
};

const getAgents = async (req, res) => {
  try {
    const [agents, ticketCounts] = await Promise.all([
      Agent.find().populate("userId", "fullName email phone"),
      Ticket.aggregate([
        { $match: { assignedTo: { $ne: null }, status: { $nin: ["Resolved", "Closed"] } } },
        { $group: { _id: "$assignedTo", count: { $sum: 1 } } },
      ]),
    ]);
    const assignedTicketCounts = new Map(
      ticketCounts.map(({ _id, count }) => [_id.toString(), count]),
    );

    res.status(200).json({
      message: "Agents fetched successfully",
      agents: agents
        .filter((agent) => agent.userId)
        .map((agent) => ({
          _id: agent.userId._id,
          fullName: agent.userId.fullName,
          email: agent.userId.email,
          phone: agent.userId.phone,
          assignedTicketCount: assignedTicketCounts.get(agent.userId._id.toString()) || 0,
        })),
    });
  } catch (error) {
    console.error("Get agents error:", error);
    res.status(500).json({ message: "Failed to fetch agents" });
  }
};

const assignTicket = async (req, res) => {
  const { ticketId } = req.params;
  const assigneeId = req.body.assigneeId || req.body.agentId || null;

  if (!mongoose.isValidObjectId(ticketId) || (assigneeId && !mongoose.isValidObjectId(assigneeId))) {
    return res.status(400).json({ message: "A valid ticketId and optional assigneeId are required" });
  }

  const session = await mongoose.startSession();

  try {
    let assignedUserId = null;
    let assignedUserName = null;
    let previousAssigneeId = null;

    await session.withTransaction(async () => {
      const ticket = await Ticket.findById(ticketId).session(session);

      if (!ticket) {
        const error = new Error("Ticket not found");
        error.status = 404;
        throw error;
      }

      if (["Resolved", "Closed"].includes(ticket.status)) {
        const error = new Error("A resolved or closed ticket cannot be reassigned");
        error.status = 409;
        throw error;
      }

      const previousAssignee = ticket.assignedTo;
      previousAssigneeId = previousAssignee;
      if (previousAssignee?.toString() === String(assigneeId)) {
        assignedUserId = previousAssignee;
        const existingAssignee = await User.findById(previousAssignee).select("fullName").session(session);
        assignedUserName = existingAssignee?.fullName || "current assignee";
        return;
      }
      if (assigneeId) {
        const assignee = await User.findById(assigneeId).select("fullName email phone role").session(session);
        if (!assignee || !["Agent", "Admin"].includes(assignee.role)) {
          const error = new Error("Assignee must be an Agent or Admin");
          error.status = 400;
          throw error;
        }

        if (assignee.role === "Agent") {
          const agent = await Agent.findOne({ userId: assigneeId }).session(session);
          if (!agent) {
            const error = new Error("Agent record was not found");
            error.status = 409;
            throw error;
          }
        }

        ticket.assignedTo = assignee._id;
        ticket.assignedAt = new Date();
        assignedUserId = assignee._id;
        assignedUserName = assignee.fullName;
      } else {
        ticket.assignedTo = null;
        ticket.assignedAt = null;
      }

      await TicketActivity.create([{
        ticketId: ticket._id,
        actorId: req.user._id,
        actorName: req.user.fullName,
        actorRole: req.user.role,
        action: assigneeId ? (previousAssignee ? "Ticket reassigned" : "Ticket assigned") : "Ticket unassigned",
        oldValue: previousAssignee?.toString() || null,
        newValue: assigneeId ? assignedUserId?.toString() || String(assigneeId) : null,
        metadata: { details: assigneeId ? `Assigned to ${assignedUserName}` : "Assignment removed" },
        createdAt: new Date()
      }], { session });
      await ticket.save({ session });
    });

    const updatedTicket = await Ticket.findById(ticketId)
      .select("-emailReplyToken")
      .populate("category", "name")
      .populate("requester", "fullName email phone")
      .populate("assignedTo", "fullName email phone");

    await refreshTicketRoomAccess(ticketId, {
      requesterId: updatedTicket.requester._id,
      assignedToId: updatedTicket.assignedTo?._id,
    });
    emitTicketUpdated(ticketId, "assignment");
    emitTicketListChanged({
      requesterId: updatedTicket.requester._id,
      assignedToId: updatedTicket.assignedTo?._id,
    });
    if (previousAssigneeId && previousAssigneeId.toString() !== updatedTicket.assignedTo?._id?.toString()) {
      emitTicketListChanged({ assignedToId: previousAssigneeId });
    }

    if (
      updatedTicket.assignedTo?.email &&
      previousAssigneeId?.toString() !== updatedTicket.assignedTo._id.toString()
    ) {
      const action = previousAssigneeId ? "reassigned" : "assigned";
      const assignmentTime = updatedTicket.assignedAt?.getTime() || Date.now();
      void queueTicketEmail({
        ticket: updatedTicket,
        to: updatedTicket.assignedTo.email,
        message: `Hello ${updatedTicket.assignedTo.fullName}, ticket ${updatedTicket.ticketNumber} has been ${action} to you.\n\nSubject: ${updatedTicket.subject}\nCurrent status: ${updatedTicket.status}`,
        direction: "outbound",
        event: `Ticket ${action} to you`,
        dedupeKey: `ticket-assignment-agent:${updatedTicket._id}:${updatedTicket.assignedTo._id}:${assignmentTime}`,
        threadWithTicket: false,
      }).catch((error) => {
        console.error("[ticket-email] Could not queue agent assignment notification:", error);
      });

      const requesterEmail = updatedTicket.requesterEmail || updatedTicket.requester?.email;
      if (requesterEmail) {
        void queueTicketEmail({
          ticket: updatedTicket,
          to: requesterEmail,
          message: `Hello ${updatedTicket.requester?.fullName || "Customer"}, ticket ${updatedTicket.ticketNumber} has been ${action} to ${updatedTicket.assignedTo.fullName}.\n\nSubject: ${updatedTicket.subject}\nCurrent status: ${updatedTicket.status}`,
          direction: "outbound",
          event: `Ticket ${action}; requester notified`,
          dedupeKey: `ticket-assignment-requester:${updatedTicket._id}:${updatedTicket.assignedTo._id}:${assignmentTime}`,
        }).catch((error) => {
          console.error("[ticket-email] Could not queue requester assignment notification:", error);
        });
      }
    }

    res.status(200).json({
      message: "Ticket assigned successfully",
      ticket: updatedTicket,
      assignedTo: assignedUserId
    });
  } catch (error) {
    console.error("Assign ticket error:", error);
    res.status(error.status || 500).json({
      message: error.status ? error.message : "Failed to assign ticket"
    });
  } finally {
    await session.endSession();
  }
};

module.exports = {
  createAgent,
  getAgents,
  getAvailableAgents,
  assignTicket
};