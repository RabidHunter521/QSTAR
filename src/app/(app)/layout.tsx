import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getQstarSession } from "@/lib/auth/get-qstar-session";
import { AppShell } from "@/components/app-shell";

// Server-side authentication + access boundary for every authenticated
// route (PRD 8.1: "Akses halaman dan data mesti diperiksa pada
// pelayan"). getQstarSession() resolves roles/assignments from the
// app's own tables (never the auth provider), so this redirect also
// covers the case where a Supabase session exists but has no matching
// active qstar_users row.
export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await getQstarSession();

  if (!session) {
    redirect("/login");
  }

  return <AppShell session={session}>{children}</AppShell>;
}
