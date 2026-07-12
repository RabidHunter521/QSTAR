"use client";

// Generic useActionState wrapper for this page's two Server Actions
// (createPenerajuAction, saveAccessAction), same pattern as
// ../criteria/action-form.tsx, so a thrown BM error surfaces next to
// the control instead of crashing to Next.js's default error boundary.

import { useActionState, type ReactNode } from "react";
import type { PenerajuActionState } from "./actions";

const initialActionState: PenerajuActionState = {};

type BoundAction = (
  state: PenerajuActionState,
  formData: FormData,
) => Promise<PenerajuActionState>;

export function AccessForm({
  action,
  children,
  className,
}: {
  action: BoundAction;
  children: ReactNode;
  className?: string;
}) {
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
