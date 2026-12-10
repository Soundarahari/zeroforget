"use client";

export function downloadWeeklyWakeupIcs(appUrl = "https://zeroforget.vercel.app/") {
  const now = new Date();
  // Next Monday 09:00 local time
  const next = new Date(now);
  const daysUntilMonday = (8 - next.getDay()) % 7 || 7;
  next.setDate(next.getDate() + daysUntilMonday);
  next.setHours(9, 0, 0, 0);

  const pad = (n: number) => String(n).padStart(2, "0");
  const dtStamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(
    now.getUTCDate()
  )}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(
    now.getUTCSeconds()
  )}Z`;
  const dtStartLocal = `${next.getFullYear()}${pad(next.getMonth() + 1)}${pad(
    next.getDate()
  )}T090000`;

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ZeroForget//Weekly Wakeup//EN",
    "BEGIN:VEVENT",
    `UID:zeroforget-weekly-wakeup-${Date.now()}@zeroforget.vercel.app`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStartLocal}`,
    "DURATION:PT15M",
    "RRULE:FREQ=WEEKLY",
    "SUMMARY:ZeroForget Weekly Wake-Up & Check-In",
    `DESCRIPTION:Open ZeroForget (${appUrl}) to review weekly AI credit renewals, monthly recharges, and pending proofs.`,
    `URL:${appUrl}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT0M",
    "ACTION:DISPLAY",
    "DESCRIPTION:Wake up ZeroForget & check weekly/monthly reminders!",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "zeroforget-weekly-wakeup.ics";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
