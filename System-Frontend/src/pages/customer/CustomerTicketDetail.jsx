import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, getApiError } from "../../services/api";
import { useAuth } from "../../auth/useAuth";
import useTicketSocket from "../../hooks/useTicketSocket";
import FormattedMessageInput from "../../components/FormattedMessageInput";
import FormattedMessage from "../../components/FormattedMessage";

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

function formatDate(value) {
  if (!value) return "—";

  return new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function getInitial(name, fallback = "C") {
  return (
    String(name || fallback)
      .trim()
      .charAt(0)
      .toUpperCase() || fallback
  );
}

export default function CustomerTicketDetail() {
  const { ticketId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [ticket, setTicket] = useState(null);
  const [conversation, setConversation] = useState([]);
  const [conversationPage, setConversationPage] = useState({
    hasMore: false,
    nextBefore: null,
  });

  const [reply, setReply] = useState("");
  const [attachments, setAttachments] = useState([]);

  const [loading, setLoading] = useState(true);
  const [conversationLoading, setConversationLoading] = useState(true);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [conversationError, setConversationError] = useState("");

  const conversationRef = useRef(null);
  // set to true right before "load earlier" so we don't jump to the bottom
  const skipScrollRef = useRef(false);

  const unreadKey = useMemo(
    () => `ticket-read-${user?._id || user?.id || "customer"}-${ticketId}`,
    [user, ticketId],
  );

  const markAsRead = useCallback(() => {
    if (!ticketId) return;

    try {
      localStorage.setItem(
        unreadKey,
        JSON.stringify({
          ticketId,
          updatedAt: ticket?.updatedAt || new Date().toISOString(),
        }),
      );
    } catch {
      // Ignore localStorage errors.
    }
  }, [ticketId, unreadKey, ticket?.updatedAt]);

  const loadTicket = useCallback(async () => {
    if (!ticketId) return;

    try {
      setLoading(true);
      setError("");

      const { data } = await api.get(`/api/myTickets/${ticketId}`);

      setTicket(data?.ticket || data);
    } catch (err) {
      setError(getApiError(err) || "Unable to load this ticket.");
    } finally {
      setLoading(false);
    }
  }, [ticketId]);

  // same logic as the admin page: reply keyed by _id, event keyed by timelineKey
  const mergeConversation = useCallback((current, incoming) => {
    const unique = new Map();

    [...current, ...incoming].forEach((item) => {
      const key = item.kind === "reply" ? item._id : item.timelineKey;
      unique.set(key, item);
    });

    return [...unique.values()].sort(
      (a, b) => new Date(a.createdAt) - new Date(b.createdAt),
    );
  }, []);

  const loadConversation = useCallback(
    async (before = null, merge = false) => {
      if (!ticketId) return;

      try {
        if (before !== null) {
          skipScrollRef.current = true;
          setLoadingEarlier(true);
        } else if (!merge) {
          setConversationLoading(true);
        }

        setConversationError("");

        const params = { limit: 50 };
        if (before !== null) params.before = before;

        const { data } = await api.get(
          `/api/myTickets/${ticketId}/conversation`,
          { params },
        );

        const items = data?.items || [];

        setConversation((current) =>
          mergeConversation(merge ? current : [], items),
        );

        // only update paging on first load or "load earlier",
        // not on a refresh
        if (!merge || before !== null) {
          setConversationPage({
            hasMore: Boolean(data?.hasMore),
            nextBefore: data?.nextBefore ?? null,
          });
        }
      } catch (err) {
        setConversationError(
          getApiError(err) || "Unable to load conversation.",
        );
      } finally {
        setConversationLoading(false);
        setLoadingEarlier(false);
      }
    },
    [ticketId, mergeConversation],
  );

  useEffect(() => {
    loadTicket();
    loadConversation();
  }, [loadTicket, loadConversation]);

  useEffect(() => {
    if (!ticket) return;

    markAsRead();
  }, [ticket, markAsRead]);

  // scroll to newest message (but not after "load earlier")
  useEffect(() => {
    if (skipScrollRef.current) {
      skipScrollRef.current = false;
      return;
    }

    const box = conversationRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [conversation]);

  // socket handlers
  const handleConversationUpdate = useCallback(() => {
    markAsRead();
    loadConversation(null, true);
  }, [markAsRead, loadConversation]);

  const handleTicketUpdate = useCallback(async () => {
    await Promise.all([loadTicket(), loadConversation(null, true)]);
    markAsRead();
  }, [loadTicket, loadConversation, markAsRead]);

  useTicketSocket(ticketId, handleConversationUpdate, handleTicketUpdate);

  const loadEarlierConversation = async () => {
    if (
      !conversationPage.hasMore ||
      conversationPage.nextBefore === null ||
      loadingEarlier
    ) {
      return;
    }

    await loadConversation(conversationPage.nextBefore, true);
  };

  const attachmentLink = async (file) => {
    try {
      const { data } = await api.get(
        `/api/tickets/${ticketId}/attachments/${encodeURIComponent(
          file.storageName,
        )}`,
        {
          responseType: "blob",
        },
      );

      const url = URL.createObjectURL(data);

      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = file.originalName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      URL.revokeObjectURL(url);
    } catch (err) {
      alert(getApiError(err) || "Unable to download attachment.");
    }
  };

  const handleAttachmentChange = (event) => {
    const files = Array.from(event.target.files || []);

    if (files.length > 5) {
      alert("You can attach a maximum of 5 files.");
      event.target.value = "";
      return;
    }

    const tooLarge = files.find((file) => file.size > 5 * 1024 * 1024);

    if (tooLarge) {
      alert(`${tooLarge.name} is larger than 5 MB.`);
      event.target.value = "";
      return;
    }

    setAttachments(files);
  };

  const submitReply = async (event) => {
    event.preventDefault();

    if (!ticketId || !reply.trim()) return;

    if (attachments.length > 5) {
      alert("You can attach a maximum of 5 files.");
      return;
    }

    const tooLarge = attachments.find((file) => file.size > 5 * 1024 * 1024);

    if (tooLarge) {
      alert(`${tooLarge.name} is larger than 5 MB.`);
      return;
    }

    try {
      setSaving(true);

      if (attachments.length > 0) {
        const formData = new FormData();

        formData.append("message", reply.trim());

        attachments.forEach((file) => {
          formData.append("attachments", file);
        });

        await api.post(`/api/myTickets/${ticketId}/replies`, formData);
      } else {
        await api.post(`/api/myTickets/${ticketId}/replies`, {
          message: reply.trim(),
        });
      }

      setReply("");
      setAttachments([]);

      const fileInput = document.getElementById("customer-ticket-attachments");

      if (fileInput) {
        fileInput.value = "";
      }

      await Promise.all([loadTicket(), loadConversation(null, true)]);
    } catch (err) {
      alert(getApiError(err) || "Unable to send reply.");
    } finally {
      setSaving(false);
    }
  };

  const closeTicket = async () => {
    if (!ticketId) return;

    const confirmed = window.confirm(
      "Are you sure you want to close this ticket?",
    );

    if (!confirmed) return;

    try {
      setSaving(true);

      await api.patch(`/api/myTickets/${ticketId}/status`, {
        status: "Closed",
      });

      await Promise.all([loadTicket(), loadConversation(null, true)]);
    } catch (err) {
      alert(getApiError(err) || "Unable to close ticket.");
    } finally {
      setSaving(false);
    }
  };

  const reopenTicket = async () => {
    if (!ticketId) return;

    const reason = window.prompt(
      "Please enter a reason for reopening this ticket:",
    );

    if (reason === null) return;

    if (reason.trim().length < 5) {
      alert("Please provide a reason of at least 5 characters.");
      return;
    }

    const confirmed = window.confirm(
      "Reopen this ticket with the provided reason?",
    );

    if (!confirmed) return;

    try {
      setSaving(true);

      await api.patch(`/api/myTickets/${ticketId}/status`, {
        status: "Reopened",
        reason: reason.trim(),
      });

      await Promise.all([loadTicket(), loadConversation(null, true)]);
    } catch (err) {
      alert(getApiError(err) || "Unable to reopen ticket.");
    } finally {
      setSaving(false);
    }
  };

  // only block the page on the very first load
  if (loading && !ticket) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-sm text-slate-500">Loading ticket...</div>
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <div className="mx-auto max-w-5xl">
        <button
          type="button"
          onClick={() => navigate("/customer-home/tickets")}
          className="mb-5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          ← Back to My Tickets
        </button>

        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-700">
          {error || "Ticket not found."}
        </div>
      </div>
    );
  }

  const status = ticket.status || "Open";
  const priority = ticket.priority || "Medium";

  const isClosed = status === "Closed" || status === "Resolved";

  const categoryName =
    ticket.category?.name || ticket.categoryName || "Uncategorized";

  const assignedAgent =
    ticket.assignedTo?.fullName ||
    ticket.assignedTo?.name ||
    ticket.assignedTo?.email ||
    "Not assigned";

  // safety net: never show internal notes to the customer
  const visibleConversation = conversation.filter(
    (item) => item.isPublic !== false,
  );

  return (
    <div className="mx-auto w-full max-w-6xl">
      {/* Back */}
      <button
        type="button"
        onClick={() => navigate("/customer-home/tickets")}
        className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition hover:text-slate-900"
      >
        ← Back to My Tickets
      </button>

      {/* Header */}
      <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-semibold text-slate-500">
                {ticket.ticketNumber || ticket._id}
              </span>

              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  statusClasses[status] || "bg-slate-100 text-slate-700"
                }`}
              >
                {status}
              </span>
            </div>

            <h1 className="break-words text-xl font-bold text-slate-900 sm:text-2xl">
              {ticket.subject || "Untitled ticket"}
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Created {formatDate(ticket.createdAt)}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {isClosed && (
              <button
                type="button"
                disabled={saving}
                onClick={reopenTicket}
                className="rounded-lg border border-yellow-300 bg-yellow-50 px-4 py-2 text-sm font-semibold text-yellow-800 transition hover:bg-yellow-100 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? "Opening..." : "Reopen Ticket"}
              </button>
            )}

            {!isClosed && (
              <button
                type="button"
                disabled={saving}
                onClick={closeTicket}
                className="rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? "Closing..." : "Close Ticket"}
              </button>
            )}
          </div>
        </div>

        {/* Ticket metadata */}
        <div className="mt-6 grid gap-3 border-t border-slate-100 pt-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
              Category
            </p>
            <p className="mt-1 text-sm font-medium text-slate-700">
              {categoryName}
            </p>
          </div>

          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
              Priority
            </p>
            <p
              className={`mt-1 text-sm ${
                priorityClasses[priority] || "text-slate-700"
              }`}
            >
              {priority}
            </p>
          </div>

          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
              Assigned To
            </p>
            <p className="mt-1 text-sm font-medium text-slate-700">
              {assignedAgent}
            </p>
          </div>

          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
              Last Updated
            </p>
            <p className="mt-1 text-sm font-medium text-slate-700">
              {formatDate(ticket.updatedAt)}
            </p>
          </div>
        </div>
      </div>

      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        {/* Conversation */}
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="font-semibold text-slate-900">Conversation</h2>

            <p className="mt-1 text-xs text-slate-500">
              Communicate with the support team regarding this ticket.
            </p>
          </div>

          <div
            ref={conversationRef}
            className="max-h-[650px] overflow-y-auto px-4 py-5 sm:px-6"
          >
            {conversationPage.hasMore && (
              <div className="mb-5 flex justify-center">
                <button
                  type="button"
                  onClick={loadEarlierConversation}
                  disabled={loadingEarlier}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 shadow-sm hover:bg-slate-50 disabled:opacity-60"
                >
                  {loadingEarlier ? "Loading..." : "Load earlier messages"}
                </button>
              </div>
            )}

            {conversationLoading ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Loading conversation...
              </div>
            ) : conversationError ? (
              <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
                {conversationError}
              </div>
            ) : visibleConversation.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm font-medium text-slate-600">
                  No conversation yet.
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Send a reply to start the conversation.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {visibleConversation.map((item, index) => {
                  if (item.kind === "event") {
                    return (
                      <div
                        key={item.timelineKey || `event-${index}`}
                        className="flex justify-center"
                      >
                        <div className="max-w-xl rounded-full bg-slate-100 px-4 py-2 text-center text-xs text-slate-500">
                          <span className="font-medium text-slate-600">
                            {item.actorName || "System"}
                          </span>{" "}
                          {(item.action || "updated the ticket").toLowerCase()}
                          {item.fromStatus && item.toStatus && (
                            <>
                              {" "}
                              <span className="font-medium">
                                {item.fromStatus}
                              </span>{" "}
                              →{" "}
                              <span className="font-medium">
                                {item.toStatus}
                              </span>
                            </>
                          )}
                          <span className="ml-2 text-slate-400">
                            {formatDate(item.createdAt)}
                          </span>
                        </div>
                      </div>
                    );
                  }

                  const authorName = item.authorName || "Support";
                  const authorRole = item.authorRole || "Support";
                  const isCustomer = authorRole === "Customer";

                  const initial = getInitial(
                    authorName,
                    isCustomer ? "C" : "S",
                  );

                  return (
                    <div
                      key={item._id || `${item.createdAt}-${index}`}
                      className={`flex gap-3 ${
                        isCustomer ? "justify-end" : "justify-start"
                      }`}
                    >
                      {!isCustomer && (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700">
                          {initial}
                        </div>
                      )}

                      <div
                        className={`max-w-[85%] sm:max-w-[75%] ${
                          isCustomer ? "items-end" : "items-start"
                        } flex flex-col`}
                      >
                        <div className="mb-1 flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-600">
                            {isCustomer ? "You" : authorName}
                          </span>

                          {!isCustomer && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                              {authorRole}
                            </span>
                          )}
                        </div>

                        <div
                          className={`rounded-2xl px-4 py-3 text-sm leading-6 ${
                            isCustomer
                              ? "rounded-br-md bg-blue-600 text-white"
                              : "rounded-bl-md bg-slate-100 text-slate-800"
                          }`}
                        >
                          {item.subject && (
                            <p
                              className={`mb-2 font-semibold ${
                                isCustomer ? "text-white" : "text-slate-900"
                              }`}
                            >
                              {item.subject}
                            </p>
                          )}

                          <FormattedMessage>{item.message}</FormattedMessage>

                          {item.source === "email" && (
                            <div className="mt-2">
                              <span
                                className={`rounded-full px-2 py-1 text-[10px] font-medium ${
                                  isCustomer
                                    ? "bg-blue-500 text-blue-50"
                                    : "bg-white text-slate-500"
                                }`}
                              >
                                Email
                              </span>
                            </div>
                          )}

                          {Array.isArray(item.attachments) &&
                            item.attachments.length > 0 && (
                              <div className="mt-3 space-y-2">
                                {item.attachments.map((file, fileIndex) => (
                                  <button
                                    key={
                                      file._id || file.storageName || fileIndex
                                    }
                                    type="button"
                                    onClick={() => attachmentLink(file)}
                                    className={`block w-full rounded-lg border px-3 py-2 text-left text-xs transition ${
                                      isCustomer
                                        ? "border-blue-400 bg-blue-500 text-white hover:bg-blue-400"
                                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                                    }`}
                                  >
                                    <span className="font-medium">
                                      {file.originalName || "Attachment"}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            )}
                        </div>

                        <span className="mt-1 text-[10px] text-slate-400">
                          {formatDate(item.createdAt)}
                        </span>
                      </div>

                      {isCustomer && (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-semibold text-blue-700">
                          {getInitial(
                            user?.fullName || user?.name || "Customer",
                            "C",
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Reply */}
          <div className="border-t border-slate-100 p-4 sm:p-5">
            {isClosed ? (
              <div className="rounded-xl border border-yellow-200 bg-yellow-50 p-4">
                <p className="text-sm font-medium text-yellow-800">
                  This ticket is {status.toLowerCase()}.
                </p>

                <p className="mt-1 text-xs text-yellow-700">
                  Reopen the ticket with a reason if you still need
                  assistance.
                </p>

                <button
                  type="button"
                  disabled={saving}
                  onClick={reopenTicket}
                  className="mt-3 rounded-lg bg-yellow-600 px-4 py-2 text-sm font-semibold text-white hover:bg-yellow-700 disabled:opacity-60"
                >
                  {saving ? "Opening..." : "Reopen with a reason"}
                </button>
              </div>
            ) : (
              <form onSubmit={submitReply}>
                <FormattedMessageInput
                  value={reply}
                  onChange={setReply}
                  placeholder="Write your reply..."
                />

                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <label
                      htmlFor="customer-ticket-attachments"
                      className="inline-flex cursor-pointer items-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      📎 Attach files
                    </label>

                    <input
                      id="customer-ticket-attachments"
                      type="file"
                      multiple
                      accept=".pdf,.png,.jpg,.jpeg,.txt"
                      onChange={handleAttachmentChange}
                      className="hidden"
                    />

                    {attachments.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {attachments.map((file) => (
                          <span
                            key={`${file.name}-${file.size}`}
                            className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600"
                          >
                            {file.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={saving || !reply.trim()}
                    className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {saving ? "Sending..." : "Send Reply"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>

        {/* Ticket information */}
        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-slate-900">Ticket Information</h2>

          <div className="mt-5 space-y-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Ticket Number
              </p>
              <p className="mt-1 break-all font-mono text-sm font-semibold text-slate-700">
                {ticket.ticketNumber || ticket._id}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Status
              </p>
              <span
                className={`mt-1 inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                  statusClasses[status] || "bg-slate-100 text-slate-700"
                }`}
              >
                {status}
              </span>
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Priority
              </p>
              <p
                className={`mt-1 text-sm ${
                  priorityClasses[priority] || "text-slate-700"
                }`}
              >
                {priority}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Category
              </p>
              <p className="mt-1 text-sm font-medium text-slate-700">
                {categoryName}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Assigned Agent
              </p>
              <p className="mt-1 text-sm font-medium text-slate-700">
                {assignedAgent}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Created
              </p>
              <p className="mt-1 text-sm text-slate-600">
                {formatDate(ticket.createdAt)}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Updated
              </p>
              <p className="mt-1 text-sm text-slate-600">
                {formatDate(ticket.updatedAt)}
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}