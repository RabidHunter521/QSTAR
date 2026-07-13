"use client";

// Generic client wrapper for this page's Server Actions (approveAllAction,
// publishCycleAction), wiring either via useActionState -- same pattern as
// ../semakan/action-form.tsx: a plain <form action={boundFn}> would return
// void and let any thrown error crash to Next.js's default error boundary
// instead of showing a Bahasa-Melayu message next to the button that
// triggered it.

import { useActionState, type ReactNode } from "react";
import type { KelulusanActionState } from "./actions";

const initialActionState: KelulusanActionState = {};

type BoundAction = (
  state: KelulusanActionState,
  formData: FormData
) => Promise<KelulusanActionState>;

type ActionFormProps = {
  action: BoundAction;
  children: ReactNode;
  className?: string;
};

export function ActionForm({ action, children, className }: ActionFormProps) {
  const [state, formAction, pending] = useActionState(action, initialActionState);

  return (
    <form action={formAction} className={className}>
      {children}
      {pending && <span aria-hidden="true">...</span>}
      {state.error && (
        <p role="alert" className="pentadbir-form-error">
          {state.error}
        </p>
      )}
      {state.success && <p className="pentadbir-form-success">{state.success}</p>}
    </form>
  );
}
