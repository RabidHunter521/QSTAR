import { redirect } from "next/navigation";
import { getQstarSession } from "@/lib/auth/get-qstar-session";
import {
  getActiveCycle,
  getActivePtjs,
  getCriteriaWithStatusForCycle,
  getLatestPublicationSnapshot,
  getPublishedFilesForSnapshot,
  getPublishedSnapshotView,
} from "@/lib/db/queries";
import { buildFormatSheet, type FormatColumn } from "@/lib/export/format-sheet";
import { createSupabasePublishedFileStorage } from "@/lib/storage/supabase-published-file-storage";
import { StatusChip } from "@/components/status-chip";
import { ActionForm } from "./action-form";
import { approveAllAction, publishCycleAction } from "./actions";

// Pentadbir "Kelulusan dan Pengesahan" page (Phase C4, item 7d): the
// publish half carved out of the old /pentadbir/review page. Global
// Luluskan Semua (bulk-approve), separate Terbitkan (publish), the
// on-screen FORMAT display, and the Excel/PDF download links.
//
// Per Task 6's resolution #4 (PRD 8.1: "menyembunyikan item menu sahaja
// tidak mencukupi" -- hiding a menu item alone is not enough), this page
// independently re-checks the "pentadbir" role before rendering; every
// Server Action in ./actions.ts re-checks it again on its own.

const STATUS_LABELS: Record<string, string> = {
  draft: "Draf",
  submitted: "Dihantar",
  returned: "Dipulangkan",
  approved: "Diluluskan",
  locked: "Dikunci",
};

// Trim floating-point noise for on-screen display without mangling
// integer columns (BIL/star/rank): integers show as-is, decimals to at
// most 2 places. The Excel keeps the raw numeric values.
function formatCell(value: string | number | null): string {
  if (value === null) {
    return "";
  }
  if (typeof value === "number") {
    return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
  }
  return value;
}

// Contiguous run of columns sharing a non-empty group label, for the
// merged group-header row.
type GroupRun = { group: string; span: number };

function computeGroupRuns(columns: FormatColumn[]): GroupRun[] {
  const runs: GroupRun[] = [];
  for (const column of columns) {
    const last = runs[runs.length - 1];
    if (last && last.group === column.group) {
      last.span += 1;
    } else {
      runs.push({ group: column.group, span: 1 });
    }
  }
  return runs;
}

export default async function PentadbirKelulusanPage() {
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
        <h1>Kelulusan dan Pengesahan</h1>
        <p className="pentadbir-empty-state">Tiada sesi penilaian aktif buat masa ini.</p>
      </section>
    );
  }

  const [criteria, ptjs, latestSnapshot] = await Promise.all([
    getCriteriaWithStatusForCycle(activeCycle.id),
    getActivePtjs(),
    getLatestPublicationSnapshot(activeCycle.id),
  ]);

  const statusCounts = criteria.reduce<Record<string, number>>((counts, criterion) => {
    counts[criterion.status] = (counts[criterion.status] ?? 0) + 1;
    return counts;
  }, {});

  const approvedCount = (statusCounts["approved"] ?? 0) + (statusCounts["locked"] ?? 0);
  const totalCriteria = criteria.length;

  // FORMAT display + download links come from the latest published
  // snapshot (the same source the official Excel is generated from), so
  // what the Pentadbir sees on screen matches the file exactly. Empty
  // until the first Terbitkan.
  let formatSheet = null;
  let excelDownloadUrl: string | null = null;
  const pdfDownloadUrlByPtjId = new Map<string, string>();

  if (latestSnapshot) {
    const [snapshotView, publishedFiles] = await Promise.all([
      getPublishedSnapshotView(latestSnapshot.id),
      getPublishedFilesForSnapshot(latestSnapshot.id),
    ]);

    if (snapshotView) {
      formatSheet = buildFormatSheet(snapshotView);
    }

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

  const groupRuns = formatSheet ? computeGroupRuns(formatSheet.columns) : [];

  return (
    <section className="pentadbir-review-page">
      <h1>Kelulusan dan Pengesahan</h1>
      <p className="pentadbir-cycle-name">Sesi Penilaian aktif: {activeCycle.name}</p>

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
          aria-label="Kemajuan kelulusan kriteria"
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

      <section className="pentadbir-section">
        <h2>Luluskan Semua</h2>
        <p>Meluluskan semua kriteria berstatus &quot;Dihantar&quot; sekali gus.</p>
        <ActionForm action={approveAllAction.bind(null, activeCycle.id)}>
          <button type="submit" className="btn btn-primary">
            Luluskan Semua
          </button>
        </ActionForm>
      </section>

      <section className="pentadbir-section">
        <h2>Terbitkan</h2>
        <p>
          Mengunci dan menerbitkan snapshot rasmi. Semua kriteria mesti telah diluluskan terlebih
          dahulu.
        </p>
        <ActionForm action={publishCycleAction.bind(null, activeCycle.id)}>
          <button type="submit" className="btn btn-primary">
            Terbitkan
          </button>
        </ActionForm>
      </section>

      <section className="pentadbir-section">
        <h2>Paparan FORMAT</h2>
        {!formatSheet ? (
          <p className="pentadbir-empty-state">Paparan FORMAT akan tersedia selepas penerbitan.</p>
        ) : (
          <div className="pentadbir-format-scroll">
            <table className="pentadbir-format-table">
              <thead>
                <tr>
                  {groupRuns.map((run, index) =>
                    run.group === "" ? (
                      // Meta columns (BIL/NAMA PTJ/Peratus/...) span the
                      // group + sub-header rows. A run of empty-group
                      // columns is never longer than 1 in practice, but
                      // render one header cell per column to be safe.
                      formatSheet!.columns
                        .slice(
                          groupRuns.slice(0, index).reduce((n, r) => n + r.span, 0),
                          groupRuns.slice(0, index).reduce((n, r) => n + r.span, 0) + run.span,
                        )
                        .map((column, offset) => (
                          <th key={`meta-${index}-${offset}`} rowSpan={2}>
                            {column.header}
                          </th>
                        ))
                    ) : (
                      <th key={`group-${index}`} colSpan={run.span}>
                        {run.group}
                      </th>
                    ),
                  )}
                </tr>
                <tr>
                  {formatSheet.columns.map((column, index) =>
                    column.group === "" ? null : <th key={`sub-${index}`}>{column.header}</th>,
                  )}
                </tr>
                <tr>
                  {formatSheet.columns.map((column, index) => (
                    <th key={`peneraju-${index}`} className="pentadbir-format-peneraju">
                      {column.penerajuCode ?? ""}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {formatSheet.rows.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    {row.values.map((value, colIndex) => (
                      <td key={colIndex}>{formatCell(value)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="pentadbir-section">
        <h2>Muat turun</h2>
        {!latestSnapshot ? (
          <p className="pentadbir-empty-state">Belum diterbitkan.</p>
        ) : (
          <div className="pentadbir-publication-summary">
            <p>
              Snapshot #{latestSnapshot.snapshotNumber} diterbitkan pada{" "}
              {new Date(latestSnapshot.publishedAt).toLocaleString("ms-MY")}
            </p>

            {excelDownloadUrl && (
              <p>
                <a href={excelDownloadUrl} target="_blank" rel="noreferrer">
                  Muat turun Excel rasmi (FORMAT)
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
      </section>
    </section>
  );
}
