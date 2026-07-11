import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getAllowedModules } from "@/lib/domain/access";
import type { QstarSession } from "@/lib/auth/qstar-session";
import { createSupabaseAuthProvider } from "@/lib/auth/supabase-auth-provider";

async function logoutAction() {
  "use server";

  const authProvider = createSupabaseAuthProvider();
  await authProvider.signOut();
  redirect("/login");
}

export function AppShell({ session, children }: { session: QstarSession; children: ReactNode }) {
  // Combined menu, not a role switcher (PRD 8.1): every module the
  // session is allowed to see is listed together. Server-side access
  // checks on each module's own page/data are what actually enforce
  // access -- this nav only decides what to show, per PRD 8.1's
  // "menyembunyikan item menu sahaja tidak mencukupi".
  const modules = getAllowedModules(session);

  return (
    <div className="app-shell">
      <header className="app-shell-header">
        <div className="app-shell-brand">
          <Image src="/logo.png" alt="Logo UPM" width={48} height={48} priority className="app-shell-logo" />
          <span className="app-shell-title">Sistem Q-STAR UPM</span>
        </div>

        <nav className="app-shell-nav" aria-label="Menu utama">
          {modules.map((module) => (
            <Link key={module.key} href={module.href}>
              {module.label}
            </Link>
          ))}
        </nav>

        <form action={logoutAction} className="app-shell-account">
          <span className="app-shell-email">{session.email}</span>
          <button type="submit">Log keluar</button>
        </form>
      </header>

      <main className="app-shell-content">{children}</main>
    </div>
  );
}
