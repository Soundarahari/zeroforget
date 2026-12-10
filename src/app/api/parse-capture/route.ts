import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { parseCaptureOffline } from "@/lib/offline-parser";
import type { ParsedCapture } from "@/types/zeroforget";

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
    const mimeType = body.mimeType || "audio/webm";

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

    const systemPrompt = `You are ZeroForget's multilingual Tanglish (Tamil + English), Tamil, and English smart memory parser.
Current local ISO timestamp: ${now.toISOString()}.
Known linked friends: ${friendNames.length ? friendNames.join(", ") : "None provided"}.

Understand natural Tanglish phrases like:
- "Naalaiku morning 8 maniku Karthik ku helmet thiruppi kudukkanum, photo proof venum" -> reminder (or friend_task if meant for friend), due tomorrow 08:00, requirePhotoProof=true, personName="Karthik"
- "En house spare key blue bag la vechiruken" -> vault, vaultCategory="object_location", title="Spare key kept in blue bag"
- "Basement pillar B4 la bike park pannen" -> vault, vaultCategory="parked"
- "Ramesh ku 500rs kudukkanum" -> vault (iou) if no reminder time, or reminder if time/return action mentioned
- "Daily night door lock check pannanum with photo" -> daily, ritualSlot="night", requirePhotoProof=true
- "In 15 mins gas stove off pannanum" -> reminder, due +15 mins, nagLevel="critical", requirePhotoProof=true

Rules:
1. Convert relative Tanglish/English time ("naalaiku", "innaiku evening", "in 20 mins", "8 maniku") into a valid ISO-8601 timestamp relative to ${now.toISOString()}. If no time is given for a reminder, default to +30 minutes.
2. Write a crisp, clear English/Tanglish action title while preserving the exact heard words in rawTranscript.
3. Set requirePhotoProof=true whenever physical verification helps ("lock", "stove", "medicine", "return item", "proof", "photo", "pic", "clean").
4. Choose bucket carefully:
   - "reminder": future task or promise to do
   - "vault": where something is kept, parked vehicle, IOU/money record, or fleeting thought
   - "daily": recurring daily habit/check ("daily", "dinamum", "every day")
   - "friend_task": explicitly assigning/reminding one of the known friends.`;

    const contents: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    > = [];

    if (audioBase64) {
      contents.push({
        inlineData: {
          mimeType,
          data: audioBase64,
        },
      });
      contents.push({
        text: textInput
          ? `${systemPrompt}\n\nTranscribe this Tanglish/Tamil/English voice audio and parse it. Extra text hint: "${textInput}"`
          : `${systemPrompt}\n\nTranscribe this Tanglish/Tamil/English voice audio accurately and parse it into structured JSON.`,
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
            requirePhotoProof: { type: Type.BOOLEAN },
            nagLevel: {
              type: Type.STRING,
              enum: ["normal", "persistent", "critical"],
            },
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
            "requirePhotoProof",
            "nagLevel",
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

    const data = JSON.parse(rawJson) as Omit<ParsedCapture, "engine">;
    const parsed: ParsedCapture = {
      ...data,
      dueAtIso: Number.isNaN(Date.parse(data.dueAtIso))
        ? new Date(now.getTime() + 30 * 60 * 1000).toISOString()
        : data.dueAtIso,
      engine: "gemini",
    };

    return NextResponse.json({ parsed });
  } catch (err) {
    console.error("parse-capture error:", err);
    return NextResponse.json(
      {
        warning: "Gemini parsing failed; used offline Tanglish parser.",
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
