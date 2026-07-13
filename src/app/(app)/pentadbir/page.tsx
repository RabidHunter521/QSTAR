import Link from "next/link";
import { redirect } from "next/navigation";
import { ListChecks, Users, SearchCheck, Stamp, ArrowRight } from "lucide-react";
import { getQstarSession } from "@/lib/auth/get-qstar-session";
import {
  getActiveCycle,
  getActivePtjs,
  getCriteriaWithAssignmentsForCycle,
  listQstarUsersWithRoles,
} from "@/lib/db/queries";

// Pentadbir overview (Task 6). Per this task's resolution #4 (PRD 8.1:
// "menyembunyikan item menu sahaja tidak mencukupi" -- hiding a menu
// item alone is not enough), this page independently re-checks the
// "pentadbir" role before rendering, the same per-role pattern Task 5
// established for /peneraju.

export default async function PentadbirPage() {
  const session = await getQstarSession();

  if (!session) {
    redirect("/login");
  }

  if (!session.roles.includes("pentadbir")) {
    redirect("/dashboard");
  }

  const activeCycle = await getActiveCycle();
  const [users, ptjs, criteria] = await Promise.all([
    listQstarUsersWithRoles(),
    getActivePtjs(),
    activeCycle ? getCriteriaWithAssignmentsForCycle(activeCycle.id) : Promise.resolve([]),
  ]);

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
}
