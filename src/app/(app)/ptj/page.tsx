import Link from "next/link";
import { redirect } from "next/navigation";
import { getQstarSession } from "@/lib/auth/get-qstar-session";
import {
  getActivePtjs,
  getBenchmarkingList,
  getLatestPublicationSnapshot,
  getPtjCriterionBreakdown,
  getPtjPublishedResult,
  getPublishedFilesForSnapshot,
  listPublishedCycles,
  type PtjRecord,
} from "@/lib/db/queries";
import { createSupabasePublishedFileStorage } from "@/lib/storage/supabase-published-file-storage";
import { componentLabelWithWeight } from "@/lib/domain/scoring";
import { DashboardCards, type DashboardStatCard } from "@/components/dashboard-cards";
import { StatusBadge } from "@/components/status-badge";

// Dashboard PTJ (PRD 8.4): a PTJ user's own published detail, plus a
// name+rank-only benchmarking list of every other PTJ. Per Task 5/6's
// established per-role pattern, this page independently re-checks the
// "ptj" role before rendering (hiding the /ptj menu item alone is not
// enough, PRD 8.1) and, critically, verifies any requested ptjId is one
// of session.ptjIds -- a PTJ user must never be able to view another
// PTJ's own detail by editing the URL's ?ptj= query param.

export default async function PtjDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ cycle?: string; ptj?: string }>;
}) {
  const session = await getQstarSession();

  if (!session) {
    redirect("/login");
  }

  if (!session.roles.includes("ptj")) {
    redirect("/dashboard");
  }

  if (session.ptjIds.length === 0) {
    return (
      <section className="ptj-dashboard-page">
        <h1>Dashboard PTJ</h1>
        <p className="ptj-dashboard-empty-state">Tiada PTJ ditugaskan kepada anda buat masa ini.</p>
      </section>
    );
  }

  const { cycle: requestedCycleId, ptj: requestedPtjId } = await searchParams;

  // Never trust a requested ptjId that isn't in this session's own
  // assignments -- fall back to the first assigned PTJ instead of
  // rendering another PTJ's data.
  // session.ptjIds is non-empty here (checked above), so the fallback
  // index is always defined -- the assertion just satisfies
  // noUncheckedIndexedAccess.
  const selectedPtjId =
    requestedPtjId && session.ptjIds.includes(requestedPtjId) ? requestedPtjId : session.ptjIds[0]!;

  const [publishedCycles, allPtjs] = await Promise.all([listPublishedCycles(), getActivePtjs()]);
  const ptjNamesById = new Map(allPtjs.map((ptj: PtjRecord) => [ptj.id, ptj.name] as const));

  return (
    <section className="ptj-dashboard-page">
      <h1>Dashboard PTJ</h1>

      {session.ptjIds.length > 1 && (
        <nav className="ptj-dashboard-selector" aria-label="Pilih PTJ">
          {session.ptjIds.map((ptjId) => (
            <Link
              key={ptjId}
              href={`/ptj?ptj=${ptjId}${requestedCycleId ? `&cycle=${requestedCycleId}` : ""}`}
              className={ptjId === selectedPtjId ? "ptj-dashboard-selector-active" : undefined}
            >
              {ptjNamesById.get(ptjId) ?? ptjId}
            </Link>
          ))}
        </nav>
      )}

      {publishedCycles.length === 0 ? (
        <p className="ptj-dashboard-empty-state">Tiada keputusan rasmi telah diterbitkan lagi.</p>
      ) : (
        <PtjDashboardBody
          publishedCycles={publishedCycles}
          requestedCycleId={requestedCycleId}
          ptjId={selectedPtjId}
        />
      )}
    </section>
  );
}

async function PtjDashboardBody({
  publishedCycles,
  requestedCycleId,
  ptjId,
}: {
  publishedCycles: { cycleId: string; cycleName: string }[];
  requestedCycleId: string | undefined;
  ptjId: string;
}) {
  // publishedCycles is non-empty here (caller only renders this
  // component when publishedCycles.length > 0), so the fallback index
  // is always defined -- the assertion just satisfies
  // noUncheckedIndexedAccess.
  const selectedCycle =
    publishedCycles.find((cycle) => cycle.cycleId === requestedCycleId) ?? publishedCycles[0]!;

  const latestSnapshot = await getLatestPublicationSnapshot(selectedCycle.cycleId);

  if (!latestSnapshot) {
    return (
      <p className="ptj-dashboard-empty-state">
        Tiada keputusan rasmi telah diterbitkan lagi bagi sesi penilaian {selectedCycle.cycleName}.
      </p>
    );
  }

  const [ownResult, criterionBreakdown, benchmarking, publishedFiles] = await Promise.all([
    getPtjPublishedResult(latestSnapshot.id, ptjId),
    getPtjCriterionBreakdown(latestSnapshot.id, ptjId),
    getBenchmarkingList(latestSnapshot.id),
    getPublishedFilesForSnapshot(latestSnapshot.id),
  ]);

  if (!ownResult) {
    return (
      <p className="ptj-dashboard-empty-state">
        Tiada keputusan rasmi bagi PTJ ini dalam sesi penilaian {selectedCycle.cycleName}.
      </p>
    );
  }

  const pdfFile = publishedFiles.find((file) => file.fileType === "pdf_slip" && file.ptjId === ptjId);
  const pdfUrl = pdfFile
    ? await createSupabasePublishedFileStorage().getSignedReadUrl(pdfFile.storagePath)
    : null;

  const cards: DashboardStatCard[] = [
    { label: "Jumlah Skor (%)", value: ownResult.total.toFixed(2) },
    { label: "Kedudukan", value: `${ownResult.rank} / ${ownResult.ptjCount}` },
    { label: componentLabelWithWeight("A"), value: ownResult.componentA.toFixed(2) },
    { label: componentLabelWithWeight("B"), value: ownResult.componentB.toFixed(2) },
    { label: componentLabelWithWeight("C"), value: ownResult.componentC.toFixed(2) },
  ];

  return (
    <>
      <p className="ptj-dashboard-cycle-name">Sesi Penilaian: {selectedCycle.cycleName}</p>
      <h2 className="ptj-dashboard-name">
        {ownResult.ptjName} <StatusBadge stars={ownResult.star} />
      </h2>

      <DashboardCards cards={cards} />

      {pdfUrl && (
        <p className="ptj-dashboard-pdf-link">
          <a href={pdfUrl} target="_blank" rel="noreferrer">
            Muat turun slip PDF
          </a>
        </p>
      )}

      <section className="dashboard-section">
        <h3>Pecahan Kriteria</h3>
        <table className="ptj-dashboard-criteria-table">
          <thead>
            <tr>
              <th>Kod</th>
              <th>Nama Kriteria</th>
              <th>Komponen</th>
              <th>Markah</th>
              <th>Maks</th>
              <th>Dikira dalam Jumlah</th>
            </tr>
          </thead>
          <tbody>
            {criterionBreakdown.map((row) => (
              <tr key={row.criterionId} className={row.countedInTotal ? undefined : "ptj-criterion-excluded"}>
                <td>{row.criterionCode}</td>
                <td>{row.criterionName}</td>
                <td>{row.componentCode}</td>
                <td>{row.rawScore.toFixed(2)}</td>
                <td>{row.maxScore.toFixed(2)}</td>
                <td>{row.countedInTotal ? "Ya" : "Tidak (dikecualikan)"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="dashboard-section">
        <h3>Penanda Aras (Nama &amp; Kedudukan Sahaja)</h3>
        <table className="ptj-dashboard-benchmark-table">
          <thead>
            <tr>
              <th>Kedudukan</th>
              <th>Nama PTJ</th>
            </tr>
          </thead>
          <tbody>
            {benchmarking.map((row) => (
              <tr key={row.ptjName} className={row.ptjName === ownResult.ptjName ? "ptj-benchmark-own-row" : undefined}>
                <td>{row.rank}</td>
                <td>{row.ptjName}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
