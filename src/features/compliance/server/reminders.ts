import { db } from "@/lib/db.server";
import { sendBatch, sendEmail } from "@/lib/email.server";

import { entries, type Entry } from "./repo";

/** Days before a due date when a driver gets a reminder; overdue items repeat every Monday. */
const DRIVER_DAYS = new Set([60, 30, 14, 7, 1, 0]);

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const when = (d: number) => (d < 0 ? `${-d} day${d === -1 ? "" : "s"} overdue` : d === 0 ? "due today" : `due in ${d} day${d === 1 ? "" : "s"}`);

function list(items: Entry[]) {
  return `<ul style="padding-left:18px;margin:0">${items
    .map((e) => `<li style="margin:4px 0"><b>${esc(e.subjectName)}</b> · ${esc(e.label)} · ${e.dueDate} <span style="color:${e.days < 0 ? "#c0392b" : "#555"}">(${when(e.days)})</span></li>`)
    .join("")}</ul>`;
}

function wrap(title: string, body: string) {
  return `<div style="font-family:Arial,sans-serif;font-size:14px;color:#1c1f1f;max-width:560px">
<p style="font-size:12px;color:#7a8282;margin:0">M-Line Link Operation</p>
<h2 style="font-weight:300;font-size:24px;margin:6px 0 16px">${title}</h2>${body}
<p style="font-size:12px;color:#7a8282;margin-top:24px">Sent automatically by the M-Line console.</p></div>`;
}

/**
 * Daily run: the office (owner + office logins) gets one digest of everything overdue or due in 30 days;
 * each driver with an email gets their own items at 60/30/14/7/1/0 days, and weekly while overdue.
 */
export async function sendReminders(now = new Date()) {
  const owner = await db().user.findFirst({ where: { role: "OWNER" }, select: { id: true } });
  if (!owner) return { office: 0, drivers: 0 };
  const { entries: all } = await entries({ id: owner.id, role: "OWNER" });
  const due = all.filter((e) => e.days <= 30);

  let office = 0;
  if (due.length) {
    const staff = await db().user.findMany({ where: { role: { in: ["OWNER", "OFFICE"] }, active: true }, select: { email: true } });
    const overdue = due.filter((e) => e.days < 0);
    const soon = due.filter((e) => e.days >= 0);
    const r = await sendEmail({
      to: staff.map((s) => s.email),
      subject: `Compliance: ${overdue.length} overdue, ${soon.length} due within 30 days`,
      html: wrap(
        "Compliance reminders",
        (overdue.length ? `<p><b>Overdue</b></p>${list(overdue)}` : "") + (soon.length ? `<p><b>Due within 30 days</b></p>${list(soon)}` : ""),
      ),
    });
    if (!r.skipped) office = 1;
  }

  const monday = now.getUTCDay() === 1;
  const drivers = await db().driver.findMany({
    where: { active: true, email: { not: null } },
    select: { id: true, name: true, email: true, type: true, ownedTrucks: { select: { id: true } }, truckId: true },
  });
  const batch: { to: string[]; subject: string; html: string }[] = [];
  for (const d of drivers) {
    // Owner-operators also get their own truck's inspection and registration reminders.
    const trucks = new Set(d.type === "OWNER_OPERATOR" ? [...d.ownedTrucks.map((t) => t.id), ...(d.truckId ? [d.truckId] : [])] : []);
    const ownsIt = (e: Entry) => (e.subject === "DRIVER" && e.subjectId === d.id) || (e.subject === "TRUCK" && !!e.subjectId && trucks.has(e.subjectId));
    const mine = all.filter((e) => ownsIt(e) && (DRIVER_DAYS.has(e.days) || (e.days < 0 && monday)));
    if (!mine.length) continue;
    batch.push({
      to: [d.email!.trim()],
      subject: mine.some((e) => e.days < 0) ? "Action needed: expired document" : "Reminder: a document is expiring soon",
      html: wrap(`Hi ${esc(d.name.split(" ")[0] ?? d.name)},`, `<p>Please renew and send us a copy:</p>${list(mine)}<p>Reply to this email or send it to the office.</p>`),
    });
  }
  const r = await sendBatch(batch);
  return { office, drivers: r.sent };
}
