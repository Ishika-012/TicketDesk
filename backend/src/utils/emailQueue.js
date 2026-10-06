  const crypto = require("crypto");
  const EmailEvent = require("../models/EmailEvent");
  const Ticket = require("../models/Ticket");

  const pendingJobs = [];
  const queuedJobKeys = new Set();

  const MAX_ATTEMPTS = 4;
  const BASE_DELAY_MS = 2000;
  let isProcessing = false;

  const isAppsScriptEmailConfigured = () =>
    Boolean(process.env.GOOGLE_APPS_SCRIPT_URL && process.env.GOOGLE_APPS_SCRIPT_SECRET);

  const getJobKey = ({ dedupeKey, id }) => dedupeKey || `job:${id}`;

  const getRetryDelayMs = (attempt) => BASE_DELAY_MS * 2 ** Math.max(0, attempt - 1);

  const sendAppsScriptEmail = async ({ to, subject, text, html, replyTo, type, metadata = {} }) => {
    const useTicketThread = metadata.threadWithTicket !== false;
    const ticket = metadata.ticketId && useTicketThread
      ? await Ticket.findById(metadata.ticketId)
        .select("providerThreadId emailLastMessageId emailReferences emailThreadSubject")
        .lean()
      : null;
    const references = [...new Set([
      ...(ticket?.emailReferences || "").split(/\s+/),
      ticket?.emailLastMessageId,
    ].filter(Boolean))].slice(-20).join(" ").slice(-4000);
    const response = await fetch(process.env.GOOGLE_APPS_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "send",
        secret: process.env.GOOGLE_APPS_SCRIPT_SECRET,
        to,
        subject,
        text,
        html,
        replyTo,
        threadId: ticket?.providerThreadId || undefined,
        inReplyTo: ticket?.emailLastMessageId || undefined,
        references: references || undefined,
        threadSubject: ticket?.emailThreadSubject || undefined,
        senderName: process.env.GOOGLE_APPS_SCRIPT_SENDER_NAME || "TicketDesk",
      }),
      signal: AbortSignal.timeout(30000),
    });
    const responseBody = await response.text();
    let result;
    try {
      result = JSON.parse(responseBody);
    } catch {
      throw new Error(`Google Apps Script returned a non-JSON response (HTTP ${response.status})`);
    }
    if (!response.ok || !result.ok) {
      throw new Error(result.message || `Google Apps Script email request failed (HTTP ${response.status})`);
    }
    if (metadata.ticketId && !result.threadId) {
      console.error(
        `[email-queue] Ticket email ${result.messageId || "(unknown Gmail message)"} was sent, but Apps Script did not return its Gmail thread ID.`,
      );
    }
    if (metadata.emailEventId) {
      try {
        await EmailEvent.updateOne(
          { _id: metadata.emailEventId },
          {
            $set: {
              providerMessageId: result.messageId || undefined,
              providerThreadId: result.threadId || null,
              messageId: result.rfcMessageId || null,
              status: "sent",
              processedAt: new Date(),
              error: null,
            },
          },
        );
      } catch (error) {
        if (error.code === 11000 && result.messageId) {
          console.warn(
            `[email-queue] Gmail reused provider message ID ${result.messageId}; updating the sent event without that non-unique provider ID.`,
          );
          try {
            await EmailEvent.updateOne(
              { _id: metadata.emailEventId },
              {
                $set: {
                  providerThreadId: result.threadId || null,
                  messageId: result.rfcMessageId || null,
                  status: "sent",
                  processedAt: new Date(),
                  error: null,
                },
              },
            );
          } catch (fallbackError) {
            console.error("[email-queue] Email was sent but its event could not be updated:", fallbackError);
          }
        } else {
          console.error("[email-queue] Email was sent but its event could not be updated:", error);
        }
      }
    }
    if (ticket && result.threadId) {
      try {
        await Ticket.updateOne(
          { _id: metadata.ticketId },
          {
            $set: {
              providerThreadId: result.threadId,
              ...(result.threadSubject ? { emailThreadSubject: result.threadSubject } : {}),
              ...(result.rfcMessageId ? {
                emailLastMessageId: result.rfcMessageId,
                emailReferences: [...new Set([
                  ...references.split(/\s+/),
                  result.rfcMessageId,
                ].filter(Boolean))].slice(-20).join(" ").slice(-4000),
              } : {}),
            },
          },
        );
      } catch (error) {
        console.error("[email-queue] Email was sent but ticket thread metadata could not be updated:", error);
      }
    }
    if (ticket && result.threadId && !result.rfcMessageId) {
      console.warn("[email-queue] Email was sent and its Gmail thread was saved, but its RFC Message-ID was unavailable.");
    }
    console.log(`[email-queue] Sent ${type || "email"} to ${to} via Apps Script`);
    return { status: "sent", messageId: result.messageId, threadId: result.threadId, metadata };
  };

  const sendEmail = sendAppsScriptEmail;

  const enqueueEmailJob = async (payload) => {
    if (!isAppsScriptEmailConfigured()) {
      throw Object.assign(
        new Error("Email delivery is not configured. Set GOOGLE_APPS_SCRIPT_URL and GOOGLE_APPS_SCRIPT_SECRET."),
        { status: 503 },
      );
    }

    const payloadWithDefaults = {
      id: crypto.randomUUID(),
      attempts: 0,
      createdAt: Date.now(),
      ...payload,
    };
    const jobKey = getJobKey(payloadWithDefaults);
    payloadWithDefaults.dedupeKey = jobKey;

    if (queuedJobKeys.has(jobKey)) {
      return { queued: false, reason: "duplicate-job", jobKey };
    }

    if (payloadWithDefaults.metadata?.ticketId || payloadWithDefaults.type === "otp") {
      let emailEvent;
      try {
        emailEvent = await EmailEvent.create({
          ticketId: payloadWithDefaults.metadata?.ticketId || undefined,
          direction: "outbound",
          status: "queued",
          dedupeKey: jobKey,
          metadata: {
            to: payloadWithDefaults.to,
            subject: payloadWithDefaults.subject,
            type: payloadWithDefaults.type || "email",
            purpose: payloadWithDefaults.metadata?.purpose,
          },
        });
      } catch (error) {
        if (error.code !== 11000) throw error;
        return { queued: false, reason: "duplicate-job", jobKey };
      }
      payloadWithDefaults.metadata = {
        ...payloadWithDefaults.metadata,
        emailEventId: emailEvent._id.toString(),
      };
    }

    queuedJobKeys.add(jobKey);
    pendingJobs.push(payloadWithDefaults);
    setTimeout(() => processNextJob(), 25);

    return { queued: true, jobKey, jobId: payloadWithDefaults.id };
  };

  const processNextJob = async () => {
    if (isProcessing) return null;
    const job = pendingJobs.shift();
    if (!job) return null;

    isProcessing = true;
    try {
      await sendEmail(job);
      queuedJobKeys.delete(getJobKey(job));
      return { success: true, jobId: job.id };
    } catch (error) {
      const nextAttempt = (job.attempts || 0) + 1;
      if (nextAttempt >= MAX_ATTEMPTS) {
        queuedJobKeys.delete(getJobKey(job));
        if (job.metadata?.emailEventId) {
          try {
            await EmailEvent.updateOne(
              { _id: job.metadata.emailEventId },
              { $set: { status: "failed", error: error.message.slice(0, 2000), processedAt: new Date() } },
            );
          } catch (eventError) {
            console.error("[email-queue] Could not persist terminal email failure:", eventError);
          }
        }
        console.error(`[email-queue] Failed after ${MAX_ATTEMPTS} attempts:`, error.message);
        return { success: false, jobId: job.id, reason: "max-attempts" };
      }

      const delay = getRetryDelayMs(nextAttempt);
      if (job.metadata?.emailEventId) {
        try {
          await EmailEvent.updateOne(
            { _id: job.metadata.emailEventId },
            { $set: { status: "retrying", error: error.message.slice(0, 2000) } },
          );
        } catch (eventError) {
          console.error("[email-queue] Could not persist email retry state:", eventError);
        }
      }
      const retryJob = { ...job, attempts: nextAttempt, retryAt: Date.now() + delay };
      console.error(`[email-queue] Email failed. Retrying in ${delay}ms:`, error.message);
      setTimeout(() => {
        pendingJobs.push(retryJob);
        processNextJob();
      }, delay);
      return { success: false, jobId: job.id, retrying: true };
    } finally {
      isProcessing = false;
      if (pendingJobs.length) setTimeout(() => processNextJob(), 0);
    }
  };

  module.exports = {
    enqueueEmailJob,
    processNextJob,
    isEmailConfigured: isAppsScriptEmailConfigured,
    isOtpEmailConfigured: isAppsScriptEmailConfigured,
    getQueueStats: () => ({
      queueLength: pendingJobs.length,
      duplicateGuard: queuedJobKeys.size,
    }),
  };
