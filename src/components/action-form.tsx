"use client";

import { useActionState, type ReactNode } from "react";
import type { ActionState } from "@/lib/validators";

export function ActionForm({
  action,
  children,
  className,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  children: ReactNode;
  className?: string;
}) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className={className}>
      {state.error ? (
        <p role="alert" className="rounded-xl bg-[#f8e4e0] px-3 py-2 text-sm text-[#8d3328]">
          {state.error}
        </p>
      ) : null}
      {children}
    </form>
  );
}
