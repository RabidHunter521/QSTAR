import { redirect } from "next/navigation";
import { getQstarSession } from "@/lib/auth/get-qstar-session";
import {
  getActiveCycle,
  getActivePtjs,
  getCriteriaWithStatusForCycle,
  getCriterionEvidenceFile,
  getCriterionScoresWithPtjNames,
  getLatestPublicationSnapshot,
  getPublishedFilesForSnapshot,
} from "@/lib/db/queries";
import { createSupabaseEvidenceStorage } from "@/lib/storage/supabase-evidence-storage";
import { createSupabasePublishedFileStorage } from "@/lib/storage/supabase-published-file-storage";
import { ActionForm } from "./action-form";
import {
  adminEditScoreAction,
  approveCriterionAction,
  publishCycleAction,
  returnCriterionAction,
} from "./actions";

// Pentadbir review/return/edit/approve/publish/download page (Task 8).
// Per Task 6's resolution #4 (PRD 8.1: "menyembunyikan item menu sahaja
// tidak mencukupi" -- hiding a menu item alone is not enough), this page
// independently re-checks the "pentadbir" role before rendering, same
// as every other Pentadbir page; every Server Action in ./actions.ts
// re-checks it again on its own.

const STATUS_LABELS: Record<string, string> = {
  draft: "Draf",
  submitted: "Dihantar",
  returned: "Dipulangkan",
  approved: "Diluluskan",
  locked: "Dikunci",
};

// Criteria whose scores/evidence are worth showing on this page -- a
// 'draft' criterion still belongs to the Peneraju and has nothing yet
// for Pentadbir to act on; 'locked' has already been decided.
//
// 'returned' is included here even though returnCriterion/
// approveCriterion/adminEditScore's own server-side status gates never
// accept a 'returned' criterion (only 'submitted'/'approved') -- fix
// round 1, found live: returnCriterionAction's revalidatePath makes this
// very same list re-filter in the SAME transition that shows its
// success message. With 'returned' excluded, the just-returned
// criterion's whole <section> (including the ActionForm holding
// "Kriteria berjaya dipulangkan.") unmounted before a user could ever
// see it -- confirmed via e2e: the DOM snapshot at the moment of
// failure showed the criterion already relabelled "Dipulangkan" with no
// success message anywhere on the page. Keeping the section mounted
// after a return fixes that, at the cost of the admin-edit-score form
// remaining visible for a 'returned' criterion too -- guarded
// separately below so it doesn't invite an edit attempt the server
// would just reject anyway.
const REVIEWABLE_STATUSES = new Set(["submitted", "approved", "returned"]);

export default async function PentadbirReviewPage() {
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
        <h1>Semakan, kunci &amp; penerbitan</h1>
        <p className="pentadbir-empty-state">Tiada sesi penilaian aktif buat masa ini.</p>
      </section>
    );
  }

  const [criteria, ptjs, latestSnapshot] = await Promise.all([
    getCriteriaWithStatusForCycle(activeCycle.id),
    getActivePtjs(),
    getLatestPublicationSnapshot(activeCycle.id),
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
      return { criterion, scores, evidence, evidenceUrl };
    }),
  );

  let excelDownloadUrl: string | null = null;
  const pdfDownloadUrlByPtjId = new Map<string, string>();

  if (latestSnapshot) {
    const publishedFiles = await getPublishedFilesForSnapshot(latestSnapshot.id);
    const publishedFileStorage = createSupabasePublishedFileStorage();

    for (const file of publishedFiles) {
      const url = await publishedFileStorage.getSignedReadUrl(file.storagePath);
      if (file.fileType === "excel_official") {
        excelDownloadUrl = url;
      } else if (file.fileType === "pdf_slip" && file.ptjId) {
        pdfDownloadUrlByPtjId.set(file.ptjId, url);
      }
    }
  }

  return (
    <section className="pentadbir-review-page">
      <h1>Semakan, kunci &amp; penerbitan</h1>
      <p className="pentadbir-cycle-name">Sesi Penilaian aktif: {activeCycle.name}</p>

      <section className="pentadbir-section">
        <h2>Status kriteria</h2>

        <table className="pentadbir-criteria-table">
          <thead>
            <tr>
              <th>Kod</th>
              <th>Nama</th>
              <th>Komponen</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {criteria.map((criterion) => (
              <tr key={criterion.id}>
                <td>{criterion.code}</td>
                <td>{criterion.name}</td>
                <td>{criterion.componentCode}</td>
                <td>
                  {STATUS_LABELS[criterion.status] ?? criterion.status}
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
              {criterion.code} - {criterion.name} ({STATUS_LABELS[criterion.status] ?? criterion.status})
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
                  <th>PTJ</th>
                  <th>Markah</th>
                </tr>
              </thead>
              <tbody>
                {scores.map((score) => (
                  <tr key={score.ptjId}>
                    <td>{score.ptjName}</td>
                    <td>{score.rawScore}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="pentadbir-review-actions">
              {/* Fix round 2 (found live, same root cause as the
                  REVIEWABLE_STATUSES fix above): these two ActionForms
                  must stay MOUNTED regardless of criterion.status, not
                  just their containing section. returnCriterionAction/
                  approveCriterionAction's own success message lives in
                  THIS component's local useActionState -- if the whole
                  ActionForm is conditionally rendered on
                  `status === "submitted"`, then the very submission that
                  flips the status away from "submitted" also unmounts
                  the component holding its own "Kriteria berjaya
                  dipulangkan."/"...diluluskan." confirmation, in the
                  same transition, before a user can see it. Only the
                  interactive controls inside are conditional now; the
                  ActionForm (and its feedback area) is always present
                  for every criterion this page shows. */}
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

              <ActionForm action={approveCriterionAction.bind(null, activeCycle.id, criterion.id)}>
                {criterion.status === "submitted" && <button type="submit">Luluskan</button>}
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

      <section className="pentadbir-section">
        <h2>Penerbitan</h2>

        {!latestSnapshot ? (
          <p className="pentadbir-empty-state">Belum diterbitkan</p>
        ) : (
          <div className="pentadbir-publication-summary">
            <p>
              Snapshot #{latestSnapshot.snapshotNumber} diterbitkan pada{" "}
              {new Date(latestSnapshot.publishedAt).toLocaleString("ms-MY")}
            </p>

            {excelDownloadUrl && (
              <p>
                <a href={excelDownloadUrl} target="_blank" rel="noreferrer">
                  Muat turun Excel rasmi
                </a>
              </p>
            )}

            <table className="pentadbir-download-table">
              <thead>
                <tr>
                  <th>PTJ</th>
                  <th>Slip PDF</th>
                </tr>
              </thead>
              <tbody>
                {ptjs.map((ptj) => {
                  const url = pdfDownloadUrlByPtjId.get(ptj.id);
                  return (
                    <tr key={ptj.id}>
                      <td>{ptj.name}</td>
                      <td>
                        {url ? (
                          <a href={url} target="_blank" rel="noreferrer">
                            Muat turun
                          </a>
                        ) : (
                          "-"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <ActionForm action={publishCycleAction.bind(null, activeCycle.id)}>
          <button type="submit">Terbitkan</button>
        </ActionForm>
      </section>
    </section>
  );
}
