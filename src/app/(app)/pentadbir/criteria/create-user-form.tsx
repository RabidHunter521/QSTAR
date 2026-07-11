"use client";

// Client wrapper for the "create user" form, wiring createUserAction
// (./actions.ts) via useActionState -- same pattern as
// src/app/(app)/peneraju/[criterionId]/criterion-form.tsx -- so
// success/error feedback can be shown without a full page reload.

import { useActionState } from "react";
import type { PentadbirActionState } from "./actions";

const initialActionState: PentadbirActionState = {};

type CreateUserFormProps = {
  createUserAction: (
    state: PentadbirActionState,
    formData: FormData
  ) => Promise<PentadbirActionState>;
};

export function CreateUserForm({ createUserAction }: CreateUserFormProps) {
  const [state, formAction, pending] = useActionState(createUserAction, initialActionState);

  return (
    <form action={formAction} className="pentadbir-create-user-form">
      <div>
        <label htmlFor="email">Emel (@upm.edu.my)</label>
        <input id="email" name="email" type="email" required />
      </div>

      <div>
        <label htmlFor="fullName">Nama penuh</label>
        <input id="fullName" name="fullName" type="text" required />
      </div>

      <div>
        <label htmlFor="temporaryPassword">Kata laluan sementara</label>
        <input
          id="temporaryPassword"
          name="temporaryPassword"
          type="password"
          required
          minLength={8}
        />
      </div>

      <div>
        <label htmlFor="initialRole">Peranan awal</label>
        <select id="initialRole" name="initialRole" defaultValue="peneraju" required>
          <option value="pentadbir">Pentadbir</option>
          <option value="peneraju">Peneraju</option>
          <option value="ptj">PTJ</option>
        </select>
      </div>

      <button type="submit" disabled={pending}>
        {pending ? "Mencipta..." : "Cipta pengguna"}
      </button>

      {state.error && (
        <p role="alert" className="pentadbir-form-error">
          {state.error}
        </p>
      )}
      {state.success && <p className="pentadbir-form-success">{state.success}</p>}
    </form>
  );
}
