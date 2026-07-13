# Q-STAR UPM UI/UX Revamp (Phases 1–4) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform the visually blank Q-STAR app into a friendly, professional staff tool via a CSS design-token refresh — spec Phases 1–4 of `docs/superpowers/specs/2026-07-13-ui-ux-revamp-design.md`.

**Architecture:** All styling stays in `src/app/globals.css`, rebuilt around CSS custom properties and a small component-class layer (`.btn`, `.chip`, `.card`, `.data-table`, `.alert`). Markup changes are limited to: a new `StatusChip` component, a client `AppNav` (active state), a client `RankingTable` (search), a `StarDistributionChart`, restyled `DashboardCards`, and the pentadbir hub page. Everything else is restyled purely through CSS on class names the markup already carries (≈20 `pentadbir-*` classes currently have no CSS at all).

**Tech Stack:** Next.js 16 App Router (server components), plain CSS, `lucide-react` 1.24.0 (already installed — the ONLY icon source), Vitest, Playwright.

## Global Constraints

- **No new dependencies.** `package.json` must not change. Icons only from `lucide-react` (already a dependency).
- **System fonts only** — keep the existing `-apple-system, …` stack.
- **Top-bar navigation kept** (no sidebar).
- **Never change visible Malay text.** E2E tests select by role/label/text (e.g. `getByLabel("E-mel")`, button names "Luluskan Semua", "Terbitkan", "Pulangkan", "Perakukan", status words "Draf"/"Dihantar"/"Diluluskan"/"Dipulangkan"/"Dikembalikan"/"Dikunci", counts like "6 PTJ"). Adding wrapper elements/classes is safe; changing or removing text is not.
- **Never remove existing class names** — add classes alongside; CSS may restyle existing names.
- **Terbitkan button stays enabled** even when criteria are incomplete — the e2e publish-rejection test clicks it and asserts the server error. Communicate readiness with a progress bar instead.
- **Verification commands** (run from repo root):
  - Typecheck: `npx tsc --noEmit` → expect exit 0, no output
  - Unit tests: `npm test` → expect all pass
  - E2E (only in final task; needs dev server + seeded DB): `npm run test:e2e`
- **Browser verification:** dev server is `npm run dev` on port 3000 (launch config `qstar-dev`). Log in as `pentadbir@upm.edu.my` / password from `SEED_PENTADBIR_PASSWORD` in `.env.local`.
- **Commits:** one per task, message prefix `UI Phase <n>:`.

## File Map

| File | Action | Task |
|---|---|---|
| `src/app/globals.css` | Rewrite incrementally (tokens → primitives → sections) | 1, 2, 4–12 |
| `src/components/status-chip.tsx` | Create | 3 |
| `src/components/status-chip.test.tsx` — colocated, matching existing `src/lib/**/*.test.ts` pattern | Create | 3 |
| `src/components/app-nav.tsx` | Create (client) | 4 |
| `src/components/app-shell.tsx` | Modify (use AppNav, user chip, footer) | 4 |
| `src/app/(app)/pentadbir/page.tsx` | Modify (action cards + stat row) | 5 |
| `src/components/dashboard-cards.tsx` | Modify (icon + accent + optional progress) | 6 |
| `src/app/(app)/dashboard/page.tsx` | Modify (cards config, chart, ranking table extraction) | 6, 7, 8 |
| `src/components/star-distribution-chart.tsx` | Create | 7 |
| `src/components/ranking-table.tsx` | Create (client) | 8 |
| `src/app/(app)/pentadbir/semakan/page.tsx` | Modify (StatusChip) | 9 |
| `src/app/(app)/pentadbir/kelulusan/page.tsx` | Modify (StatusChip, progress bar) | 10 |
| `src/app/(app)/peneraju/page.tsx` | Modify (StatusChip) | 11 |
| `src/app/(auth)/login/page.tsx` + `src/app/(app)/ptj/page.tsx` + C1/C2 pages | CSS-only (no markup edits) | 12 |

---

### Task 1: Design tokens + base layer

**Files:**
- Modify: `src/app/globals.css:1-25` (replace the reset/base block; leave everything below untouched for now)

**Interfaces:**
- Produces: CSS custom properties on `:root` used by every later task — exact names: `--c-primary`, `--c-primary-strong`, `--c-primary-soft`, `--c-primary-surface`, `--c-bg`, `--c-surface`, `--c-ink`, `--c-muted`, `--c-line`, `--c-gold`, `--c-gold-surface`, `--c-danger`, `--c-danger-surface`, `--c-info`, `--c-info-surface`, `--c-warn`, `--c-warn-surface`, `--c-ok`, `--c-ok-surface`, `--radius-sm`, `--radius-md`, `--radius-lg`, `--shadow-sm`, `--shadow-md`, `--transition`.

- [ ] **Step 1: Replace the base block (lines 1–25) of `globals.css`**

```css
/* ==== Design tokens ==================================================== */

:root {
  /* Brand — UPM maroon with tints */
  --c-primary: #6d1a36;
  --c-primary-strong: #4c1024;
  --c-primary-soft: #9a3654;
  --c-primary-surface: #f6e9ee;

  /* Warm neutrals (slightly warm-grey to sit under maroon) */
  --c-bg: #f8f6f7;
  --c-surface: #ffffff;
  --c-ink: #261f22;
  --c-muted: #6b5c63;
  --c-line: #e6dfe2;

  /* Bintang gold */
  --c-gold: #b8860b;
  --c-gold-surface: #fdf6e3;

  /* Status colours */
  --c-danger: #b3261e;
  --c-danger-surface: #fdecea;
  --c-info: #1d4ed8;
  --c-info-surface: #e8eefc;
  --c-warn: #92400e;
  --c-warn-surface: #fdf0dd;
  --c-ok: #1e6b3e;
  --c-ok-surface: #e3f2e8;

  /* Shape & motion */
  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 14px;
  --shadow-sm: 0 1px 3px rgba(31, 42, 38, 0.08);
  --shadow-md: 0 4px 16px rgba(31, 42, 38, 0.1);
  --transition: 150ms ease;
}

* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

html,
body {
  height: 100%;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  font-size: 16px;
  line-height: 1.5;
  color: var(--c-ink);
  background-color: var(--c-bg);
}

h1 {
  font-size: 1.75rem;
  letter-spacing: -0.02em;
  color: var(--c-primary-strong);
}

h2 {
  font-size: 1.125rem;
  letter-spacing: -0.01em;
}

a {
  color: inherit;
  text-decoration: none;
}

button {
  font: inherit;
  cursor: pointer;
}

:focus-visible {
  outline: 2px solid var(--c-primary-soft);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }
}
```

- [ ] **Step 2: Replace remaining hard-coded colors below the base block with tokens**

Throughout the rest of `globals.css`, apply these exact substitutions (find/replace):
- `#00573f` → `var(--c-primary)`
- `#b3261e` → `var(--c-danger)`
- `#fdecea` → `var(--c-danger-surface)`
- `#1e6b3e` → `var(--c-ok)`
- `#333` → `var(--c-ink)`
- `#666`, `#555` → `var(--c-muted)`
- `#e2e2e2`, `#ccc`, `#ddd`, `#eee` → `var(--c-line)`
- `#f4f5f7` → `var(--c-bg)`
- `border-radius: 8px` → `border-radius: var(--radius-md)` ; `border-radius: 6px` → `border-radius: var(--radius-sm)`

Do NOT change the `.star-band-*` Excel-matching colors.

- [ ] **Step 3: Verify**

Run: `npx tsc --noEmit` → exit 0. Load http://localhost:3000/dashboard in the browser — page background is now off-white `#f6f8f7`, headings dark green, no layout breakage.

- [ ] **Step 4: Commit**

```bash
git add src/app/globals.css
git commit -m "UI Phase 1: design tokens and base layer"
```

---

### Task 2: Component primitives (CSS only)

**Files:**
- Modify: `src/app/globals.css` (append a "Primitives" section directly under the token/base block)

**Interfaces:**
- Produces class names used by all later tasks: `.btn`, `.btn-primary`, `.btn-secondary`, `.btn-danger`, `.card`, `.chip`, `.chip-draft`, `.chip-info`, `.chip-warn`, `.chip-ok`, `.chip-solid`, `.data-table`, `.alert`, `.alert-error`, `.alert-success`, `.page-header`, `.page-context`, `.progress`, `.progress-fill`, `.empty-state`.

- [ ] **Step 1: Append the primitives section to `globals.css`**

```css
/* ==== Primitives ======================================================= */

.btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 18px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  font-size: 0.9375rem;
  font-weight: 600;
  transition: background-color var(--transition), border-color var(--transition), box-shadow var(--transition);
}

.btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.btn-primary {
  background-color: var(--c-primary);
  color: #fff;
}

.btn-primary:hover:not(:disabled) {
  background-color: var(--c-primary-soft);
}

.btn-secondary {
  background-color: var(--c-surface);
  color: var(--c-primary);
  border-color: var(--c-line);
}

.btn-secondary:hover:not(:disabled) {
  border-color: var(--c-primary-soft);
  background-color: var(--c-primary-surface);
}

.btn-danger {
  background-color: var(--c-danger);
  color: #fff;
}

.card {
  background-color: var(--c-surface);
  border: 1px solid var(--c-line);
  border-radius: var(--radius-lg);
  padding: 20px 24px;
  box-shadow: var(--shadow-sm);
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 0.8125rem;
  font-weight: 600;
  white-space: nowrap;
}

.chip-draft {
  background-color: var(--c-bg);
  color: var(--c-muted);
  border: 1px solid var(--c-line);
}

.chip-info {
  background-color: var(--c-info-surface);
  color: var(--c-info);
}

.chip-warn {
  background-color: var(--c-warn-surface);
  color: var(--c-warn);
}

.chip-ok {
  background-color: var(--c-ok-surface);
  color: var(--c-ok);
}

.chip-solid {
  background-color: var(--c-primary);
  color: #fff;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  background-color: var(--c-surface);
  font-variant-numeric: tabular-nums;
}

.data-table th,
.data-table td {
  text-align: left;
  padding: 10px 12px;
  border-bottom: 1px solid var(--c-line);
}

.data-table thead th {
  position: sticky;
  top: 0;
  background-color: var(--c-primary-surface);
  color: var(--c-primary-strong);
  font-size: 0.8125rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  z-index: 1;
}

.data-table tbody tr:nth-child(even) {
  background-color: var(--c-bg);
}

.data-table tbody tr:hover {
  background-color: var(--c-primary-surface);
}

.alert {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 12px 16px;
  border-radius: var(--radius-sm);
  font-size: 0.9375rem;
  margin: 8px 0;
}

.alert-error {
  background-color: var(--c-danger-surface);
  color: var(--c-danger);
}

.alert-success {
  background-color: var(--c-ok-surface);
  color: var(--c-ok);
}

.page-header {
  margin-bottom: 24px;
}

.page-context {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  color: var(--c-muted);
  font-size: 0.9375rem;
}

.progress {
  width: 100%;
  max-width: 420px;
  height: 10px;
  border-radius: 999px;
  background-color: var(--c-line);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  border-radius: 999px;
  background-color: var(--c-primary);
  transition: width var(--transition);
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 40px 16px;
  text-align: center;
  color: var(--c-muted);
}

.empty-state svg {
  color: var(--c-line);
}
```

- [ ] **Step 2: Verify + commit**

Run: `npx tsc --noEmit` → exit 0 (CSS-only, nothing consumes the classes yet — no visual change expected).

```bash
git add src/app/globals.css
git commit -m "UI Phase 1: component primitive classes"
```

---

### Task 3: StatusChip component (TDD)

**Files:**
- Create: `src/components/status-chip.tsx`
- Create: `src/components/status-chip.test.tsx`

**Interfaces:**
- Produces: `StatusChip({ status, children }: { status: string; children: ReactNode })` — maps a raw workflow status (`draft | submitted | returned | approved | locked | published`) to a `.chip chip-*` class; the caller supplies the visible label as children (labels differ per page and must not change).

- [ ] **Step 1: Write the failing test** (`src/components/status-chip.test.tsx`)

```tsx
// @vitest-environment node
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { StatusChip } from "./status-chip";

describe("StatusChip", () => {
  it.each([
    ["draft", "chip-draft"],
    ["submitted", "chip-info"],
    ["returned", "chip-warn"],
    ["approved", "chip-ok"],
    ["locked", "chip-solid"],
    ["published", "chip-solid"],
  ])("maps %s to %s", (status, expectedClass) => {
    const html = renderToStaticMarkup(<StatusChip status={status}>Label</StatusChip>);
    expect(html).toContain(expectedClass);
    expect(html).toContain("Label");
  });

  it("falls back to chip-draft for unknown statuses", () => {
    const html = renderToStaticMarkup(<StatusChip status="whatever">X</StatusChip>);
    expect(html).toContain("chip-draft");
  });
});
```

- [ ] **Step 2: Run test — expect FAIL** (`Cannot find module './status-chip'`)

Run: `npx vitest run src/components/status-chip.test.tsx`

- [ ] **Step 3: Implement** (`src/components/status-chip.tsx`)

```tsx
import type { ReactNode } from "react";

// Colour-coded status pill. The caller passes the visible Malay label as
// children (labels differ between pages -- e.g. "Dipulangkan" on Semakan
// vs "Dikembalikan" on the Peneraju list -- and e2e tests select on that
// text, so this component never owns the wording, only the colour).

const STATUS_VARIANTS: Record<string, string> = {
  draft: "chip-draft",
  submitted: "chip-info",
  returned: "chip-warn",
  approved: "chip-ok",
  locked: "chip-solid",
  published: "chip-solid",
};

export function StatusChip({ status, children }: { status: string; children: ReactNode }) {
  const variant = STATUS_VARIANTS[status] ?? "chip-draft";
  return <span className={`chip ${variant}`}>{children}</span>;
}
```

- [ ] **Step 4: Run test — expect PASS**, then run full unit suite: `npm test` → all pass

- [ ] **Step 5: Commit**

```bash
git add src/components/status-chip.tsx src/components/status-chip.test.tsx
git commit -m "UI Phase 1: StatusChip colour-coded status pill"
```

---

### Task 4: App shell — active nav, user chip, footer

**Files:**
- Create: `src/components/app-nav.tsx`
- Modify: `src/components/app-shell.tsx`
- Modify: `src/app/globals.css` (replace the "Authenticated app shell" section)

**Interfaces:**
- Consumes: `getAllowedModules(session)` returns `{ key, href, label }[]` (existing).
- Produces: `AppNav({ modules }: { modules: { key: string; href: string; label: string }[] })` client component.

- [ ] **Step 1: Create `src/components/app-nav.tsx`**

```tsx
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
```

- [ ] **Step 2: Update `src/components/app-shell.tsx`**

Replace the inline `<nav>` block (lines 32–38) with `<AppNav modules={modules} />` (import from `@/components/app-nav`). Replace the account form (lines 40–43) with a user chip and add a footer before closing the shell `div`:

```tsx
        <AppNav modules={modules} />

        <form action={logoutAction} className="app-shell-account">
          <span className="app-shell-avatar" aria-hidden="true">
            {session.email.slice(0, 1).toUpperCase()}
          </span>
          <span className="app-shell-email">{session.email}</span>
          <button type="submit" className="btn btn-secondary">Log keluar</button>
        </form>
      </header>

      <main className="app-shell-content">{children}</main>

      <footer className="app-shell-footer">
        Sistem Q-STAR UPM — Penarafan Bintang Pengurusan Pentadbiran
      </footer>
    </div>
  );
}
```

- [ ] **Step 3: Replace the "Authenticated app shell" CSS section**

```css
/* --- Authenticated app shell -------------------------------------- */

.app-shell {
  min-height: 100%;
  display: flex;
  flex-direction: column;
}

.app-shell-header {
  display: flex;
  align-items: center;
  gap: 24px;
  padding: 12px 32px;
  background-color: var(--c-surface);
  border-bottom: 3px solid var(--c-primary);
  box-shadow: var(--shadow-sm);
  flex-wrap: wrap;
}

.app-shell-brand {
  display: flex;
  align-items: center;
  gap: 12px;
}

.app-shell-logo {
  object-fit: contain;
}

.app-shell-nav {
  display: flex;
  gap: 4px;
  flex: 1;
  flex-wrap: wrap;
}

.app-shell-nav a {
  font-size: 0.9375rem;
  font-weight: 600;
  padding: 8px 14px;
  border-radius: var(--radius-sm);
  color: var(--c-muted);
  transition: color var(--transition), background-color var(--transition);
}

.app-shell-nav a:hover {
  color: var(--c-primary);
  background-color: var(--c-primary-surface);
}

.app-shell-nav a.app-nav-active {
  color: var(--c-primary);
  background-color: var(--c-primary-surface);
  box-shadow: inset 0 -2px 0 var(--c-primary);
}

.app-shell-account {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 0.875rem;
}

.app-shell-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background-color: var(--c-primary);
  color: #fff;
  font-weight: 700;
}

.app-shell-email {
  color: var(--c-muted);
}

.app-shell-content {
  flex: 1;
  padding: 32px;
  max-width: 1280px;
  width: 100%;
  margin: 0 auto;
}

.app-shell-footer {
  padding: 16px 32px;
  border-top: 1px solid var(--c-line);
  color: var(--c-muted);
  font-size: 0.8125rem;
  text-align: center;
  background-color: var(--c-surface);
}

@media (max-width: 900px) {
  .app-shell-header {
    padding: 12px 16px;
  }
  .app-shell-content {
    padding: 16px;
  }
  .app-shell-email {
    display: none;
  }
}
```

Delete the old `.app-shell-account button` rule (the button now uses `.btn btn-secondary`).

- [ ] **Step 4: Verify**

`npx tsc --noEmit` → exit 0. Browser: nav shows current page highlighted with a green pill; avatar circle shows first letter of the email; footer visible; "Log keluar" still works.

- [ ] **Step 5: Commit**

```bash
git add src/components/app-nav.tsx src/components/app-shell.tsx src/app/globals.css
git commit -m "UI Phase 2: app shell with active nav, user chip, footer"
```

---

### Task 5: Pentadbir hub — action cards + stat row

**Files:**
- Modify: `src/app/(app)/pentadbir/page.tsx:35-75` (the JSX return only; auth/data code untouched)
- Modify: `src/app/globals.css` (append a "Pentadbir hub" section)

**Interfaces:**
- Consumes: `lucide-react` icons `ListChecks`, `Users`, `SearchCheck`, `Stamp`, `ArrowRight`.

- [ ] **Step 1: Replace the JSX return of `PentadbirPage`**

Keep the existing imports and add: `import { ListChecks, Users, SearchCheck, Stamp, ArrowRight } from "lucide-react";`

```tsx
  const moduleCards = [
    {
      href: "/pentadbir/kriteria-peneraju",
      label: "Set Kriteria dan Peneraju",
      description: "Tambah, aktifkan dan tugaskan kriteria penilaian.",
      icon: ListChecks,
    },
    {
      href: "/pentadbir/peneraju",
      label: "Set Akses Pengguna Peneraju",
      description: "Urus akaun Peneraju dan PTJ induk mereka.",
      icon: Users,
    },
    {
      href: "/pentadbir/semakan",
      label: "Semakan",
      description: "Semak markah dan bukti yang dihantar oleh Peneraju.",
      icon: SearchCheck,
    },
    {
      href: "/pentadbir/kelulusan",
      label: "Kelulusan dan Pengesahan",
      description: "Luluskan kriteria, terbitkan keputusan rasmi dan muat turun FORMAT.",
      icon: Stamp,
    },
  ];

  return (
    <section className="pentadbir-page">
      <header className="page-header">
        <h1>Pentadbir</h1>
        {!activeCycle ? (
          <p className="pentadbir-empty-state">Tiada sesi penilaian aktif buat masa ini.</p>
        ) : (
          <p className="page-context">
            Sesi Penilaian aktif: <span className="chip chip-solid">{activeCycle.name}</span>
          </p>
        )}
      </header>

      <dl className="pentadbir-counts">
        <div>
          <dt>Kriteria</dt>
          <dd>{criteria.length}</dd>
        </div>
        <div>
          <dt>PTJ</dt>
          <dd>{ptjs.length}</dd>
        </div>
        <div>
          <dt>Pengguna</dt>
          <dd>{users.length}</dd>
        </div>
      </dl>

      {/* Phase C four-button layout (item 7), now as action cards. All four
          point at their own purpose-built pages: C1-C4. */}
      <nav className="pentadbir-links" aria-label="Modul pentadbir">
        {moduleCards.map((card) => (
          <Link key={card.href} href={card.href} className="pentadbir-link-card">
            <card.icon size={28} aria-hidden="true" />
            <span className="pentadbir-link-title">{card.label}</span>
            <span className="pentadbir-link-desc">{card.description}</span>
            <span className="pentadbir-link-cta" aria-hidden="true">
              <ArrowRight size={16} />
            </span>
          </Link>
        ))}
      </nav>

      <p className="pentadbir-legacy-link">
        <Link href="/pentadbir/criteria">Persediaan pengguna &amp; penugasan (lama)</Link>
      </p>
    </section>
  );
```

Note: the "Sesi Penilaian aktif: {name}" text stays intact inside `page-context` (only wrapped); the four link labels are unchanged.

- [ ] **Step 2: Append the hub CSS**

```css
/* --- Pentadbir hub -------------------------------------------------- */

.pentadbir-counts {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 28px;
}

.pentadbir-counts > div {
  min-width: 150px;
  padding: 16px 20px;
  background-color: var(--c-surface);
  border: 1px solid var(--c-line);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-sm);
}

.pentadbir-counts dt {
  font-size: 0.8125rem;
  color: var(--c-muted);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.pentadbir-counts dd {
  font-size: 1.75rem;
  font-weight: 700;
  color: var(--c-primary-strong);
  font-variant-numeric: tabular-nums;
}

.pentadbir-links {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
  margin-bottom: 24px;
}

.pentadbir-link-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 20px;
  background-color: var(--c-surface);
  border: 1px solid var(--c-line);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
  transition: box-shadow var(--transition), border-color var(--transition), transform var(--transition);
}

.pentadbir-link-card:hover {
  border-color: var(--c-primary-soft);
  box-shadow: var(--shadow-md);
  transform: translateY(-2px);
}

.pentadbir-link-card svg {
  color: var(--c-primary);
}

.pentadbir-link-title {
  font-weight: 700;
  color: var(--c-primary-strong);
}

.pentadbir-link-desc {
  font-size: 0.875rem;
  color: var(--c-muted);
}

.pentadbir-link-cta {
  position: absolute;
  top: 20px;
  right: 20px;
  color: var(--c-muted);
}

.pentadbir-legacy-link {
  font-size: 0.875rem;
}

.pentadbir-legacy-link a {
  color: var(--c-muted);
  text-decoration: underline;
}
```

- [ ] **Step 3: Verify**

`npx tsc --noEmit` → exit 0. Browser at `/pentadbir`: counts render as stat cards, four action cards in a grid with icons, hover lifts the card. All four links navigate correctly.

- [ ] **Step 4: Commit**

```bash
git add "src/app/(app)/pentadbir/page.tsx" src/app/globals.css
git commit -m "UI Phase 4: pentadbir hub action cards and stat row"
```

---

### Task 6: Dashboard stat cards with icons + component progress bars

**Files:**
- Modify: `src/components/dashboard-cards.tsx`
- Modify: `src/app/(app)/dashboard/page.tsx:98-132` (cards arrays only)
- Modify: `src/app/globals.css` (replace `.dashboard-cards` / `.dashboard-card*` rules)

**Interfaces:**
- Produces: `DashboardStatCard = { label: string; value: string; icon?: LucideIcon; progress?: { value: number; max: number } }` — `icon` renders in an accent circle; `progress` renders a mini bar under the value.

- [ ] **Step 1: Rewrite `src/components/dashboard-cards.tsx`**

```tsx
import type { LucideIcon } from "lucide-react";

// Small stat-card grid shared by the global and PTJ dashboards. Purely
// presentational -- callers pass already-computed values (e.g. from
// computeGlobalDashboardStats, src/lib/domain/dashboard.ts); this
// component does no aggregation or scoring logic of its own.

export type DashboardStatCard = {
  label: string;
  value: string;
  icon?: LucideIcon;
  progress?: { value: number; max: number };
};

export function DashboardCards({ cards }: { cards: DashboardStatCard[] }) {
  return (
    <div className="dashboard-cards">
      {cards.map((card) => (
        <div className="dashboard-card" key={card.label}>
          {card.icon && (
            <span className="dashboard-card-icon" aria-hidden="true">
              <card.icon size={20} />
            </span>
          )}
          <span className="dashboard-card-label">{card.label}</span>
          <span className="dashboard-card-value">{card.value}</span>
          {card.progress && card.progress.max > 0 && (
            <span className="progress dashboard-card-progress">
              <span
                className="progress-fill"
                style={{ width: `${Math.min(100, (card.progress.value / card.progress.max) * 100)}%` }}
              />
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 2: Update the two card arrays in `dashboard/page.tsx`**

Add import: `import { Building2, Percent, TrendingUp, TrendingDown } from "lucide-react";`

```tsx
  const cards: DashboardStatCard[] = [
    { label: "Jumlah PTJ Dinilai", value: String(stats.ptjCount), icon: Building2 },
    { label: "Purata %", value: stats.averageScore.toFixed(2), icon: Percent },
    { label: "Tertinggi %", value: stats.highest ? stats.highest.score.toFixed(2) : "-", icon: TrendingUp },
    { label: "Terendah %", value: stats.lowest ? stats.lowest.score.toFixed(2) : "-", icon: TrendingDown },
  ];
```

and for the component summary (weights 60/30/10 are the display maxima):

```tsx
          <DashboardCards
            cards={[
              {
                label: componentLabelWithWeight("A"),
                value: componentSummary.componentA.toFixed(2),
                progress: { value: componentSummary.componentA, max: 60 },
              },
              {
                label: componentLabelWithWeight("B"),
                value: componentSummary.componentB.toFixed(2),
                progress: { value: componentSummary.componentB, max: 30 },
              },
              {
                label: componentLabelWithWeight("C"),
                value: componentSummary.componentC.toFixed(2),
                progress: { value: componentSummary.componentC, max: 10 },
              },
            ]}
          />
```

- [ ] **Step 3: Replace the dashboard-card CSS rules**

```css
.dashboard-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 16px;
  margin-bottom: 28px;
}

.dashboard-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 18px 20px;
  background-color: var(--c-surface);
  border: 1px solid var(--c-line);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-sm);
}

.dashboard-card-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: var(--radius-sm);
  background-color: var(--c-primary-surface);
  color: var(--c-primary);
  margin-bottom: 2px;
}

.dashboard-card-label {
  font-size: 0.8125rem;
  color: var(--c-muted);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.dashboard-card-value {
  font-size: 1.75rem;
  font-weight: 700;
  color: var(--c-primary-strong);
  font-variant-numeric: tabular-nums;
}

.dashboard-card-progress {
  margin-top: 4px;
}
```

- [ ] **Step 4: Verify + commit**

`npx tsc --noEmit` → exit 0; `npm test` → pass. Browser at `/dashboard`: top cards show icons, component cards show progress bars proportional to 60/30/10.

```bash
git add src/components/dashboard-cards.tsx "src/app/(app)/dashboard/page.tsx" src/app/globals.css
git commit -m "UI Phase 3: dashboard stat cards with icons and component progress"
```

---

### Task 7: Star distribution bar chart

**Files:**
- Create: `src/components/star-distribution-chart.tsx`
- Modify: `src/app/(app)/dashboard/page.tsx:134-144` (Agihan Bintang section)
- Modify: `src/app/globals.css` (append chart CSS)

**Interfaces:**
- Produces: `StarDistributionChart({ distribution }: { distribution: Record<1|2|3|4|5, number> })` — horizontal CSS bars; keeps the exact `"{n} PTJ"` text and `StatusBadge` stars for e2e stability.

- [ ] **Step 1: Create `src/components/star-distribution-chart.tsx`**

```tsx
import { StatusBadge } from "@/components/status-badge";

// Horizontal bar chart for the "Agihan Bintang" section, pure CSS (no
// chart library). Bar widths are relative to the largest band so the
// biggest bar always fills the track. Keeps the "{n} PTJ" text and the
// StatusBadge stars exactly as the old list rendered them.

const STARS = [1, 2, 3, 4, 5] as const;

export function StarDistributionChart({
  distribution,
}: {
  distribution: Record<(typeof STARS)[number], number>;
}) {
  const maxCount = Math.max(1, ...STARS.map((star) => distribution[star]));

  return (
    <ul className="star-chart">
      {STARS.map((star) => (
        <li key={star} className="star-chart-row">
          <StatusBadge stars={star} />
          <span className="star-chart-track">
            <span
              className={`star-chart-bar star-chart-bar-${star}`}
              style={{ width: `${(distribution[star] / maxCount) * 100}%` }}
            />
          </span>
          <span className="star-chart-count">{distribution[star]} PTJ</span>
        </li>
      ))}
    </ul>
  );
}
```

- [ ] **Step 2: Use it in `dashboard/page.tsx`**

Replace the `<ul className="dashboard-star-distribution">…</ul>` block inside the "Agihan Bintang" section with:

```tsx
        <StarDistributionChart distribution={stats.starDistribution} />
```

(import `StarDistributionChart` from `@/components/star-distribution-chart`; remove the now-unused `dashboard-star-distribution` list only — the `STAR_BANDS` legend at the bottom stays).

- [ ] **Step 3: Append chart CSS**

```css
/* --- Star distribution chart ---------------------------------------- */

.star-chart {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: 560px;
}

.star-chart-row {
  display: grid;
  grid-template-columns: 110px 1fr 64px;
  align-items: center;
  gap: 12px;
}

.star-chart-track {
  height: 18px;
  border-radius: 999px;
  background-color: var(--c-bg);
  border: 1px solid var(--c-line);
  overflow: hidden;
}

.star-chart-bar {
  display: block;
  height: 100%;
  border-radius: 999px;
  transition: width var(--transition);
}

.star-chart-bar-1 { background-color: #ffc7ce; }
.star-chart-bar-2 { background-color: #fce4d6; }
.star-chart-bar-3 { background-color: #ffd966; }
.star-chart-bar-4 { background-color: #a9d08e; }
.star-chart-bar-5 { background-color: var(--c-primary-soft); }

.star-chart-count {
  font-size: 0.875rem;
  color: var(--c-muted);
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.status-badge {
  color: var(--c-gold);
  letter-spacing: 1px;
}
```

(The `.status-badge` rule replaces the old `#f5a623` one — richer gold.)

- [ ] **Step 4: Verify + commit**

`npx tsc --noEmit`; browser at `/dashboard`: five bars, widths proportional (4★ band largest at 21 PTJ), counts still read "6 PTJ" etc.

```bash
git add src/components/star-distribution-chart.tsx "src/app/(app)/dashboard/page.tsx" src/app/globals.css
git commit -m "UI Phase 3: star distribution bar chart"
```

---

### Task 8: Ranking table — search, sticky header, top-3 medallions

**Files:**
- Create: `src/components/ranking-table.tsx` (client)
- Modify: `src/app/(app)/dashboard/page.tsx:146-178` (Kedudukan Penuh section)
- Modify: `src/app/globals.css` (ranking table rules)

**Interfaces:**
- Consumes: ranking rows from `getGlobalRanking` — pass a plain-object projection `RankingRow = { ptjId: string; ptjName: string; componentA: number; componentB: number; componentC: number; total: number; star: number; rank: number }`.
- Produces: `RankingTable({ rows, componentLabels }: { rows: RankingRow[]; componentLabels: { a: string; b: string; c: string } })`.

- [ ] **Step 1: Create `src/components/ranking-table.tsx`**

```tsx
"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { StatusBadge } from "@/components/status-badge";

// Client wrapper for the 71-row "Kedudukan Penuh" table: adds a name
// filter, sticky header (CSS), and gold/silver/bronze row accents for
// ranks 1-3. Display-only -- ranking/star values come precomputed from
// the published snapshot; filtering never renumbers Bil/Kedudukan.

export type RankingRow = {
  ptjId: string;
  ptjName: string;
  componentA: number;
  componentB: number;
  componentC: number;
  total: number;
  star: number;
  rank: number;
};

export function RankingTable({
  rows,
  componentLabels,
}: {
  rows: RankingRow[];
  componentLabels: { a: string; b: string; c: string };
}) {
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLowerCase();
  const visible = normalized
    ? rows.filter((row) => row.ptjName.toLowerCase().includes(normalized))
    : rows;

  return (
    <div className="ranking-table-wrap">
      <label className="ranking-search">
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Cari PTJ..."
          aria-label="Cari PTJ"
        />
      </label>

      <table className="dashboard-ranking-table data-table">
        <thead>
          <tr>
            <th>Bil</th>
            <th>Nama PTJ</th>
            <th>{componentLabels.a}</th>
            <th>{componentLabels.b}</th>
            <th>{componentLabels.c}</th>
            <th>Peratus (%)</th>
            <th>Bintang</th>
            <th>Kedudukan</th>
          </tr>
        </thead>
        <tbody>
          {visible.map((row, index) => (
            <tr key={row.ptjId} className={row.rank <= 3 ? `ranking-top-${row.rank}` : undefined}>
              <td>{normalized ? row.rank : index + 1}</td>
              <td>{row.ptjName}</td>
              <td>{row.componentA.toFixed(2)}</td>
              <td>{row.componentB.toFixed(2)}</td>
              <td>{row.componentC.toFixed(2)}</td>
              <td className={`star-band-${row.star}`}>{row.total.toFixed(2)}</td>
              <td>
                <StatusBadge stars={row.star} />
              </td>
              <td>{row.rank}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {visible.length === 0 && <p className="empty-state">Tiada PTJ sepadan dengan carian.</p>}
    </div>
  );
}
```

- [ ] **Step 2: Use it in `dashboard/page.tsx`**

Replace the whole `<table className="dashboard-ranking-table">…</table>` block with:

```tsx
        <RankingTable
          rows={ranking.map((row) => ({
            ptjId: row.ptjId,
            ptjName: row.ptjName,
            componentA: row.componentA,
            componentB: row.componentB,
            componentC: row.componentC,
            total: row.total,
            star: row.star,
            rank: row.rank,
          }))}
          componentLabels={{ a: componentLabel("A"), b: componentLabel("B"), c: componentLabel("C") }}
        />
```

(import `RankingTable` from `@/components/ranking-table`.)

- [ ] **Step 3: CSS — replace the old shared ranking/criteria/benchmark table rules with `.data-table` adoption + additions**

Keep the existing `.dashboard-ranking-table, .ptj-dashboard-criteria-table, .ptj-dashboard-benchmark-table` rules (PTJ tables still use them until Task 12) and append:

```css
.ranking-search {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  margin-bottom: 12px;
  background-color: var(--c-surface);
  border: 1px solid var(--c-line);
  border-radius: var(--radius-sm);
  color: var(--c-muted);
}

.ranking-search input {
  border: none;
  outline: none;
  font: inherit;
  min-width: 220px;
  background: transparent;
}

.ranking-top-1 td:first-child,
.ranking-top-2 td:first-child,
.ranking-top-3 td:first-child {
  font-weight: 700;
}

.ranking-top-1 { box-shadow: inset 3px 0 0 var(--c-gold); }
.ranking-top-2 { box-shadow: inset 3px 0 0 #9aa5b1; }
.ranking-top-3 { box-shadow: inset 3px 0 0 #b08d57; }
```

- [ ] **Step 4: Verify + commit**

`npx tsc --noEmit`; `npm test`. Browser: type "Fakulti" into Cari PTJ → table filters live, Bil column shows original rank while filtering; clear → 71 rows; header stays visible when scrolling; ranks 1–3 carry a gold/silver/bronze edge.

```bash
git add src/components/ranking-table.tsx "src/app/(app)/dashboard/page.tsx" src/app/globals.css
git commit -m "UI Phase 3: searchable ranking table with sticky header and top-3 accents"
```

---

### Task 9: Semakan — status chips + section cards

**Files:**
- Modify: `src/app/(app)/pentadbir/semakan/page.tsx` (status cell + h3 label only)
- Modify: `src/app/globals.css` (append pentadbir workflow CSS — shared with Task 10)

**Interfaces:**
- Consumes: `StatusChip` from Task 3.

- [ ] **Step 1: Wrap status labels in `StatusChip`**

Import `{ StatusChip } from "@/components/status-chip"`. In the status table body (line ~126) replace the bare label:

```tsx
                <td>
                  <StatusChip status={criterion.status}>
                    {STATUS_LABELS[criterion.status] ?? criterion.status}
                  </StatusChip>
                  {criterion.status === "returned" && criterion.returnedReason && (
                    <p className="pentadbir-returned-reason">Sebab: {criterion.returnedReason}</p>
                  )}
                </td>
```

In each detail section heading (line ~143) replace the parenthesised status:

```tsx
            <h3>
              {criterion.code} - {criterion.name}{" "}
              <StatusChip status={criterion.status}>
                {STATUS_LABELS[criterion.status] ?? criterion.status}
              </StatusChip>
            </h3>
```

⚠️ The old heading text was `A6 - Name (Diluluskan)` — check `tests/e2e` for any selector matching that exact parenthesised form (`grep -rn "(" tests/e2e --include=*.ts | grep -i "Diluluskan\|criterionReviewSection"`). If the e2e helper `criterionReviewSection` matches on `code - name` prefix only, this change is safe; if it matches the full `(status)` text, keep the parentheses INSIDE the chip: `<StatusChip …>({label})</StatusChip>`.

- [ ] **Step 2: Append the shared pentadbir workflow CSS**

```css
/* --- Pentadbir workflow pages (Semakan, Kelulusan, C1, C2) ---------- */

.pentadbir-section {
  background-color: var(--c-surface);
  border: 1px solid var(--c-line);
  border-radius: var(--radius-lg);
  padding: 20px 24px;
  box-shadow: var(--shadow-sm);
  margin-bottom: 24px;
}

.pentadbir-section h2,
.pentadbir-section h3 {
  margin-bottom: 12px;
}

.pentadbir-cycle-name {
  color: var(--c-muted);
  margin-bottom: 20px;
}

.pentadbir-empty-state {
  color: var(--c-muted);
  padding: 16px 0;
}

.pentadbir-criteria-table,
.pentadbir-score-table,
.pentadbir-user-table,
.pentadbir-download-table {
  width: 100%;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
}

.pentadbir-criteria-table th,
.pentadbir-criteria-table td,
.pentadbir-score-table th,
.pentadbir-score-table td,
.pentadbir-user-table th,
.pentadbir-user-table td,
.pentadbir-download-table th,
.pentadbir-download-table td {
  text-align: left;
  padding: 10px 12px;
  border-bottom: 1px solid var(--c-line);
}

.pentadbir-criteria-table thead th,
.pentadbir-score-table thead th,
.pentadbir-user-table thead th,
.pentadbir-download-table thead th {
  background-color: var(--c-primary-surface);
  color: var(--c-primary-strong);
  font-size: 0.8125rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.pentadbir-criteria-table tbody tr:hover,
.pentadbir-score-table tbody tr:hover,
.pentadbir-user-table tbody tr:hover {
  background-color: var(--c-primary-surface);
}

.pentadbir-returned-reason {
  margin-top: 4px;
  font-size: 0.8125rem;
  color: var(--c-warn);
}

.pentadbir-review-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--c-line);
}

.pentadbir-review-actions label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 0.875rem;
  font-weight: 600;
}

.pentadbir-review-actions input,
.pentadbir-review-actions select,
.pentadbir-inline-form input,
.pentadbir-inline-form select,
.pentadbir-create-user-form input,
.pentadbir-create-user-form select {
  padding: 8px 10px;
  border: 1px solid var(--c-line);
  border-radius: var(--radius-sm);
  font: inherit;
  background-color: var(--c-surface);
}

.pentadbir-review-actions button,
.pentadbir-inline-form button,
.pentadbir-create-user-form button {
  padding: 8px 16px;
  border: none;
  border-radius: var(--radius-sm);
  background-color: var(--c-primary);
  color: #fff;
  font-weight: 600;
  align-self: flex-start;
  transition: background-color var(--transition);
}

.pentadbir-review-actions button:hover,
.pentadbir-inline-form button:hover,
.pentadbir-create-user-form button:hover {
  background-color: var(--c-primary-soft);
}

.pentadbir-form-error {
  background-color: var(--c-danger-surface);
  color: var(--c-danger);
  padding: 10px 14px;
  border-radius: var(--radius-sm);
  margin-top: 8px;
  font-size: 0.9375rem;
}

.pentadbir-form-success {
  background-color: var(--c-ok-surface);
  color: var(--c-ok);
  padding: 10px 14px;
  border-radius: var(--radius-sm);
  margin-top: 8px;
  font-size: 0.9375rem;
}
```

- [ ] **Step 3: Verify + commit**

`npx tsc --noEmit`; `npm test`. Browser at `/pentadbir/semakan`: sections render as white cards, status column shows colour chips (Draf gray, Diluluskan green), forms/buttons styled.

```bash
git add "src/app/(app)/pentadbir/semakan/page.tsx" src/app/globals.css
git commit -m "UI Phase 4: Semakan status chips and section cards"
```

---

### Task 10: Kelulusan — approval progress bar + chips

**Files:**
- Modify: `src/app/(app)/pentadbir/kelulusan/page.tsx` (status summary section)
- Modify: `src/app/globals.css` (small additions)

**Interfaces:**
- Consumes: `StatusChip` (Task 3), `.progress`/`.progress-fill` (Task 2).

- [ ] **Step 1: Add the progress computation and replace the "Status kriteria" section**

After the `statusCounts` reduce (line ~95) add:

```tsx
  const approvedCount = (statusCounts["approved"] ?? 0) + (statusCounts["locked"] ?? 0);
  const totalCriteria = criteria.length;
```

Replace the status `<dl>` section body with:

```tsx
      <section className="pentadbir-section">
        <h2>Status kriteria</h2>
        <dl className="pentadbir-counts">
          {(["draft", "submitted", "approved", "locked"] as const).map((status) => (
            <div key={status}>
              <dt>
                <StatusChip status={status}>{STATUS_LABELS[status]}</StatusChip>
              </dt>
              <dd>{statusCounts[status] ?? 0}</dd>
            </div>
          ))}
        </dl>

        <p className="kelulusan-progress-label">
          {approvedCount} / {totalCriteria} kriteria diluluskan
        </p>
        <div
          className="progress"
          role="progressbar"
          aria-valuenow={approvedCount}
          aria-valuemin={0}
          aria-valuemax={totalCriteria}
        >
          <span
            className="progress-fill"
            style={{ width: totalCriteria > 0 ? `${(approvedCount / totalCriteria) * 100}%` : "0%" }}
          />
        </div>
        {approvedCount < totalCriteria && (
          <p className="kelulusan-progress-hint">
            Penerbitan hanya boleh dilakukan selepas semua kriteria diluluskan.
          </p>
        )}
      </section>
```

⚠️ Keep the `STATUS_LABELS` text and the Terbitkan button exactly as-is (enabled) — the e2e publish-rejection test depends on clicking it and asserting the server error message.

Also give the two action buttons primitive classes (text unchanged):
- `<button type="submit" className="btn btn-primary">Luluskan Semua</button>`
- `<button type="submit" className="btn btn-primary">Terbitkan</button>`

- [ ] **Step 2: Append CSS**

```css
.kelulusan-progress-label {
  margin-top: 8px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.kelulusan-progress-hint {
  margin-top: 6px;
  font-size: 0.875rem;
  color: var(--c-muted);
}
```

- [ ] **Step 3: Verify + commit**

`npx tsc --noEmit`. Browser at `/pentadbir/kelulusan`: chips on the four counters, progress bar shows 3/14 with hint text; Terbitkan still clickable and still returns the validation error banner.

```bash
git add "src/app/(app)/pentadbir/kelulusan/page.tsx" src/app/globals.css
git commit -m "UI Phase 4: Kelulusan approval progress bar and status chips"
```

---

### Task 11: Peneraju — list cards, sticky save bar, score table polish

**Files:**
- Modify: `src/app/(app)/peneraju/page.tsx` (status span → StatusChip)
- Modify: `src/app/globals.css` (peneraju + score-table sections)

- [ ] **Step 1: StatusChip on the criteria list**

In `CriteriaList` (line ~69) replace the status span:

```tsx
            <StatusChip status={criterion.status}>
              {STATUS_LABELS[criterion.status] ?? criterion.status}
            </StatusChip>
```

(import `StatusChip`; the old `peneraju-criterion-status` class and its `text-transform: uppercase` rule are retired — labels keep their original casing, which is what the e2e selectors use.)

- [ ] **Step 2: Replace the peneraju + score-table CSS sections**

```css
/* --- Peneraju: criteria list --------------------------------------- */

.peneraju-criteria-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.peneraju-criterion-link {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 16px 20px;
  background-color: var(--c-surface);
  border: 1px solid var(--c-line);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-sm);
  transition: border-color var(--transition), box-shadow var(--transition);
}

.peneraju-criterion-link:hover {
  border-color: var(--c-primary-soft);
  box-shadow: var(--shadow-md);
}

.peneraju-criterion-code {
  font-weight: 700;
  min-width: 2.5ch;
  color: var(--c-primary);
}

.peneraju-criterion-name {
  flex: 1;
}

/* --- Score table ----------------------------------------------------- */

.score-table {
  width: 100%;
  border-collapse: collapse;
  background-color: var(--c-surface);
  font-variant-numeric: tabular-nums;
}

.score-table th,
.score-table td {
  text-align: left;
  padding: 8px 10px;
  border-bottom: 1px solid var(--c-line);
}

.score-table thead th {
  position: sticky;
  top: 0;
  background-color: var(--c-primary-surface);
  color: var(--c-primary-strong);
  font-size: 0.8125rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  z-index: 1;
}

.score-table tbody tr:hover {
  background-color: var(--c-primary-surface);
}

.score-table input {
  width: 110px;
  padding: 8px 10px;
  border: 1px solid var(--c-line);
  border-radius: var(--radius-sm);
  font: inherit;
}

.score-table input:focus {
  border-color: var(--c-primary-soft);
}

.score-table input[aria-invalid="true"] {
  border-color: var(--c-danger);
  background-color: var(--c-danger-surface);
}

/* Sticky save bar: over 71 rows the Simpan/Hantar buttons must stay
   reachable without scrolling to the bottom. */
.criterion-form-actions {
  position: sticky;
  bottom: 0;
  display: flex;
  gap: 12px;
  padding: 12px 16px;
  margin-top: 16px;
  background-color: var(--c-surface);
  border-top: 1px solid var(--c-line);
  box-shadow: 0 -2px 8px rgba(31, 42, 38, 0.06);
  z-index: 2;
}
```

Update the existing `.criterion-form-actions button` rule to `.btn`-like styling if not already tokenised in Task 1 (padding 10px 16px, `var(--c-primary)` background, hover `var(--c-primary-soft)`).

- [ ] **Step 3: Verify + commit**

`npx tsc --noEmit`; `npm test`. Browser (needs a peneraju login — `peneraju@upm.edu.my` if password known, otherwise verify the list page styling via the pentadbir account being also role-peneraju, or skip interactive check and confirm CSS via the semakan score tables which share the pattern). Confirm: criteria list renders as cards with chips; on the detail page the header row sticks to the top and the Simpan/Hantar bar sticks to the bottom while scrolling.

```bash
git add "src/app/(app)/peneraju/page.tsx" src/app/globals.css
git commit -m "UI Phase 4: peneraju list cards and sticky score-entry save bar"
```

---

### Task 12: CSS-only sweep — C1/C2 pages, PTJ dashboard, login, empty states

**Files:**
- Modify: `src/app/globals.css` only (no markup edits in this task)

- [ ] **Step 1: Append CSS for the remaining orphan classes**

```css
/* --- C1/C2 leftovers -------------------------------------------------- */

.pentadbir-inline-form {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px;
  margin: 8px 0;
}

.pentadbir-inline-form label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 0.875rem;
  font-weight: 600;
}

.pentadbir-inline-action {
  display: inline;
}

.pentadbir-inline-action button {
  background: none;
  border: none;
  color: var(--c-primary);
  font-weight: 600;
  text-decoration: underline;
  padding: 2px 4px;
}

.pentadbir-criteria-row-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.pentadbir-owner-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.pentadbir-add-criterion {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--c-line);
}

.pentadbir-create-user-form {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px;
}

.pentadbir-create-user-form label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 0.875rem;
  font-weight: 600;
}

.pentadbir-peneraju-picker,
.pentadbir-access-checklist {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.pentadbir-access-checkbox {
  display: flex;
  align-items: center;
  gap: 8px;
}

.pentadbir-publication-summary p {
  margin-bottom: 8px;
}

.pentadbir-publication-summary a {
  color: var(--c-primary);
  font-weight: 600;
  text-decoration: underline;
}

/* --- PTJ dashboard adoption ----------------------------------------- */

.ptj-dashboard-criteria-table thead th,
.ptj-dashboard-benchmark-table thead th,
.dashboard-ranking-table thead th {
  background-color: var(--c-primary-surface);
  color: var(--c-primary-strong);
  font-size: 0.8125rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.ptj-dashboard-criteria-table tbody tr:hover,
.ptj-dashboard-benchmark-table tbody tr:hover {
  background-color: var(--c-primary-surface);
}

.ptj-dashboard-selector a,
.dashboard-cycle-selector a {
  background-color: var(--c-surface);
  transition: border-color var(--transition), background-color var(--transition);
}

.ptj-dashboard-selector a:hover,
.dashboard-cycle-selector a:hover {
  border-color: var(--c-primary-soft);
  background-color: var(--c-primary-surface);
}

/* --- Login polish ----------------------------------------------------- */

.auth-page {
  background:
    radial-gradient(1200px 500px at 50% -10%, var(--c-primary-surface), transparent),
    var(--c-bg);
}

.auth-card {
  max-width: 400px;
  border: 1px solid var(--c-line);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-md);
  border-top: 4px solid var(--c-primary);
}

.auth-field input:focus {
  border-color: var(--c-primary-soft);
}

.auth-submit {
  transition: background-color var(--transition);
}

.auth-submit:hover:not(:disabled) {
  background-color: var(--c-primary-soft);
}

/* --- Section headings as anchored labels ------------------------------ */

.dashboard-section {
  background-color: var(--c-surface);
  border: 1px solid var(--c-line);
  border-radius: var(--radius-lg);
  padding: 20px 24px;
  box-shadow: var(--shadow-sm);
  margin-bottom: 24px;
}

.dashboard-section h2 {
  padding-bottom: 8px;
  border-bottom: 2px solid var(--c-primary-surface);
  margin-bottom: 16px;
}
```

- [ ] **Step 2: Verify every page in the browser**

Walk (as pentadbir): `/login` (logged out), `/dashboard`, `/ptj`, `/pentadbir`, `/pentadbir/kriteria-peneraju`, `/pentadbir/peneraju`, `/pentadbir/semakan`, `/pentadbir/kelulusan`. Confirm no unstyled bare-HTML sections remain, wide FORMAT table still scrolls inside `.pentadbir-format-scroll`, star-band cell colors intact.

- [ ] **Step 3: Commit**

```bash
git add src/app/globals.css
git commit -m "UI Phase 4: style C1/C2 forms, PTJ dashboard, login card, sections"
```

---

### Task 13: Full verification pass

- [ ] **Step 1: Typecheck + unit tests**

Run: `npx tsc --noEmit` → exit 0. Run: `npm test` → all pass.

- [ ] **Step 2: E2E suite**

Run: `npm run test:e2e` (dev server running, seeded DB). Expected: all pass. If a test fails on a text selector, the fix is to restore the exact original text in markup — never to change the test — unless the selector targeted pure presentation (then update the test and note it).

- [ ] **Step 3: Browser walkthrough with proof**

Screenshot each page (desktop 1280px and mobile 375px via resize): login, dashboard, pentadbir hub, semakan, kelulusan, peneraju list. Confirm: active-nav highlight, chips, bar chart, search filter, sticky header/save bar, progress bar, card grids, footer.

- [ ] **Step 4: Final commit if fixes were needed**

```bash
git add -A
git commit -m "UI Phases 1-4: verification fixes"
```
