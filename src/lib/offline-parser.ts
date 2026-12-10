import type {
  CaptureBucket,
  ContextTag,
  NagLevel,
  ParsedCapture,
  RitualSlot,
  VaultCategory,
} from "@/types/zeroforget";

function parseHourFromText(lower: string): number | null {
  // Matches "8 maniku", "8:30 pm", "8 am", "19:00"
  const manikuMatch = lower.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(?:maniku|mani)/);
  if (manikuMatch) {
    let h = parseInt(manikuMatch[1], 10);
    if (
      (lower.includes("evening") ||
        lower.includes("night") ||
        lower.includes("raathri") ||
        lower.includes("saayangalam") ||
        lower.includes("pm")) &&
      h < 12
    ) {
      h += 12;
    }
    return h;
  }

  const amPmMatch = lower.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)/);
  if (amPmMatch) {
    let h = parseInt(amPmMatch[1], 10);
    const period = amPmMatch[3];
    if (period === "pm" && h < 12) h += 12;
    if (period === "am" && h === 12) h = 0;
    return h;
  }

  return null;
}

export function parseCaptureOffline(
  rawText: string,
  now = new Date(),
  friendNames: string[] = []
): ParsedCapture {
  const cleaned = rawText.trim() || "Quick voice reminder";
  const lower = cleaned.toLowerCase();

  // 1. Detect time offset or target date
  const due = new Date(now.getTime() + 30 * 60 * 1000); // default +30 mins

  const minMatch = lower.match(/(?:in\s+)?(\d{1,3})\s*(?:min|mins|minute|minutes|nimisham)/);
  const hrMatch = lower.match(/(?:in\s+)?(\d{1,2})\s*(?:hr|hrs|hour|hours|mani\s*neram)/);

  if (minMatch) {
    due.setTime(now.getTime() + parseInt(minMatch[1], 10) * 60 * 1000);
  } else if (hrMatch) {
    due.setTime(now.getTime() + parseInt(hrMatch[1], 10) * 60 * 60 * 1000);
  } else {
    const isTomorrow =
      lower.includes("naalaiku") ||
      lower.includes("nalaiku") ||
      lower.includes("tomorrow") ||
      lower.includes("tmrw");

    if (isTomorrow) {
      due.setDate(due.getDate() + 1);
    }

    const explicitHour = parseHourFromText(lower);
    if (explicitHour !== null) {
      due.setHours(explicitHour, 0, 0, 0);
      if (!isTomorrow && due.getTime() <= now.getTime()) {
        due.setDate(due.getDate() + 1);
      }
    } else if (lower.includes("morning") || lower.includes("kaalaila")) {
      due.setHours(8, 30, 0, 0);
    } else if (lower.includes("afternoon") || lower.includes("madhiyam")) {
      due.setHours(13, 30, 0, 0);
    } else if (lower.includes("evening") || lower.includes("saayangalam")) {
      due.setHours(18, 30, 0, 0);
    } else if (lower.includes("night") || lower.includes("tonight") || lower.includes("raathri")) {
      due.setHours(21, 0, 0, 0);
    }
  }

  // 2. Detect friend mention
  const matchedFriend = friendNames.find((name) =>
    lower.includes(name.toLowerCase())
  );

  // 3. Detect money / IOU
  const amountMatch = lower.match(/(?:rs\.?|₹|inr)?\s*(\d{2,6})\s*(?:rs|rupees|₹)?/);
  const amountInr = amountMatch ? parseInt(amountMatch[1], 10) : undefined;

  // 4. Detect bucket & category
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

  // 5. Context tag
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

  // 6. Photo proof requirement
  const requirePhotoProof =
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

  // 7. Nag level
  let nagLevel: NagLevel = "normal";
  if (
    lower.includes("urgent") ||
    lower.includes("must") ||
    lower.includes("critical") ||
    lower.includes("stove") ||
    lower.includes("lock") ||
    lower.includes("medicine")
  ) {
    nagLevel = "critical";
  } else if (requirePhotoProof || matchedFriend) {
    nagLevel = "persistent";
  }

  return {
    bucket,
    title: cleaned.charAt(0).toUpperCase() + cleaned.slice(1),
    rawTranscript: cleaned,
    dueAtIso: due.toISOString(),
    contextTag,
    requirePhotoProof,
    nagLevel,
    vaultCategory,
    ritualSlot,
    personName: matchedFriend,
    amountInr,
    engine: "offline",
  };
}
