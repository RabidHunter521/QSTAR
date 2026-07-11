// Sistem Q-STAR UPM: seeds the 2025/2026 cycle configuration.
//
// Populates (idempotently, safe to re-run):
//   1. one active cycle ("2025/2026")
//   2. the 3 scoring components (A/B/C) for that cycle
//   3. the 14 criteria (6 under A, 5 under B, 3 under C) for that cycle
//   4. the master list of all 71 PTJ (Pusat Tanggungjawab)
//   5. one bootstrap Pentadbir account, so the system is loginable at all
//
// Authoritative data source: PRD section 6 (components/criteria/weights)
// and the reference image `Contoh DASHBOARD KESELURUHAN UPM.png` /
// `CONTOH Keputusan Keseluruhan Penarafan Bintang UPM 2023_2024.pdf`
// (the 71 PTJ names -- transcribed exactly; the PNG/PDF's scores and star
// groupings are outdated 2023/2024 data and are NOT seeded here; no scores
// are seeded by this script at all).
//
// This script talks to a live Postgres/Supabase instance via query() (see
// src/lib/db/client.ts) and createQstarUser() (see src/lib/db/commands.ts).
// No such instance exists in this environment -- running `npm run
// seed:qstar` here is expected to fail on connection. Execution against a
// real database is deferred to Task 12. The gates usable here are
// `npx tsc --noEmit` (this file must type-check) and `npm run test` (no
// regressions to the existing suite).

import { query } from "../src/lib/db/client";
import { createQstarUser } from "../src/lib/db/commands";

// ---------------------------------------------------------------------
// Cycle
// ---------------------------------------------------------------------

const CYCLE_NAME = "2025/2026";
const CYCLE_ACADEMIC_YEAR = "2025/2026";

// ---------------------------------------------------------------------
// Components (table `components`: cycle_id, code, name, weight_percent,
// max_score, counts_top_n) -- PRD section 6.
// ---------------------------------------------------------------------

type ComponentSeed = {
  code: "A" | "B" | "C";
  name: string;
  weightPercent: number;
  maxScore: number;
  countsTopN: number | null;
};

const COMPONENTS: ComponentSeed[] = [
  { code: "A", name: "Pengurusan", weightPercent: 60, maxScore: 60, countsTopN: null },
  { code: "B", name: "Transformasi", weightPercent: 30, maxScore: 30, countsTopN: 3 },
  { code: "C", name: "Pengurusan Pelanggan", weightPercent: 10, maxScore: 10, countsTopN: null },
];

// ---------------------------------------------------------------------
// Criteria (table `criteria`: cycle_id, component_code, code, name,
// max_score, sort_order) -- PRD section 6. Fourteen total: 6 under A
// (each max 10), 5 under B (each max 10, top 3 of 5 count toward the
// component total via counts_top_n above), 3 under C (max 4/4/2).
// ---------------------------------------------------------------------

type CriterionSeed = {
  code: string;
  componentCode: "A" | "B" | "C";
  name: string;
  maxScore: number;
  sortOrder: number;
};

const CRITERIA: CriterionSeed[] = [
  // Component A -- 6 criteria, each max 10.
  { code: "A1", componentCode: "A", name: "Indeks Akauntabiliti", maxScore: 10, sortOrder: 1 },
  { code: "A2", componentCode: "A", name: "Sumber Manusia", maxScore: 10, sortOrder: 2 },
  {
    code: "A3",
    componentCode: "A",
    name: "Pengurusan Keselamatan dan Kesihatan Pekerjaan",
    maxScore: 10,
    sortOrder: 3,
  },
  { code: "A4", componentCode: "A", name: "Pengurusan Laman Web", maxScore: 10, sortOrder: 4 },
  { code: "A5", componentCode: "A", name: "Pengurusan Kualiti", maxScore: 10, sortOrder: 5 },
  {
    code: "A6",
    componentCode: "A",
    name: "Citra Putra (KPI UPM / Pelan Tindakan Peringkat Fungsian dan Aras)",
    maxScore: 10,
    sortOrder: 6,
  },
  // Component B -- 5 criteria, each max 10 (top 3 of 5 count toward total).
  {
    code: "B1",
    componentCode: "B",
    name: "Pelaksanaan Inovasi Dalam Perkhidmatan",
    maxScore: 10,
    sortOrder: 7,
  },
  {
    code: "B2",
    componentCode: "B",
    name: "Pelaksanaan Kualiti Persekitaran Tempat Kerja (Amalan EKSA)",
    maxScore: 10,
    sortOrder: 8,
  },
  {
    code: "B3",
    componentCode: "B",
    name: "Jaringan Industri / Jaringan Komuniti",
    maxScore: 10,
    sortOrder: 9,
  },
  { code: "B4", componentCode: "B", name: "Kelestarian Hijau", maxScore: 10, sortOrder: 10 },
  { code: "B5", componentCode: "B", name: "Transformasi Digital", maxScore: 10, sortOrder: 11 },
  // Component C -- 3 criteria, max scores 4/4/2 (NOT 10 each).
  {
    code: "C1",
    componentCode: "C",
    name: "Kajian Kepuasan Pelanggan",
    maxScore: 4,
    sortOrder: 12,
  },
  { code: "C2", componentCode: "C", name: "Piagam Pelanggan", maxScore: 4, sortOrder: 13 },
  {
    code: "C3",
    componentCode: "C",
    name: "Pengurusan Maklum Balas Pelanggan",
    maxScore: 2,
    sortOrder: 14,
  },
];

// ---------------------------------------------------------------------
// PTJ (Pusat Tanggungjawab) -- the 71 UPM administrative units, in
// display order. Transcribed exactly from `Contoh DASHBOARD KESELURUHAN
// UPM.png` and cross-checked against `CONTOH Keputusan Keseluruhan
// Penarafan Bintang UPM 2023_2024.pdf` (both list PTJ 1-71 by name; only
// the NAMES and their order are used here -- the PNG/PDF's 2023/2024
// scores and star groupings are not seeded).
// ---------------------------------------------------------------------

const PTJS: string[] = [
  "Sekolah Pengajian Siswazah",
  "Fakulti Perhutanan dan Alam Sekitar",
  "Pusat Kokurikulum dan Pembangunan Pelajar",
  "Bahagian Kaunseling UPM",
  "Pusat Kesihatan Universiti",
  "Bahagian Hal Ehwal Pelajar",
  "Fakulti Kejuruteraan",
  "Institut Nanosains dan Nanoteknologi",
  "Institut Biosains",
  "Kolej Tun Dr. Ismail (KTDI)",
  "Pusat Perhubungan Alumni",
  "Fakulti Sains",
  "Fakulti Ekologi Manusia",
  "Fakulti Pertanian",
  "Fakulti Rekabentuk dan Senibina",
  "Pusat Pembangunan Keusahawanan dan Kebolehpasaran Graduan",
  "Fakulti Pengajian Pendidikan",
  "Fakulti Sains dan Teknologi Makanan",
  "Bahagian Audit Dalam",
  "Pusat Strategi dan Perhubungan Korporat",
  "Putra Science Park",
  "Institut Pengajian Sains Sosial",
  "Kolej Tan Sri Mustaffa Babjee",
  "Pusat Antarabangsa PUTRA",
  "Pusat Kebudayaan dan Kesenian Sultan Salahuddin Abdul Aziz Shah",
  "Pusat Jaminan Kualiti",
  "Pusat Pembangunan Maklumat dan Komunikasi",
  "Fakulti Bioteknologi dan Sains Biomolekul",
  "Sekolah Perniagaan dan Ekonomi",
  "Fakulti Bahasa Moden dan Komunikasi",
  "Perpustakaan Sultan Abdul Samad",
  "Kolej Sepuluh",
  "UPM Kampus Bintulu",
  "Fakulti Perubatan dan Sains Kesihatan",
  "Kolej Empat Belas",
  "Pusat Pembangunan dan Kecemerlangan Kepemimpinan Akademik",
  "Institut Antarabangsa Akuakultur dan Sains Aquatik (IAQUAS)",
  "Pusat Pertanian Putra",
  "Pusat Pengimejan Diagnostik Nuklear",
  "Pusat Transformasi Komuniti Universiti",
  "Hospital Sultan Abdul Aziz Shah",
  "Pejabat Bursar",
  "Institut Penyelidikan Penuaan Malaysia",
  "Pusat Pengurusan Wakaf, Zakat & Endowmen",
  "Pusat Asasi Sains",
  "Kolej Sultan Alaeddin Suleiman Shah (KOSASS)",
  "Pusat Hubungan dan Jaringan Industri",
  "Bahagian Kemasukan dan Bahagian Urus Tadbir Akademik",
  "Pusat Pengurusan Penyelidikan",
  "Institut Pertanian Tropika dan Sekuriti Makanan",
  "Institut Kajian Perladangan",
  "Fakulti Sains Komputer dan Teknologi Maklumat",
  "Pusat Penerbit UPM",
  "Kolej Tan Sri Aishah Ghani",
  "Fakulti Perubatan Veterinar",
  "Institut Perhutanan Tropika dan Produk Hutan",
  "Institut Penyelidikan Matematik",
  "Pejabat Pendaftar",
  "Kolej Pendeta Za'ba",
  "Pusat Pemajuan Kompetensi Bahasa",
  "Pejabat Naib Canselor (Bahagian Pentadbiran)",
  "Institut Penyelidikan Produk Halal",
  "Pejabat Pengurusan Keselamatan dan Kesihatan Pekerjaan",
  "Pejabat Pembangunan dan Pengurusan Aset",
  "Kolej Dua Belas",
  "Kolej Canselor",
  "Pejabat Penasihat Undang-Undang",
  "Akademi Sukan",
  "Polis Bantuan dan Keselamatan Universiti",
  "Pusat Islam",
  "Bahagian Perumahan dan Penempatan UPM",
];

// ---------------------------------------------------------------------
// Bootstrap Pentadbir -- the only account this seed creates. Everything
// else (Peneraju/PTJ accounts, assignments) is created through Task 6's
// UI/commands, logged in as this account, per the brief.
// ---------------------------------------------------------------------

const BOOTSTRAP_PENTADBIR_EMAIL = "pentadbir@upm.edu.my";
const BOOTSTRAP_PENTADBIR_FULL_NAME = "Pentadbir Sistem";

// ---------------------------------------------------------------------
// Build-time assertions -- fail loudly and immediately (before any DB
// call) if the seed data itself is wrong, rather than silently seeding a
// bad configuration.
// ---------------------------------------------------------------------

function assertSeedDataIsValid(): void {
  if (COMPONENTS.length !== 3) {
    throw new Error(`Expected exactly 3 components, got ${COMPONENTS.length}.`);
  }
  if (CRITERIA.length !== 14) {
    throw new Error(`Expected exactly 14 criteria, got ${CRITERIA.length}.`);
  }
  if (PTJS.length !== 71) {
    throw new Error(`Expected exactly 71 PTJ, got ${PTJS.length}.`);
  }

  const uniquePtjNames = new Set(PTJS);
  if (uniquePtjNames.size !== PTJS.length) {
    throw new Error("Duplicate PTJ name(s) found in the PTJS list.");
  }

  const componentB = COMPONENTS.find((c) => c.code === "B");
  if (!componentB || componentB.countsTopN !== 3) {
    throw new Error("Component B must have counts_top_n = 3 (the 'top 3 of 5' rule).");
  }

  const weightSum = COMPONENTS.reduce((sum, c) => sum + c.weightPercent, 0);
  if (weightSum !== 100) {
    throw new Error(`Component weight_percent values must sum to 100, got ${weightSum}.`);
  }

  const componentMaxSum = COMPONENTS.reduce((sum, c) => sum + c.maxScore, 0);
  if (componentMaxSum !== 100) {
    throw new Error(`Component max_score values must sum to 100, got ${componentMaxSum}.`);
  }

  for (const code of ["A", "B", "C"] as const) {
    const component = COMPONENTS.find((c) => c.code === code)!;
    const criteriaForComponent = CRITERIA.filter((c) => c.componentCode === code);

    if (code === "A" && criteriaForComponent.length !== 6) {
      throw new Error(`Component A must have 6 criteria, got ${criteriaForComponent.length}.`);
    }
    if (code === "B" && criteriaForComponent.length !== 5) {
      throw new Error(`Component B must have 5 criteria, got ${criteriaForComponent.length}.`);
    }
    if (code === "C" && criteriaForComponent.length !== 3) {
      throw new Error(`Component C must have 3 criteria, got ${criteriaForComponent.length}.`);
    }

    if (code === "C") {
      const cMaxScores = criteriaForComponent.map((c) => c.maxScore);
      if (cMaxScores.join(",") !== "4,4,2") {
        throw new Error(`Component C criteria max_score must be 4,4,2 in order, got ${cMaxScores.join(",")}.`);
      }
    } else {
      for (const criterion of criteriaForComponent) {
        if (criterion.maxScore !== 10) {
          throw new Error(
            `Component ${code} criterion ${criterion.code} must have max_score 10, got ${criterion.maxScore}.`,
          );
        }
      }
    }

    // Component A's max_score (60) must equal the sum of its criteria's
    // max_score (6 * 10 = 60) -- every A criterion always counts.
    if (code === "A") {
      const sum = criteriaForComponent.reduce((s, c) => s + c.maxScore, 0);
      if (sum !== component.maxScore) {
        throw new Error(`Component A max_score (${component.maxScore}) must equal sum of its criteria (${sum}).`);
      }
    }
    // Component B's max_score (30) must equal counts_top_n (3) * the
    // per-criterion max_score (10) -- only the top 3 of 5 count.
    if (code === "B") {
      const perCriterionMax = criteriaForComponent[0]!.maxScore;
      const expected = component.countsTopN! * perCriterionMax;
      if (expected !== component.maxScore) {
        throw new Error(`Component B max_score (${component.maxScore}) must equal counts_top_n * per-criterion max (${expected}).`);
      }
    }
    // Component C's max_score (10) must equal the sum of its criteria's
    // max_score (4 + 4 + 2 = 10).
    if (code === "C") {
      const sum = criteriaForComponent.reduce((s, c) => s + c.maxScore, 0);
      if (sum !== component.maxScore) {
        throw new Error(`Component C max_score (${component.maxScore}) must equal sum of its criteria (${sum}).`);
      }
    }
  }

  const criteriaCodes = new Set(CRITERIA.map((c) => c.code));
  if (criteriaCodes.size !== CRITERIA.length) {
    throw new Error("Duplicate criterion code(s) found in the CRITERIA list.");
  }
}

async function seedCycle(): Promise<string> {
  const rows = await query<{ id: string }>(
    `insert into cycles (name, academic_year, status)
     values ($1, $2, 'active')
     on conflict (name) do update set status = excluded.status, updated_at = now()
     returning id`,
    [CYCLE_NAME, CYCLE_ACADEMIC_YEAR],
  );
  const cycle = rows[0];
  if (!cycle) {
    throw new Error("Failed to insert/update the cycle row.");
  }
  return cycle.id;
}

async function seedComponents(cycleId: string): Promise<number> {
  let inserted = 0;
  for (const component of COMPONENTS) {
    const rows = await query<{ id: string }>(
      `insert into components (cycle_id, code, name, weight_percent, max_score, counts_top_n)
       values ($1, $2, $3, $4, $5, $6)
       on conflict (cycle_id, code) do nothing
       returning id`,
      [cycleId, component.code, component.name, component.weightPercent, component.maxScore, component.countsTopN],
    );
    inserted += rows.length;
  }
  return inserted;
}

async function seedCriteria(cycleId: string): Promise<number> {
  let inserted = 0;
  for (const criterion of CRITERIA) {
    const rows = await query<{ id: string }>(
      `insert into criteria (cycle_id, component_code, code, name, max_score, sort_order)
       values ($1, $2, $3, $4, $5, $6)
       on conflict (cycle_id, code) do nothing
       returning id`,
      [cycleId, criterion.componentCode, criterion.code, criterion.name, criterion.maxScore, criterion.sortOrder],
    );
    inserted += rows.length;
  }
  return inserted;
}

async function seedPtjs(): Promise<number> {
  let inserted = 0;
  for (let index = 0; index < PTJS.length; index += 1) {
    const name = PTJS[index]!;
    const displayOrder = index + 1;
    const rows = await query<{ id: string }>(
      `insert into ptjs (name, display_order, is_active)
       values ($1, $2, true)
       on conflict (name) do nothing
       returning id`,
      [name, displayOrder],
    );
    inserted += rows.length;
  }
  return inserted;
}

async function seedBootstrapPentadbir(): Promise<boolean> {
  const existingRows = await query<{ id: string }>(
    `select id from qstar_users where email = $1`,
    [BOOTSTRAP_PENTADBIR_EMAIL],
  );
  if (existingRows.length > 0) {
    console.log(`Bootstrap Pentadbir already exists (${BOOTSTRAP_PENTADBIR_EMAIL}), skipping.`);
    return false;
  }

  const temporaryPassword = process.env["SEED_PENTADBIR_PASSWORD"];
  if (!temporaryPassword) {
    throw new Error(
      "SEED_PENTADBIR_PASSWORD environment variable is not set. Set it to the bootstrap " +
        "Pentadbir's temporary password before running `npm run seed:qstar` (it is never " +
        "hardcoded in this script so it is not committed to the repo).",
    );
  }

  await createQstarUser({
    email: BOOTSTRAP_PENTADBIR_EMAIL,
    fullName: BOOTSTRAP_PENTADBIR_FULL_NAME,
    temporaryPassword,
    initialRole: "pentadbir",
  });
  console.log(`Bootstrap Pentadbir created: ${BOOTSTRAP_PENTADBIR_EMAIL}`);
  return true;
}

async function main(): Promise<void> {
  assertSeedDataIsValid();

  const cycleId = await seedCycle();
  console.log(`Cycle "${CYCLE_NAME}" ready (id=${cycleId}, status=active).`);

  const componentsInserted = await seedComponents(cycleId);
  console.log(`Components: ${componentsInserted} inserted, ${COMPONENTS.length - componentsInserted} already present.`);

  const criteriaInserted = await seedCriteria(cycleId);
  console.log(`Criteria: ${criteriaInserted} inserted, ${CRITERIA.length - criteriaInserted} already present.`);

  const ptjsInserted = await seedPtjs();
  console.log(`PTJ: ${ptjsInserted} inserted, ${PTJS.length - ptjsInserted} already present (target 71).`);

  await seedBootstrapPentadbir();

  console.log("Seed complete.");
}

main().catch((error: unknown) => {
  console.error("Seed failed:", error);
  process.exit(1);
});
