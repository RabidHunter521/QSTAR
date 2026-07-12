import type { QstarSession } from "../auth/qstar-session";

export type AllowedModule = {
  key: "dashboard" | "pentadbir" | "peneraju" | "ptj";
  label: string;
  href: string;
};

export function getAllowedModules(session: QstarSession): AllowedModule[] {
  const modules: AllowedModule[] = [];

  if (session.roles.includes("pentadbir")) {
    modules.push({ key: "pentadbir", label: "Pentadbir", href: "/pentadbir" });
  }
  if (session.roles.includes("peneraju")) {
    modules.push({ key: "peneraju", label: "Peneraju", href: "/peneraju" });
  }
  if (session.roles.includes("ptj")) {
    modules.push({ key: "ptj", label: "PTJ", href: "/ptj" });
  }

  modules.push({ key: "dashboard", label: "Dashboard Keseluruhan UPM", href: "/dashboard" });

  return modules;
}
