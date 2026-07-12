"use client";

import Image from "next/image";
import { useActionState, useState, type FormEvent } from "react";
import { isUpmEmail } from "@/lib/auth/qstar-session";
import { loginAction, type LoginActionState } from "./actions";

const initialState: LoginActionState = {};

const NON_UPM_DOMAIN_ERROR = "Sila gunakan e-mel rasmi UPM (@upm.edu.my).";

export default function LoginPage() {
  const [state, formAction, pending] = useActionState(loginAction, initialState);
  const [clientError, setClientError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "");

    // Client-side domain check so the user sees an immediate error
    // without a round trip. This is a UX convenience only -- the
    // server action re-validates the domain independently and must
    // never be bypassed by skipping this check.
    if (!isUpmEmail(email)) {
      event.preventDefault();
      setClientError(NON_UPM_DOMAIN_ERROR);
      return;
    }

    setClientError(null);
  }

  const errorMessage = clientError ?? state.error ?? null;

  return (
    <main className="auth-page">
      <div className="auth-brand">
        <Image src="/logo.png" alt="Logo UPM" width={192} height={49} priority className="auth-logo" />
      </div>

      <div className="auth-card">
        <h1>Log Masuk Sistem Q-STAR UPM</h1>
        <p className="auth-subtitle">Penarafan Bintang Pengurusan Pentadbiran UPM</p>

        <form action={formAction} onSubmit={handleSubmit} noValidate>
          <div className="auth-field">
            <label htmlFor="email">E-mel</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="nama@upm.edu.my"
              required
            />
          </div>

          <div className="auth-field">
            <label htmlFor="password">Kata laluan</label>
            <input id="password" name="password" type="password" autoComplete="current-password" required />
          </div>

          {errorMessage && (
            <p role="alert" className="auth-error">
              {errorMessage}
            </p>
          )}

          <button type="submit" disabled={pending} className="auth-submit">
            {pending ? "Sedang log masuk..." : "Log masuk"}
          </button>
        </form>
      </div>
    </main>
  );
}
