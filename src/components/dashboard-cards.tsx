import type { LucideIcon } from "lucide-react";

// Small stat-card grid shared by the global and PTJ dashboards. Purely
// presentational -- callers pass already-computed values (e.g. from
// computeGlobalDashboardStats, src/lib/domain/dashboard.ts); this
// component does no aggregation or scoring logic of its own.

export type DashboardStatCard = {
  label: string;
  value: string;
  icon?: LucideIcon;
  progress?: { value: number; max: number };
};

export function DashboardCards({ cards }: { cards: DashboardStatCard[] }) {
  return (
    <div className="dashboard-cards">
      {cards.map((card) => (
        <div className="dashboard-card" key={card.label}>
          {card.icon && (
            <span className="dashboard-card-icon" aria-hidden="true">
              <card.icon size={20} />
            </span>
          )}
          <span className="dashboard-card-label">{card.label}</span>
          <span className="dashboard-card-value">{card.value}</span>
          {card.progress && card.progress.max > 0 && (
            <span className="progress dashboard-card-progress">
              <span
                className="progress-fill"
                style={{ width: `${Math.min(100, (card.progress.value / card.progress.max) * 100)}%` }}
              />
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
