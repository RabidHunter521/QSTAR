# Q-STAR UPM — UI/UX Revamp Plan

**Date:** 2026-07-13
**Status:** Proposed (awaiting approval — no implementation yet)
**Goal:** The app works end-to-end but looks blank and lifeless. Make it feel friendly, alive, and professional for daily staff use, without destabilising the working flows (Phase A–C all functional, e2e-tested).

---

## 1. Current-State Audit (what makes it feel lifeless)

Audited live at localhost:3000 (login, Dashboard Keseluruhan, Pentadbir hub, Semakan, Kelulusan) plus the full stylesheet (`src/app/globals.css`, ~550 lines).

| # | Finding | Where |
|---|---------|-------|
| 1 | **No design system.** One flat CSS file, hard-coded hex colors, no tokens, no spacing/typography scale. UPM green `#00573f` appears only on 3 buttons. | `globals.css` |
| 2 | **Unstyled pentadbir hub.** `.pentadbir-counts` and `.pentadbir-links` have *no CSS at all* — the four main module links render as bare text strung together on one line. This is the admin's landing page. | `/pentadbir` |
| 3 | **Status is plain text.** "Draf / Dihantar / Diluluskan / Dikembalikan" appear as uppercase gray text — no color chips, so scanning 14 criteria for what needs attention is slow. | Semakan, Kelulusan, Peneraju |
| 4 | **Giant unstyled tables.** The 71-row ranking table and 71-row score tables have no zebra striping, no sticky header, no search/filter, tiny padding. | Dashboard, Semakan, Peneraju detail |
| 5 | **Data begging to be visual.** "Agihan Bintang" (star distribution) is a text list; component summaries are bare cards. No charts anywhere. | Dashboard |
| 6 | **Zero feedback states.** No loading spinners on submit, no toasts, success/error are small colored text lines; the stale-error-message issue on Kelulusan was already noted in testing. | All forms |
| 7 | **No empty-state design.** "Tiada sesi penilaian aktif buat masa ini." as a gray sentence — no icon, no guidance on what to do next. | Multiple pages |
| 8 | **No hover/focus/active affordances.** Nav links don't show the current page; rows don't highlight; keyboard focus is browser default. | App shell, tables |
| 9 | **Not responsive.** Fixed paddings, header will wrap badly under ~800px; wide tables only handled on the FORMAT view. | All pages |
| 10 | **No icons or personality anywhere.** Not one icon in the whole app. | Everywhere |

---

## 2. Approaches Considered

### A — Design-token refresh of the existing CSS (RECOMMENDED)
Keep the current architecture (server components, plain CSS, semantic class names). Introduce CSS custom properties (design tokens), a component-class layer (buttons, cards, badges, tables, forms), inline SVG icons, and pure-CSS charts. Restructure only the markup that needs it (pentadbir hub, page headers, empty states).

- ✅ Zero new dependencies; no build-tool changes
- ✅ Low regression risk — e2e tests select by text/labels, and existing class names are kept
- ✅ Incremental: each phase ships independently
- ⚠️ We hand-build components (but the app only needs ~8 primitives)

### B — Adopt Tailwind + shadcn/ui
Full re-skin on a component library.

- ✅ Fastest path to a polished modern look; big ecosystem
- ❌ Touches every page's markup at once → highest regression risk on a working system
- ❌ Adds build deps and a different styling paradigm to a codebase deliberately kept simple
- Verdict: better suited if a larger frontend rebuild is planned later

### C — Minimal polish only
Fix the unstyled hub, add status colors, call it done.

- ✅ A day of work
- ❌ Won't achieve "friendly, has life, professional" — the app stays visually flat
- Verdict: insufficient for the stated goal

**Recommendation: Approach A**, executed in the 6 phases below.

---

## 3. Design Direction

- **Identity:** Lean into UPM's maroon. Palette built from `#6d1a36` (primary) with tints (`#f6e9ee` surfaces, `#9a3654` hover), warm neutral grays (not pure `#666/#eee`), and a gold accent (`#b8860b`-family) for stars/rankings — echoing the "Bintang" theme. Maroon + gold is a classic dignified academic pairing.
- **Tone:** "Mesra tapi rasmi" — friendly government-professional. Rounded-lg cards, soft shadows, generous whitespace, clear Malay microcopy. No playful gimmicks that would undermine an official rating system.
- **Typography:** Keep system font stack but add scale: 13/14/16/20/28px steps, tighter letter-spacing on headings, tabular numerals (`font-variant-numeric: tabular-nums`) for all score columns.
- **Status color language (used consistently everywhere):**
  - Draf — gray chip
  - Dihantar — blue chip
  - Diluluskan — green chip
  - Dikembalikan — amber/red chip
  - Diterbitkan — UPM-green solid chip

---

## 4. Phased Plan

### Phase 1 — Foundation: tokens + primitives (globals.css only)
- `:root` design tokens: colors, spacing scale (4/8/12/16/24/32), radii, shadows, transitions
- Component classes: `.btn` (primary/secondary/danger/ghost + loading state), `.card`, `.chip` (status variants), `.input`/`.select` with focus rings, `.table` (zebra, hover row, sticky header, right-aligned numeric cells)
- Page background switches to warm off-white (`#f7f8f7`) with white cards on top — instantly removes the "blank page" feel
- Refactor existing rules to consume tokens (no visual redesign yet, just consistency)

### Phase 2 — App shell & page identity
- Header: white → subtle green-tinted bar; active nav state (underline/pill); user chip showing initials avatar + role label; better logout button
- Consistent page-header pattern: breadcrumb › H1 › context line (active cycle chip) › primary action on the right
- Footer with system name + version
- Mobile: nav collapses to a simple wrap/scroll (no JS hamburger needed yet)

### Phase 3 — Dashboards come alive
- Stat cards: icon + accent color + label + big tabular number (Jumlah PTJ, Purata, Tertinggi, Terendah)
- **Agihan Bintang → horizontal CSS bar chart** (star label, colored bar proportional to count, count at end) — pure CSS, no library
- Komponen A/B/C summary → mini progress bars against their max weight (60/30/10)
- Kedudukan Penuh table: sticky header, zebra, client-side search box ("Cari PTJ…"), top-3 rows get subtle gold/silver/bronze rank medallions, keep existing star-band colors
- PTJ dashboard gets the same treatment + a "vs purata UPM" delta indicator (▲/▼)

### Phase 4 — Workflow pages (pentadbir + peneraju)
- **Pentadbir hub → 4 action cards** in a grid (icon, title, one-line description, arrow), counts row styled as stat cards; retire or visually demote the "lama" link
- Status text → status chips everywhere (Semakan, Kelulusan, Peneraju list)
- Kelulusan: status summary → **progress bar "X / 14 kriteria diluluskan"** so the publish gate is self-explanatory; disable Terbitkan with a tooltip-style hint while criteria remain, fixing the confusing rejection flow found in testing
- Semakan criteria status table: rows clickable/highlighted, submitted timestamp de-emphasized
- Peneraju criteria list: cards with status chip + progress hint instead of bare bordered rows
- Peneraju score entry: sticky table header, sticky action bar at bottom (Simpan/Hantar always visible over 71 rows), inline validation styling kept

### Phase 5 — Feedback & micro-interactions
- Submit buttons show pending state (spinner + "Menyimpan…") via `useFormStatus` where forms are client components
- Success/error messages → styled alert banners with icon; auto-clear stale errors on success (fixes known Kelulusan stale-error issue)
- Empty states: centered icon + heading + guidance sentence + action link (e.g. no active cycle → "Tiada Sesi Penilaian aktif" + what to do)
- Confirmation emphasis on destructive/irreversible actions (Terbitkan, Padam) — styled confirm section, not browser `confirm()`
- Subtle transitions: card hover lift, chip fade-in, `prefers-reduced-motion` respected

### Phase 6 — Accessibility, responsive & print
- `:focus-visible` rings everywhere, WCAG AA contrast audit on the new palette (star-band cells especially)
- Breakpoints: ≤900px (nav wrap, cards stack), ≤600px (tables get horizontal scroll containers)
- Print stylesheet for dashboard/ranking (staff will print these for meetings)

---

## 5. Constraints & Verification

- **Don't break e2e:** Playwright tests select by role/label/text (`getByLabel("E-mel")`, button names). Keep all visible Malay labels and form semantics identical; class additions are safe.
- **Keep server-rendered simplicity:** no chart libraries, no CSS-in-JS, no Tailwind. Only possible new client code: small `useFormStatus` wrappers and the dashboard search filter.
- **Per-phase verification:** typecheck + existing unit/e2e suites + live browser walkthrough of each touched page (screenshots as proof).

## 6. Open Decisions for the User

1. **Approach:** A (token refresh, recommended) vs B (Tailwind/shadcn rebuild)?
2. **Navigation:** keep top-bar nav (recommended, matches current) or move to a left sidebar with icons (more "system portal" feel, bigger change)?
3. **Scope:** all 6 phases, or start with Phases 1–4 (the visible 90%) and defer 5–6?
4. **Fonts:** stay with system fonts (recommended, zero cost) or self-host a brand font (e.g. Inter/Public Sans) for a more distinctive look?
