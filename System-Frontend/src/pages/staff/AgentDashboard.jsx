import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth/useAuth";
import { api, getApiError } from "../../services/api";

const statuses = ["Open", "Reopened", "In Progress", "Pending", "Resolved", "Closed"];

const statusColors = {
  Open: "text-blue-700",
  Reopened: "text-yellow-700",
  "In Progress": "text-green-700",
  Pending: "text-orange-600",
  Resolved: "text-emerald-700",
  Closed: "text-red-700",
};

export default function AgentDashboard() {
  const { user } = useAuth();
  const [tickets, setTickets] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api.get("/api/agent/tickets")
      .then(({ data }) => {
        if (active) setTickets(data.tickets || []);
      })
      .catch((requestError) => {
        if (active) setError(getApiError(requestError, "Could not load your ticket summary"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const countOf = (status) => tickets.filter((ticket) => ticket.status === status).length;
  const activeCount = tickets.filter((ticket) => !["Resolved", "Closed"].includes(ticket.status)).length;
  const recentTickets = [...tickets]
    .sort((left, right) => new Date(right.updatedAt) - new Date(left.updatedAt))
    .slice(0, 5);

  return (
    <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      <header className="rounded-2xl bg-gradient-to-r from-indigo-800 to-violet-600 p-5 text-white shadow-sm sm:p-8">
        <p className="text-sm font-medium text-white/80">Agent workspace</p>
        <h1 className="mt-1 break-words text-2xl font-bold sm:text-3xl">Welcome, {user?.fullName || "Agent"}</h1>
        <p className="mt-2 text-white/90">
          Review your assigned workload and keep customer requests moving toward resolution.
        </p>
      </header>

      {error && (
        <div role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <section aria-label="Ticket status summary" className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-6">
        {statuses.map((status) => (
          <div key={status} className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200 sm:p-4">
            <p className="text-xs text-slate-500 sm:text-sm">{status}</p>
            <p className={`mt-2 text-2xl font-bold sm:text-3xl ${statusColors[status]}`}>
              {loading ? "—" : countOf(status)}
            </p>
          </div>
        ))}
      </section>

      <section className="mt-6 rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="font-semibold text-slate-900">Your workload</h2>
            <p className="mt-1 text-sm text-slate-500">
              {loading ? "Loading assigned tickets…" : `${activeCount} active ${activeCount === 1 ? "ticket" : "tickets"} to work on`}
            </p>
          </div>
          <Link
            to="/agent-home/tickets"
            className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-800"
          >
            View my tickets
          </Link>
        </div>

        {loading ? (
          <p className="p-5 text-sm text-slate-500">Loading recent tickets…</p>
        ) : recentTickets.length ? (
          <ul className="divide-y divide-slate-100">
            {recentTickets.map((ticket) => (
              <li key={ticket._id}>
                <Link
                  to={`/agent-home/tickets?ticketId=${encodeURIComponent(ticket._id)}`}
                  className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 transition hover:bg-indigo-50"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-slate-900">{ticket.subject}</span>
                    <span className="mt-1 block text-xs text-slate-500">
                      {ticket.ticketNumber} · Updated {new Date(ticket.updatedAt).toLocaleString()}
                    </span>
                  </span>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                    {ticket.status}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-5 text-sm text-slate-500">You don’t have any assigned tickets yet.</p>
        )}
      </section>
    </main>
  );
}
