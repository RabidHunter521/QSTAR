import Link from "next/link";
import { redirect } from "next/navigation";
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

  return (
    <section className="pentadbir-page">
      <h1>Pentadbir</h1>

      {!activeCycle ? (
        <p className="pentadbir-empty-state">Tiada sesi penilaian aktif buat masa ini.</p>
      ) : (
        <p className="pentadbir-cycle-name">Sesi Penilaian aktif: {activeCycle.name}</p>
      )}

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

      <nav className="pentadbir-links">
        <Link href="/pentadbir/criteria">Persediaan pengguna &amp; penugasan</Link>
        <Link href="/pentadbir/peneraju">Akses kriteria Peneraju</Link>
        <Link href="/pentadbir/review">Semakan, kunci &amp; penerbitan</Link>
      </nav>
    </section>
  );
}
