"use client";

import type { ReminderItem } from "@/types/zeroforget";

function formatIcsLocal(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(
    date.getDate()
  )}T${pad(date.getHours())}${pad(date.getMinutes())}00`;
}

function formatIcsUtcStamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(
    date.getUTCDate()
  )}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(
    date.getUTCSeconds()
  )}Z`;
}

function triggerIcsDownload(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadReminderAlarmIcs(
  rem: ReminderItem,
  origin = "https://zeroforget.vercel.app"
) {
  const due = new Date(rem.due_at);
  const now = new Date();
  const deepLink = `${origin}/?alarm=${encodeURIComponent(rem.id)}`;
  const rruleLine =
    rem.recurrence === "weekly"
      ? ["RRULE:FREQ=WEEKLY"]
      : rem.recurrence === "monthly"
        ? ["RRULE:FREQ=MONTHLY"]
        : [];

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ZeroForget//Reminder Alarm//EN",
    "BEGIN:VEVENT",
    `UID:zeroforget-${rem.id}@zeroforget.vercel.app`,
    `DTSTAMP:${formatIcsUtcStamp(now)}`,
    `DTSTART:${formatIcsLocal(due)}`,
    "DURATION:PT5M",
    ...rruleLine,
    `SUMMARY:ZEROFORGET ALARM: ${rem.title}`,
    `DESCRIPTION:Open ZeroForget (${deepLink}) to snooze or complete${
      rem.require_photo_proof ? " with Live Photo Proof" : ""
    }.`,
    `URL:${deepLink}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT0M",
    "ACTION:DISPLAY",
    `DESCRIPTION:ZeroForget: ${rem.title}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  triggerIcsDownload(`zeroforget-alarm-${rem.id}.ics`, ics);
}

export function downloadWeeklyWakeupIcs(appUrl = "https://zeroforget.vercel.app/") {
  const now = new Date();
  const next = new Date(now);
  const daysUntilMonday = (8 - next.getDay()) % 7 || 7;
  next.setDate(next.getDate() + daysUntilMonday);
  next.setHours(9, 0, 0, 0);

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ZeroForget//Weekly Wakeup//EN",
    "BEGIN:VEVENT",
    `UID:zeroforget-weekly-wakeup-${Date.now()}@zeroforget.vercel.app`,
    `DTSTAMP:${formatIcsUtcStamp(now)}`,
    `DTSTART:${formatIcsLocal(next)}`,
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

  triggerIcsDownload("zeroforget-weekly-wakeup.ics", ics);
}
