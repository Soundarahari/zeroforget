import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import type {
  AppAnalysisResult,
  DailyCheckItem,
  NudgeItem,
  ReminderItem,
  UserProfile,
  VaultItem,
} from "@/types/zeroforget";

interface AnalyzeBody {
  question?: string;
  nowIso?: string;
  todayDate?: string;
  state: {
    reminders: ReminderItem[];
    vaultItems: VaultItem[];
    dailyChecks: DailyCheckItem[];
    friends: UserProfile[];
    nudges: NudgeItem[];
  };
}

function buildOfflineAnalysis(body: AnalyzeBody): AppAnalysisResult {
  const nowMs = Date.parse(body.nowIso || new Date().toISOString());
  const today = body.todayDate || new Date().toISOString().slice(0, 10);
  const pending = body.state.reminders.filter((r) => r.status !== "completed");
  const overdue = pending.filter((r) => Date.parse(r.due_at) <= nowMs);
  const snoozed = pending.filter((r) => r.snooze_count > 0);
  const unverifiedDaily = body.state.dailyChecks.filter(
    (d) => d.last_completed_date !== today
  );

  const urgentFocus = overdue.slice(0, 3).map((r) => r.title);
  const forgottenRisks = [
    ...snoozed.slice(0, 2).map((r) => `Snoozed ${r.snooze_count}x: ${r.title}`),
    ...unverifiedDaily
      .slice(0, 2)
      .map((d) => `Daily check still pending today: ${d.title}`),
  ];

  let quickAnswer: string | undefined;
  if (body.question?.trim()) {
    const q = body.question.toLowerCase();
    const vaultHit = body.state.vaultItems.find(
      (v) =>
        v.title.toLowerCase().includes(q) ||
        (v.notes || "").toLowerCase().includes(q) ||
        (v.person_name || "").toLowerCase().includes(q)
    );
    const remHit = pending.find((r) => r.title.toLowerCase().includes(q));
    quickAnswer = vaultHit
      ? `Found in Memory Vault: "${vaultHit.title}"${
          vaultHit.notes ? ` (${vaultHit.notes})` : ""
        }.`
      : remHit
        ? `Pending reminder: "${remHit.title}" due ${new Date(
            remHit.due_at
          ).toLocaleString()}.`
        : "No exact match found locally—check your Memory Vault or Reminders tabs.";
  }

  return {
    summary: `${pending.length} pending reminders (${overdue.length} due now), ${unverifiedDaily.length} daily checks left today, and ${body.state.vaultItems.length} saved vault memories.`,
    urgentFocus,
    forgottenRisks,
    quickAnswer,
    suggestedAction:
      overdue.length > 0
        ? `Complete or snooze "${overdue[0].title}" first.`
        : "You're caught up right now!",
    engine: "offline",
  };
}

export async function POST(req: Request) {
  let parsedBody: AnalyzeBody | null = null;
  try {
    parsedBody = (await req.json()) as AnalyzeBody;
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ analysis: buildOfflineAnalysis(parsedBody) });
    }

    const ai = new GoogleGenAI({ apiKey });
    const compactData = {
      nowIso: parsedBody.nowIso || new Date().toISOString(),
      todayDate: parsedBody.todayDate,
      reminders: parsedBody.state.reminders.slice(0, 40).map((r) => ({
        title: r.title,
        raw: r.raw_transcript,
        due_at: r.due_at,
        status: r.status,
        snooze_count: r.snooze_count,
        priority: r.priority || r.nag_level,
        require_photo_proof: r.require_photo_proof,
      })),
      vaultItems: parsedBody.state.vaultItems.slice(0, 40).map((v) => ({
        title: v.title,
        notes: v.notes,
        category: v.category,
        person_name: v.person_name,
        amount_inr: v.amount_inr,
      })),
      dailyChecks: parsedBody.state.dailyChecks.map((d) => ({
        title: d.title,
        slot: d.ritual_slot,
        last_completed_date: d.last_completed_date,
        streak: d.streak,
      })),
      friends: parsedBody.state.friends.map((f) => f.display_name),
      recentNudges: parsedBody.state.nudges.slice(0, 10).map((n) => n.message),
    };

    const prompt = `You are ZeroForget's personal AI memory & productivity analyst.
Analyze ALL of the user's app data below (reminders, memory vault items, daily ritual checks, friends, nudges).
${
  parsedBody.question?.trim()
    ? `User Question (may be in Tanglish or English): "${parsedBody.question.trim()}"`
    : "No specific question — provide a proactive overview of what they need to focus on and anything they might forget."
}

App Data JSON:
${JSON.stringify(compactData)}

Return concise, practical insights:
- summary: 1-2 sentence overview of their current day & memory state.
- urgentFocus: top 1-3 things due soon or overdue.
- forgottenRisks: repeated snoozes, unverified daily checks today (where last_completed_date != todayDate), or pending friend promises.
- quickAnswer: direct answer if User Question was provided (e.g. locating an item from vaultItems, summing IOUs, listing reminders).
- suggestedAction: single concrete next action.`;

    const modelsToTry = ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"];
    let rawText: string | undefined;

    for (const modelName of modelsToTry) {
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: [{ text: prompt }],
          config: {
            temperature: 0.2,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: { type: Type.STRING },
                urgentFocus: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                forgottenRisks: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                quickAnswer: { type: Type.STRING },
                suggestedAction: { type: Type.STRING },
              },
              required: ["summary", "urgentFocus", "forgottenRisks", "suggestedAction"],
            },
          },
        });
        if (response.text) {
          rawText = response.text;
          break;
        }
      } catch {
        // try next fallback model
      }
    }

    if (!rawText) throw new Error("All Gemini models busy");
    const raw = JSON.parse(rawText) as Omit<AppAnalysisResult, "engine">;
    return NextResponse.json({
      analysis: { ...raw, engine: "gemini" } satisfies AppAnalysisResult,
    });
  } catch (err) {
    console.error("analyze-app error:", err);
    if (parsedBody) {
      return NextResponse.json({ analysis: buildOfflineAnalysis(parsedBody) });
    }
    return NextResponse.json(
      { error: "Failed to analyze app data" },
      { status: 500 }
    );
  }
}
