import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../../auth/useAuth";
import { api, getApiError } from "../../services/api";
import useTicketSocket from "../../hooks/useTicketSocket";
import FormattedMessageInput from "../../components/FormattedMessageInput";
import FormattedMessage from "../../components/FormattedMessage";
import { markTicketRead } from "../../utils/ticketNotifications";

const statusClasses = {
  Open: "bg-blue-100 text-blue-800",
  Reopened: "bg-yellow-100 text-yellow-800",
  "In Progress": "bg-green-100 text-green-800",
  Pending: "bg-orange-100 text-orange-800",
  Resolved: "bg-emerald-100 text-emerald-800",
  Closed: "bg-red-100 text-red-800",
};

const allStatuses = [
  "Open",
  "In Progress",
  "Pending",
  "Resolved",
  "Closed",
  "Reopened",
];

const agentStatuses = [
  "In Progress",
  "Pending",
  "Resolved",
  "Closed",
  "Reopened",
];

const fieldClass =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-600/20";

const normalizeAssignmentStaff = (data) => {
  const people = Array.isArray(data.staff) && data.staff.length
    ? data.staff
    : Array.isArray(data.agents)
      ? data.agents
      : [];

  return people
    .map((person) => ({
      ...person,
      userId: person.userId || person._id,
    }))
    .filter((person) => person.userId);
};

const loadAssignmentStaff = async (ticketId) => {
  try {
    const { data } = await api.get(`/api/tickets/${ticketId}/assign`);
    const staff = normalizeAssignmentStaff(data);
    if (staff.length) return staff;
  } catch {
    // Fall back to the admin agent directory if this ticket's staff list is unavailable.
  }

  const { data: agentData } = await api.get("/api/admin/agents");
  return normalizeAssignmentStaff(agentData);
};

const downloadAttachment = async (ticketId, file) => {
  const { data } = await api.get(
    `/api/tickets/${ticketId}/attachments/${encodeURIComponent(
      file.storageName
    )}`,
    { responseType: "blob" }
  );

  const url = URL.createObjectURL(data);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = file.originalName;
  anchor.click();

  URL.revokeObjectURL(url);
};

export default function TicketDetail({ role = "Admin" }) {
  const { ticketId } = useParams();

  const isAdmin = role === "Admin";

  const basePath = isAdmin
    ? "/admin-home/tickets"
    : "/agent-home/tickets";

  const listEndpoint = isAdmin
    ? "/api/tickets"
    : "/api/agent/tickets";

  const ticketEndpoint = isAdmin
    ? `/api/tickets/${ticketId}`
    : `/api/agent/tickets/${ticketId}`;

  const { user } = useAuth();
  const navigate = useNavigate();

  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);

  const [staff, setStaff] = useState([]);

  const [reply, setReply] = useState("");
  const [internalNote, setInternalNote] = useState(false);

  const [conversation, setConversation] = useState([]);
  const [conversationTicketId, setConversationTicketId] = useState("");

  const [conversationPage, setConversationPage] = useState({
    hasMore: false,
    nextBefore: 0,
  });

  const [loadingEarlier, setLoadingEarlier] = useState(false);

  const [attachments, setAttachments] = useState([]);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [conversationOpen, setConversationOpen] = useState(false);
  const ticketStatus = ticket?.status;

  //for mobile screen no scrolling effect 

  useEffect(() => {
  const handleScrollLock = () => {
    if (window.innerWidth < 640 && conversationOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
  };

  handleScrollLock();

  window.addEventListener("resize", handleScrollLock);

  return () => {
    document.body.style.overflow = "";
    window.removeEventListener("resize", handleScrollLock);
  };
}, [conversationOpen]);

  // --------------------------------------------------
  // LOAD TICKET
  // --------------------------------------------------

  const loadTicket = useCallback(async () => {
    const { data } = await api.get(listEndpoint);

    setTicket(
      (data.tickets || []).find((item) => item._id === ticketId) || null
    );
  }, [listEndpoint, ticketId]);

  useEffect(() => {
    let active = true;

    api
      .get(listEndpoint)
      .then(({ data }) => {
        if (active) {
          setTicket(
            (data.tickets || []).find(
              (item) => item._id === ticketId
            ) || null
          );
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(
            getApiError(requestError, "Could not load ticket")
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [listEndpoint, ticketId]);

  // --------------------------------------------------
  // LOAD STAFF FOR ADMIN ASSIGNMENT
  // --------------------------------------------------

  useEffect(() => {
    if (
      !isAdmin ||
      !ticketStatus ||
      ["Resolved", "Closed"].includes(ticketStatus)
    ) {
      return undefined;
    }

    let active = true;

    loadAssignmentStaff(ticketId)
      .then((availableStaff) => {
        if (active) setStaff(availableStaff);
      })
      .catch((requestError) => {
        if (active) {
          setError(
            getApiError(
              requestError,
              "Could not load assignees"
            )
          );
        }
      });

    return () => {
      active = false;
    };
  }, [isAdmin, ticketId, ticketStatus]);

  // --------------------------------------------------
  // MARK TICKET READ
  // --------------------------------------------------

  useEffect(() => {
    if (ticket) {
      markTicketRead(user, ticketId, ticket.updatedAt);
    }
  }, [ticket, ticketId, user]);

  // --------------------------------------------------
  // OPEN TICKET FROM NOTIFICATION
  // --------------------------------------------------

  useEffect(() => {
    const openTicket = (event) => {
      if (typeof event.detail === "string") {
        navigate(`${basePath}/${event.detail}`);
      }
    };

    window.addEventListener(
      "ticket-notification:open",
      openTicket
    );

    return () =>
      window.removeEventListener(
        "ticket-notification:open",
        openTicket
      );
  }, [navigate, basePath]);

  // --------------------------------------------------
  // LOAD CONVERSATION
  // --------------------------------------------------

  const loadConversation = useCallback(
    async (before = null, merge = false) => {
      const params = new URLSearchParams({
        limit: "50",
      });

      if (before !== null) {
        params.set("before", String(before));
      }

      const { data } = await api.get(
        `${ticketEndpoint}/conversation?${params}`
      );

      setConversationTicketId(ticketId);

      setConversation((current) => {
        const entries =
          merge && conversationTicketId === ticketId
            ? [...data.items, ...current]
            : data.items;

        const unique = new Map(
          entries.map((item) => [
            item.kind === "reply"
              ? item._id
              : item.timelineKey,
            item,
          ])
        );

        return [...unique.values()].sort(
          (left, right) =>
            new Date(left.createdAt) -
            new Date(right.createdAt)
        );
      });

      setConversationPage({
        hasMore: data.hasMore,
        nextBefore: data.nextBefore,
      });
    },
    [conversationTicketId, ticketId, ticketEndpoint]
  );

  useEffect(() => {
    let active = true;

    api
      .get(`${ticketEndpoint}/conversation?limit=50`)
      .then(({ data }) => {
        if (!active) return;

        setConversationTicketId(ticketId);
        setConversation(data.items);

        setConversationPage({
          hasMore: data.hasMore,
          nextBefore: data.nextBefore,
        });
      })
      .catch((requestError) => {
        if (active) {
          setError(
            getApiError(
              requestError,
              "Could not load conversation"
            )
          );
        }
      });

    return () => {
      active = false;
    };
  }, [ticketId, ticketEndpoint]);

  // --------------------------------------------------
  // SOCKET UPDATES
  // --------------------------------------------------

  useTicketSocket(
    ticketId,
    () => {
      markTicketRead(user, ticketId);

      return loadConversation();
    },
    () => loadTicket()
  );

  // --------------------------------------------------
  // LOAD EARLIER MESSAGES
  // --------------------------------------------------

  const loadEarlierConversation = async () => {
    if (
      conversationTicketId !== ticketId ||
      !conversationPage.hasMore ||
      loadingEarlier
    ) {
      return;
    }

    setLoadingEarlier(true);

    try {
      await loadConversation(
        conversationPage.nextBefore,
        true
      );
    } catch (requestError) {
      setError(
        getApiError(
          requestError,
          "Could not load earlier messages"
        )
      );
    } finally {
      setLoadingEarlier(false);
    }
  };

  // --------------------------------------------------
  // UPDATE STATUS
  // --------------------------------------------------

  const updateStatus = async (status) => {
    let transitionReason = "";

    if (status === "Reopened") {
      transitionReason =
        window.prompt(
          "Enter a reason for reopening (at least 5 characters):"
        ) || "";

      if (transitionReason.trim().length < 5) {
        return;
      }
    }

    if (
      !window.confirm(
        `Change ticket status from "${ticket.status}" to "${status}"?`
      )
    ) {
      return;
    }

    setError("");
    setNotice("");
    setSaving(true);

    try {
      await api.patch(`${ticketEndpoint}/status`, {
        status,
        reason: transitionReason,
      });

      setNotice(`Ticket status changed to ${status}.`);

      await loadTicket();
      await loadConversation(null, true);
    } catch (requestError) {
      setError(
        getApiError(
          requestError,
          "Could not change ticket status"
        )
      );
    } finally {
      setSaving(false);
    }
  };

  // --------------------------------------------------
  // UPDATE PRIORITY
  // --------------------------------------------------

  const updatePriority = async (priority) => {
    if (!ticket || priority === ticket.priority) {
      return;
    }

    if (
      !window.confirm(
        `Change ticket priority from "${ticket.priority}" to "${priority}"?`
      )
    ) {
      return;
    }

    setError("");
    setNotice("");
    setSaving(true);

    try {
      const { data } = await api.patch(
        `${ticketEndpoint}/priority`,
        { priority }
      );

      setTicket(data.ticket);

      setNotice(
        `Ticket priority changed to ${priority}.`
      );

      await loadConversation(null, true);
    } catch (requestError) {
      setError(
        getApiError(
          requestError,
          "Could not change ticket priority"
        )
      );
    } finally {
      setSaving(false);
    }
  };

  // --------------------------------------------------
  // ASSIGN TICKET
  // --------------------------------------------------

  const assignTicket = async (assigneeId) => {
    setError("");
    setNotice("");
    setSaving(true);

    try {
      const { data } = await api.patch(
        `/api/tickets/${ticketId}/assign`,
        {
          assigneeId: assigneeId || null,
        }
      );

      setNotice(
        assigneeId
          ? "Ticket assignment updated."
          : "Ticket unassigned."
      );

      setTicket(data.ticket);

      try {
        setStaff(await loadAssignmentStaff(ticketId));
      } catch (requestError) {
        setError(
          getApiError(
            requestError,
            "Assignment updated, but ticket counts could not be refreshed"
          )
        );
      }
    } catch (requestError) {
      setError(
        getApiError(
          requestError,
          "Could not assign ticket"
        )
      );
    } finally {
      setSaving(false);
    }
  };

  // --------------------------------------------------
  // SEND REPLY
  // --------------------------------------------------

  const sendReply = async (event) => {
    event.preventDefault();

    if (!reply.trim()) {
      return;
    }

    if (
      attachments.length > 5 ||
      attachments.some(
        (file) => file.size > 5 * 1024 * 1024
      )
    ) {
      setError(
        "Choose at most 5 files, each no larger than 5 MB."
      );

      return;
    }

    setError("");
    setNotice("");
    setSaving(true);

    try {
      let payload = {
        message: reply.trim(),
      };

      payload.isPublic =
        ticket.status === "Closed" || !internalNote;

      if (attachments.length) {
        payload = new FormData();

        payload.set("message", reply.trim());

        payload.set(
          "isPublic",
          String(
            ticket.status === "Closed" || !internalNote
          )
        );

        attachments.forEach((file) => {
          payload.append("attachments", file);
        });
      }

      await api.post(
        `${ticketEndpoint}/replies`,
        payload
      );

      setReply("");
      setInternalNote(false);
      setAttachments([]);

      setNotice("Reply sent.");

      await loadTicket();
      await loadConversation(null, true);
    } catch (requestError) {
      setError(
        getApiError(
          requestError,
          "Could not send reply"
        )
      );
    } finally {
      setSaving(false);
    }
  };

  // --------------------------------------------------
  // LOADING
  // --------------------------------------------------

  if (loading) {
    return (
      <p className="text-sm text-slate-500">
        Loading ticket…
      </p>
    );
  }

  // --------------------------------------------------
  // TICKET NOT FOUND
  // --------------------------------------------------

  if (!ticket) {
    return (
      <div className="mx-auto w-full max-w-3xl font-sans">
        <Link
          to={basePath}
          className="text-sm font-medium text-green-700 hover:underline"
        >
          ← All tickets
        </Link>

        <div className="mt-4 rounded-xl bg-white p-8 text-center text-sm text-slate-500 shadow-sm ring-1 ring-slate-200">
          {error || "Ticket not found."}
        </div>
      </div>
    );
  }

  const canAssign =
    isAdmin &&
    !["Resolved", "Closed"].includes(ticket.status);
  const timelineEvents = conversation
    .filter((item) => item.kind === "event")
    .slice()
    .reverse();


return (
  <div className="mx-auto flex h-[calc(100vh-64px)] w-full max-w-7xl flex-col font-sans antialiased">

    {/* TOP BAR */}

    <Link
      to={basePath}
      className="inline-flex min-h-10 items-center text-sm font-medium text-green-700 hover:underline"
    >
      ← All tickets
    </Link>

    {/* TICKET HEADER */}

    <header className="mt-2 flex items-start justify-between gap-3">
      <div className="min-w-0">

        <p className="text-xs font-semibold text-green-700 sm:text-sm">
          {ticket.ticketNumber}
        </p>

        <h1 className="mt-1 break-words text-lg font-bold leading-snug text-slate-900 sm:text-2xl">
          {ticket.subject}
        </h1>

        {/* CUSTOMER DESCRIPTION */}

        {ticket.description && (
          <p className="mt-2 max-w-4xl break-words whitespace-pre-wrap text-sm leading-relaxed text-slate-600 sm:text-base">
            {ticket.description}
          </p>
        )}

      </div>

      <div className="flex shrink-0 items-center gap-2">
        <span
          className={`rounded-full px-3 py-1 text-xs font-medium sm:text-sm ${
            statusClasses[ticket.status] ||
            "bg-slate-100 text-slate-700"
          }`}
        >
          {ticket.status}
        </span>

        <button
          type="button"
          aria-controls="ticket-conversation"
          aria-expanded={conversationOpen}
          onClick={() => setConversationOpen((open) => !open)}
          aria-label={
            conversationOpen
              ? "Close conversation"
              : "Open conversation"
          }
          title={
            conversationOpen
              ? "Close conversation"
              : "Open conversation"
          }
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 sm:min-h-10 sm:gap-2 sm:px-3 sm:text-sm relative -top-15"
        >
          <svg
            aria-hidden="true"
            className="h-4 w-4 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M7 8h10M7 12h6m-8 8 3.5-3H18a3 3 0 0 0 3-3V6a3 3 0 0 0-3-3H6a3 3 0 0 0-3 3v11a3 3 0 0 0 2 2.83V20Z"
            />
          </svg>

          <span>Chat</span>
        </button>
      </div>
    </header>

    {/* ERROR */}

    {error && (
      <div
        role="alert"
        className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
      >
        {error}
      </div>
    )}

    {/* NOTICE */}

    {notice && (
      <div
        role="status"
        className="mt-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800"
      >
        {notice}
      </div>
    )}

    <div className="mt-5 grid grid-cols-1 items-start gap-4 sm:gap-5">

      {/* ======================================================
          LEFT: TICKET CONTROLS AND DETAILS
      ====================================================== */}

      <aside className="order-first mx-auto w-full max-w-4xl space-y-4 lg:order-none">

        {/* STATUS */}

        <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">

          <h2 className="text-sm font-semibold text-slate-900">
            Change status
          </h2>

          <div className="mt-3 flex flex-nowrap gap-2 overflow-x-auto pb-1">

            {(isAdmin ? allStatuses : agentStatuses)
              .filter((status) => status !== ticket.status)
              .map((status) => (
                <button
                  key={status}
                  type="button"
                  disabled={saving}
                  onClick={() => updateStatus(status)}
                  className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-50 sm:text-sm ${
                    status === "Closed"
                      ? "bg-red-100 text-red-800 hover:bg-red-200"
                      : status === "Resolved"
                        ? "bg-green-100 text-green-800 hover:bg-green-200"
                        : status === "Pending"
                          ? "bg-orange-100 text-orange-800 hover:bg-orange-200"
                          : status === "Reopened"
                            ? "bg-yellow-100 text-yellow-800 hover:bg-yellow-200"
                            : "bg-blue-100 text-blue-800 hover:bg-blue-200"
                  }`}
                >
                  {status}
                </button>
              ))}

          </div>
        </div>

        {/* PRIORITY + ASSIGN */}

        <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">

          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Priority

            <select
              value={ticket.priority}
              disabled={saving}
              onChange={(event) =>
                updatePriority(event.target.value)
              }
              className={fieldClass}
            >
              {["Low", "Medium", "High", "Urgent"].map(
                (priority) => (
                  <option key={priority}>
                    {priority}
                  </option>
                )
              )}
            </select>
          </label>

          {canAssign && (
            <label className="mt-4 block text-xs font-semibold uppercase tracking-wide text-slate-500">

              Assigned to

              <select
                value={ticket.assignedTo?._id || ""}
                disabled={saving}
                onChange={(event) =>
                  assignTicket(event.target.value)
                }
                className={fieldClass}
              >
                <option value="">
                  Unassigned
                </option>

                {staff.length === 0 && (
                  <option value="" disabled>
                    No agents available
                  </option>
                )}

                {staff.map((person) => (
                  <option
                    key={person.userId}
                    value={person.userId}
                  >
                    {person.fullName} (
                    {person.role} ·{" "}
                    {person.assignedTicketCount} open{" "}
                    {person.assignedTicketCount === 1
                      ? "ticket"
                      : "tickets"}
                    )
                  </option>
                ))}
              </select>

            </label>
          )}

          {isAdmin && !canAssign && (
            <div className="mt-4">

              <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Assigned to
              </span>

              <div
                className={`${fieldClass} cursor-not-allowed bg-slate-50 text-slate-600`}
              >
                {ticket.assignedTo?.fullName ||
                  "Unassigned"}
              </div>

            </div>
          )}

          {isAdmin && ticket.assignedAt && (
            <p className="mt-2 text-xs text-slate-500">
              Assigned{" "}
              {new Date(
                ticket.assignedAt
              ).toLocaleString()}
            </p>
          )}

        </div>

        <div className="grid gap-4 md:grid-cols-2">

          {/* DETAILS */}

          <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">

            <h2 className="text-sm font-semibold text-slate-900">
              Details
            </h2>

            <dl className="mt-3 space-y-3 text-sm">

              <div className="min-w-0">

                <dt className="text-xs font-medium text-slate-500">
                  {isAdmin ? "Requester" : "Customer"}
                </dt>

                <dd className="mt-0.5 break-words font-medium text-slate-800">
                  {ticket.requester?.fullName ||
                    ticket.requesterEmail}
                </dd>

                {ticket.requester?.fullName &&
                  ticket.requesterEmail && (
                    <dd className="break-all text-xs text-slate-500">
                      {ticket.requesterEmail}
                    </dd>
                  )}

              </div>

              <div>

                <dt className="text-xs font-medium text-slate-500">
                  Category
                </dt>

                <dd className="mt-0.5 break-words font-medium text-slate-800">
                  {ticket.category?.name || "-"}
                </dd>

              </div>

              <div>

                <dt className="text-xs font-medium text-slate-500">
                  Created
                </dt>

                <dd className="mt-0.5 font-medium text-slate-800">
                  {new Date(
                    ticket.createdAt
                  ).toLocaleString()}
                </dd>

              </div>

              <div>

                <dt className="text-xs font-medium text-slate-500">
                  Last updated
                </dt>

                <dd className="mt-0.5 font-medium text-slate-800">
                  {new Date(
                    ticket.updatedAt
                  ).toLocaleString()}
                </dd>

              </div>

            </dl>

          </div>

          {/* TICKET TIMELINE */}

          <section className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">

            <h2 className="text-sm font-semibold text-slate-900">
              Ticket timeline
            </h2>

            {timelineEvents.length ? (
              <ol className="mt-4 max-h-96 space-y-4 overflow-y-auto">

                {timelineEvents.map((event, index) => (
                  <li
                    key={event.timelineKey}
                    className="relative flex gap-3"
                  >

                    {index <
                      timelineEvents.length - 1 && (
                      <span
                        aria-hidden="true"
                        className="absolute left-[7px] top-4 h-[calc(100%+1rem)] w-px bg-slate-200"
                      />
                    )}

                    <span
                      aria-hidden="true"
                      className="relative mt-1.5 h-4 w-4 shrink-0 rounded-full border-2 border-green-600 bg-white"
                    />

                    <div className="min-w-0 flex-1 pb-1">

                      <p className="break-words text-sm font-medium text-slate-800">
                        {event.actorName}{" "}
                        {event.action.toLowerCase()}
                      </p>

                      {event.fromStatus &&
                        event.toStatus && (
                          <p className="mt-1 text-xs text-slate-600">
                            {event.fromStatus}{" "}
                            <span aria-hidden="true">
                              →
                            </span>{" "}
                            {event.toStatus}
                          </p>
                        )}

                      {event.details && (
                        <p className="mt-1 break-words text-xs text-slate-600">
                          {event.details}
                        </p>
                      )}

                      <time
                        className="mt-1 block text-xs text-slate-500"
                        dateTime={event.createdAt}
                      >
                        {new Date(
                          event.createdAt
                        ).toLocaleString()}
                      </time>

                    </div>

                  </li>
                ))}

              </ol>
            ) : (
              <p className="mt-3 text-sm text-slate-500">
                No ticket activity yet.
              </p>
            )}

          </section>

        </div>

      </aside>

      {/* ======================================================
          RIGHT: CONVERSATION + REPLY
      ====================================================== */}

      <div
        id="ticket-conversation"
        role="dialog"
        aria-modal="false"
        aria-label="Ticket conversation"
        aria-hidden={!conversationOpen}
        inert={!conversationOpen}
        className={`fixed right-0 top-16 z-50 h-[calc(100vh-4rem)] w-[min(500px,100vw)] min-w-0 transition-transform duration-300 ease-out ${
          conversationOpen
            ? "translate-x-0"
            : "pointer-events-none translate-x-full"
        }`}
      >

        {/* CONVERSATION */}

        <section className="flex h-full min-h-0 flex-col overflow-hidden bg-white shadow-2xl ring-1 ring-slate-200">

          {/* CONVERSATION HEADER */}

          <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 py-3 sm:px-5">

            <div>

              <h2 className="text-sm font-semibold text-slate-900">
                Conversation
              </h2>

              <p className="mt-0.5 text-xs text-slate-500">
                Messages between customer and support
              </p>

            </div>

            <div className="flex items-center gap-3">

              {conversationTicketId === ticketId &&
                conversationPage.hasMore && (
                  <button
                    type="button"
                    disabled={loadingEarlier}
                    onClick={loadEarlierConversation}
                    className="text-xs font-semibold text-green-700 hover:underline disabled:opacity-50 sm:text-sm"
                  >
                    {loadingEarlier
                      ? "Loading…"
                      : "Load earlier"}
                  </button>
                )}

              <button
                type="button"
                aria-label="Close conversation"
                onClick={() =>
                  setConversationOpen(false)
                }
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >

                <svg
                  aria-hidden="true"
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="m6 6 12 12M18 6 6 18"
                  />
                </svg>

              </button>

            </div>

          </div>

            {/* CHAT AREA */}

            <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 p-3 sm:p-5">

              <div className="space-y-4">

                {(conversationTicketId === ticketId
                  ? conversation
                  : []
                ).map((item) => {

                  {/* ==================================================
                      CHAT MESSAGE
                  ================================================== */}

                  if (item.kind === "reply") {

                    const isCustomer =
                      item.authorRole === "Customer";

                    const isInternal =
                      item.isPublic === false;

                    return (
                      <div
                        key={item._id}
                        className={`flex w-full ${
                          isCustomer
                            ? "justify-start"
                            : "justify-end"
                        }`}
                      >

                        <div
                          className={`flex max-w-[85%] gap-2 sm:max-w-[75%] ${
                            isCustomer
                              ? "flex-row"
                              : "flex-row-reverse"
                          }`}
                        >

                          {/* AVATAR */}

                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                              isInternal
                                ? "bg-yellow-200 text-yellow-800"
                                : isCustomer
                                  ? "bg-slate-200 text-slate-700"
                                  : "bg-green-700 text-white"
                            }`}
                          >
                            {(item.authorName || "?")
                              .trim()
                              .charAt(0)
                              .toUpperCase()}
                          </div>

                          {/* MESSAGE BUBBLE */}

                          <div
                            className={`min-w-0 rounded-2xl px-4 py-3 shadow-sm ${
                              isInternal
                                ? "rounded-tr-md border border-yellow-300 bg-yellow-50"
                                : isCustomer
                                  ? "rounded-tl-md bg-white ring-1 ring-slate-200"
                                  : "rounded-tr-md bg-green-700 text-white"
                            }`}
                          >

                            {/* AUTHOR + TIME */}

                            <div
                              className={`mb-1 flex flex-wrap items-center gap-2 ${
                                isCustomer || isInternal
                                  ? "text-slate-600"
                                  : "text-green-100"
                              }`}
                            >

                              <span
                                className={`text-xs font-semibold ${
                                  isCustomer || isInternal
                                    ? "text-slate-800"
                                    : "text-white"
                                }`}
                              >
                                {item.authorName}
                              </span>

                              <span className="text-[11px] opacity-80">
                                {new Date(
                                  item.createdAt
                                ).toLocaleString()}
                              </span>

                            </div>

                            {/* LABELS */}

                            <div className="mb-1 flex flex-wrap gap-1">

                              {item.source === "email" && (
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    isCustomer
                                      ? "bg-blue-100 text-blue-700"
                                      : "bg-white/20 text-white"
                                  }`}
                                >
                                  Email
                                </span>
                              )}

                              {isInternal && (
                                <span className="rounded-full bg-yellow-200 px-2 py-0.5 text-[10px] font-semibold text-yellow-900">
                                  Internal note
                                </span>
                              )}

                            </div>

                            {/* EMAIL SUBJECT */}

                            {item.subject && (
                              <p
                                className={`mb-2 break-words text-xs font-semibold ${
                                  isCustomer || isInternal
                                    ? "text-slate-600"
                                    : "text-green-100"
                                }`}
                              >
                                {item.subject}
                              </p>
                            )}

                            {/* MESSAGE */}

                            <div
                              className={`break-words whitespace-pre-wrap text-sm leading-relaxed ${
                                isCustomer || isInternal
                                  ? "text-slate-700"
                                  : "text-white"
                              }`}
                            >
                              <FormattedMessage>
                                {item.message}
                              </FormattedMessage>
                            </div>

                            {/* ATTACHMENTS */}

                            {item.attachments?.length > 0 && (
                              <div className="mt-3 space-y-1">

                                {item.attachments.map((file) => (
                                  <button
                                    key={file.storageName}
                                    type="button"
                                    onClick={() =>
                                      downloadAttachment(
                                        ticket._id,
                                        file
                                      ).catch((e) =>
                                        setError(
                                          getApiError(
                                            e,
                                            "Download failed"
                                          )
                                        )
                                      )
                                    }
                                    className={`block max-w-full break-all text-left text-xs underline ${
                                      isCustomer || isInternal
                                        ? "text-green-700"
                                        : "text-white"
                                    }`}
                                  >
                                    📎 {file.originalName} (
                                    {Math.ceil(
                                      file.size / 1024
                                    )}{" "}
                                    KB)
                                  </button>
                                ))}

                              </div>
                            )}

                          </div>

                        </div>

                      </div>
                    );
                  }

                  {/* ==================================================
                      SYSTEM / TIMELINE EVENT
                  ================================================== */}

                  return (
                    <div
                      key={item.timelineKey}
                      className="flex justify-center py-1"
                    >

                      <div className="max-w-[90%] rounded-full bg-slate-200 px-4 py-1.5 text-center text-xs text-slate-500">

                        <span className="font-semibold text-slate-600">
                          {item.actorName}
                        </span>{" "}

                        {item.action.toLowerCase()}

                        {item.fromStatus && (
                          <>
                            {" "}
                            <span className="font-medium">
                              {item.fromStatus} →{" "}
                              {item.toStatus}
                            </span>
                          </>
                        )}

                        {item.details && (
                          <>
                            {" "}
                            · {item.details}
                          </>
                        )}

                        <span className="ml-1">
                          {new Date(
                            item.createdAt
                          ).toLocaleString()}
                        </span>

                      </div>

                    </div>
                  );
                })}

                {/* EMPTY STATE */}

                {conversationTicketId === ticketId &&
                  conversation.length === 0 && (
                    <div className="flex min-h-32 items-center justify-center">
                      <p className="text-sm text-slate-500">
                        No messages yet.
                      </p>
                    </div>
                  )}

              </div>

            </div>

            {/* REPLY AREA */}

            <form
              onSubmit={sendReply}
              className="shrink-0 border-t border-slate-200 bg-white px-3 py-2 sm:px-4 sm:py-3"
            >

              <label
                htmlFor="staff-reply"
                className="mb-2 block text-sm font-semibold text-slate-900"
              >
                Reply to customer
              </label>

              {ticket.status === "Closed" && (
                <p className="mb-3 rounded-lg bg-yellow-50 p-3 text-sm text-yellow-800">
                  A public reply will reopen this closed
                  ticket. Internal notes are unavailable
                  while closed.
                </p>
              )}

              {/* INTERNAL NOTE */}

              <label className="mb-3 flex items-start gap-2 text-sm text-slate-700">

                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={
                    internalNote &&
                    ticket.status !== "Closed"
                  }
                  disabled={ticket.status === "Closed"}
                  onChange={(event) =>
                    setInternalNote(event.target.checked)
                  }
                />

                <span>
                  Add internal note (only staff can view this)
                </span>

              </label>

              {/* MESSAGE INPUT */}

              <FormattedMessageInput
                id="staff-reply"
                value={reply}
                onChange={setReply}
                rows={1}
                required
                placeholder="Write a response…"
                disabled={saving}
                className="h-10 min-h-10 resize-none px-3 py-2 text-sm"
              />

              {/* ATTACHMENTS */}

              <input
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.txt"
                onChange={(event) =>
                  setAttachments(
                    Array.from(event.target.files || [])
                  )
                }
                className="mt-3 block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-slate-700 hover:file:bg-slate-200"
              />

              {/* SEND */}

              <button
                type="submit"
                disabled={saving || !reply.trim()}
                className={`mt-3 w-full rounded-lg px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 sm:w-auto sm:py-2 ${
                  internalNote
                    ? "bg-yellow-600 hover:bg-yellow-700"
                    : "bg-green-700 hover:bg-green-800"
                }`}
              >
                {saving
                  ? "Sending…"
                  : internalNote
                    ? "Save internal note"
                    : "Send reply"}
              </button>

            </form>

          </section>

        </div>

      </div>
    </div>
    );

}