"use client";

import { useFormStatus } from "react-dom";
import { reviewHomeCheck } from "@/actions/homechecks";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

function IntentButton({
  intent,
  children,
  variant,
  disabled,
}: {
  intent: string;
  children: string;
  variant?: "outline" | "secondary" | "destructive";
  disabled?: boolean;
}) {
  const { pending, data } = useFormStatus();
  const active = pending && data?.get("intent") === intent;
  return (
    <button
      type="submit"
      name="intent"
      value={intent}
      disabled={disabled || pending}
      className={buttonVariants({ variant, size: "lg", className: "h-12" })}
    >
      {active ? "Saving…" : children}
    </button>
  );
}

export function HomeCheckReview({
  id,
  notes,
  filesDeleted,
}: {
  id: string;
  notes: string;
  filesDeleted: boolean;
}) {
  return (
    <ActionForm action={reviewHomeCheck} className="grid gap-4">
      <input type="hidden" name="id" value={id} />
      <Field label="Reviewer notes" hint="Optional. Saved when you approve or reject.">
        <Textarea name="notes" defaultValue={notes} maxLength={4000} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <IntentButton intent="approve">Approve</IntentButton>
        <IntentButton intent="reject" variant="outline">
          Reject
        </IntentButton>
        <IntentButton intent="approve-delete" variant="secondary">
          Approve & delete files
        </IntentButton>
        <IntentButton intent="delete" variant="destructive" disabled={filesDeleted}>
          Delete ID & Video
        </IntentButton>
      </div>
      {filesDeleted ? <p className="text-sm text-muted-foreground">The video and ID are already deleted.</p> : null}
    </ActionForm>
  );
}
