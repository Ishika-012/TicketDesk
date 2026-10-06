const storageKey = (user) =>
  `ticket-notification-seen:${user?._id || user?.id || user?.email || "user"}`;

const readSeen = (user) => {
  try {
    return JSON.parse(localStorage.getItem(storageKey(user)) || "{}");
  } catch {
    return {};
  }
};

export const markTicketRead = (user, ticketId, updatedAt) => {
  if (!user || !ticketId) return;
  const seen = readSeen(user);
  const timestamp = new Date(updatedAt).getTime();
  seen[ticketId] = Number.isFinite(timestamp) ? timestamp : Date.now();
  localStorage.setItem(storageKey(user), JSON.stringify(seen));
  window.dispatchEvent(new Event("ticket-notifications:read"));
};

export const getUnreadTickets = (tickets, user) => {
  const seen = readSeen(user);
  return tickets.filter((ticket) => {
    const updatedAt = new Date(ticket.updatedAt).getTime();
    return Number.isFinite(updatedAt) && updatedAt > (seen[ticket._id] || 0);
  });
};

export const initializeTicketReadState = (tickets, user) => {
  const key = storageKey(user);
  if (localStorage.getItem(key) !== null) return;
  const seen = Object.fromEntries(
    tickets.map((ticket) => [ticket._id, new Date(ticket.updatedAt).getTime() || Date.now()]),
  );
  localStorage.setItem(key, JSON.stringify(seen));
};
