"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bell,
  Camera,
  Check,
  Loader2,
  Mic,
  Sparkles,
  Square,
  Users,
  Vault,
  X,
} from "lucide-react";
import type {
  CaptureBucket,
  ContextTag,
  NagLevel,
  ParsedCapture,
  RitualSlot,
  UserProfile,
  VaultCategory,
} from "@/types/zeroforget";

interface UniversalCaptureModalProps {
  open: boolean;
  friends: UserProfile[];
  geminiConfigured: boolean;
  onClose: () => void;
  onSaveParsed: (
    parsed: ParsedCapture,
    options: {
      assigneeId?: string;
      escalationBuddyId?: string;
      attachedPhotoUrl?: string;
    }
  ) => Promise<void> | void;
}

const TANGLISH_SAMPLES = [
  "Naalaiku morning 8 maniku Karthik helmet thiruppi kudukkanum, photo proof venum",
  "En house spare key blue bag top zip la vechiruken",
  "Daily night 10 maniku gas stove off check pannanum with photo",
  "Ramesh ku 500rs lunch ku kuduthen",
];

function toLocalDatetimeInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
    d.getDate()
  )}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function UniversalCaptureModal({
  open,
  friends,
  geminiConfigured,
  onClose,
  onSaveParsed,
}: UniversalCaptureModalProps) {
  if (!open) return null;
  return (
    <UniversalCaptureModalInner
      friends={friends}
      geminiConfigured={geminiConfigured}
      onClose={onClose}
      onSaveParsed={onSaveParsed}
    />
  );
}

function UniversalCaptureModalInner({
  friends,
  geminiConfigured,
  onClose,
  onSaveParsed,
}: Omit<UniversalCaptureModalProps, "open">) {
  const [inputText, setInputText] = useState("");
  const [recording, setRecording] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedCapture | null>(null);
  const [assigneeId, setAssigneeId] = useState<string>("");
  const [escalationBuddyId, setEscalationBuddyId] = useState<string>(
    friends[0]?.id ?? ""
  );
  const [attachedPhotoUrl, setAttachedPhotoUrl] = useState<string | undefined>(
    undefined
  );

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const speechRecRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    return () => {
      try {
        speechRecRef.current?.stop();
      } catch {
        // ignore
      }
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  async function runParse(payload: {
    text?: string;
    audioBase64?: string;
    mimeType?: string;
  }) {
    setParsing(true);
    setWarning(null);
    try {
      const res = await fetch("/api/parse-capture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          nowIso: new Date().toISOString(),
          friendNames: friends.map((f) => f.display_name),
        }),
      });
      const data = (await res.json()) as {
        parsed: ParsedCapture;
        warning?: string;
      };
      setParsed(data.parsed);
      if (data.warning) setWarning(data.warning);

      // Auto-select matching friend if mentioned
      if (data.parsed.personName) {
        const match = friends.find((f) =>
          f.display_name
            .toLowerCase()
            .includes(data.parsed.personName!.toLowerCase())
        );
        if (match) {
          if (data.parsed.bucket === "friend_task") {
            setAssigneeId(match.id);
          } else {
            setEscalationBuddyId(match.id);
          }
        }
      }
    } finally {
      setParsing(false);
    }
  }

  async function startVoiceCapture() {
    setWarning(null);
    // Start browser speech preview alongside MediaRecorder when available
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (e: {
          results: ArrayLike<ArrayLike<{ transcript: string }>>;
        }) => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (e: {
          results: ArrayLike<ArrayLike<{ transcript: string }>>;
        }) => void;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.lang = "en-IN";
        rec.interimResults = true;
        rec.continuous = true;
        rec.onresult = (event) => {
          let combined = "";
          for (let i = 0; i < event.results.length; i += 1) {
            combined += `${event.results[i][0].transcript} `;
          }
          setInputText(combined.trim());
        };
        rec.start();
        speechRecRef.current = rec;
      } catch {
        // Continue with audio recorder
      }
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setWarning("Microphone access unavailable — type your Tanglish note below.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });

        // If Gemini is configured, send raw audio so Gemini hears Tanglish natively
        if (geminiConfigured && blob.size > 0) {
          const reader = new FileReader();
          reader.onloadend = async () => {
            const result = reader.result as string;
            const base64 = result.split(",")[1];
            await runParse({
              audioBase64: base64,
              mimeType: blob.type || "audio/webm",
              text: inputText,
            });
          };
          reader.readAsDataURL(blob);
        } else if (inputText.trim()) {
          await runParse({ text: inputText });
        } else {
          setWarning(
            "No speech text captured. Add GEMINI_API_KEY for direct Tanglish audio, or type below."
          );
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setWarning("Microphone permission denied. You can type Tanglish directly!");
    }
  }

  function stopVoiceCapture() {
    setRecording(false);
    try {
      speechRecRef.current?.stop();
    } catch {
      // ignore
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
  }

  function handleVaultPhotoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") {
        setAttachedPhotoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleConfirmSave() {
    if (!parsed) return;
    await onSaveParsed(parsed, {
      assigneeId: parsed.bucket === "friend_task" ? assigneeId : undefined,
      escalationBuddyId:
        parsed.bucket === "reminder" ? escalationBuddyId || undefined : undefined,
      attachedPhotoUrl,
    });
    onClose();
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-zinc-800 bg-zinc-950 p-5 text-white shadow-2xl sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500 text-zinc-950">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">Universal Brain Dump</h2>
              <p className="text-xs text-zinc-400">
                Speak or type in Tanglish, Tamil, or English
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Voice + Text Box */}
        <div className="space-y-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={recording ? stopVoiceCapture : startVoiceCapture}
              className={`flex flex-1 items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold transition ${
                recording
                  ? "animate-pulse bg-rose-500 text-white"
                  : "bg-amber-500 text-zinc-950 hover:bg-amber-400"
              }`}
            >
              {recording ? (
                <>
                  <Square className="h-4 w-4 fill-current" />
                  Stop &amp; Understand Tanglish
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" />
                  Speak in Tanglish / English
                </>
              )}
            </button>

            <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800">
              <Camera className="h-4 w-4 text-sky-400" />
              Photo
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleVaultPhotoPick}
              />
            </label>
          </div>

          {attachedPhotoUrl && (
            <div className="relative overflow-hidden rounded-2xl border border-zinc-800">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={attachedPhotoUrl}
                alt="Attached note"
                className="max-h-36 w-full object-cover"
              />
              <button
                type="button"
                onClick={() => setAttachedPhotoUrl(undefined)}
                className="absolute right-2 top-2 rounded-full bg-black/70 p-1 text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <textarea
            rows={2}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder='e.g. "Naalaiku 8 maniku Karthik helmet thiruppi kudukkanum, photo proof venum"'
            className="w-full rounded-2xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
          />

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-zinc-500">
              Engine:{" "}
              <strong className="text-zinc-300">
                {geminiConfigured ? "Gemini 2.5 Flash" : "Offline Tanglish Parser"}
              </strong>
            </span>
            <button
              type="button"
              disabled={parsing || !inputText.trim()}
              onClick={() => runParse({ text: inputText })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-white disabled:opacity-40"
            >
              {parsing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {parsing ? "Understanding..." : "Smart Parse"}
            </button>
          </div>

          {/* One-tap Tanglish samples */}
          {!parsed && (
            <div className="pt-1">
              <p className="mb-1.5 text-[11px] font-medium text-zinc-500">
                Try a Tanglish example:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {TANGLISH_SAMPLES.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => {
                      setInputText(sample);
                      void runParse({ text: sample });
                    }}
                    className="rounded-lg border border-zinc-800 bg-zinc-900/80 px-2.5 py-1 text-left text-[11px] text-zinc-300 hover:border-amber-500/50 hover:text-amber-300"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {warning && (
          <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            {warning}
          </p>
        )}

        {/* Editable Smart Preview Card */}
        {parsed && (
          <div className="mt-4 space-y-3 rounded-2xl border border-emerald-500/30 bg-zinc-900/90 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                Parsed via {parsed.engine === "gemini" ? "Gemini AI" : "Offline Rules"}
              </span>
              <div className="flex gap-1">
                {(
                  [
                    { id: "reminder", label: "Reminder", icon: Bell },
                    { id: "vault", label: "Vault", icon: Vault },
                    { id: "daily", label: "Daily", icon: Check },
                    { id: "friend_task", label: "Friend", icon: Users },
                  ] as const
                ).map((b) => {
                  const Icon = b.icon;
                  const active = parsed.bucket === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() =>
                        setParsed({ ...parsed, bucket: b.id as CaptureBucket })
                      }
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${
                        active
                          ? "bg-amber-500 text-zinc-950"
                          : "bg-zinc-800 text-zinc-300"
                      }`}
                    >
                      <Icon className="h-3 w-3" />
                      {b.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">
                Action / Note Title
              </label>
              <input
                type="text"
                value={parsed.title}
                onChange={(e) => setParsed({ ...parsed, title: e.target.value })}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm font-medium text-white focus:border-amber-500 focus:outline-none"
              />
            </div>

            {(parsed.bucket === "reminder" || parsed.bucket === "friend_task") && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-400">
                    Remind At
                  </label>
                  <input
                    type="datetime-local"
                    value={toLocalDatetimeInput(parsed.dueAtIso)}
                    onChange={(e) => {
                      const d = new Date(e.target.value);
                      if (!Number.isNaN(d.getTime())) {
                        setParsed({ ...parsed, dueAtIso: d.toISOString() });
                      }
                    }}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-400">
                    Place / Context
                  </label>
                  <select
                    value={parsed.contextTag}
                    onChange={(e) =>
                      setParsed({
                        ...parsed,
                        contextTag: e.target.value as ContextTag,
                      })
                    }
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white"
                  >
                    {[
                      "Anytime",
                      "Leaving Home",
                      "Outside / Store",
                      "At Work",
                      "Home",
                    ].map((tag) => (
                      <option key={tag} value={tag}>
                        {tag}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {parsed.bucket === "vault" && (
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Vault Category
                </label>
                <select
                  value={parsed.vaultCategory}
                  onChange={(e) =>
                    setParsed({
                      ...parsed,
                      vaultCategory: e.target.value as VaultCategory,
                    })
                  }
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white"
                >
                  <option value="object_location">Where I Kept It</option>
                  <option value="parked">Parked Spot</option>
                  <option value="iou">IOU / Money</option>
                  <option value="idea">Fleeting Idea</option>
                  <option value="note">Quick Note</option>
                </select>
              </div>
            )}

            {parsed.bucket === "daily" && (
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Daily Ritual Slot
                </label>
                <select
                  value={parsed.ritualSlot}
                  onChange={(e) =>
                    setParsed({
                      ...parsed,
                      ritualSlot: e.target.value as RitualSlot,
                    })
                  }
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white"
                >
                  <option value="morning">Morning Check</option>
                  <option value="leaving_home">Leaving Home Gate</option>
                  <option value="night">Before Bed Check</option>
                </select>
              </div>
            )}

            {(parsed.bucket === "reminder" ||
              parsed.bucket === "daily" ||
              parsed.bucket === "friend_task") && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2">
                <label className="flex items-center gap-2 text-xs font-medium text-zinc-200">
                  <input
                    type="checkbox"
                    checked={parsed.requirePhotoProof}
                    onChange={(e) =>
                      setParsed({
                        ...parsed,
                        requirePhotoProof: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-emerald-500"
                  />
                  Require Live Photo Proof to Complete
                </label>

                {parsed.bucket === "reminder" && (
                  <select
                    value={parsed.nagLevel}
                    onChange={(e) =>
                      setParsed({
                        ...parsed,
                        nagLevel: e.target.value as NagLevel,
                      })
                    }
                    className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-200"
                  >
                    <option value="normal">Normal Ping</option>
                    <option value="persistent">Persistent Nag</option>
                    <option value="critical">Critical + Voice Alarm</option>
                  </select>
                )}
              </div>
            )}

            {parsed.bucket === "reminder" && friends.length > 0 && (
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Social Escalation Buddy (alerts friend if ignored)
                </label>
                <select
                  value={escalationBuddyId}
                  onChange={(e) => setEscalationBuddyId(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white"
                >
                  <option value="">No escalation buddy</option>
                  {friends.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.display_name} ({f.friend_code})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {parsed.bucket === "friend_task" && friends.length > 0 && (
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Assign Reminder To Friend
                </label>
                <select
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white"
                >
                  <option value="">Select friend...</option>
                  {friends.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.display_name} ({f.friend_code})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={handleConfirmSave}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400"
            >
              <Check className="h-4 w-4" />
              Save to ZeroForget
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
