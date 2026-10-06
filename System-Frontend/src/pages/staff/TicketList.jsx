import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../auth/useAuth";
import { api, getApiError } from "../../services/api";
import { getUnreadTickets } from "../../utils/ticketNotifications";

const statusClasses = {
  Open: "bg-blue-100 text-blue-800",
  Reopened: "bg-yellow-100 text-yellow-800",
  "In Progress": "bg-green-100 text-green-800",
  Pending: "bg-orange-100 text-orange-800",
  Resolved: "bg-emerald-100 text-emerald-800",
  Closed: "bg-red-100 text-red-800",
};

const priorityClasses = {
  Urgent: "font-semibold text-red-700",
  High: "font-medium text-orange-700",
  Medium: "text-slate-700",
  Low: "text-slate-500",
};

const allStatuses = [
  "Open",
  "In Progress",
  "Pending",
  "Resolved",
  "Closed",
  "Reopened",
];

const fieldClass =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-600/20";

function AssignSelect({ ticket, staff, disabled, onAssign }) {
  const locked = ["Resolved", "Closed"].includes(ticket.status);

  return (
    <select
      value={ticket.assignedTo?._id || ""}
      disabled={disabled || locked}
      onChange={(event) => onAssign(ticket._id, event.target.value)}
      aria-label={`Assign ${ticket.ticketNumber}`}
      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-800 focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-600/20 disabled:bg-slate-50 disabled:text-slate-400"
    >
      <option value="">Unassigned</option>

      {staff.map((person) => (
        <option key={person.userId} value={person.userId}>
          {person.fullName} ({person.assignedTicketCount})
        </option>
      ))}
    </select>
  );
}

export default function TicketList({ role = "Admin" }) {
  const isAdmin = role === "Admin";
  const isAgent = role === "Agent";
  const isCustomer = role === "Customer";

  const basePath = isAdmin
    ? "/admin-home/tickets"
    : isAgent
      ? "/agent-home/tickets"
      : "/customer-home/tickets";

  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [tickets, setTickets] = useState([]);
  const [staff, setStaff] = useState([]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [sortOrder, setSortOrder] = useState("newest");
  const [page, setPage] = useState(1);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");

  /*
   * Old links such as:
   * /admin-home/tickets?ticketId=...
   * /agent-home/tickets?ticketId=...
   * /customer-home/tickets?ticketId=...
   *
   * now open the actual ticket detail page.
   */
  useEffect(() => {
    const id = searchParams.get("ticketId");

    if (id) {
      navigate(`${basePath}/${id}`, { replace: true });
    }
  }, [searchParams, navigate, basePath]);

  /*
   * Notification clicks open the corresponding ticket.
   */
  useEffect(() => {
    const openTicket = (event) => {
      if (typeof event.detail === "string") {
        navigate(`${basePath}/${event.detail}`);
      }
    };

    window.addEventListener("ticket-notification:open", openTicket);

    return () => {
      window.removeEventListener(
        "ticket-notification:open",
        openTicket,
      );
    };
  }, [navigate, basePath]);

  /*
   * Load tickets according to the user's role.
   */
  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        setLoading(true);
        setError("");

        const endpoint = isAdmin
          ? "/api/tickets"
          : isAgent
            ? "/api/agent/tickets"
            : "/api/myTickets";

        const { data } = await api.get(endpoint);

        if (!active) return;

        const nextTickets = data.tickets || [];

        setTickets(nextTickets);

        /*
         * Admin only needs the available-agent list.
         */
        if (isAdmin && nextTickets[0]) {
          try {
            const { data: staffData } = await api.get(
              `/api/tickets/${nextTickets[0]._id}/assign`,
            );

            if (active) {
              setStaff(staffData.staff || []);
            }
          } catch (requestError) {
            if (active) {
              setError(
                getApiError(
                  requestError,
                  "Could not load available agents",
                ),
              );
            }
          }
        }
      } catch (requestError) {
        if (active) {
          setError(
            getApiError(
              requestError,
              "Could not load tickets",
            ),
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    load();

    return () => {
      active = false;
    };
  }, [isAdmin, isAgent]);

  const unreadIds = new Set(
    getUnreadTickets(tickets, user).map(
      (ticket) => ticket._id,
    ),
  );

  /*
   * Admin assignment.
   * Agents and customers never reach this function because
   * the assignment controls are not rendered for them.
   */
  const assignTicket = async (ticketId, assigneeId) => {
    setError("");
    setNotice("");
    setSavingId(ticketId);

    try {
      const { data } = await api.patch(
        `/api/tickets/${ticketId}/assign`,
        {
          assigneeId: assigneeId || null,
        },
      );

      setTickets((current) =>
        current.map((ticket) =>
          ticket._id === ticketId
            ? data.ticket
            : ticket,
        ),
      );

      setNotice(
        assigneeId
          ? "Ticket assignment updated."
          : "Ticket unassigned.",
      );

      try {
        const { data: staffData } = await api.get(
          `/api/tickets/${ticketId}/assign`,
        );

        setStaff(staffData.staff || []);
      } catch (requestError) {
        setError(
          getApiError(
            requestError,
            "Assignment updated, but ticket counts could not be refreshed",
          ),
        );
      }
    } catch (requestError) {
      setError(
        getApiError(
          requestError,
          "Could not assign ticket",
        ),
      );
    } finally {
      setSavingId("");
    }
  };

  const pageSize = 10;

  const filteredTickets = tickets
    .filter((ticket) => {
      const query = search.trim().toLowerCase();

      const matchesSearch =
        !query ||
        [
          ticket.subject,
          ticket.ticketNumber,
          ticket.category?.name,
          ticket.requester?.fullName,
          ticket.requesterEmail,
        ].some((value) =>
          value?.toLowerCase().includes(query),
        );

      return (
        matchesSearch &&
        (statusFilter === "All" ||
          ticket.status === statusFilter) &&
        (priorityFilter === "All" ||
          ticket.priority === priorityFilter)
      );
    })
    .sort((left, right) => {
      const difference =
        new Date(left.updatedAt) -
        new Date(right.updatedAt);

      return sortOrder === "oldest"
        ? difference
        : -difference;
    });

  const pageCount = Math.max(
    1,
    Math.ceil(filteredTickets.length / pageSize),
  );

  const currentPage = Math.min(page, pageCount);

  const visibleTickets = filteredTickets.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  const workspaceLabel = isAdmin
    ? "Admin workspace"
    : isAgent
      ? "Agent workspace"
      : "Customer workspace";

  const pageTitle = isAdmin
    ? "Tickets"
    : isAgent
      ? "My Tickets"
      : "My Tickets";

  const pageDescription = isAdmin
    ? "Click a ticket to open it. You can assign an agent straight from this list."
    : isAgent
      ? "Click a ticket to open it, reply and update progress."
      : "View your support requests, updates and conversations.";

  const listTitle = isAdmin
    ? "All tickets"
    : isAgent
      ? "Assigned tickets"
      : "My tickets";

  const emptyMessage = isAdmin
    ? "No tickets have been created yet."
    : isAgent
      ? "No tickets are assigned to you."
      : "You haven't created any tickets yet.";

  return (
    <div className="mx-auto w-full max-w-7xl font-sans antialiased">
      <header className="mb-5">
        <p
          className={`text-xs font-medium uppercase tracking-widest ${
            isCustomer
              ? "text-blue-700"
              : "text-green-700"
          }`}
        >
          {workspaceLabel}
        </p>

        <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          {pageTitle}
        </h1>

        <p className="mt-1 text-sm text-slate-600">
          {pageDescription}
        </p>
      </header>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="mb-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800"
        >
          {notice}
        </div>
      )}

      {/* FILTERS */}
      <section className="grid grid-cols-2 gap-3 rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200 sm:p-4 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
        <label className="col-span-2 block text-xs font-medium text-slate-600 lg:col-span-1">
          Search tickets

          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder={
              isCustomer
                ? "Subject, number, category"
                : "Subject, number, requester, category"
            }
            className={fieldClass}
          />
        </label>

        <label className="block text-xs font-medium text-slate-600">
          Status

          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}
            className={fieldClass}
          >
            <option>All</option>

            {allStatuses.map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>
        </label>

        <label className="block text-xs font-medium text-slate-600">
          Priority

          <select
            value={priorityFilter}
            onChange={(event) => {
              setPriorityFilter(event.target.value);
              setPage(1);
            }}
            className={fieldClass}
          >
            <option>All</option>

            {["Low", "Medium", "High", "Urgent"].map(
              (priority) => (
                <option key={priority}>
                  {priority}
                </option>
              ),
            )}
          </select>
        </label>

        <label className="col-span-2 block text-xs font-medium text-slate-600 lg:col-span-1">
          Sort by last update

          <select
            value={sortOrder}
            onChange={(event) => {
              setSortOrder(event.target.value);
              setPage(1);
            }}
            className={fieldClass}
          >
            <option value="newest">
              Newest first
            </option>

            <option value="oldest">
              Oldest first
            </option>
          </select>
        </label>
      </section>

      {/* LIST */}
      <section className="mt-4 overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 sm:px-5">
          <h2 className="text-base font-semibold text-slate-900">
            {listTitle}
          </h2>

          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium tabular-nums text-slate-600">
            {filteredTickets.length}
          </span>
        </div>

        {loading ? (
          <p className="p-5 text-sm text-slate-500">
            Loading tickets…
          </p>
        ) : tickets.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">
            {emptyMessage}
          </p>
        ) : visibleTickets.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">
            No tickets match these filters.
          </p>
        ) : (
          <>
            {/* TABLE */}
            <div className="hidden overflow-x-auto md:block">
              <table
                className={`w-full text-left text-sm ${
                  isAdmin
                    ? "min-w-[56rem]"
                    : isCustomer
                      ? "min-w-[44rem]"
                      : "min-w-[44rem]"
                }`}
              >
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">
                      Ticket
                    </th>

                    {!isCustomer && (
                      <th className="px-4 py-3">
                        {isAdmin
                          ? "Requester"
                          : "Customer"}
                      </th>
                    )}

                    <th className="px-4 py-3">
                      Category
                    </th>

                    <th className="px-4 py-3">
                      Priority
                    </th>

                    <th className="px-4 py-3">
                      Status
                    </th>

                    {isAdmin && (
                      <th className="w-52 px-4 py-3">
                        Assigned to
                      </th>
                    )}

                    <th className="px-4 py-3">
                      Updated
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {visibleTickets.map((ticket) => (
                    <tr
                      key={ticket._id}
                      onClick={() =>
                        navigate(
                          `${basePath}/${ticket._id}`,
                        )
                      }
                      className="cursor-pointer transition hover:bg-slate-50"
                    >
                      <td className="max-w-xs px-4 py-3">
                        <Link
                          to={`${basePath}/${ticket._id}`}
                          onClick={(event) =>
                            event.stopPropagation()
                          }
                          className={`block break-words font-semibold text-slate-900 ${
                            isCustomer
                              ? "hover:text-blue-700"
                              : "hover:text-green-700"
                          }`}
                        >
                          {ticket.subject}
                        </Link>

                        <span className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                          {ticket.ticketNumber}

                          {unreadIds.has(
                            ticket._id,
                          ) && (
                            <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
                              Unread
                            </span>
                          )}
                        </span>
                      </td>

                      {!isCustomer && (
                        <td className="px-4 py-3 text-slate-700">
                          {ticket.requester?.fullName ||
                            ticket.requesterEmail}
                        </td>
                      )}

                      <td className="px-4 py-3 text-slate-700">
                        {ticket.category?.name || "-"}
                      </td>

                      <td
                        className={`px-4 py-3 ${
                          priorityClasses[
                            ticket.priority
                          ] || "text-slate-700"
                        }`}
                      >
                        {ticket.priority}
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            statusClasses[
                              ticket.status
                            ] ||
                            "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {ticket.status}
                        </span>
                      </td>

                      {isAdmin && (
                        <td
                          className="px-4 py-3"
                          onClick={(event) =>
                            event.stopPropagation()
                          }
                        >
                          <AssignSelect
                            ticket={ticket}
                            staff={staff}
                            disabled={
                              savingId === ticket._id
                            }
                            onAssign={assignTicket}
                          />
                        </td>
                      )}

                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                        {new Date(
                          ticket.updatedAt,
                        ).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* MOBILE CARDS */}
            <ul className="divide-y divide-slate-100 md:hidden">
              {visibleTickets.map((ticket) => (
                <li
                  key={ticket._id}
                  className="p-4"
                >
                  <Link
                    to={`${basePath}/${ticket._id}`}
                    className="block"
                  >
                    <span className="flex items-start justify-between gap-2">
                      <strong className="min-w-0 break-words text-sm font-semibold text-slate-900">
                        {ticket.subject}
                      </strong>

                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          statusClasses[
                            ticket.status
                          ] ||
                          "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {ticket.status}
                      </span>
                    </span>

                    <span className="mt-1 block break-words text-xs text-slate-500">
                      <span className="font-medium text-slate-600">
                        {ticket.ticketNumber}
                      </span>

                      {" · "}

                      <span
                        className={
                          priorityClasses[
                            ticket.priority
                          ]
                        }
                      >
                        {ticket.priority}
                      </span>

                      {" · "}

                      {ticket.category?.name || "No category"}
                    </span>

                    {!isCustomer && (
                      <span className="mt-0.5 block break-words text-xs text-slate-500">
                        {ticket.requester?.fullName ||
                          ticket.requesterEmail}
                      </span>
                    )}

                    {isCustomer &&
                      ticket.assignedTo && (
                        <span className="mt-0.5 block break-words text-xs text-slate-500">
                          Assigned to{" "}
                          <span className="font-medium text-slate-700">
                            {ticket.assignedTo.fullName ||
                              "Support agent"}
                          </span>
                        </span>
                      )}

                    {unreadIds.has(ticket._id) && (
                      <span className="mt-2 inline-block rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
                        Unread update
                      </span>
                    )}
                  </Link>

                  {isAdmin && (
                    <div className="mt-3">
                      <span className="mb-1 block text-xs font-medium text-slate-500">
                        Assigned to
                      </span>

                      <AssignSelect
                        ticket={ticket}
                        staff={staff}
                        disabled={
                          savingId === ticket._id
                        }
                        onAssign={assignTicket}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>

            {/* PAGINATION */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 p-3 text-xs text-slate-600 sm:text-sm">
              <span>
                {filteredTickets.length} ticket
                {filteredTickets.length === 1
                  ? ""
                  : "s"}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() =>
                    setPage(currentPage - 1)
                  }
                  className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
                >
                  Previous
                </button>

                <span className="tabular-nums">
                  {currentPage} / {pageCount}
                </span>

                <button
                  type="button"
                  disabled={
                    currentPage >= pageCount
                  }
                  onClick={() =>
                    setPage(currentPage + 1)
                  }
                  className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}   