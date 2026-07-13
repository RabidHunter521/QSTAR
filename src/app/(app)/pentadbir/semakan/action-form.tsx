"use client";

// Generic client wrapper for this page's per-criterion Server Actions
// (returnCriterionAction, perakukanCriterionAction, adminEditScoreAction),
// wiring any of them via useActionState -- same pattern as the sibling
// ../kelulusan/action-form.tsx: a plain <form action={boundFn}> would return
// void and let any thrown error crash to Next.js's default error boundary
// instead of showing a Bahasa-Melayu message next to the control that
// triggered it.

import { useActionState, type ReactNode } from "react";
import type { SemakanActionState } from "./actions";

const initialActionState: SemakanActionState = {};

type BoundAction = (
  state: SemakanActionState,
  formData: FormData
) => Promise<SemakanActionState>;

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
