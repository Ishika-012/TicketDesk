import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";
import "./Navbar.css";
import { useAuth } from "../auth/useAuth";
import useTicketNotifications from "../hooks/useTicketNotifications";
import { markTicketRead } from "../utils/ticketNotifications";

// the same text always gives the same color
function getColor(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = text.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue}, 60%, 42%)`;
}

function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const [logoutError, setLogoutError] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const { unreadTickets, error: notificationError } = useTicketNotifications();

  const displayName = user?.fullName || user?.name || user?.email || "User";
  const initial = displayName.trim().charAt(0).toUpperCase();
  const color = getColor(user?.email || displayName);

  const handleLogout = async () => {
    setLogoutError("");
    try {
      await logout();
      navigate("/login");
    } catch {
      setLogoutError("Could not log out. Please try again when the server is available.");
    }
  };
  const ticketListPath = user?.role === "Customer"
    ? "/my-tickets"
    : user?.role === "Agent"
      ? "/agent-home/tickets"
      : "/admin-home";
  const profilePath = user?.role === "Agent" ? "/agent-home/dashboard" : "/profile";
  const avatarStyle = {
    backgroundColor: color,
    color: "#fff",
    width: "38px",
    height: "38px",
    padding: 0,
    borderRadius: "50%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    fontWeight: 600,
    fontSize: "16px",
    lineHeight: 1,
    textDecoration: "none",
  };

  const openNotification = (ticket) => {
    markTicketRead(user, ticket._id, ticket.updatedAt);
    setNotificationsOpen(false);
    window.dispatchEvent(new CustomEvent("ticket-notification:open", { detail: ticket._id }));
    navigate(`${ticketListPath}?ticketId=${encodeURIComponent(ticket._id)}`);
  };

  return (
    <nav className="navbar sticky top-0 z-50">
  <Link to="/" className="navbar-logo">
    Ticket<span>Desk</span>
  </Link>

  <div className="navbar-links">
    {logoutError && (
      <span role="alert" className="text-sm text-red-600">
        {logoutError}
      </span>
    )}

    {isAuthenticated ? (
      <>
        <div className="relative">
          <button
            type="button"
            aria-label={`Notifications${
              unreadTickets.length
                ? `, ${unreadTickets.length} unread`
                : ""
            }`}
            aria-expanded={notificationsOpen}
            onClick={() => setNotificationsOpen((open) => !open)}
            className="relative rounded-lg px-2 py-1 text-inherit hover:bg-slate-100"
          >
            <svg
              aria-hidden="true"
              className="hidden h-4 w-4 navbar-notifications-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 0 0-4.5-5.8V4a1.5 1.5 0 0 0-3 0v1.2A6 6 0 0 0 6 11v3.2a2 2 0 0 1-.6 1.4L4 17h5m6 0a3 3 0 0 1-6 0"
              />
            </svg>

            <span className="navbar-notifications-label">
              Notifications
            </span>

            {unreadTickets.length > 0 && (
              <span className="ml-1 inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-xs font-semibold text-white">
                {unreadTickets.length > 99
                  ? "99+"
                  : unreadTickets.length}
              </span>
            )}
          </button>

          {notificationsOpen && (
            <div className="absolute right-0 z-20 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-xl">
              <div className="border-b border-slate-100 px-4 py-3">
                <p className="font-semibold text-slate-900">
                  Ticket updates
                </p>

                {notificationError && (
                  <p
                    role="alert"
                    className="mt-1 text-xs text-red-700"
                  >
                    {notificationError}
                  </p>
                )}
              </div>

              {unreadTickets.length ? (
                <ul className="max-h-80 overflow-y-auto">
                  {unreadTickets.slice(0, 10).map((ticket) => (
                    <li key={ticket._id}>
                      <button
                        type="button"
                        onClick={() => openNotification(ticket)}
                        className="w-full border-b border-slate-100 px-4 py-3 text-left hover:bg-blue-50"
                      >
                        <span className="block truncate text-sm font-semibold text-slate-900">
                          {ticket.subject}
                        </span>

                        <span className="mt-1 block text-xs text-slate-500">
                          {ticket.ticketNumber} · {ticket.status}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-4 py-5 text-sm text-slate-500">
                  You’re all caught up.
                </p>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="cursor-pointer rounded-lg px-2 py-1 text-inherit transition-colors hover:bg-slate-100 hover:text-red-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
        >
          Logout
        </button>

        {user?.role === "Admin" ? (
          <span
            aria-label={displayName}
            title={
              user?.email
                ? `${displayName} (${user.email})`
                : displayName
            }
            style={avatarStyle}
          >
            {initial}
          </span>
        ) : (
          <Link
            to={profilePath}
            title={
              user?.email
                ? `${displayName} (${user.email})`
                : displayName
            }
            style={avatarStyle}
          >
            {initial}
          </Link>
        )}
      </>
    ) : (
      <>
        <Link to="/login">Login</Link>

        <Link to="/register" className="register-btn">
          Register
        </Link>
      </>
    )}
  </div>
</nav>
  );
}

export default Navbar;