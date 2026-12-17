"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/field";
import { Input } from "@/components/ui/input";
import { WalkthroughRecorder, type RecordedWalkthrough } from "@/components/walkthrough-recorder";
import { MAX_ID_BYTES, MAX_VIDEO_BYTES } from "@/lib/homecheck/constants";
import { contentTypeForIdFile } from "@/lib/homecheck/media";
import { homeCheckFormSchema } from "@/lib/homecheck/validation";

type Details = {
  adopterName: string;
  adopterEmail: string;
  adopterPhone: string;
  streetAddress: string;
  petName: string;
};

type IdDocument = {
  blob: Blob;
  contentType: string;
  name: string;
};

const emptyDetails: Details = {
  adopterName: "",
  adopterEmail: "",
  adopterPhone: "",
  streetAddress: "",
  petName: "",
};

const steps = ["Your details", "Live walkthrough", "ID or mail"] as const;

function putBlob(url: string, blob: Blob, headers: Record<string, string>, onProgress: (ratio: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [key, value] of Object.entries(headers)) xhr.setRequestHeader(key, value);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(xhr.status === 413 ? "That file is too large." : `Upload failed (${xhr.status}).`));
    };
    xhr.onerror = () => reject(new Error("The upload didn't finish. Check your connection and try again."));
    xhr.send(blob);
  });
}

async function readError(response: Response) {
  try {
    const body = (await response.json()) as { error?: string };
    if (body.error) return body.error;
  } catch {
    /* The server didn't return JSON. */
  }
  return "Something went wrong. Please try again.";
}

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

export function HomeCheckFlow({ code, dateLabel, challenge }: { code: string; dateLabel: string; challenge: string }) {
  const [step, setStep] = useState(0);
  const [details, setDetails] = useState<Details>(emptyDetails);
  const [video, setVideo] = useState<RecordedWalkthrough | null>(null);
  const [idDoc, setIdDoc] = useState<IdDocument | null>(null);
  const [idPreview, setIdPreview] = useState<string | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [receipt, setReceipt] = useState<{ id: string; name: string; pet: string; address: string } | null>(null);
  const idVideoRef = useRef<HTMLVideoElement>(null);
  const idStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    return () => stopStream(idStreamRef.current);
  }, []);

  useEffect(() => {
    return () => {
      if (idPreview) URL.revokeObjectURL(idPreview);
    };
  }, [idPreview]);

  useEffect(() => {
    const element = idVideoRef.current;
    const stream = idStreamRef.current;
    if (!photoOpen || !element || !stream) return;
    element.srcObject = stream;
    element.muted = true;
    element.playsInline = true;
    void element.play().catch(() => undefined);
  }, [photoOpen]);

  function setDetail<K extends keyof Details>(key: K, value: Details[K]) {
    setDetails((current) => ({ ...current, [key]: value }));
  }

  function chooseId(next: IdDocument | null) {
    setIdPreview(next && next.contentType.startsWith("image/") ? URL.createObjectURL(next.blob) : null);
    setIdDoc(next);
  }

  function closeIdCamera() {
    stopStream(idStreamRef.current);
    idStreamRef.current = null;
    setPhotoOpen(false);
  }

  function continueFromDetails(event: FormEvent) {
    event.preventDefault();
    const parsed = homeCheckFormSchema.safeParse(details);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the form and try again.");
      return;
    }
    setDetails(parsed.data);
    setError(null);
    setStep(1);
  }

  async function openIdCamera() {
    setError(null);
    closeIdCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      idStreamRef.current = stream;
      setPhotoOpen(true);
    } catch {
      setError("The camera didn't open. You can upload a photo or PDF instead.");
    }
  }

  async function snapIdPhoto() {
    const element = idVideoRef.current;
    if (!element?.videoWidth) {
      setError("Wait for the camera preview, then take the photo.");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = element.videoWidth;
    canvas.height = element.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(element, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    closeIdCamera();
    if (!blob || blob.size < 32) {
      setError("That photo didn't save. Try again.");
      return;
    }
    if (blob.size > MAX_ID_BYTES) {
      setError("That photo is over the 15 MB limit.");
      return;
    }
    setError(null);
    chooseId({ blob, contentType: "image/jpeg", name: "id-photo.jpg" });
  }

  function onIdFile(file: File | null) {
    if (!file) return;
    const contentType = contentTypeForIdFile(file);
    if (!contentType) {
      setError("Use a JPG, PNG, WEBP, HEIC, or PDF.");
      return;
    }
    if (file.size > MAX_ID_BYTES) {
      setError("That file is over the 15 MB limit.");
      return;
    }
    if (file.size < 32) {
      setError("That file looks empty.");
      return;
    }
    closeIdCamera();
    setError(null);
    chooseId({ blob: file, contentType, name: file.name || "id-document" });
  }

  async function submit() {
    if (!video || !idDoc || uploading) return;
    if (video.blob.size > MAX_VIDEO_BYTES) {
      setError("The walkthrough is over the 50 MB limit. Record a shorter video.");
      setStep(1);
      return;
    }
    const parsed = homeCheckFormSchema.safeParse(details);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the form and try again.");
      setStep(0);
      return;
    }
    setUploading(true);
    setError(null);
    try {
      setProgress("Preparing a private upload…");
      const planned = await fetch("/api/homecheck/upload-urls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challenge,
          videoType: video.contentType,
          idDocType: idDoc.contentType,
        }),
      });
      if (!planned.ok) throw new Error(await readError(planned));
      const plan = (await planned.json()) as {
        grant: string;
        video: { uploadUrl: string; headers: Record<string, string> };
        idDoc: { uploadUrl: string; headers: Record<string, string> };
      };
      setProgress("Uploading walkthrough… 0%");
      await putBlob(plan.video.uploadUrl, video.blob, plan.video.headers, (ratio) => {
        setProgress(`Uploading walkthrough… ${Math.round(ratio * 100)}%`);
      });
      setProgress("Uploading ID or mail… 0%");
      await putBlob(plan.idDoc.uploadUrl, idDoc.blob, plan.idDoc.headers, (ratio) => {
        setProgress(`Uploading ID or mail… ${Math.round(ratio * 100)}%`);
      });
      setProgress("Saving your home check…");
      const saved = await fetch("/api/homecheck/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grant: plan.grant, ...parsed.data }),
      });
      if (!saved.ok) throw new Error(await readError(saved));
      const body = (await saved.json()) as { id: string };
      setReceipt({
        id: body.id,
        name: parsed.data.adopterName,
        pet: parsed.data.petName,
        address: parsed.data.streetAddress,
      });
      setProgress(null);
    } catch (cause) {
      setProgress(null);
      setError(cause instanceof Error ? cause.message : "Something went wrong. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  if (receipt) {
    return (
      <section className="rounded-3xl bg-card p-6 ring-1 ring-foreground/10">
        <p className="text-sm font-semibold tracking-wide text-lagoon uppercase">Sandy Paws Canine Rescue</p>
        <h1 className="mt-2 text-4xl">Home check received</h1>
        <p className="mt-3 text-base leading-7">
          Thanks, {receipt.name}. We have your live walkthrough for {receipt.pet} at {receipt.address}. A staff member
          will review the video and your ID or mail.
        </p>
        <p className="mt-4 text-sm text-muted-foreground">
          Reference <span className="font-medium text-foreground">{receipt.id}</span>
        </p>
        <Button className="mt-6" render={<a href="/homecheck" />}>
          Start another home check
        </Button>
      </section>
    );
  }

  return (
    <div className="grid gap-6 pb-[env(safe-area-inset-bottom)]">
      <div>
        <p className="text-sm font-semibold tracking-wide text-lagoon uppercase">Sandy Paws Canine Rescue</p>
        <h1 className="mt-2 text-4xl">Home check</h1>
        <p className="mt-2 text-base leading-7 text-muted-foreground">
          Record a live walkthrough of the home where the dog or cat will live. Staff review it before adoption.
        </p>
      </div>
      <ol className="grid grid-cols-3 gap-2 text-xs font-medium sm:text-sm">
        {steps.map((label, index) => (
          <li
            key={label}
            className={`rounded-full px-2 py-2 text-center ${index === step ? "bg-[#8f4030] text-[#fff8f4]" : "bg-card text-muted-foreground ring-1 ring-foreground/10"}`}
          >
            {index + 1}. {label}
          </li>
        ))}
      </ol>

      {error ? (
        <p role="alert" className="rounded-xl bg-[#f8e4e0] px-3 py-2 text-sm text-[#8d3328]">
          {error}
        </p>
      ) : null}

      {step === 0 ? (
        <form className="grid gap-4" onSubmit={continueFromDetails}>
          <Field label="Full name">
            <Input
              name="adopterName"
              autoComplete="name"
              value={details.adopterName}
              onChange={(event) => setDetail("adopterName", event.target.value)}
              required
            />
          </Field>
          <Field label="Email">
            <Input
              name="adopterEmail"
              type="email"
              autoComplete="email"
              inputMode="email"
              value={details.adopterEmail}
              onChange={(event) => setDetail("adopterEmail", event.target.value)}
              required
            />
          </Field>
          <Field label="Phone number">
            <Input
              name="adopterPhone"
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              value={details.adopterPhone}
              onChange={(event) => setDetail("adopterPhone", event.target.value)}
              required
            />
          </Field>
          <Field label="Street address" hint="The address this video is verifying.">
            <Input
              name="streetAddress"
              autoComplete="street-address"
              value={details.streetAddress}
              onChange={(event) => setDetail("streetAddress", event.target.value)}
              required
            />
          </Field>
          <Field label="Dog or cat you're applying for">
            <Input
              name="petName"
              autoComplete="off"
              value={details.petName}
              onChange={(event) => setDetail("petName", event.target.value)}
              required
            />
          </Field>
          <Button type="submit" size="lg" className="h-12">
            Continue to the walkthrough
          </Button>
        </form>
      ) : null}

      {step === 1 ? (
        <div className="grid gap-4">
          <WalkthroughRecorder code={code} dateLabel={dateLabel} video={video} onVideo={setVideo} />
          <div className="grid gap-2 sm:flex">
            <Button type="button" variant="outline" size="lg" className="h-12" onClick={() => setStep(0)}>
              Back
            </Button>
            <Button type="button" size="lg" className="h-12" disabled={!video} onClick={() => setStep(2)}>
              Continue to ID or mail
            </Button>
          </div>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="grid gap-4">
          <div>
            <h2 className="text-2xl">ID or a piece of mail</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Take a photo of a photo ID, or a recent piece of mail or utility bill that shows this address. A PDF is
              fine too.
            </p>
          </div>
          <div className="grid gap-2 sm:flex sm:flex-wrap">
            <Button type="button" size="lg" className="h-12" onClick={openIdCamera}>
              Take a photo
            </Button>
            <label className="inline-flex h-12 cursor-pointer items-center justify-center rounded-lg border border-border bg-background px-4 text-sm font-medium">
              Upload an image or PDF
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf,.pdf"
                className="sr-only"
                onChange={(event) => {
                  onIdFile(event.target.files?.[0] ?? null);
                  event.target.value = "";
                }}
              />
            </label>
          </div>
          {photoOpen ? (
            <div className="grid gap-2">
              <video
                ref={idVideoRef}
                autoPlay
                muted
                playsInline
                className="aspect-[3/4] w-full rounded-3xl bg-black object-cover sm:aspect-video"
              />
              <div className="grid gap-2 sm:flex">
                <Button type="button" size="lg" className="h-12" onClick={snapIdPhoto}>
                  Snap photo
                </Button>
                <Button type="button" size="lg" variant="outline" className="h-12" onClick={closeIdCamera}>
                  Close camera
                </Button>
              </div>
            </div>
          ) : null}
          {idDoc ? (
            <div className="rounded-3xl bg-card p-4 ring-1 ring-foreground/10">
              <p className="text-sm font-medium">{idDoc.name}</p>
              {idPreview ? (
                <img src={idPreview} alt="Preview of your ID or mail" className="mt-3 max-h-80 w-full rounded-2xl object-contain" />
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">PDF attached. Staff can open it during review.</p>
              )}
            </div>
          ) : null}
          <p className="rounded-2xl bg-secondary px-4 py-3 text-sm leading-6 text-secondary-foreground">
            Your video and ID/mail are stored privately for Sandy Paws staff verification only and deleted once your home
            check is approved.
          </p>
          {progress ? <p className="text-sm font-medium">{progress}</p> : null}
          <div className="grid gap-2 sm:flex">
            <Button type="button" variant="outline" size="lg" className="h-12" disabled={uploading} onClick={() => setStep(1)}>
              Back
            </Button>
            <Button type="button" size="lg" className="h-12" disabled={!idDoc || uploading} onClick={submit}>
              {uploading ? "Submitting…" : "Submit home check"}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
