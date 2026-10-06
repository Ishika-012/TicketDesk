import { useEffect, useState } from "react";
import { api, getApiError } from "../../services/api";

const statusClasses = {
  Open: "bg-blue-100 text-blue-800",
  Reopened: "bg-yellow-100 text-yellow-800",
  "In Progress": "bg-green-100 text-green-800",
  Pending: "bg-orange-100 text-orange-800",
  Resolved: "bg-emerald-100 text-emerald-800",
  Closed: "bg-red-100 text-red-800",
};

export default function AdminAgents() {
  const [agents, setAgents] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [form, setForm] = useState({ fullName: "", email: "", phone: "", password: "" });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadAgents = async () => {
    const { data } = await api.get("/api/admin/agents");
    setAgents(data.agents || []);
  };

  useEffect(() => {
    let active = true;
    api.get("/api/admin/agents")
      .then(({ data }) => {
        if (active) setAgents(data.agents || []);
      })
      .catch((e) => {
        if (active) setError(getApiError(e, "Could not load agents"));
      });
    api.get("/api/tickets")
      .then(({ data }) => {
        if (active) setTickets(data.tickets || []);
      })
      .catch((e) => {
        if (active) setError(getApiError(e, "Could not load tickets"));
      });
    return () => {
      active = false;
    };
  }, []);

  const ticketsOf = (agentId) => tickets.filter((ticket) =>
    ticket.assignedTo?._id === agentId && !["Resolved", "Closed"].includes(ticket.status)
  );

  const createAgent = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    try {
      await api.post("/api/admin/agents", form);
      setForm({ fullName: "", email: "", phone: "", password: "" });
      setNotice("Agent account created.");
      await loadAgents();
    } catch (e) {
      setError(getApiError(e, "Could not create agent"));
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Agents</h1>

      {error && <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {notice && <div className="mt-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{notice}</div>}

      {/* CREATE AGENT */}
      <form onSubmit={createAgent} className="mt-5 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:mt-6 sm:p-5">
        <h2 className="text-lg font-semibold text-slate-900">Create agent account</h2>
        <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2">
          {[
            ["fullName", "Full name", "text"],
            ["email", "Email", "email"],
            ["phone", "Phone", "tel"],
            ["password", "Temporary password", "password"],
          ].map(([name, label, type]) => (
            <label key={name} className="text-sm font-medium text-slate-700">
              {label}
              <input required type={type} value={form[name]}
                onChange={(e) => setForm({ ...form, [name]: e.target.value })}
                className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 font-normal" />
            </label>
          ))}
        </div>
        <button className="mt-4 rounded-lg bg-green-700 px-4 py-2 font-semibold text-white hover:bg-green-800">
          Create agent
        </button>
      </form>

      {/* AGENT LIST */}
      <div className="mt-6 space-y-4">
        {agents.map((agent) => {
          const assigned = ticketsOf(agent._id);
          return (
            <div key={agent._id} className="min-w-0 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-words font-semibold text-slate-900">{agent.fullName}</p>
                  <p className="break-all text-sm text-slate-500">{agent.email}</p>
                </div>
                <span className="rounded-full bg-green-100 px-3 py-1 text-sm font-medium text-green-800">
                  {assigned.length} open {assigned.length === 1 ? "ticket" : "tickets"}
                </span>
              </div>

              {assigned.length > 0 && (
                <ul className="mt-3 divide-y divide-slate-100">
                  {assigned.map((t) => (
                    <li key={t._id} className="flex flex-col items-start gap-2 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                      <span className="min-w-0 break-words text-slate-700">{t.ticketNumber} · {t.subject}</span>
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${statusClasses[t.status] || "bg-slate-100 text-slate-700"}`}>
                        {t.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {assigned.length === 0 && (
                <p className="mt-3 text-sm text-slate-500">No open tickets currently assigned.</p>
              )}
            </div>
          );
        })}
        {agents.length === 0 && <p className="text-sm text-slate-500">No agents yet.</p>}
      </div>
    </div>
  );
}