"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { SwitchCamera } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MAX_RECORDING_MS, MAX_VIDEO_BYTES } from "@/lib/homecheck/constants";
import { HOME_CHECK_REASSURANCE } from "@/lib/homecheck/validation";
import {
  type CameraFacing,
  baseMime,
  chooseWalkthroughMime,
  formatRecordingClock,
  recorderOptions,
  walkthroughCameraConstraints,
} from "@/lib/homecheck/media";

export type RecordedWalkthrough = {
  blob: Blob;
  contentType: string;
};

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

function cameraErrorMessage(error: unknown) {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return "Live recording needs a secure https connection. Open this page in Safari or Chrome.";
  }
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Allow the camera and microphone for this site, then open the camera again. The walkthrough has to be recorded live.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No camera or microphone was found on this device.";
  }
  if (typeof MediaRecorder === "undefined") {
    return "This browser can't record video in the page. Use Safari on iPhone or Chrome on Android.";
  }
  return "The camera didn't start. Close other apps using the camera and try again.";
}

function createRecorder(stream: MediaStream, mimeType: string) {
  let last: unknown;
  for (const options of recorderOptions(mimeType)) {
    try {
      return new MediaRecorder(stream, options);
    } catch (error) {
      last = error;
    }
  }
  if (last) throw last;
  return new MediaRecorder(stream);
}

export function WalkthroughRecorder({
  code,
  dateLabel,
  video,
  onVideo,
}: {
  code: string;
  dateLabel: string;
  video: RecordedWalkthrough | null;
  onVideo: (video: RecordedWalkthrough | null) => void;
}) {
  const liveRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const wakeRef = useRef<WakeLockSentinel | null>(null);
  const mimeRef = useRef<string>("video/webm");
  const mountedRef = useRef(true);
  const [facing, setFacing] = useState<CameraFacing>("environment");
  const [phase, setPhase] = useState<"idle" | "opening" | "live" | "recording" | "recorded">(
    video ? "recorded" : "idle",
  );
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [hitLimit, setHitLimit] = useState(false);
  const previewUrl = useMemo(() => (video ? URL.createObjectURL(video.blob) : null), [video]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current) window.clearInterval(timerRef.current);
      const recorder = recorderRef.current;
      if (recorder && recorder.state === "recording") recorder.stop();
      stopStream(streamRef.current);
      wakeRef.current?.release().catch(() => undefined);
    };
  }, []);

  async function openCamera(nextFacing: CameraFacing) {
    stopStream(streamRef.current);
    streamRef.current = null;
    const attempts = [
      walkthroughCameraConstraints(nextFacing),
      { video: { facingMode: { ideal: nextFacing } }, audio: true as const },
      { video: true as const, audio: true as const },
    ];
    let last: unknown;
    for (const constraints of attempts) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        streamRef.current = stream;
        const element = liveRef.current;
        if (element) {
          element.srcObject = stream;
          element.muted = true;
          element.playsInline = true;
          await element.play();
        }
        return;
      } catch (cause) {
        last = cause;
      }
    }
    throw last ?? new Error("camera");
  }

  async function beginPreview(nextFacing: CameraFacing) {
    setError(null);
    setHitLimit(false);
    setPhase("opening");
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new DOMException("Camera unavailable", "NotFoundError");
      }
      await openCamera(nextFacing);
      setPhase("live");
    } catch (cause) {
      setPhase("idle");
      setError(cameraErrorMessage(cause));
    }
  }

  function releaseWakeLock() {
    wakeRef.current?.release().catch(() => undefined);
    wakeRef.current = null;
  }

  function stopRecording(becauseLimit: boolean) {
    if (becauseLimit) setHitLimit(true);
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    releaseWakeLock();
    const recorder = recorderRef.current;
    if (recorder && recorder.state === "recording") recorder.stop();
  }

  async function startRecording() {
    const stream = streamRef.current;
    if (!stream || phase !== "live") return;
    if (typeof MediaRecorder === "undefined") {
      setError("This browser can't record video in the page. Use Safari on iPhone or Chrome on Android.");
      return;
    }
    const mime = chooseWalkthroughMime((type) => MediaRecorder.isTypeSupported(type));
    if (!mime) {
      setError("This browser can't record video in the page. Use Safari on iPhone or Chrome on Android.");
      return;
    }
    setError(null);
    setHitLimit(false);
    setElapsed(0);
    chunksRef.current = [];
    mimeRef.current = mime;
    let recorder: MediaRecorder;
    try {
      recorder = createRecorder(stream, mime);
    } catch {
      setError("This browser couldn't start a recording. Use Safari on iPhone or Chrome on Android.");
      return;
    }
    recorderRef.current = recorder;
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onerror = () => {
      setError("Recording stopped unexpectedly. Please re-record live.");
    };
    recorder.onstop = () => {
      const contentType = baseMime(mimeRef.current) || "video/webm";
      const blob = new Blob(chunksRef.current, { type: contentType });
      stopStream(streamRef.current);
      streamRef.current = null;
      if (!mountedRef.current) return;
      if (blob.size > MAX_VIDEO_BYTES) {
        setPhase("idle");
        setError("This recording is too large to store (over 50 MB). Record a shorter walkthrough.");
        onVideo(null);
        return;
      }
      if (blob.size < 1024) {
        setPhase("idle");
        setError("That recording was empty. Record the walkthrough again.");
        onVideo(null);
        return;
      }
      setPhase("recorded");
      onVideo({ blob, contentType });
    };
    try {
      recorder.start(1000);
    } catch {
      setError("This browser couldn't start a recording. Use Safari on iPhone or Chrome on Android.");
      return;
    }
    setPhase("recording");
    const started = Date.now();
    timerRef.current = window.setInterval(() => {
      const next = Date.now() - started;
      setElapsed(next);
      if (next >= MAX_RECORDING_MS) stopRecording(true);
    }, 200);
    try {
      wakeRef.current = await navigator.wakeLock?.request("screen");
    } catch {
      wakeRef.current = null;
    }
  }

  async function rerecord() {
    onVideo(null);
    setElapsed(0);
    setHitLimit(false);
    await beginPreview(facing);
  }

  async function flip() {
    if (phase === "recording" || phase === "opening") return;
    const next = facing === "environment" ? "user" : "environment";
    setFacing(next);
    await beginPreview(next);
  }

  const instruction = `Start outside showing your house number clearly while saying today's date and code ${code} aloud. Go room by room — we need to see the entire house, not just the common areas.`;
  const showingPreview = Boolean(video && previewUrl && phase === "recorded");

  return (
    <div className="grid gap-4">
      <div className="rounded-3xl bg-[#8f4030] px-4 py-3 text-[#fff8f4]">
        <p className="text-xs font-semibold tracking-wide uppercase">Say this code aloud</p>
        <p className="font-heading text-4xl tracking-[0.22em]">{code}</p>
        <p className="text-sm">{dateLabel} · Eastern Time</p>
      </div>
      <p className="text-sm leading-6">{instruction}</p>
      <p className="text-sm leading-6 text-muted-foreground">{HOME_CHECK_REASSURANCE}</p>
      <p className="text-sm text-muted-foreground">
        Record live in this page. Recording stops at 4:00. Gallery uploads aren&apos;t available for the walkthrough.
      </p>

      <div className="relative overflow-hidden rounded-3xl bg-black ring-1 ring-foreground/10">
        {showingPreview ? (
          <video src={previewUrl ?? undefined} controls playsInline className="aspect-[3/4] w-full bg-black sm:aspect-video" />
        ) : (
          <video
            ref={liveRef}
            autoPlay
            muted
            playsInline
            className="aspect-[3/4] w-full bg-black object-cover sm:aspect-video"
          />
        )}
        {phase === "recording" ? (
          <div className="pointer-events-none absolute inset-x-3 top-3 rounded-2xl bg-black/75 px-3 py-2 text-white">
            <p className="flex items-center gap-2 text-xs font-semibold tracking-wide uppercase">
              <span className="size-2 rounded-full bg-red-500" aria-hidden />
              Recording · say this code
            </p>
            <p className="font-heading text-4xl tracking-[0.22em]">{code}</p>
            <p className="text-sm">{dateLabel}</p>
            <p className={`mt-1 text-sm font-semibold ${elapsed >= MAX_RECORDING_MS - 30_000 ? "text-amber-200" : ""}`}>
              {formatRecordingClock(elapsed)} / 4:00
            </p>
          </div>
        ) : null}
        {phase === "idle" || phase === "opening" ? (
          <div className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-white">
            {phase === "opening" ? "Opening the camera…" : "The camera stays off until you open it."}
          </div>
        ) : null}
      </div>

      {phase === "recording" ? (
        <p className="text-center font-heading text-3xl" aria-live="off">
          {formatRecordingClock(elapsed)} / 4:00
        </p>
      ) : null}
      {hitLimit ? <p className="text-sm text-muted-foreground">Stopped at the 4 minute limit. Preview it below, or re-record live.</p> : null}
      {error ? (
        <p role="alert" className="rounded-xl bg-[#f8e4e0] px-3 py-2 text-sm text-[#8d3328]">
          {error}
        </p>
      ) : null}

      <div className="grid gap-2 sm:flex sm:flex-wrap">
        {phase === "idle" ? (
          <Button type="button" size="lg" className="h-12 w-full sm:w-auto" onClick={() => beginPreview(facing)}>
            Open camera
          </Button>
        ) : null}
        {phase === "live" || phase === "opening" ? (
          <>
            <Button type="button" size="lg" className="h-12 w-full sm:w-auto" disabled={phase !== "live"} onClick={startRecording}>
              Start recording
            </Button>
            <Button type="button" size="lg" variant="outline" className="h-12 w-full sm:w-auto" disabled={phase !== "live"} onClick={flip}>
              <SwitchCamera />
              Flip camera
            </Button>
          </>
        ) : null}
        {phase === "recording" ? (
          <Button type="button" size="lg" className="h-12 w-full sm:w-auto" onClick={() => stopRecording(false)}>
            Stop recording
          </Button>
        ) : null}
        {phase === "recorded" ? (
          <Button type="button" size="lg" variant="outline" className="h-12 w-full sm:w-auto" onClick={rerecord}>
            Re-record live
          </Button>
        ) : null}
      </div>
    </div>
  );
}
