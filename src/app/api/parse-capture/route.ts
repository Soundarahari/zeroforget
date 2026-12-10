import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { parseCaptureOffline } from "@/lib/offline-parser";
import { priorityToBehavior, type ParsedCapture, type PriorityLevel } from "@/types/zeroforget";

export async function POST(req: Request) {
  let fallbackText = "";
  let fallbackNow = new Date();
  let fallbackFriends: string[] = [];

  try {
    const body = (await req.json()) as {
      text?: string;
      audioBase64?: string;
      mimeType?: string;
      nowIso?: string;
      friendNames?: string[];
    };

    const now = body.nowIso ? new Date(body.nowIso) : new Date();
    const friendNames = Array.isArray(body.friendNames) ? body.friendNames : [];
    const textInput = (body.text ?? "").trim();
    const audioBase64 = body.audioBase64;
    const rawMime = body.mimeType || "audio/webm";
    const cleanMime = rawMime.split(";")[0].trim() || "audio/webm";

    fallbackText = textInput;
    fallbackNow = now;
    fallbackFriends = friendNames;

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      const fallback = parseCaptureOffline(
        textInput || "Voice note (configure GEMINI_API_KEY for audio transcription)",
        now,
        friendNames
      );
      return NextResponse.json({
        parsed: fallback,
        warning:
          "GEMINI_API_KEY not set — used offline Tanglish keyword parser.",
      });
    }

    const ai = new GoogleGenAI({ apiKey });

    const systemPrompt = `You are ZeroForget's accurate Tanglish (Tamil + English), Tamil, and Indian English voice & memory parser.
Current local ISO timestamp: ${now.toISOString()}.
Known linked friends: ${friendNames.length ? friendNames.join(", ") : "None yet"}.

Audio & Tanglish transcription rules:
- Listen very carefully to the exact spoken words. Expect natural South Indian / Tamil-accented English and code-switched Tanglish:
  e.g. "naalaiku" (tomorrow), "innaiku" (today), "kaalaila" (morning), "madhiyam" (afternoon), "saayangalam" (evening), "raathri" (night), "maniku" (o'clock), "nimisham" (minutes), "pannanum" (must do), "vaanganum" (must buy), "kudukkanum" (must give/return), "thiruppi" (return), "vechiruken" / "vechen" (kept/placed in), "marakkadha" (don't forget).
- Put the faithful transcription of what the user actually said into "rawTranscript".
- Put a short, crystal-clear action summary into "title".
- Convert relative times ("naalaiku 8 maniku", "in 20 mins", "tonight 9", "evening 6") into a valid ISO-8601 timestamp relative to ${now.toISOString()}. If no time is specified for a reminder, default to +30 minutes.
- Choose "priority":
  - "high": urgent, safety/security/health ("lock", "gate", "stove", "gas", "medicine", "key", "passport", "return item", "urgent", "must", or mentions "photo"/"proof")
  - "medium": important tasks, bills, calls, friend promises
  - "low": casual errands or minor notes
- Choose "bucket":
  - "reminder": future task or promise to do
  - "vault": where an object was kept ("blue bag la vechiruken"), parked spot, money IOU, or fleeting idea
  - "daily": recurring daily habit ("daily", "dinamum", "every day")
  - "friend_task": explicitly assigning a reminder to one of the known friends.`;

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
        text: `${systemPrompt}\n\nListen to the audio above, transcribe it accurately (without guessing unrelated words), and return the structured JSON.`,
      });
    } else {
      contents.push({
        text: `${systemPrompt}\n\nUser input: "${textInput}"`,
      });
    }

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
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
            "requirePhotoProof",
            "vaultCategory",
            "ritualSlot",
          ],
        },
      },
    });

    const rawJson = response.text;
    if (!rawJson) {
      throw new Error("Empty response from Gemini");
    }

    const data = JSON.parse(rawJson) as Omit<ParsedCapture, "engine" | "nagLevel">;
    const priority: PriorityLevel = data.priority || "medium";
    const behavior = priorityToBehavior(priority);

    const parsed: ParsedCapture = {
      ...data,
      priority,
      nagLevel: behavior.nagLevel,
      requirePhotoProof: behavior.requirePhotoProof || Boolean(data.requirePhotoProof),
      dueAtIso: Number.isNaN(Date.parse(data.dueAtIso))
        ? new Date(now.getTime() + 30 * 60 * 1000).toISOString()
        : data.dueAtIso,
      engine: "gemini",
    };

    return NextResponse.json({ parsed });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Unknown Gemini error";
    console.error("parse-capture error:", errMsg);
    return NextResponse.json(
      {
        warning: `Gemini audio/text parse fallback (${errMsg})`,
        parsed: parseCaptureOffline(
          fallbackText || "Quick voice reminder",
          fallbackNow,
          fallbackFriends
        ),
      },
      { status: 200 }
    );
  }
}
