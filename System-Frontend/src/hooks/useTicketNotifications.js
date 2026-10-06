import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../auth/useAuth";
import { api, getApiError } from "../services/api";
import useTicketSocket from "./useTicketSocket";
import {
  getUnreadTickets,
  initializeTicketReadState,
} from "../utils/ticketNotifications";

export default function useTicketNotifications() {
  const { user } = useAuth();
  const [tickets, setTickets] = useState([]);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (!user) return;
    try {
      const endpoint = user.role === "Customer"
        ? "/api/myTickets"
        : user.role === "Agent"
          ? "/api/agent/tickets"
          : "/api/tickets";
      const { data } = await api.get(endpoint);
      const nextTickets = data.tickets || [];
      initializeTicketReadState(nextTickets, user);
      setTickets(nextTickets);
      setError("");
    } catch (requestError) {
      setError(getApiError(requestError, "Could not load ticket notifications."));
    }
  }, [user]);

  useEffect(() => {
    queueMicrotask(() => {
      void refresh();
    });
  }, [refresh]);

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const interval = window.setInterval(refreshWhenVisible, 30_000);
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [refresh]);

  useEffect(() => {
    const refreshReadState = () => setTickets((current) => [...current]);
    window.addEventListener("ticket-notifications:read", refreshReadState);
    window.addEventListener("storage", refreshReadState);
    return () => {
      window.removeEventListener("ticket-notifications:read", refreshReadState);
      window.removeEventListener("storage", refreshReadState);
    };
  }, []);

  useTicketSocket("", undefined, refresh);

  return { unreadTickets: getUnreadTickets(tickets, user), error };
}
