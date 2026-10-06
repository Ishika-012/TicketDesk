const { Server } = require("socket.io");
const Ticket = require("../models/Ticket");
const User = require("../models/User");
const { verifyAccessToken } = require("./jwt");

let io;

const canViewTicket = (ticket, user) =>
  user.role === "Admin" ||
  ticket.requester.toString() === user._id.toString() ||
  (user.role === "Agent" && ticket.assignedTo?.toString() === user._id.toString());

const initializeTicketSockets = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.CORS_ORIGIN || "*",
      methods: ["GET", "POST"],
    },
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error("Authentication required"));
      const payload = verifyAccessToken(token);
      if (payload.tokenType === "refresh") return next(new Error("Invalid access token"));
      if (!payload.exp || payload.exp * 1000 <= Date.now()) return next(new Error("Invalid or expired token"));
      const user = await User.findById(payload.sub).select("_id role");
      if (!user) return next(new Error("Authentication required"));
      socket.data.user = user;
      socket.data.exp = payload.exp;
      return next();
    } catch {
      return next(new Error("Invalid or expired token"));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.data.user;
    const expiryDelay = socket.data.exp * 1000 - Date.now();
    const expiryTimer = setTimeout(() => socket.disconnect(true), Math.max(0, expiryDelay));
    socket.join(`user:${user._id}`);
    socket.join(`role:${user.role}`);

    socket.on("ticket:join", async (ticketId, acknowledge = () => {}) => {
      try {
        const ticket = await Ticket.findById(ticketId).select("requester assignedTo");
        if (!ticket || !canViewTicket(ticket, user)) {
          acknowledge({ ok: false, message: "Ticket not found" });
          return;
        }
        socket.join(`ticket:${ticketId}`);
        acknowledge({ ok: true });
      } catch (error) {
        console.error("Socket ticket join failed:", error);
        acknowledge({ ok: false, message: "Could not join ticket updates" });
      }
    });

    socket.on("ticket:leave", (ticketId) => {
      socket.leave(`ticket:${ticketId}`);
    });
    socket.on("disconnect", () => clearTimeout(expiryTimer));
  });

  return io;
};

const emitTicketUpdated = (ticketId, event = "conversation") => {
  if (io) io.to(`ticket:${ticketId}`).emit("ticket:updated", { ticketId, event });
};

const emitStaffTicketUpdated = (ticketId, assignedToId, event = "internal-note") => {
  if (!io) return;
  const payload = { ticketId, event };
  io.to("role:Admin").emit("ticket:updated", payload);
  if (assignedToId) io.to(`user:${assignedToId}`).emit("ticket:updated", payload);
};

const emitTicketListChanged = ({ requesterId, assignedToId } = {}) => {
  if (!io) return;
  if (requesterId) io.to(`user:${requesterId}`).emit("tickets:changed");
  if (assignedToId) io.to(`user:${assignedToId}`).emit("tickets:changed");
  io.to("role:Admin").emit("tickets:changed");
};

const refreshTicketRoomAccess = async (ticketId, { requesterId, assignedToId }) => {
  if (!io) return;
  const sockets = await io.in(`ticket:${ticketId}`).fetchSockets();
  for (const socket of sockets) {
    const user = socket.data.user;
    const remainsAuthorized = user.role === "Admin" ||
      user._id.toString() === requesterId.toString() ||
      (assignedToId && user._id.toString() === assignedToId.toString());
    if (!remainsAuthorized) socket.leave(`ticket:${ticketId}`);
  }
};

const disconnectUserSockets = (userId) => {
  if (io) io.in(`user:${userId}`).disconnectSockets(true);
};

module.exports = {
  initializeTicketSockets,
  emitTicketUpdated,
  emitStaffTicketUpdated,
  emitTicketListChanged,
  refreshTicketRoomAccess,
  disconnectUserSockets,
};
