import Link from "next/link";
import { Building2, Percent, TrendingUp, TrendingDown } from "lucide-react";
import { redirect } from "next/navigation";
import { getQstarSession } from "@/lib/auth/get-qstar-session";
import {
  getGlobalRanking,
  getLatestPublicationSnapshot,
  listPublishedCycles,
} from "@/lib/db/queries";
import { computeGlobalDashboardStats } from "@/lib/domain/dashboard";
import { componentLabel, componentLabelWithWeight } from "@/lib/domain/scoring";
import { DashboardCards, type DashboardStatCard } from "@/components/dashboard-cards";
import { StatusBadge } from "@/components/status-badge";

// Dashboard Keseluruhan UPM (global dashboard, PRD 8.5). Open to every
// authenticated @upm.edu.my user -- the (app)/layout.tsx already
// guarantees a valid session before this page renders, so there is no
// extra role check here (unlike /pentadbir, /peneraju, /ptj). Reads
// only from published_* tables via getGlobalRanking/
// getLatestPublicationSnapshot/listPublishedCycles -- never scores,
// criterion_submissions, or any draft data -- so a cycle with no
// published snapshot yet always shows an empty state, never draft
// numbers.

const STAR_BANDS: { star: 1 | 2 | 3 | 4 | 5; range: string }[] = [
  { star: 1, range: "0 - 59.99%" },
  { star: 2, range: "60 - 69.99%" },
  { star: 3, range: "70 - 79.99%" },
  { star: 4, range: "80 - 89.99%" },
  { star: 5, range: "90 - 100%" },
];

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ cycle?: string }>;
}) {
  const session = await getQstarSession();

  if (!session) {
    redirect("/login");
  }

  const publishedCycles = await listPublishedCycles();

  if (publishedCycles.length === 0) {
    return (
      <section className="dashboard-page">
        <h1>Dashboard Keseluruhan UPM</h1>
        <p className="dashboard-empty-state">Tiada keputusan rasmi telah diterbitkan lagi.</p>
      </section>
    );
  }

  const { cycle: requestedCycleId } = await searchParams;
  // publishedCycles is non-empty here (checked above), so the fallback
  // index is always defined -- the assertion just satisfies
  // noUncheckedIndexedAccess.
  const selectedCycle =
    publishedCycles.find((cycle) => cycle.cycleId === requestedCycleId) ?? publishedCycles[0]!;

  const latestSnapshot = await getLatestPublicationSnapshot(selectedCycle.cycleId);

  return (
    <section className="dashboard-page">
      <h1>Dashboard Keseluruhan UPM</h1>

      {publishedCycles.length > 1 && (
        <nav className="dashboard-cycle-selector" aria-label="Pilih sesi penilaian">
          {publishedCycles.map((cycle) => (
            <Link
              key={cycle.cycleId}
              href={`/dashboard?cycle=${cycle.cycleId}`}
              className={cycle.cycleId === selectedCycle.cycleId ? "dashboard-cycle-active" : undefined}
            >
              {cycle.cycleName}
            </Link>
          ))}
        </nav>
      )}

      {!latestSnapshot ? (
        <p className="dashboard-empty-state">
          Tiada keputusan rasmi telah diterbitkan lagi bagi sesi penilaian {selectedCycle.cycleName}.
        </p>
      ) : (
        <GlobalDashboardBody snapshotId={latestSnapshot.id} />
      )}
    </section>
  );
}

async function GlobalDashboardBody({ snapshotId }: { snapshotId: string }) {
  const ranking = await getGlobalRanking(snapshotId);
  const stats = computeGlobalDashboardStats(
    ranking.map((row) => ({ total: row.total, star: row.star as 1 | 2 | 3 | 4 | 5 }))
  );

  const cards: DashboardStatCard[] = [
    { label: "Jumlah PTJ Dinilai", value: String(stats.ptjCount), icon: Building2 },
    { label: "Purata %", value: stats.averageScore.toFixed(2), icon: Percent },
    { label: "Tertinggi %", value: stats.highest ? stats.highest.score.toFixed(2) : "-", icon: TrendingUp },
    { label: "Terendah %", value: stats.lowest ? stats.lowest.score.toFixed(2) : "-", icon: TrendingDown },
  ];

  // Simple display-only averages (not a scoring rule, not reimplementing
  // getStarBand/calculateComponentScores) so the dashboard can show a
  // per-component summary alongside the overall stats above.
  const componentSummary =
    ranking.length === 0
      ? null
      : {
          componentA: ranking.reduce((sum, row) => sum + row.componentA, 0) / ranking.length,
          componentB: ranking.reduce((sum, row) => sum + row.componentB, 0) / ranking.length,
          componentC: ranking.reduce((sum, row) => sum + row.componentC, 0) / ranking.length,
        };

  return (
    <>
      <DashboardCards cards={cards} />

      {componentSummary && (
        <section className="dashboard-section">
          <h2>Ringkasan Komponen (Purata)</h2>
          <DashboardCards
            cards={[
              {
                label: componentLabelWithWeight("A"),
                value: componentSummary.componentA.toFixed(2),
                progress: { value: componentSummary.componentA, max: 60 },
              },
              {
                label: componentLabelWithWeight("B"),
                value: componentSummary.componentB.toFixed(2),
                progress: { value: componentSummary.componentB, max: 30 },
              },
              {
                label: componentLabelWithWeight("C"),
                value: componentSummary.componentC.toFixed(2),
                progress: { value: componentSummary.componentC, max: 10 },
              },
            ]}
          />
        </section>
      )}

      <section className="dashboard-section">
        <h2>Agihan Bintang</h2>
        <ul className="dashboard-star-distribution">
          {STAR_BANDS.map(({ star }) => (
            <li key={star}>
              <StatusBadge stars={star} />
              <span>{stats.starDistribution[star]} PTJ</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="dashboard-section">
        <h2>Kedudukan Penuh</h2>
        <table className="dashboard-ranking-table">
          <thead>
            <tr>
              <th>Bil</th>
              <th>Nama PTJ</th>
              <th>{componentLabel("A")}</th>
              <th>{componentLabel("B")}</th>
              <th>{componentLabel("C")}</th>
              <th>Peratus (%)</th>
              <th>Bintang</th>
              <th>Kedudukan</th>
            </tr>
          </thead>
          <tbody>
            {ranking.map((row, index) => (
              <tr key={row.ptjId}>
                <td>{index + 1}</td>
                <td>{row.ptjName}</td>
                <td>{row.componentA.toFixed(2)}</td>
                <td>{row.componentB.toFixed(2)}</td>
                <td>{row.componentC.toFixed(2)}</td>
                <td className={`star-band-${row.star}`}>{row.total.toFixed(2)}</td>
                <td>
                  <StatusBadge stars={row.star} />
                </td>
                <td>{row.rank}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="dashboard-section">
        <h2>Skala Penarafan Bintang</h2>
        <ul className="dashboard-star-legend">
          {STAR_BANDS.map(({ star, range }) => (
            <li key={star}>
              <StatusBadge stars={star} />
              <span>{range}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
