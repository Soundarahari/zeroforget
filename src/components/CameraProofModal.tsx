"use client";

import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from "lucide-react";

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

function stampCanvas(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D
) {
  const nowText = new Date().toLocaleString();
  ctx.fillStyle = "rgba(9, 9, 11, 0.78)";
  ctx.fillRect(0, canvas.height - 50, canvas.width, 50);
  ctx.fillStyle = "#fbbf24";
  ctx.font = "bold 15px sans-serif";
  ctx.fillText("ZEROFORGET • LIVE PROOF", 14, canvas.height - 28);
  ctx.fillStyle = "#e4e4e7";
  ctx.font = "12px monospace";
  ctx.fillText(nowText, 14, canvas.height - 10);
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
  const [videoReady, setVideoReady] = useState(false);
  const [streamStalled, setStreamStalled] = useState(false);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function acquireStream(): Promise<MediaStream> {
      try {
        return await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode } },
          audio: false,
        });
      } catch {
        return await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }
    }

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setCameraError(
            "In-browser camera stream unavailable. Tap 'Take Live Photo (Phone Camera)' below."
          );
        }
        return;
      }

      try {
        const stream = await acquireStream();
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const video = videoRef.current;
        if (video) {
          video.muted = true;
          video.playsInline = true;
          video.autoplay = true;
          video.setAttribute("muted", "");
          video.setAttribute("playsinline", "");
          video.setAttribute("autoplay", "");
          video.srcObject = stream;
          await video.play().catch(() => undefined);
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            "Live preview could not open. Use 'Take Live Photo (Phone Camera)' below."
          );
        }
      }
    }

    void startCamera();

    // Poll until video frames actually render (mobile browsers often miss onLoadedMetadata)
    const readinessTimer = setInterval(() => {
      const v = videoRef.current;
      if (v && v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
        setVideoReady(true);
        setStreamStalled(false);
      }
    }, 250);

    const stallTimer = setTimeout(() => {
      const v = videoRef.current;
      if (!v || v.videoWidth === 0) {
        setStreamStalled(true);
      }
    }, 3500);

    return () => {
      cancelled = true;
      clearInterval(readinessTimer);
      clearTimeout(stallTimer);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [facingMode]);

  function captureLiveFrame() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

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

  async function handleNativeCameraFile(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      // createImageBitmap handles large 12MP mobile camera photos & EXIF orientation cleanly
      if (typeof createImageBitmap === "function") {
        const bitmap = await createImageBitmap(file);
        const canvas = document.createElement("canvas");
        const maxW = 540;
        const scale = Math.min(1, maxW / bitmap.width);
        canvas.width = Math.round(bitmap.width * scale);
        canvas.height = Math.round(bitmap.height * scale);
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          stampCanvas(canvas, ctx);
          setCapturedUrl(canvas.toDataURL("image/jpeg", 0.68));
        }
        bitmap.close();
        return;
      }
    } catch {
      // Fallback to FileReader + Image
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const maxW = 540;
        const scale = Math.min(1, maxW / img.width);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          stampCanvas(canvas, ctx);
          setCapturedUrl(canvas.toDataURL("image/jpeg", 0.68));
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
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
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm">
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

        <div className="relative min-h-[260px] w-full bg-zinc-900">
          {capturedUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={capturedUrl}
              alt="Captured live proof"
              className="h-72 w-full object-cover"
            />
          ) : cameraError ? (
            <div className="flex h-72 flex-col items-center justify-center gap-3 p-6 text-center">
              <Camera className="h-10 w-10 text-amber-400" />
              <p className="text-xs text-zinc-300">{cameraError}</p>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                onLoadedData={() => setVideoReady(true)}
                onCanPlay={() => setVideoReady(true)}
                onPlaying={() => setVideoReady(true)}
                className="h-72 w-full bg-black object-cover"
              />
              {!videoReady && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-zinc-950/75 p-4 text-center">
                  <Camera className="h-8 w-8 animate-pulse text-amber-400" />
                  <p className="text-xs font-medium text-zinc-200">
                    {streamStalled
                      ? "Live preview blocked on this browser — use the Phone Camera button below!"
                      : "Connecting live camera..."}
                  </p>
                </div>
              )}
            </>
          )}

          <div className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/70 px-3 py-1 text-[11px] font-medium text-emerald-300">
            Live proof • Timestamped
          </div>
        </div>

        <div className="space-y-2.5 p-4">
          {!capturedUrl ? (
            <>
              {!cameraError && (
                <div className="flex items-center justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setVideoReady(false);
                      setStreamStalled(false);
                      setFacingMode((m) =>
                        m === "environment" ? "user" : "environment"
                      );
                    }}
                    className="flex items-center gap-1.5 rounded-xl border border-zinc-700 px-3.5 py-2.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                  >
                    <RefreshCw className="h-4 w-4" />
                    Flip
                  </button>
                  <button
                    type="button"
                    onClick={captureLiveFrame}
                    disabled={!videoReady}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-40"
                  >
                    <Camera className="h-4 w-4" />
                    {videoReady ? "Snap Live Proof" : "Waiting for Video..."}
                  </button>
                </div>
              )}

              {/* Always-available Native Phone Camera trigger */}
              <label className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-amber-500 py-3 text-xs font-extrabold text-zinc-950 hover:bg-amber-400">
                <Smartphone className="h-4 w-4" />
                Take Live Photo (Phone Camera)
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => void handleNativeCameraFile(e)}
                />
              </label>
            </>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setCapturedUrl(null)}
                className="rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
              >
                Retake
              </button>
              <button
                type="button"
                onClick={() => void handleConfirm()}
                disabled={saving}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                {saving ? "Saving Proof..." : "Verify & Mark Completed"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
