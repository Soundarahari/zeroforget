"use client";

import { useState } from "react";
import { AlertTriangle, BrainCircuit, Loader2, Send, Sparkles } from "lucide-react";
import type { AppAnalysisResult } from "@/types/zeroforget";
import { todayDateString, type ZeroForgetState } from "@/lib/zeroforget-data";

interface AiAssistantPanelProps {
  state: ZeroForgetState;
}

export function AiAssistantPanel({ state }: AiAssistantPanelProps) {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [analysis, setAnalysis] = useState<AppAnalysisResult | null>(null);
  const [expanded, setExpanded] = useState(false);

  async function runAnalyze(customQuestion?: string) {
    setLoading(true);
    setExpanded(true);
    try {
      const res = await fetch("/api/analyze-app", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: customQuestion,
          nowIso: new Date().toISOString(),
          todayDate: todayDateString(),
          state: {
            reminders: state.reminders,
            vaultItems: state.vaultItems,
            dailyChecks: state.dailyChecks,
            friends: state.friends,
            nudges: state.nudges,
          },
        }),
      });
      const data = (await res.json()) as { analysis?: AppAnalysisResult };
      if (data.analysis) setAnalysis(data.analysis);
    } finally {
      setLoading(false);
    }
  }

  function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    void runAnalyze(question.trim());
  }

  return (
    <div className="mb-4 rounded-3xl border border-zinc-800 bg-gradient-to-br from-zinc-900/90 to-zinc-950 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
            <BrainCircuit className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-white">ZeroForget AI Brain</p>
            <p className="text-[11px] text-zinc-400">
              Analyzes reminders, vault, daily checks &amp; nudges
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void runAnalyze()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-sky-400 disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          Analyze All
        </button>
      </div>

      <form onSubmit={handleAsk} className="mt-2.5 flex gap-2">
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder='Ask AI: "Where is my key?" or "What am I forgetting today?"'
          className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-sky-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-semibold text-white hover:bg-zinc-700 disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>

      {expanded && analysis && (
        <div className="mt-3 space-y-2.5 rounded-2xl border border-zinc-800 bg-zinc-950/90 p-3 text-xs">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-sky-400">
            <span>
              AI Insight ({analysis.engine === "gemini" ? "Gemini 2.5" : "Offline"})
            </span>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="text-zinc-500 hover:text-zinc-300"
            >
              Hide
            </button>
          </div>

          {analysis.quickAnswer && (
            <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-2.5 text-sky-100">
              {analysis.quickAnswer}
            </div>
          )}

          <p className="text-zinc-200">{analysis.summary}</p>

          {analysis.urgentFocus.length > 0 && (
            <div>
              <p className="mb-1 text-[11px] font-bold text-amber-300">
                Focus Right Now:
              </p>
              <ul className="list-inside list-disc space-y-0.5 text-zinc-300">
                {analysis.urgentFocus.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {analysis.forgottenRisks.length > 0 && (
            <div>
              <p className="mb-1 flex items-center gap-1 text-[11px] font-bold text-rose-300">
                <AlertTriangle className="h-3 w-3" />
                Risk of Forgetting:
              </p>
              <ul className="list-inside list-disc space-y-0.5 text-zinc-300">
                {analysis.forgottenRisks.map((risk, idx) => (
                  <li key={idx}>{risk}</li>
                ))}
              </ul>
            </div>
          )}

          {analysis.suggestedAction && (
            <p className="text-[11px] font-semibold text-emerald-300">
              Next step: {analysis.suggestedAction}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
