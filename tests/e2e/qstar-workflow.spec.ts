import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import {
  getActiveCycleForTest,
  getAllActivePtjs,
  getAllCriteriaForCycle,
  getCriterionByCode,
  getUserIdByEmail,
  resetCriterionWorkflowState,
  resetPublications,
  type TestCriterion,
  type TestPtj,
} from "./helpers/db";
import { seedPublishedCycle } from "./helpers/seed-published-cycle";

// Q-STAR UPM end-to-end workflow suite (Task 12), run against a LIVE
// Supabase/Postgres instance (seeded per scripts/seed-qstar.ts: the
// 2025/2026 cycle, 3 components, 14 criteria, 71 PTJ, bootstrap
// Pentadbir). See tests/e2e/helpers/db.ts and
// tests/e2e/helpers/seed-published-cycle.ts for the setup helpers this
// file relies on to stay repeatable across runs.

const PENTADBIR_EMAIL = "pentadbir@upm.edu.my";
const PENTADBIR_PASSWORD = process.env["SEED_PENTADBIR_PASSWORD"];
if (!PENTADBIR_PASSWORD) {
  throw new Error(
    "SEED_PENTADBIR_PASSWORD must be set (see .env.local) -- it is the bootstrap Pentadbir's " +
      "password created by `npm run seed:qstar`; this suite deliberately never hardcodes it.",
  );
}

// A1 already carries hand-entered draft scores from the controller's
// manual QA pass; this suite's beforeAll wipes ALL 14 criteria back to
// a blank slate anyway (see below) so any of the 14 would do, but A2 is
// used throughout for readability/traceability in failure output.
const TEST_CRITERION_CODE = "A2";

function uniqueEmail(prefix: string): string {
  return `${prefix}.${Date.now()}.${Math.floor(Math.random() * 100000)}@upm.edu.my`;
}

function createTempEvidenceFile(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qstar-e2e-"));
  const filePath = path.join(dir, "bukti-ujian.pdf");
  fs.writeFileSync(filePath, Buffer.from("%PDF-1.4\n%E2E test evidence file\n%%EOF"));
  return filePath;
}

async function login(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("E-mel").fill(email);
  await page.getByLabel("Kata laluan").fill(password);
  await page.getByRole("button", { name: "Log masuk" }).click();
  // Scoped to the heading, not getByText: the nav also always has a
  // "Dashboard Keseluruhan UPM" link for every authenticated user, so a
  // plain text match resolves to two elements (strict-mode violation).
  await expect(page.getByRole("heading", { name: "Dashboard Keseluruhan UPM" })).toBeVisible();
}

async function logout(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Log keluar" }).click();
  await expect(page).toHaveURL(/\/login/);
}

// Batch-fills every score-<ptjId> input via the native input value
// setter + a bubbling 'input' event, rather than 71 individual
// Playwright .fill() calls. This is still real DOM interaction that
// exercises ScoreTable's onChange handler exactly as a human typing
// would -- just done in one page.evaluate() round trip instead of 71,
// per the brief's "OR use page.evaluate() to batch-fill for speed"
// guidance.
//
// Fix round 1 (found live): the very first row occasionally stayed
// empty ("Wajib diisi.") after a single set+dispatch pass, while all
// other 70 rows updated correctly -- a React hydration/listener-attach
// race right after page.goto(), not a logic bug in the fill itself.
// Verifying and retrying any input whose DOM value didn't stick makes
// this self-healing regardless of the exact cause, at negligible cost
// (71 cheap re-checks).
async function fillAllScores(page: Page, ptjIds: string[], value: string): Promise<void> {
  await page.evaluate(
    async ({ ptjIds, value }) => {
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value",
      )!.set!;

      function setOne(ptjId: string): boolean {
        const input = document.getElementById(`score-${ptjId}`) as HTMLInputElement | null;
        if (!input) return false;
        nativeInputValueSetter.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        return input.value === value;
      }

      for (const ptjId of ptjIds) {
        setOne(ptjId);
      }

      // One retry pass, after yielding a tick for React to flush/attach,
      // for any input that didn't take the value the first time.
      await new Promise((resolve) => setTimeout(resolve, 50));
      for (const ptjId of ptjIds) {
        const input = document.getElementById(`score-${ptjId}`) as HTMLInputElement | null;
        if (input && input.value !== value) {
          setOne(ptjId);
        }
      }
    },
    { ptjIds, value },
  );
}

// The per-criterion review block on /pentadbir/semakan (Phase C3, the
// review half formerly on /pentadbir/review) is one of several sibling
// <section className="pentadbir-section"> elements (status table, each
// reviewable criterion) -- all share that class, so scoping by class
// alone is ambiguous. Only the per-criterion blocks render an <h3>;
// matching on that (via `has`) picks out exactly one sibling section
// since none of these sections nest inside one another.
function criterionReviewSection(page: Page, criterion: TestCriterion) {
  return page
    .locator("section.pentadbir-section")
    .filter({ has: page.getByRole("heading", { level: 3, name: new RegExp(`^${criterion.code} - `) }) });
}

test.describe("Access & login gate", () => {
  test("rejects a non-UPM email at login (client-side, before any server round trip)", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("E-mel").fill("someone@gmail.com");
    await page.getByLabel("Kata laluan").fill("whatever-password-123");
    await page.getByRole("button", { name: "Log masuk" }).click();

    await expect(page.getByText("Sila gunakan e-mel rasmi UPM (@upm.edu.my).")).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test("bootstrap Pentadbir logs in and sees the combined nav with Pentadbir module", async ({ page }) => {
    await login(page, PENTADBIR_EMAIL, PENTADBIR_PASSWORD!);
    await expect(page.getByRole("link", { name: "Pentadbir" })).toBeVisible();
  });
});

test.describe.serial(
  "Peneraju submission -> Pentadbir review -> publish gate -> published-state views",
  () => {
    let cycleId: string;
    let criterion: TestCriterion;
    let allCriteria: TestCriterion[];
    let ptjs: TestPtj[];
    let penerajuEmail: string;
    const penerajuPassword = "UjianE2EPeneraju#123";
    // The PTJ dashboard account is provisioned by the suite itself (via
    // the Pentadbir create-user UI, fresh per run with a unique email),
    // NOT assumed to pre-exist -- so `npm run seed:qstar` on a clean DB
    // followed by `npm run test:e2e` passes with no manual precondition.
    let ptjEmail: string;
    const ptjPassword = "UjianE2EPtj#123";
    let evidenceFilePath: string;

    // Runs once before every test in this describe.serial block --
    // resets ALL 14 criteria (not just the one this suite drives
    // through the UI) and clears any existing publication_snapshots for
    // the active cycle, so the whole block is repeatable run after run
    // regardless of what an earlier run (or the controller's manual QA)
    // left behind. See tests/e2e/helpers/db.ts for why a full reset
    // (not just the target criterion) is required: the "publish gate
    // rejects" test below only proves anything if the OTHER 13
    // criteria genuinely are not yet approved/locked.
    test.beforeAll(async () => {
      const cycle = await getActiveCycleForTest();
      cycleId = cycle.id;
      allCriteria = await getAllCriteriaForCycle(cycleId);
      criterion = await getCriterionByCode(cycleId, TEST_CRITERION_CODE);
      ptjs = await getAllActivePtjs();
      penerajuEmail = uniqueEmail("e2e-peneraju");
      ptjEmail = uniqueEmail("e2e-ptj");
      evidenceFilePath = createTempEvidenceFile();

      await resetPublications(cycleId);
      for (const c of allCriteria) {
        await resetCriterionWorkflowState(cycleId, c.id);
      }
    });

    test("an unpublished cycle shows 'Belum diterbitkan' on the Kelulusan page", async ({ page }) => {
      await login(page, PENTADBIR_EMAIL, PENTADBIR_PASSWORD!);
      await page.goto("/pentadbir/kelulusan");
      await expect(page.getByText("Belum diterbitkan")).toBeVisible();
    });

    test("Pentadbir creates a Peneraju user and assigns them to the test criterion", async ({ page }) => {
      await login(page, PENTADBIR_EMAIL, PENTADBIR_PASSWORD!);
      await page.goto("/pentadbir/criteria");

      await page.getByLabel("Emel (@upm.edu.my)").fill(penerajuEmail);
      await page.getByLabel("Nama penuh").fill("E2E Peneraju Ujian");
      await page.getByLabel("Kata laluan sementara").fill(penerajuPassword);
      await page.getByLabel("Peranan awal").selectOption("peneraju");
      await page.getByRole("button", { name: "Cipta pengguna" }).click();
      await expect(page.getByText("Pengguna berjaya dicipta.")).toBeVisible();

      const penerajuUserId = await getUserIdByEmail(penerajuEmail);

      const criterionRow = page.locator("tr", { hasText: criterion.code });
      await criterionRow.getByRole("combobox").selectOption({ value: penerajuUserId });
      await criterionRow.getByRole("button", { name: "Tugaskan" }).click();
      await expect(page.getByText("Peneraju berjaya ditugaskan.")).toBeVisible();
    });

    test("Peneraju cannot submit with an incomplete score table and no evidence", async ({ page }) => {
      await login(page, penerajuEmail, penerajuPassword);
      await page.goto(`/peneraju/${criterion.id}`);

      // Fill 70 of 71 PTJ scores -- deliberately leave the last one
      // empty -- and upload no evidence.
      const allButLast = ptjs.slice(0, -1).map((p) => p.id);
      await fillAllScores(page, allButLast, "8");

      await expect(page.getByRole("button", { name: "Hantar untuk semakan" })).toBeDisabled();
    });

    test("Peneraju completes all 71 scores, uploads evidence, saves a draft, and submits", async ({
      page,
    }) => {
      await login(page, penerajuEmail, penerajuPassword);
      await page.goto(`/peneraju/${criterion.id}`);

      await fillAllScores(
        page,
        ptjs.map((p) => p.id),
        "8",
      );
      await page.getByRole("button", { name: "Simpan draf" }).click();
      // saveCriterionDraft (src/lib/db/commands.ts) writes each of the 71
      // scores as a separate sequential awaited query() round trip to the
      // live remote Supabase Postgres instance -- observed live to take
      // noticeably longer than the config's default 10s expect timeout,
      // hence the generous timeout here rather than assuming a hang.
      await expect(page.getByText("Draf berjaya disimpan.")).toBeVisible({ timeout: 45_000 });

      await page.setInputFiles("#evidence", evidenceFilePath);
      await page.getByRole("button", { name: "Muat naik bukti" }).click();
      await expect(page.getByText("Fail bukti berjaya dimuat naik.")).toBeVisible();

      await expect(page.getByRole("button", { name: "Hantar untuk semakan" })).toBeEnabled();
      await page.getByRole("button", { name: "Hantar untuk semakan" }).click();
      await expect(page.getByText("Kriteria berjaya dihantar untuk semakan.")).toBeVisible();
      await expect(page.getByText(/Status:\s*Dihantar/)).toBeVisible();
    });

    test("Pentadbir returns the submitted criterion with a reason, and the Peneraju sees it", async ({
      page,
    }) => {
      await login(page, PENTADBIR_EMAIL, PENTADBIR_PASSWORD!);
      await page.goto("/pentadbir/semakan");

      const section = criterionReviewSection(page, criterion);
      await section.getByLabel("Sebab pemulangan").fill("Sila semak semula markah PTJ terakhir.");
      await section.getByRole("button", { name: "Pulangkan" }).click();
      await expect(page.getByText("Kriteria berjaya dipulangkan.")).toBeVisible();

      await logout(page);
      await login(page, penerajuEmail, penerajuPassword);
      await page.goto(`/peneraju/${criterion.id}`);
      await expect(
        page.getByText("Sebab dikembalikan: Sila semak semula markah PTJ terakhir."),
      ).toBeVisible();
    });

    test("Peneraju resubmits (scores + evidence already saved) and Pentadbir approves", async ({ page }) => {
      await login(page, penerajuEmail, penerajuPassword);
      await page.goto(`/peneraju/${criterion.id}`);
      // Scores and evidence already persisted from the earlier submit --
      // canSubmit should be true immediately on load, no re-filling needed.
      await expect(page.getByRole("button", { name: "Hantar untuk semakan" })).toBeEnabled();
      await page.getByRole("button", { name: "Hantar untuk semakan" }).click();
      await expect(page.getByText("Kriteria berjaya dihantar untuk semakan.")).toBeVisible();

      await logout(page);
      await login(page, PENTADBIR_EMAIL, PENTADBIR_PASSWORD!);
      await page.goto("/pentadbir/semakan");
      const section = criterionReviewSection(page, criterion);
      await section.getByRole("button", { name: "Perakukan" }).click();
      await expect(page.getByText("Kriteria berjaya diperakukan.")).toBeVisible();
    });

    test("publish is rejected while the other 13 criteria are still not approved/locked", async ({ page }) => {
      await login(page, PENTADBIR_EMAIL, PENTADBIR_PASSWORD!);
      await page.goto("/pentadbir/kelulusan");
      await page.getByRole("button", { name: "Terbitkan" }).click();
      await expect(
        page.getByText("Semua kriteria mesti diluluskan atau dikunci sebelum penerbitan."),
      ).toBeVisible();
    });

    test("published-state: global dashboard, PTJ dashboard, and benchmarking privacy", async ({ page }) => {
      // generateCycleOutputs (src/lib/db/commands.ts, real app code)
      // generates 1 Excel + one PDF slip per PTJ (72 files) sequentially,
      // each with its own Supabase Storage upload round trip -- observed
      // live to take well over the default per-test timeout.
      test.setTimeout(300_000);

      const pentadbirUserId = await getUserIdByEmail(PENTADBIR_EMAIL);

      // Programmatic setup (brief's test block 5): fill + force-approve
      // the other 13 criteria (this test's own criterion is already
      // approved for real, from the tests above) and publish through
      // the app's OWN commands -- not a reimplementation.
      await seedPublishedCycle({ cycleId, actorUserId: pentadbirUserId, excludeCriterionId: criterion.id });

      const ownPtj = ptjs[0]!;
      const otherPtj = ptjs[1]!;

      // Provision the PTJ dashboard account ourselves through the
      // Pentadbir create-user UI (fresh unique email per run) rather than
      // depending on any manually-created account -- this is what makes a
      // clean-seed `npm run test:e2e` pass with no manual precondition.
      // Then assign it to one specific PTJ so its dashboard has an "own
      // result" to show.
      await login(page, PENTADBIR_EMAIL, PENTADBIR_PASSWORD!);
      await page.goto("/pentadbir/criteria");

      await page.getByLabel("Emel (@upm.edu.my)").fill(ptjEmail);
      await page.getByLabel("Nama penuh").fill("E2E PTJ Ujian");
      await page.getByLabel("Kata laluan sementara").fill(ptjPassword);
      await page.getByLabel("Peranan awal").selectOption("ptj");
      await page.getByRole("button", { name: "Cipta pengguna" }).click();
      await expect(page.getByText("Pengguna berjaya dicipta.")).toBeVisible();

      const ptjUserId = await getUserIdByEmail(ptjEmail);

      const ptjRow = page.locator("tr", { hasText: ownPtj.name });
      await ptjRow.getByRole("combobox").selectOption({ value: ptjUserId });
      await ptjRow.getByRole("button", { name: "Tugaskan" }).click();
      await expect(page.getByText("Pengguna PTJ berjaya ditugaskan.")).toBeVisible();
      await logout(page);

      // Global dashboard: visible to any authenticated UPM user, no
      // role check -- shows every published PTJ's ranking.
      await login(page, PENTADBIR_EMAIL, PENTADBIR_PASSWORD!);
      await page.goto("/dashboard");
      const ptjCountCard = page.locator(".dashboard-card", { hasText: "Jumlah PTJ Dinilai" });
      await expect(ptjCountCard.locator(".dashboard-card-value")).toHaveText("71");
      await expect(page.getByText(ownPtj.name)).toBeVisible();
      await expect(page.getByText(otherPtj.name)).toBeVisible();
      await logout(page);

      // PTJ dashboard: own detail + name/rank-only benchmarking list.
      await login(page, ptjEmail, ptjPassword);
      await page.goto("/ptj");
      // Scoped to the page's own-result heading, not a plain text match:
      // the benchmarking list below also renders every PTJ's name
      // (including this one, as its highlighted own row), so a plain
      // getByText resolves to two elements.
      await expect(page.getByRole("heading", { name: new RegExp(ownPtj.name) })).toBeVisible();
      await expect(page.getByRole("link", { name: /Muat turun slip PDF/ })).toBeVisible();

      const benchmarkTable = page.locator(".ptj-dashboard-benchmark-table");
      await expect(benchmarkTable.getByText(otherPtj.name)).toBeVisible();

      // Privacy invariant (acceptance criterion 10): the benchmarking
      // list has ONLY rank + name columns -- no score column at all,
      // for any PTJ including the other one.
      const headerCells = await benchmarkTable.locator("thead th").allTextContents();
      expect(headerCells).toEqual(["Kedudukan", "Nama PTJ"]);

      const otherRow = benchmarkTable.locator("tr", { hasText: otherPtj.name });
      await expect(otherRow.locator("td")).toHaveCount(2);
    });
  },
);
