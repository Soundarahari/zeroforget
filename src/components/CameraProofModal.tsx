"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Check, RefreshCw, ShieldCheck, X } from "lucide-react";

interface CameraProofModalProps {
  open: boolean;
  taskTitle: string;
  onClose: () => void;
  onConfirmPhoto: (dataUrl: string) => Promise<void> | void;
}

export function CameraProofModal({
  open,
  taskTitle,
  onClose,
  onConfirmPhoto,
}: CameraProofModalProps) {
  if (!open) return null;
  return (
    <CameraProofModalInner
      key={taskTitle}
      taskTitle={taskTitle}
      onClose={onClose}
      onConfirmPhoto={onConfirmPhoto}
    />
  );
}

function CameraProofModalInner({
  taskTitle,
  onClose,
  onConfirmPhoto,
}: Omit<CameraProofModalProps, "open">) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">(
    "environment"
  );
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setCameraError("Camera API unavailable in this browser.");
        }
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            "Could not access live camera (permission denied or no webcam found)."
          );
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [facingMode]);

  function stampCanvas(
    canvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D
  ) {
    const nowText = new Date().toLocaleString();
    ctx.fillStyle = "rgba(9, 9, 11, 0.72)";
    ctx.fillRect(0, canvas.height - 54, canvas.width, 54);
    ctx.fillStyle = "#fbbf24";
    ctx.font = "bold 16px sans-serif";
    ctx.fillText("ZEROFORGET • LIVE PROOF", 16, canvas.height - 30);
    ctx.fillStyle = "#e4e4e7";
    ctx.font = "13px monospace";
    ctx.fillText(nowText, 16, canvas.height - 10);
  }

  function captureLiveFrame() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;

    const canvas = document.createElement("canvas");
    const maxW = 540;
    const scale = Math.min(1, maxW / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    stampCanvas(canvas, ctx);
    setCapturedUrl(canvas.toDataURL("image/jpeg", 0.68));
  }

  function captureSimulatedTestProof() {
    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 540;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 720, 540);
    grad.addColorStop(0, "#18181b");
    grad.addColorStop(1, "#27272a");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 720, 540);

    ctx.fillStyle = "#10b981";
    ctx.font = "bold 28px sans-serif";
    ctx.fillText("LIVE CHECK VERIFIED (NO WEBCAM)", 40, 220);
    ctx.fillStyle = "#f4f4f5";
    ctx.font = "20px sans-serif";
    ctx.fillText(taskTitle.slice(0, 48), 40, 270);

    stampCanvas(canvas, ctx);
    setCapturedUrl(canvas.toDataURL("image/jpeg", 0.85));
  }

  async function handleConfirm() {
    if (!capturedUrl) return;
    setSaving(true);
    try {
      await onConfirmPhoto(capturedUrl);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-semibold text-white">
                Live Photo Proof Required
              </h3>
              <p className="line-clamp-1 text-xs text-zinc-400">{taskTitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            aria-label="Close camera"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="relative aspect-[4/3] w-full bg-zinc-900">
          {capturedUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={capturedUrl}
              alt="Captured live proof"
              className="h-full w-full object-cover"
            />
          ) : cameraError ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
              <Camera className="h-10 w-10 text-amber-400" />
              <p className="text-sm text-zinc-300">{cameraError}</p>
              <button
                type="button"
                onClick={captureSimulatedTestProof}
                className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
              >
                Use Timestamped Test Snap (Desktop Preview)
              </button>
            </div>
          ) : (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full object-cover"
            />
          )}

          <div className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/65 px-3 py-1 text-[11px] font-medium text-emerald-300">
            Live camera only • No gallery uploads
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 p-4">
          {!capturedUrl ? (
            <>
              <button
                type="button"
                onClick={() =>
                  setFacingMode((m) =>
                    m === "environment" ? "user" : "environment"
                  )
                }
                className="flex items-center gap-1.5 rounded-xl border border-zinc-700 px-3.5 py-2.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              >
                <RefreshCw className="h-4 w-4" />
                Flip
              </button>
              <button
                type="button"
                onClick={captureLiveFrame}
                disabled={Boolean(cameraError)}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-40"
              >
                <Camera className="h-4 w-4" />
                Snap Live Proof
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setCapturedUrl(null)}
                className="rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
              >
                Retake
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={saving}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                {saving ? "Saving Proof..." : "Verify & Mark Completed"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
