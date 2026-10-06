function jsonResponse(value) {
  return ContentService
    .createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(event) {
  const properties = PropertiesService.getScriptProperties();
  const expectedSecret = properties.getProperty("GOOGLE_APPS_SCRIPT_SECRET");
  let payload;
  try {
    payload = JSON.parse(event.postData.contents);
  } catch (error) {
    return jsonResponse({ ok: false, message: "Request body must be valid JSON" });
  }

  if (!expectedSecret || payload.secret !== expectedSecret) {
    return jsonResponse({ ok: false, message: "Unauthorized" });
  }
  if (payload.action !== "send") {
    return jsonResponse({ ok: false, message: "Unsupported action" });
  }
  if (
    typeof payload.to !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.to) ||
    typeof payload.subject !== "string" ||
    typeof payload.text !== "string"
  ) {
    return jsonResponse({ ok: false, message: "Invalid email fields" });
  }

  try {
    return jsonResponse(sendTicketEmail(payload));
  } catch (error) {
    console.error("Email send failed: " + error.message);
    return jsonResponse({
      ok: false,
      message: String(error.message || "Gmail could not send the message").slice(0, 500),
    });
  }
}

function sendTicketEmail(payload) {
  const recipient = String(payload.to || "").trim();
  const plainText = String(payload.text || "").slice(0, 50000);
  const html = String(payload.html || "").slice(0, 100000);
  const replyTo = typeof payload.replyTo === "string" &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.replyTo)
    ? payload.replyTo
    : "";
  const options = {
    name: String(payload.senderName || "TicketDesk").slice(0, 80),
  };
  if (html) options.htmlBody = html;
  if (replyTo) options.replyTo = replyTo;

  let message;
  if (payload.threadId) {
    const thread = GmailApp.getThreadById(String(payload.threadId));
    if (!thread) {
      throw new Error("Saved Gmail thread was not found; refusing to start a new thread");
    }

    const previousMessageIds = new Set(thread.getMessages().map(function (item) {
      return item.getId();
    }));
    thread.reply(recipient, plainText, options);
    const updatedThread = GmailApp.getThreadById(String(payload.threadId));
    if (!updatedThread) throw new Error("Gmail could not retrieve the replied-to thread");
    const messages = updatedThread.getMessages().filter(function (item) {
      return !previousMessageIds.has(item.getId());
    });
    messages.sort(function (left, right) {
      return left.getDate().getTime() - right.getDate().getTime();
    });
    message = messages[messages.length - 1] || null;
    if (!message) {
      console.warn("Thread reply sent, but Gmail did not return its new message object.");
      return {
        ok: true,
        messageId: null,
        threadId: updatedThread.getId(),
        rfcMessageId: null,
        threadSubject: updatedThread.getFirstMessageSubject() || payload.threadSubject || payload.subject,
      };
    }
  } else {
    const subject = String(payload.subject || "").replace(/[\r\n]+/g, " ").slice(0, 250);
    const draft = GmailApp.createDraft(recipient, subject, plainText, options);
    message = draft.send();
  }

  if (!message) throw new Error("Gmail did not return the sent message");
  const thread = message.getThread();
  if (!thread) throw new Error("Gmail sent the message without a retrievable thread");

  return {
    ok: true,
    messageId: message.getId(),
    threadId: thread.getId(),
    rfcMessageId: message.getHeader("Message-ID") || null,
    threadSubject: thread.getFirstMessageSubject() || payload.threadSubject || payload.subject,
  };
}

function pollTicketReplies() {
  const properties = PropertiesService.getScriptProperties();
  const backendUrl = properties.getProperty("TICKET_EMAIL_BACKEND_URL");
  const secret = properties.getProperty("GOOGLE_APPS_SCRIPT_SECRET");
  if (!backendUrl || !secret) {
    throw new Error("Set TICKET_EMAIL_BACKEND_URL and GOOGLE_APPS_SCRIPT_SECRET in Script Properties");
  }

  const threads = GmailApp.search("in:inbox newer_than:14d", 0, 100);
  const now = Date.now();
  properties.getKeys().forEach(function (key) {
    if (!key.startsWith("ticket-email-processed-")) return;
    const processedAt = Number(properties.getProperty(key));
    if (!processedAt || now - processedAt > 30 * 24 * 60 * 60 * 1000) {
      properties.deleteProperty(key);
    }
  });

  threads.forEach(function (thread) {
    thread.getMessages().forEach(function (message) {
      const propertyKey = "ticket-email-processed-" + message.getId();
      if (properties.getProperty(propertyKey)) return;
      const recipients = message.getTo() || "";
      if (!/\+TKT-\d{4}-\d{6}-[a-f0-9]{48}@/i.test(recipients)) return;

      const attachments = [];
      message.getAttachments({ includeInlineImages: false, includeAttachments: true })
        .slice(0, 5)
        .forEach(function (attachment) {
          const bytes = attachment.getBytes();
          if (bytes.length > 5 * 1024 * 1024) return;
          attachments.push({
            name: attachment.getName(),
            mimeType: attachment.getContentType(),
            data: Utilities.base64Encode(bytes),
          });
        });

      const response = UrlFetchApp.fetch(backendUrl, {
        method: "post",
        contentType: "application/json",
        headers: { "X-Ticket-Email-Secret": secret },
        payload: JSON.stringify({
          messageId: message.getId(),
          threadId: message.getThread().getId(),
          from: message.getFrom(),
          to: recipients.split(",").map(function (address) { return address.trim(); }),
          date: message.getDate().toISOString(),
          receivedAt: new Date().toISOString(),
          rfcMessageId: message.getHeader("Message-ID") || "",
          inReplyTo: message.getHeader("In-Reply-To") || "",
          references: message.getHeader("References") || "",
          authenticationResults: message.getHeader("Authentication-Results") || "",
          subject: message.getSubject(),
          text: message.getPlainBody().slice(0, 5000),
          attachments: attachments,
        }),
        muteHttpExceptions: true,
      });

      const status = response.getResponseCode();
      if (status < 200 || status >= 300) {
        throw new Error("Backend rejected an inbound ticket email (HTTP " + status + ")");
      }
      properties.setProperty(propertyKey, String(now));
    });
  });
}

function authorizeTicketEmail() {
  GmailApp.getInboxThreads(0, 1);
  UrlFetchApp.fetch("https://www.google.com/generate_204", { muteHttpExceptions: true });
}

function installReplyPollingTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === "pollTicketReplies") {
      ScriptApp.deleteTrigger(trigger);
    }
  });
  ScriptApp.newTrigger("pollTicketReplies").timeBased().everyMinutes(5).create();
}
