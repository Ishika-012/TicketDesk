import { useEffect, useRef } from "react";
import { io } from "socket.io-client";
import { API_URL, api } from "../services/api";

export default function useTicketSocket(ticketId, onTicketUpdated, onTicketsChanged) {
  const ticketUpdatedRef = useRef(onTicketUpdated);
  const ticketsChangedRef = useRef(onTicketsChanged);

  useEffect(() => {
    ticketUpdatedRef.current = onTicketUpdated;
    ticketsChangedRef.current = onTicketsChanged;
  }, [onTicketUpdated, onTicketsChanged]);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) return undefined;

    const socket = io(API_URL, { auth: { token } });
    let reconnectTimer;
    let refreshingAuth = false;
    socket.on("connect", () => {
      clearTimeout(reconnectTimer);
      if (ticketId) socket.emit("ticket:join", ticketId);
    });
    socket.on("disconnect", (reason) => {
      if (reason !== "io server disconnect") return;
      reconnectTimer = setTimeout(() => {
        const refreshedToken = localStorage.getItem("token");
        if (!refreshedToken) return;
        socket.auth = { token: refreshedToken };
        socket.connect();
      }, 250);
    });
    socket.on("connect_error", async (error) => {
      if (refreshingAuth || !/expired|invalid access token/i.test(error.message)) return;
      refreshingAuth = true;
      try {
        await api.get("/api/profile");
        const refreshedToken = localStorage.getItem("token");
        if (refreshedToken) {
          socket.auth = { token: refreshedToken };
          socket.connect();
        }
      } catch {
        // The HTTP auth interceptor handles an expired session and clears it.
      } finally {
        refreshingAuth = false;
      }
    });
    socket.on("ticket:updated", (event) => {
      if (event.ticketId === ticketId) ticketUpdatedRef.current?.();
    });
    socket.on("tickets:changed", () => ticketsChangedRef.current?.());

    return () => {
      clearTimeout(reconnectTimer);
      if (ticketId) socket.emit("ticket:leave", ticketId);
      socket.disconnect();
    };
  }, [ticketId]);
}
