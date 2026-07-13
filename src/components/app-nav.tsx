"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Client nav so the current module can be highlighted via usePathname.
// Access control still happens server-side (getAllowedModules + each
// page's own role re-check); this component only renders what it is given.

export function AppNav({ modules }: { modules: { key: string; href: string; label: string }[] }) {
  const pathname = usePathname();

  return (
    <nav className="app-shell-nav" aria-label="Menu utama">
      {modules.map((module) => {
        const active = pathname === module.href || pathname.startsWith(`${module.href}/`);
        return (
          <Link
            key={module.key}
            href={module.href}
            className={active ? "app-nav-active" : undefined}
            aria-current={active ? "page" : undefined}
          >
            {module.label}
          </Link>
        );
      })}
    </nav>
  );
}
