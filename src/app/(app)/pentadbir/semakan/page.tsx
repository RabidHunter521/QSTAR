import { redirect } from "next/navigation";
import { getQstarSession } from "@/lib/auth/get-qstar-session";
import {
  getActiveCycle,
  getActivePtjs,
  getCriteriaWithStatusForCycle,
  getCriterionEvidenceFile,
  getCriterionScoresWithPtjNames,
} from "@/lib/db/queries";
import { createSupabaseEvidenceStorage } from "@/lib/storage/supabase-evidence-storage";
import { StatusChip } from "@/components/status-chip";
import { ActionForm } from "./action-form";
import {
  adminEditScoreAction,
  perakukanCriterionAction,
  returnCriterionAction,
} from "./actions";

// Pentadbir Semakan page (Phase C3, item 7c): the review half carved out
// of the old /pentadbir/review page -- status table, per-criterion
// scores/evidence, and the Pulangkan / Perakukan / Sunting markah
// actions. Publishing (Penerbitan) lives on /pentadbir/kelulusan (C4).
//
// Per Task 6's resolution #4 (PRD 8.1: "menyembunyikan item menu sahaja
// tidak mencukupi" -- hiding a menu item alone is not enough), this page
// independently re-checks the "pentadbir" role before rendering, same as
// every other Pentadbir page; every Server Action in ./actions.ts
// re-checks it again on its own.

const STATUS_LABELS: Record<string, string> = {
  draft: "Draf",
  submitted: "Dihantar",
  returned: "Dipulangkan",
  approved: "Diluluskan",
  locked: "Dikunci",
};

// Criteria worth showing a detail section for -- a 'draft' criterion
// still belongs to the Peneraju and has nothing yet for Pentadbir to act
// on; 'locked' has already been decided. 'returned' is kept in the set
// (even though the action status-gates only accept 'submitted') so a
// just-returned criterion's <section> -- including the ActionForm
// holding its "Kriteria berjaya dipulangkan." success message -- stays
// mounted through the revalidate that fires in the same transition. Same
// reasoning the pre-split review page documented at length.
const REVIEWABLE_STATUSES = new Set(["submitted", "approved", "returned"]);

function formatSubmittedAt(submittedAt: string | null): string {
  if (!submittedAt) {
    return "—";
  }
  return new Date(submittedAt).toLocaleString("ms-MY");
}

export default async function PentadbirSemakanPage() {
  const session = await getQstarSession();

  if (!session) {
    redirect("/login");
  }

  if (!session.roles.includes("pentadbir")) {
    redirect("/dashboard");
  }

  const activeCycle = await getActiveCycle();

  if (!activeCycle) {
    return (
      <section className="pentadbir-review-page">
        <h1>Semakan</h1>
        <p className="pentadbir-empty-state">Tiada sesi penilaian aktif buat masa ini.</p>
      </section>
    );
  }

  const [criteria, ptjs] = await Promise.all([
    getCriteriaWithStatusForCycle(activeCycle.id),
    getActivePtjs(),
  ]);

  const evidenceStorage = createSupabaseEvidenceStorage();
  const reviewableCriteria = criteria.filter((criterion) => REVIEWABLE_STATUSES.has(criterion.status));

  const criterionDetails = await Promise.all(
    reviewableCriteria.map(async (criterion) => {
      const [scores, evidence] = await Promise.all([
        getCriterionScoresWithPtjNames(activeCycle.id, criterion.id),
        getCriterionEvidenceFile(activeCycle.id, criterion.id),
      ]);
      const evidenceUrl = evidence ? await evidenceStorage.getSignedReadUrl(evidence.storagePath) : null;
      // Item 7c: number the 71 PTJ rows 1-71 sorted alphabetically by
      // PTJ name (ms-MY), matching the PRD ranking tie-break "nama PTJ
      // secara abjad menaik". Sorted in the component so the shared
      // shared getCriterionScoresWithPtjNames query is left untouched.
      const sortedScores = [...scores].sort((a, b) => a.ptjName.localeCompare(b.ptjName, "ms-MY"));
      return { criterion, scores: sortedScores, evidence, evidenceUrl };
    }),
  );

  return (
    <section className="pentadbir-review-page">
      <h1>Semakan</h1>
      <p className="pentadbir-cycle-name">Sesi Penilaian aktif: {activeCycle.name}</p>

      <section className="pentadbir-section">
        <h2>Status kriteria</h2>

        <table className="pentadbir-criteria-table">
          <thead>
            <tr>
              <th>Kod</th>
              <th>Nama</th>
              <th>Komponen</th>
              <th>Tarikh &amp; Masa Penghantaran</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {criteria.map((criterion) => (
              <tr key={criterion.id}>
                <td>{criterion.code}</td>
                <td>{criterion.name}</td>
                <td>{criterion.componentCode}</td>
                <td>{formatSubmittedAt(criterion.submittedAt)}</td>
                <td>
                  <StatusChip status={criterion.status}>
                    {STATUS_LABELS[criterion.status] ?? criterion.status}
                  </StatusChip>
                  {criterion.status === "returned" && criterion.returnedReason && (
                    <p className="pentadbir-returned-reason">Sebab: {criterion.returnedReason}</p>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {criterionDetails.length === 0 ? (
        <p className="pentadbir-empty-state">Tiada kriteria menunggu semakan buat masa ini.</p>
      ) : (
        criterionDetails.map(({ criterion, scores, evidence, evidenceUrl }) => (
          <section className="pentadbir-section" key={criterion.id}>
            <h3>
              {criterion.code} - {criterion.name}{" "}
              <StatusChip status={criterion.status}>
                {STATUS_LABELS[criterion.status] ?? criterion.status}
              </StatusChip>
            </h3>

            {evidence ? (
              evidenceUrl ? (
                <p>
                  Bukti:{" "}
                  <a href={evidenceUrl} target="_blank" rel="noreferrer">
                    {evidence.originalFilename}
                  </a>
                </p>
              ) : (
                <p>Bukti: {evidence.originalFilename}</p>
              )
            ) : (
              <p>Tiada fail bukti.</p>
            )}

            <table className="pentadbir-score-table">
              <thead>
                <tr>
                  <th>Bil.</th>
                  <th>PTJ</th>
                  <th>Markah</th>
                </tr>
              </thead>
              <tbody>
                {scores.map((score, index) => (
                  <tr key={score.ptjId}>
                    <td>{index + 1}</td>
                    <td>{score.ptjName}</td>
                    <td>{score.rawScore}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="pentadbir-review-actions">
              {/* These ActionForms stay MOUNTED regardless of
                  criterion.status (only the interactive controls inside
                  are conditional): each action's success message lives in
                  the ActionForm's local useActionState, so if the form
                  were conditionally rendered on `status === "submitted"`,
                  the very submission that flips the status away from
                  "submitted" would also unmount the component holding its
                  own confirmation, in the same transition, before a user
                  could see it. Same fix the pre-split review page used. */}
              <ActionForm action={returnCriterionAction.bind(null, activeCycle.id, criterion.id)}>
                {criterion.status === "submitted" && (
                  <>
                    <label>
                      Sebab pemulangan
                      <input type="text" name="reason" required />
                    </label>
                    <button type="submit">Pulangkan</button>
                  </>
                )}
              </ActionForm>

              <ActionForm action={perakukanCriterionAction.bind(null, activeCycle.id, criterion.id)}>
                {criterion.status === "submitted" && <button type="submit">Perakukan</button>}
              </ActionForm>

              {(criterion.status === "submitted" || criterion.status === "approved") && (
                <ActionForm action={adminEditScoreAction.bind(null, activeCycle.id, criterion.id)}>
                  <label>
                    PTJ
                    <select name="ptjId" defaultValue="" required>
                      <option value="" disabled>
                        Pilih PTJ
                      </option>
                      {ptjs.map((ptj) => (
                        <option key={ptj.id} value={ptj.id}>
                          {ptj.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Markah baharu
                    <input
                      type="number"
                      name="newScore"
                      step="0.01"
                      min="0"
                      max={criterion.maxScore}
                      required
                    />
                  </label>
                  <label>
                    Sebab
                    <input type="text" name="reason" required />
                  </label>
                  <button type="submit">Sunting markah</button>
                </ActionForm>
              )}
            </div>
          </section>
        ))
      )}
    </section>
  );
}
