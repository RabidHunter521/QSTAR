"use client";

// Generic client wrapper for this page's per-criterion Server Actions
// (returnCriterionAction, approveCriterionAction, adminEditScoreAction,
// publishCycleAction), wiring any of them via useActionState -- same
// pattern as ../criteria/action-form.tsx: a plain <form action={boundFn}>
// would return void and let any thrown error crash to Next.js's default
// error boundary instead of showing a Malay-language message next to
// the control that triggered it.

import { useActionState, type ReactNode } from "react";
import type { ReviewActionState } from "./actions";

const initialActionState: ReviewActionState = {};

type BoundAction = (
  state: ReviewActionState,
  formData: FormData
) => Promise<ReviewActionState>;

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
