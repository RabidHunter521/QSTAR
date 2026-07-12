"use client";

// Generic client wrapper for this page's Server Actions, wiring any of
// them via useActionState -- same pattern as
// src/app/(app)/pentadbir/criteria/action-form.tsx.

import { useActionState, type ReactNode } from "react";
import type { KriteriaPenerajuActionState } from "./actions";

const initialActionState: KriteriaPenerajuActionState = {};

type BoundAction = (
  state: KriteriaPenerajuActionState,
  formData: FormData
) => Promise<KriteriaPenerajuActionState>;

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
