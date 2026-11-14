"use client";

import { useActionState, useState } from "react";
import { importEmail } from "@/actions/applications";
import { SubmitButton } from "@/components/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { SAMPLE_GODADDY_EMAIL } from "@/lib/applications/sample-email";

export function ImportEmailForm() {
  const [raw, setRaw] = useState("");
  const [state, action, pending] = useActionState(importEmail, {});
  return (
    <form action={action} className="grid gap-3">
      <label className="grid gap-1.5 text-sm">
        <span className="font-medium">Paste the GoDaddy email</span>
        <Textarea
          name="raw"
          value={raw}
          onChange={(event) => setRaw(event.target.value)}
          placeholder="Subject: New job form"
          className="min-h-56 font-mono text-sm"
        />
      </label>
      {state.error ? (
        <p role="alert" className="rounded-xl bg-[#f8e4e0] px-3 py-2 text-sm text-[#8d3328]">
          {state.error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingLabel={pending ? "Reading…" : "Reading…"}>Save application</SubmitButton>
        <button
          type="button"
          className="h-10 rounded-lg border border-border bg-white px-3.5 text-sm font-medium"
          onClick={(event) => {
            event.preventDefault();
            setRaw(SAMPLE_GODADDY_EMAIL);
          }}
        >
          Load a sample email
        </button>
      </div>
      <p className="text-sm text-muted-foreground">
        The parser looks for labels such as Name, Email, and “Which dog are you interested in?”. When a real GoDaddy sample arrives, the label list in the parser is the piece to adjust.
      </p>
    </form>
  );
}
