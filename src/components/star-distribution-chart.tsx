import { StatusBadge } from "@/components/status-badge";

// Horizontal bar chart for the "Agihan Bintang" section, pure CSS (no
// chart library). Bar widths are relative to the largest band so the
// biggest bar always fills the track. Keeps the "{n} PTJ" text and the
// StatusBadge stars exactly as the old list rendered them.

const STARS = [1, 2, 3, 4, 5] as const;

export function StarDistributionChart({
  distribution,
}: {
  distribution: Record<(typeof STARS)[number], number>;
}) {
  const maxCount = Math.max(1, ...STARS.map((star) => distribution[star]));

  return (
    <ul className="star-chart">
      {STARS.map((star) => (
        <li key={star} className="star-chart-row">
          <StatusBadge stars={star} />
          <span className="star-chart-track">
            <span
              className={`star-chart-bar star-chart-bar-${star}`}
              style={{ width: `${(distribution[star] / maxCount) * 100}%` }}
            />
          </span>
          <span className="star-chart-count">{distribution[star]} PTJ</span>
        </li>
      ))}
    </ul>
  );
}
