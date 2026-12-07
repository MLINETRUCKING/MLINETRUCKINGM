/** Send an email through Resend (free tier: 3,000/month). No-op until RESEND_API_KEY and EMAIL_FROM are set. */
export async function sendEmail(msg: { to: string[]; subject: string; html: string }) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from || msg.to.length === 0) return { skipped: true as const };
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ from, to: msg.to, subject: msg.subject, html: msg.html }),
  });
  if (!res.ok) throw new Error(`Email failed: ${res.status} ${await res.text()}`);
  return { skipped: false as const };
}

type Message = { to: string[]; subject: string; html: string };

/** Send many emails in one go through Resend's batch API (up to 100 per request). */
export async function sendBatch(messages: Message[]) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  const list = messages.filter((m) => m.to.length > 0);
  if (!key || !from || list.length === 0) return { skipped: true as const, sent: 0 };
  let sent = 0;
  for (let i = 0; i < list.length; i += 100) {
    const chunk = list.slice(i, i + 100);
    const res = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify(chunk.map((m) => ({ from, to: m.to, subject: m.subject, html: m.html }))),
    });
    if (!res.ok) throw new Error(`Batch email failed: ${res.status} ${await res.text()}`);
    sent += chunk.length;
  }
  return { skipped: false as const, sent };
}
