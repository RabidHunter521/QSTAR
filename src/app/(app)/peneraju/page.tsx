import Link from "next/link";
import { redirect } from "next/navigation";
import { getQstarSession } from "@/lib/auth/get-qstar-session";
import { getActiveCycle, getAssignedCriteriaForCycle } from "@/lib/db/queries";
import { StatusChip } from "@/components/status-chip";

// Peneraju criteria list (PRD 8.3: "kriteria yang ditugaskan dalam
// kitaran aktif"). The (app)/layout.tsx already redirects
// unauthenticated users, but per this task's resolution #4 (PRD 8.1:
// "menyembunyikan item menu sahaja tidak mencukupi" -- hiding a menu
// item alone is not enough) this page independently re-checks the
// "peneraju" role before rendering, since a signed-in user with no
// Peneraju role could otherwise reach this URL directly.

const STATUS_LABELS: Record<string, string> = {
  draft: "Draf",
  submitted: "Dihantar",
  returned: "Dikembalikan",
  approved: "Diluluskan",
  locked: "Dikunci",
};

export default async function PeneratjuPage() {
  const session = await getQstarSession();

  if (!session) {
    redirect("/login");
  }

  if (!session.roles.includes("peneraju")) {
    redirect("/dashboard");
  }

  const activeCycle = await getActiveCycle();

  return (
    <section className="peneraju-page">
      <h1>Peneraju</h1>

      {!activeCycle ? (
        <p className="peneraju-empty-state">
          Tiada sesi penilaian aktif buat masa ini. Sila hubungi Pentadbir Sistem Q-STAR.
        </p>
      ) : (
        <>
          <p className="peneraju-cycle-name">Sesi Penilaian aktif: {activeCycle.name}</p>
          <CriteriaList cycleId={activeCycle.id} criterionIds={session.criterionIds} />
        </>
      )}
    </section>
  );
}

async function CriteriaList({ cycleId, criterionIds }: { cycleId: string; criterionIds: string[] }) {
  const criteria = await getAssignedCriteriaForCycle(cycleId, criterionIds);

  if (criteria.length === 0) {
    return (
      <p className="peneraju-empty-state">Tiada kriteria ditugaskan kepada anda dalam sesi penilaian ini.</p>
    );
  }

  return (
    <ul className="peneraju-criteria-list">
      {criteria.map((criterion) => (
        <li key={criterion.id}>
          <Link href={`/peneraju/${criterion.id}`} className="peneraju-criterion-link">
            <span className="peneraju-criterion-code">{criterion.code}</span>
            <span className="peneraju-criterion-name">{criterion.name}</span>
            <StatusChip status={criterion.status}>
              {STATUS_LABELS[criterion.status] ?? criterion.status}
            </StatusChip>
          </Link>
        </li>
      ))}
    </ul>
  );
}
