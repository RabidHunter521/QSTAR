// Small stat-card grid shared by the global and PTJ dashboards. Purely
// presentational -- callers pass already-computed values (e.g. from
// computeGlobalDashboardStats, src/lib/domain/dashboard.ts); this
// component does no aggregation or scoring logic of its own.

export type DashboardStatCard = {
  label: string;
  value: string;
};

export function DashboardCards({ cards }: { cards: DashboardStatCard[] }) {
  return (
    <div className="dashboard-cards">
      {cards.map((card) => (
        <div className="dashboard-card" key={card.label}>
          <span className="dashboard-card-label">{card.label}</span>
          <span className="dashboard-card-value">{card.value}</span>
        </div>
      ))}
    </div>
  );
}
