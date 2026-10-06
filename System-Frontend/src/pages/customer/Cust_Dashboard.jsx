import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "../../auth/useAuth";
import { api } from "../../services/api";

const statusGuide = [
  {
    name: "Open",
    dot: "bg-blue-400",
    text: "Waiting for the support team",
  },
  {
    name: "In Progress",
    dot: "bg-amber-400",
    text: "An agent is working on it",
  },
  {
    name: "Pending",
    dot: "bg-orange-400",
    text: "Waiting for your reply",
  },
  {
    name: "Resolved",
    dot: "bg-emerald-400",
    text: "A fix has been provided",
  },
  {
    name: "Closed",
    dot: "bg-slate-400",
    text: "The ticket is complete",
  },
  {
    name: "Reopened",
    dot: "bg-rose-400",
    text: "Reopened after being resolved",
  },
];

function StatCard({ label, value, icon, tone }) {
  return (
    <div className="min-w-0 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5">
      <div className="flex items-center justify-between">
        <span className="min-w-0 break-words text-xs text-slate-500 sm:text-sm">
          {label}
        </span>

        <span
          className={`ml-2 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-lg sm:h-9 sm:w-9 ${tone}`}
        >
          {icon}
        </span>
      </div>

      <h2 className="mt-3 text-3xl font-bold text-slate-900">
        {value}
      </h2>
    </div>
  );
}

function CustomerDashboard() {
  const { user } = useAuth();
  const [tickets, setTickets] = useState([]);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let active = true;
    api.get("/api/myTickets")
      .then(({ data }) => {
        if (active) setTickets(data.tickets || []);
      })
      .catch(() => {
        if (active) setLoadError("Could not load your ticket overview.");
      });
    return () => {
      active = false;
    };
  }, []);

  const countStatus = (status) =>
    tickets.filter((ticket) => ticket.status === status).length;

  const firstName = (user?.fullName || user?.name || "there")
    .trim()
    .split(" ")[0];

  return (
    <>
      {/* WELCOME BANNER */}
      <div className="flex min-w-0 flex-col items-start justify-between gap-4 rounded-2xl bg-[#dcecff] p-4 text-[#304b6b] shadow-sm sm:flex-row sm:items-center sm:p-8">
        <div className="min-w-0">
          <p className="text-sm text-[#6b86a5]">
            Customer Dashboard
          </p>

          <h1 className="mt-1 break-words text-2xl font-bold sm:text-3xl">
            Welcome back, {firstName}!
          </h1>

          <p className="mt-1 text-[#647d9b]">
            Manage your support tickets and requests.
          </p>
        </div>

        <Link
          to="/create-ticket"
          className="w-full rounded-lg bg-emerald-500 px-5 py-2.5 text-center font-semibold text-white shadow-sm transition hover:bg-emerald-600 sm:w-auto"
        >
          + New Ticket
        </Link>
      </div>

      {/* STATS */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:mt-6 sm:grid-cols-3 sm:gap-4 xl:grid-cols-6">
        {statusGuide.map(({ name, dot }) => (
          <StatCard
            key={name}
            label={name}
            value={countStatus(name)}
            icon={<span className={`inline-block h-3 w-3 rounded-full ${dot}`} />}
            tone="bg-slate-50"
          />
        ))}
      </div>

      {/* LOWER SECTION */}
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {/* RECENT TICKETS */}
        <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="text-lg font-semibold text-slate-900">
              Recent Tickets
            </h2>

            <Link
              to="/my-tickets"
              className="text-sm font-semibold text-[#5f7fa6] hover:text-[#405f84]"
            >
              View All
            </Link>
          </div>

          {loadError ? (
            <p role="alert" className="p-6 text-sm text-red-700">{loadError}</p>
          ) : tickets.length ? (
            <ul className="divide-y divide-slate-100">
              {tickets.slice(0, 5).map((ticket) => (
                <li key={ticket._id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-4 sm:px-5">
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-semibold text-slate-900">{ticket.subject}</p>
                      <p className="mt-1 break-words text-sm text-slate-500">{ticket.ticketNumber} · {ticket.category?.name}</p>
                  </div>
                    <span className="shrink-0 rounded-full bg-yellow-100 px-3 py-1 text-xs font-medium text-yellow-800">{ticket.status}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-5 py-14 text-center">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-blue-50 text-2xl">🎫</div>
              <h3 className="mt-4 text-lg font-semibold text-slate-900">No tickets yet</h3>
              <p className="mt-1 text-sm text-slate-500">Create a ticket to get help from the support team.</p>
              <Link to="/create-ticket" className="mt-5 inline-block rounded-lg bg-[#6b8fb8] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#5b7fa9]">Create Ticket</Link>
            </div>
          )}
        </section>

        {/* RIGHT COLUMN */}
        <div className="space-y-6">
          {/* QUICK ACTIONS */}
          <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <h2 className="text-lg font-semibold text-slate-900">
              Quick Actions
            </h2>

            <div className="mt-4 space-y-3">
              <Link
                to="/create-ticket"
                className="block rounded-lg bg-[#6b8fb8] px-4 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-[#5b7fa9]"
              >
                + Create a ticket
              </Link>

              <Link
                to="/my-tickets"
                className="block rounded-lg border border-slate-300 px-4 py-2.5 text-center text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                View my tickets
              </Link>

              <Link
                to="/profile"
                className="block rounded-lg border border-slate-300 px-4 py-2.5 text-center text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Edit profile
              </Link>
            </div>
          </section>

          {/* STATUS GUIDE */}
          <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <h2 className="text-lg font-semibold text-slate-900">
              Status Guide
            </h2>

            <ul className="mt-4 space-y-3">
              {statusGuide.map((status) => (
                <li
                  key={status.name}
                  className="flex items-start gap-3 text-sm"
                >
                  <span
                    className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${status.dot}`}
                  />

                  <span>
                    <strong className="text-slate-800">
                      {status.name}
                    </strong>

                    <span className="block text-slate-500">
                      {status.text}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}

export default CustomerDashboard;