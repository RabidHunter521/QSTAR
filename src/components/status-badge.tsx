// Star-rating badge for the dashboards. Renders ★ repeated `stars`
// times (out of a fixed 5) -- the star value itself always comes from
// the published snapshot's star_rating (computed at publish time via
// getStarBand, src/lib/domain/scoring.ts). This component never derives
// or recomputes a star band; it only displays one that was already
// assigned.

const MAX_STARS = 5;

export function StatusBadge({ stars }: { stars: number }) {
  const filled = "★".repeat(stars);
  const empty = "☆".repeat(Math.max(0, MAX_STARS - stars));

  return (
    <span className="status-badge" aria-label={`${stars} daripada ${MAX_STARS} bintang`}>
      <span aria-hidden="true">
        {filled}
        {empty}
      </span>
    </span>
  );
}
