"use client";

// Generic client wrapper for the per-row Server Actions on this page
// (deactivateUserAction, assignCriterionAction, assignPtjUserAction),
// wiring any of them via useActionState -- same pattern as
// ./create-user-form.tsx and
// src/app/(app)/peneraju/[criterionId]/criterion-form.tsx. Introduced
// in fix round 1: these three actions used to be plain
// <form action={boundFn}> submissions with no error surface, which
// both failed to type-check once the actions started returning a
// PentadbirActionState and (before that) let a thrown error crash to
// Next.js's default error boundary instead of showing a Malay-language
// message. Reused across all three per-row action forms rather than
// writing three near-identical wrapper components.

import { useActionState, type ReactNode } from "react";
import type { PentadbirActionState } from "./actions";

const initialActionState: PentadbirActionState = {};

type BoundAction = (
  state: PentadbirActionState,
  formData: FormData
) => Promise<PentadbirActionState>;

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
