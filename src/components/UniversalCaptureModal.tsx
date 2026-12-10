"use client";

import { useEffect, useRef, useState } from "react";
import {
  BellRing,
  Camera,
  Check,
  Flame,
  Loader2,
  Mic,
  Sparkles,
  Square,
  Users,
  Vault,
  X,
} from "lucide-react";
import {
  priorityToBehavior,
  type CaptureBucket,
  type ParsedCapture,
  type PriorityLevel,
  type RecurrenceRule,
  type UserProfile,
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

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === "undefined") return "audio/webm";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  return candidates.find((c) => MediaRecorder.isTypeSupported(c)) || "";
}

function UniversalCaptureModalInner({
  friends,
  geminiConfigured,
  onClose,
  onSaveParsed,
}: Omit<UniversalCaptureModalProps, "open">) {
  const [inputText, setInputText] = useState("");
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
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
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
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
          tzOffsetMinutes: -new Date().getTimezoneOffset(),
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          friendNames: friends.map((f) => f.display_name),
        }),
      });
      const data = (await res.json()) as {
        parsed: ParsedCapture;
        warning?: string;
      };
      setParsed(data.parsed);
      if (data.parsed?.rawTranscript && !inputText) {
        setInputText(data.parsed.rawTranscript);
      }
      if (data.warning) setWarning(data.warning);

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
    setParsed(null);
    setRecordSeconds(0);

    // Only use noisy browser SpeechRecognition when Gemini audio transcription isn't available
    if (!geminiConfigured) {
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
          // ignore
        }
      }
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setWarning("Microphone access unavailable — type your Tanglish note below.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      const chosenMime = pickSupportedAudioMime();
      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }

        const finalMime = (recorder.mimeType || chosenMime || "audio/webm")
          .split(";")[0]
          .trim();
        const blob = new Blob(chunksRef.current, { type: finalMime });

        if (geminiConfigured && blob.size > 400) {
          const reader = new FileReader();
          reader.onloadend = async () => {
            const result = reader.result as string;
            const base64 = result.split(",")[1];
            // Send clean audio to Gemini without polluted speech-rec text
            await runParse({
              audioBase64: base64,
              mimeType: finalMime,
            });
          };
          reader.readAsDataURL(blob);
        } else if (inputText.trim()) {
          await runParse({ text: inputText });
        } else {
          setWarning(
            "Audio clip was too short or silent. Hold/speak clearly for 1–2 seconds and try again."
          );
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);
      timerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setWarning("Microphone permission denied. You can type Tanglish directly!");
    }
  }

  function stopVoiceCapture() {
    setRecording(false);
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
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

  function handlePrioritySelect(priority: PriorityLevel) {
    if (!parsed) return;
    const behavior = priorityToBehavior(priority);
    setParsed({
      ...parsed,
      priority,
      nagLevel: behavior.nagLevel,
      requirePhotoProof: behavior.requirePhotoProof,
    });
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

  const behavior = parsed ? priorityToBehavior(parsed.priority) : null;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-zinc-800 bg-zinc-950 p-5 text-white shadow-2xl sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500 text-zinc-950">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">Speak &amp; AI Handles It</h2>
              <p className="text-xs text-zinc-400">
                Just speak in Tanglish or English — pick priority after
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

        {/* Voice-first Capture */}
        <div className="space-y-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={recording ? stopVoiceCapture : startVoiceCapture}
              className={`flex flex-1 items-center justify-center gap-2 rounded-2xl py-4 text-sm font-extrabold transition ${
                recording
                  ? "animate-pulse bg-rose-500 text-white"
                  : "bg-amber-500 text-zinc-950 hover:bg-amber-400"
              }`}
            >
              {recording ? (
                <>
                  <Square className="h-4 w-4 fill-current" />
                  Stop ({recordSeconds}s) &amp; Analyze
                </>
              ) : (
                <>
                  <Mic className="h-5 w-5" />
                  Tap to Speak (Tanglish / English)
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

          <div className="flex gap-2">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && inputText.trim() && !parsing) {
                  e.preventDefault();
                  void runParse({ text: inputText });
                }
              }}
              placeholder="Or type anything here (optional)..."
              className="flex-1 rounded-2xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
            />
            <button
              type="button"
              disabled={parsing || !inputText.trim()}
              onClick={() => runParse({ text: inputText })}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-zinc-100 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-white disabled:opacity-40"
            >
              {parsing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Parse
            </button>
          </div>
        </div>

        {parsing && (
          <div className="mt-4 flex items-center justify-center gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 py-4 text-xs font-semibold text-amber-200">
            <Loader2 className="h-4 w-4 animate-spin" />
            Gemini AI is listening &amp; choosing priority...
          </div>
        )}

        {warning && (
          <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            {warning}
          </p>
        )}

        {/* Priority-Driven AI Result Card */}
        {parsed && !parsing && (
          <div className="mt-4 space-y-3.5 rounded-2xl border border-emerald-500/30 bg-zinc-900/90 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                Heard via {parsed.engine === "gemini" ? "Gemini Voice AI" : "Offline Rules"}
              </span>
              <div className="flex gap-1">
                {(
                  [
                    { id: "reminder", label: "Reminder", icon: BellRing },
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

            {parsed.rawTranscript && (
              <p className="rounded-xl bg-zinc-950/80 px-3 py-2 text-xs italic text-zinc-400">
                Heard: &ldquo;{parsed.rawTranscript}&rdquo;
              </p>
            )}

            <input
              type="text"
              value={parsed.title}
              onChange={(e) => setParsed({ ...parsed, title: e.target.value })}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm font-bold text-white focus:border-amber-500 focus:outline-none"
            />

            {/* Priority Selector -> Automatically sets Photo Proof + Alarm Behavior */}
            {(parsed.bucket === "reminder" ||
              parsed.bucket === "friend_task" ||
              parsed.bucket === "daily") && (
              <div className="space-y-2 rounded-2xl border border-zinc-800 bg-zinc-950 p-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Choose Priority Level (auto-sets Alarm &amp; Photo Proof)
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      {
                        id: "low",
                        label: "Low",
                        sub: "Gentle ping",
                        activeClass: "bg-sky-500 text-zinc-950",
                      },
                      {
                        id: "medium",
                        label: "Medium",
                        sub: "Voice Alarm",
                        activeClass: "bg-amber-500 text-zinc-950",
                      },
                      {
                        id: "high",
                        label: "High",
                        sub: "Alarm + Proof",
                        activeClass: "bg-rose-500 text-white",
                      },
                    ] as const
                  ).map((p) => {
                    const active = parsed.priority === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handlePrioritySelect(p.id)}
                        className={`rounded-xl px-2 py-2.5 text-center transition ${
                          active
                            ? p.activeClass
                            : "border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700"
                        }`}
                      >
                        <div className="flex items-center justify-center gap-1 text-xs font-extrabold">
                          {p.id === "high" && <Flame className="h-3.5 w-3.5" />}
                          {p.label}
                        </div>
                        <div className="mt-0.5 text-[10px] opacity-85">
                          {p.sub}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {behavior && (
                  <p className="text-[11px] text-emerald-300">
                    Auto-selected: <strong>{behavior.alarmMode}</strong>
                  </p>
                )}
              </div>
            )}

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
                    Repeat Schedule
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "once", label: "Once" },
                        { id: "weekly", label: "Weekly" },
                        { id: "monthly", label: "Monthly" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setParsed({
                            ...parsed,
                            recurrence: opt.id as RecurrenceRule,
                          })
                        }
                        className={`rounded-xl py-2 text-xs font-bold transition ${
                          parsed.recurrence === opt.id
                            ? "bg-amber-500 text-zinc-950"
                            : "border border-zinc-700 bg-zinc-950 text-zinc-300"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {parsed.bucket === "friend_task" && friends.length > 0 && (
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Assign To Friend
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
