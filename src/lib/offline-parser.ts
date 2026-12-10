import {
  priorityToBehavior,
  type CaptureBucket,
  type ContextTag,
  type ParsedCapture,
  type PriorityLevel,
  type RecurrenceRule,
  type RitualSlot,
  type VaultCategory,
} from "@/types/zeroforget";

function parseTimeFromText(
  lower: string,
  localCurrentHour: number,
  localCurrentMinute: number,
  isTomorrow: boolean
): { hour: number; minute: number } | null {
  // Matches "5 maniku", "5:30 maniku", "5 mani"
  const manikuMatch = lower.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(?:maniku|mani)/);
  if (manikuMatch) {
    let h = parseInt(manikuMatch[1], 10);
    const m = manikuMatch[2] ? parseInt(manikuMatch[2], 10) : 0;

    const explicitMorning =
      lower.includes("morning") || lower.includes("kaalaila") || lower.includes("am");
    const explicitEvening =
      lower.includes("evening") ||
      lower.includes("night") ||
      lower.includes("raathri") ||
      lower.includes("saayangalam") ||
      lower.includes("pm");

    if (explicitEvening && h < 12) {
      h += 12;
    } else if (!explicitMorning && h < 12) {
      // If speaking today at 15:53 and user says "5 maniku", 5 AM has passed -> 17:00 (5 PM)
      if (
        !isTomorrow &&
        (h < localCurrentHour || (h === localCurrentHour && m <= localCurrentMinute)) &&
        h + 12 >= localCurrentHour
      ) {
        h += 12;
      }
    }
    return { hour: h, minute: m };
  }

  const amPmMatch = lower.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)/);
  if (amPmMatch) {
    let h = parseInt(amPmMatch[1], 10);
    const m = amPmMatch[2] ? parseInt(amPmMatch[2], 10) : 0;
    const period = amPmMatch[3];
    if (period === "pm" && h < 12) h += 12;
    if (period === "am" && h === 12) h = 0;
    return { hour: h, minute: m };
  }

  return null;
}

export function parseCaptureOffline(
  rawText: string,
  now = new Date(),
  friendNames: string[] = [],
  tzOffsetMinutes = 330 // Default IST +05:30 if caller didn't specify
): ParsedCapture {
  const cleaned = rawText.trim() || "Quick reminder";
  const lower = cleaned.toLowerCase();

  // Work in user's shifted local wall-clock time via UTC getters/setters so server UTC never shifts hours
  const shiftMs = tzOffsetMinutes * 60 * 1000;
  const localNow = new Date(now.getTime() + shiftMs);
  const localDue = new Date(localNow.getTime() + 30 * 60 * 1000);

  const minMatch = lower.match(/(?:in\s+)?(\d{1,3})\s*(?:min|mins|minute|minutes|nimisham)/);
  const hrMatch = lower.match(/(?:in\s+)?(\d{1,2})\s*(?:hr|hrs|hour|hours|mani\s*neram)/);

  if (minMatch) {
    localDue.setTime(localNow.getTime() + parseInt(minMatch[1], 10) * 60 * 1000);
  } else if (hrMatch) {
    localDue.setTime(localNow.getTime() + parseInt(hrMatch[1], 10) * 60 * 60 * 1000);
  } else {
    const isTomorrow =
      lower.includes("naalaiku") ||
      lower.includes("nalaiku") ||
      lower.includes("tomorrow") ||
      lower.includes("tmrw");

    if (isTomorrow) {
      localDue.setUTCDate(localDue.getUTCDate() + 1);
    }

    const explicitTime = parseTimeFromText(
      lower,
      localNow.getUTCHours(),
      localNow.getUTCMinutes(),
      isTomorrow
    );

    if (explicitTime !== null) {
      localDue.setUTCHours(explicitTime.hour, explicitTime.minute, 0, 0);
      if (!isTomorrow && localDue.getTime() <= localNow.getTime()) {
        localDue.setUTCDate(localDue.getUTCDate() + 1);
      }
    } else if (lower.includes("morning") || lower.includes("kaalaila")) {
      localDue.setUTCHours(8, 30, 0, 0);
    } else if (lower.includes("afternoon") || lower.includes("madhiyam")) {
      localDue.setUTCHours(13, 30, 0, 0);
    } else if (lower.includes("evening") || lower.includes("saayangalam")) {
      localDue.setUTCHours(18, 30, 0, 0);
    } else if (lower.includes("night") || lower.includes("tonight") || lower.includes("raathri")) {
      localDue.setUTCHours(21, 0, 0, 0);
    }
  }

  const dueUtc = new Date(localDue.getTime() - shiftMs);

  const matchedFriend = friendNames.find((name) =>
    lower.includes(name.toLowerCase())
  );

  const amountMatch = lower.match(/(?:rs\.?|₹|inr)?\s*(\d{2,6})\s*(?:rs|rupees|₹)?/);
  const amountInr = amountMatch ? parseInt(amountMatch[1], 10) : undefined;

  let recurrence: RecurrenceRule = "once";
  if (
    lower.includes("weekly") ||
    lower.includes("every week") ||
    lower.includes("vaaram") ||
    lower.includes("ai credit") ||
    lower.includes("credit limit") ||
    lower.includes("weekly once")
  ) {
    recurrence = "weekly";
  } else if (
    lower.includes("monthly") ||
    lower.includes("every month") ||
    lower.includes("maasam") ||
    lower.includes("recharge") ||
    lower.includes("rent") ||
    lower.includes("eb bill") ||
    lower.includes("due")
  ) {
    recurrence = "monthly";
  }

  let bucket: CaptureBucket = "reminder";
  let vaultCategory: VaultCategory = "note";
  let ritualSlot: RitualSlot = "leaving_home";

  const isVaultLocation =
    lower.includes("vechiruken") ||
    lower.includes("vechen") ||
    lower.includes("kept in") ||
    lower.includes("put in") ||
    lower.includes("drawer") ||
    lower.includes("cupboard") ||
    lower.includes("locker") ||
    lower.includes("parked") ||
    lower.includes("pillar") ||
    lower.includes("basement");

  const isDaily =
    lower.includes("daily") ||
    lower.includes("dinamum") ||
    lower.includes("every day") ||
    lower.includes("everyday") ||
    lower.includes("routine");

  const isIou =
    (lower.includes("borrowed") ||
      lower.includes("lent") ||
      lower.includes("owe") ||
      lower.includes("kudukkanum") ||
      lower.includes("vaanganum")) &&
    Boolean(amountInr);

  if (isDaily) {
    bucket = "daily";
    if (lower.includes("night") || lower.includes("sleep") || lower.includes("bed")) {
      ritualSlot = "night";
    } else if (lower.includes("morning") || lower.includes("medicine")) {
      ritualSlot = "morning";
    } else {
      ritualSlot = "leaving_home";
    }
  } else if (isVaultLocation) {
    bucket = "vault";
    vaultCategory =
      lower.includes("parked") || lower.includes("pillar") || lower.includes("bike") || lower.includes("car")
        ? "parked"
        : "object_location";
  } else if (isIou && !lower.includes("remind") && !lower.includes("naalaiku") && !lower.includes("tomorrow")) {
    bucket = "vault";
    vaultCategory = "iou";
  } else if (
    matchedFriend &&
    (lower.includes("remind ") || lower.includes("tell ") || lower.includes("assign") || lower.includes("send to"))
  ) {
    bucket = "friend_task";
  } else if (lower.includes("idea:") || lower.includes("thought:")) {
    bucket = "vault";
    vaultCategory = "idea";
  }

  let contextTag: ContextTag = "Anytime";
  if (lower.includes("leaving") || lower.includes("kelambum") || lower.includes("door") || lower.includes("gate")) {
    contextTag = "Leaving Home";
  } else if (lower.includes("store") || lower.includes("shop") || lower.includes("kadai") || lower.includes("buy") || lower.includes("milk")) {
    contextTag = "Outside / Store";
  } else if (lower.includes("office") || lower.includes("work") || lower.includes("meeting")) {
    contextTag = "At Work";
  } else if (lower.includes("home") || lower.includes("veetla") || lower.includes("stove") || lower.includes("gas")) {
    contextTag = "Home";
  }

  const explicitProof =
    lower.includes("proof") ||
    lower.includes("photo") ||
    lower.includes("pic") ||
    lower.includes("lock") ||
    lower.includes("gate") ||
    lower.includes("stove") ||
    lower.includes("gas") ||
    lower.includes("medicine") ||
    lower.includes("tablet") ||
    lower.includes("return") ||
    lower.includes("thiruppi") ||
    lower.includes("helmet");

  let priority: PriorityLevel = "low";
  if (
    lower.includes("urgent") ||
    lower.includes("high") ||
    lower.includes("must") ||
    lower.includes("important") ||
    lower.includes("critical") ||
    explicitProof
  ) {
    priority = "high";
  } else if (
    recurrence !== "once" ||
    matchedFriend ||
    lower.includes("medium") ||
    lower.includes("pay") ||
    lower.includes("call")
  ) {
    priority = "medium";
  }

  const behavior = priorityToBehavior(priority);

  return {
    bucket,
    title: cleaned.charAt(0).toUpperCase() + cleaned.slice(1),
    rawTranscript: cleaned,
    dueAtIso: dueUtc.toISOString(),
    contextTag,
    priority,
    recurrence,
    requirePhotoProof: behavior.requirePhotoProof || explicitProof,
    nagLevel: behavior.nagLevel,
    vaultCategory,
    ritualSlot,
    personName: matchedFriend,
    amountInr,
    engine: "offline",
  };
}
