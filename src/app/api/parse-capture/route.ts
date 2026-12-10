import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { parseCaptureOffline } from "@/lib/offline-parser";
import {
  priorityToBehavior,
  type ParsedCapture,
  type PriorityLevel,
  type RecurrenceRule,
} from "@/types/zeroforget";

function formatOffset(offsetMinutes: number): string {
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMinutes);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  return `${sign}${hh}:${mm}`;
}

function formatLocalWallClock(now: Date, offsetMinutes: number): string {
  const local = new Date(now.getTime() + offsetMinutes * 60 * 1000);
  const yyyy = local.getUTCFullYear();
  const mon = String(local.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(local.getUTCDate()).padStart(2, "0");
  const hh = String(local.getUTCHours()).padStart(2, "0");
  const min = String(local.getUTCMinutes()).padStart(2, "0");
  return `${yyyy}-${mon}-${dd}T${hh}:${min}:00${formatOffset(offsetMinutes)}`;
}

export async function POST(req: Request) {
  let fallbackText = "";
  let fallbackNow = new Date();
  let fallbackFriends: string[] = [];
  let fallbackTzOffset = 330; // Default IST +05:30

  try {
    const body = (await req.json()) as {
      text?: string;
      audioBase64?: string;
      mimeType?: string;
      nowIso?: string;
      tzOffsetMinutes?: number;
      timeZone?: string;
      friendNames?: string[];
    };

    const now = body.nowIso ? new Date(body.nowIso) : new Date();
    const tzOffsetMinutes =
      typeof body.tzOffsetMinutes === "number" ? body.tzOffsetMinutes : 330;
    const offsetStr = formatOffset(tzOffsetMinutes);
    const localNowWall = formatLocalWallClock(now, tzOffsetMinutes);
    const timeZone = body.timeZone || "Asia/Kolkata";

    const friendNames = Array.isArray(body.friendNames) ? body.friendNames : [];
    const textInput = (body.text ?? "").trim();
    const audioBase64 = body.audioBase64;
    const rawMime = body.mimeType || "audio/webm";
    const cleanMime = rawMime.split(";")[0].trim() || "audio/webm";

    fallbackText = textInput;
    fallbackNow = now;
    fallbackFriends = friendNames;
    fallbackTzOffset = tzOffsetMinutes;

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      const fallback = parseCaptureOffline(
        textInput || "Voice note (configure GEMINI_API_KEY for audio transcription)",
        now,
        friendNames,
        tzOffsetMinutes
      );
      return NextResponse.json({
        parsed: fallback,
        warning:
          "GEMINI_API_KEY not set — used offline Tanglish keyword parser.",
      });
    }

    const ai = new GoogleGenAI({ apiKey });

    const systemPrompt = `You are ZeroForget's accurate Tanglish (Tamil + English), Tamil, and Indian English voice & memory parser.
CRITICAL TIMEZONE RULES:
- The user's local timezone is "${timeZone}" (UTC offset "${offsetStr}").
- Their current local wall-clock time is: ${localNowWall}.
- You MUST format "dueAtIso" in the user's LOCAL wall-clock time WITH the explicit offset "${offsetStr}" (for example: "2026-12-10T17:00:00${offsetStr}"), NEVER end it with "Z" or treat local spoken hours as UTC!
- Examples in ${timeZone} (${offsetStr}):
  - If current local time is 15:53 and user says "5 maniku" or "5 o'clock", 5:00 AM is already past so use 5:00 PM today: "2026-12-10T17:00:00${offsetStr}".
  - If user says "naalaiku morning 8 maniku", use tomorrow 08:00:00${offsetStr}.
  - If user says "in 20 mins", add 20 minutes to ${localNowWall} keeping ${offsetStr}.
  - If no time is mentioned, default to +30 minutes from ${localNowWall} keeping ${offsetStr}.

Known linked friends: ${friendNames.length ? friendNames.join(", ") : "None yet"}.

Audio & Tanglish rules:
- Listen carefully to South Indian / Tamil-accented English and Tanglish: "naalaiku" (tomorrow), "innaiku" (today), "kaalaila" (morning), "madhiyam" (afternoon), "saayangalam" (evening), "raathri" (night), "maniku" (o'clock), "nimisham" (minutes), "vaaram" (week), "maasam" (month), "pannanum" (must do), "vaanganum" (must buy), "kudukkanum" (must give/return), "vechiruken" (kept in).
- Put the faithful transcription of what the user said into "rawTranscript".
- Put a concise action title into "title".
- Choose "recurrence":
  - "weekly": weekly tasks like "AI credit weekly limit renewal", "every Monday/Sunday", "weekly once", "vaaram oru thadava".
  - "monthly": monthly bills/recharges like "monthly mobile recharge", "rent due", "every month 5th", "maasam maasam".
  - "once": one-time tasks.
- Choose "priority":
  - "high": urgent, safety/security/health ("lock", "gate", "stove", "gas", "medicine", "key", "passport", "return item", "urgent", "must", or mentions "photo"/"proof")
  - "medium": important recurring bills/recharges/AI credit resets, calls, friend promises
  - "low": casual errands or minor notes
- Choose "bucket": "reminder" | "vault" | "daily" | "friend_task".`;

    const contents: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    > = [];

    if (audioBase64) {
      contents.push({
        inlineData: {
          mimeType: cleanMime,
          data: audioBase64,
        },
      });
      contents.push({
        text: `${systemPrompt}\n\nListen to the audio above, transcribe it accurately, and return the structured JSON with local offset ${offsetStr}.`,
      });
    } else {
      contents.push({
        text: `${systemPrompt}\n\nUser input: "${textInput}"`,
      });
    }

    const modelsToTry = ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"];
    let rawJson: string | undefined;
    let lastModelErr: unknown;

    for (const modelName of modelsToTry) {
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents,
          config: {
            temperature: 0.1,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                bucket: {
                  type: Type.STRING,
                  enum: ["reminder", "vault", "daily", "friend_task"],
                },
                title: { type: Type.STRING },
                rawTranscript: { type: Type.STRING },
                dueAtIso: { type: Type.STRING },
                contextTag: {
                  type: Type.STRING,
                  enum: [
                    "Leaving Home",
                    "Outside / Store",
                    "At Work",
                    "Home",
                    "Anytime",
                  ],
                },
                priority: {
                  type: Type.STRING,
                  enum: ["low", "medium", "high"],
                },
                recurrence: {
                  type: Type.STRING,
                  enum: ["once", "weekly", "monthly"],
                },
                requirePhotoProof: { type: Type.BOOLEAN },
                vaultCategory: {
                  type: Type.STRING,
                  enum: ["object_location", "iou", "parked", "idea", "note"],
                },
                ritualSlot: {
                  type: Type.STRING,
                  enum: ["morning", "leaving_home", "night"],
                },
                personName: { type: Type.STRING },
                amountInr: { type: Type.NUMBER },
                notes: { type: Type.STRING },
              },
              required: [
                "bucket",
                "title",
                "rawTranscript",
                "dueAtIso",
                "contextTag",
                "priority",
                "recurrence",
                "requirePhotoProof",
                "vaultCategory",
                "ritualSlot",
              ],
            },
          },
        });
        if (response.text) {
          rawJson = response.text;
          break;
        }
      } catch (modelErr) {
        lastModelErr = modelErr;
      }
    }

    if (!rawJson) {
      throw lastModelErr instanceof Error
        ? lastModelErr
        : new Error("AI models unavailable");
    }

    const data = JSON.parse(rawJson) as Omit<ParsedCapture, "engine" | "nagLevel">;
    const priority: PriorityLevel = data.priority || "medium";
    const recurrence: RecurrenceRule = data.recurrence || "once";
    const behavior = priorityToBehavior(priority);

    // Normalize dueAtIso: if Gemini omitted offset/Z, append user's offsetStr before converting to UTC ISO
    let normalizedDue = data.dueAtIso || "";
    if (
      normalizedDue &&
      !normalizedDue.endsWith("Z") &&
      !/[+-]\d{2}:\d{2}$/.test(normalizedDue)
    ) {
      normalizedDue = `${normalizedDue}${offsetStr}`;
    }
    const parsedDateMs = Date.parse(normalizedDue);
    const safeDueIso = Number.isNaN(parsedDateMs)
      ? new Date(now.getTime() + 30 * 60 * 1000).toISOString()
      : new Date(parsedDateMs).toISOString();

    const parsed: ParsedCapture = {
      ...data,
      priority,
      recurrence,
      nagLevel: behavior.nagLevel,
      requirePhotoProof: behavior.requirePhotoProof || Boolean(data.requirePhotoProof),
      dueAtIso: safeDueIso,
      engine: "gemini",
    };

    return NextResponse.json({ parsed });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Unknown Gemini error";
    console.error("parse-capture error:", errMsg);
    return NextResponse.json(
      {
        warning:
          "AI is experiencing high traffic right now — parsed offline cleanly. You can adjust details below.",
        parsed: parseCaptureOffline(
          fallbackText || "Quick voice reminder",
          fallbackNow,
          fallbackFriends,
          fallbackTzOffset
        ),
      },
      { status: 200 }
    );
  }
}
