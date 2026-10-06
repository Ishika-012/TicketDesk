const escapeHtml = (value = "") =>
  String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);

const renderEmailLayout = ({ preheader, title, content }) => `
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${escapeHtml(preheader)}</div>
  <div style="background:#f4f6f8;padding:32px 12px;font-family:Arial,sans-serif;color:#1f2937">
    <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden">
      <div style="background:#1f4b99;padding:20px 24px;color:#ffffff;font-size:20px;font-weight:700">TicketDesk</div>
      <div style="padding:24px">
        <h1 style="margin:0 0 18px;font-size:22px;line-height:1.3">${escapeHtml(title)}</h1>
        ${content}
      </div>
      <div style="padding:16px 24px;background:#f9fafb;color:#6b7280;font-size:12px">This is an automated ticket update.</div>
    </div>
  </div>`;

const renderTicketEmail = ({ ticketNumber, subject, message, status }) =>
  renderEmailLayout({
    preheader: `${ticketNumber}: ${subject}`,
    title: "Ticket update",
    content: `
      <p style="margin:0 0 8px"><strong>Ticket:</strong> ${escapeHtml(ticketNumber)}</p>
      <p style="margin:0 0 20px"><strong>Subject:</strong> ${escapeHtml(subject)}</p>
      <div style="font-size:15px;line-height:1.6;white-space:normal">${escapeHtml(message).replace(/\r?\n/g, "<br>")}</div>
      ${status ? `<p style="margin:20px 0 0"><strong>Current status:</strong> ${escapeHtml(status)}</p>` : ""}
      <p style="margin:20px 0 0;color:#6b7280;font-size:13px">Reply directly to this email to continue the conversation.</p>
    `,
  });

const renderOtpEmail = ({ action, otp }) =>
  renderEmailLayout({
    preheader: `Your TicketDesk code to ${action}`,
    title: "Your verification code",
    content: `
      <p style="font-size:15px;line-height:1.6">Use this code to ${escapeHtml(action)}:</p>
      <p style="margin:20px 0;padding:16px;background:#f3f4f6;border-radius:6px;text-align:center;font-size:28px;font-weight:700;letter-spacing:6px">${escapeHtml(otp)}</p>
      <p style="font-size:14px;color:#4b5563">This code expires in 5 minutes. If you did not request it, you can ignore this email.</p>
    `,
  });

module.exports = { renderTicketEmail, renderOtpEmail };
