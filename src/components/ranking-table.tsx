"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { StatusBadge } from "@/components/status-badge";

// Client wrapper for the 71-row "Kedudukan Penuh" table: adds a name
// filter, sticky header (CSS), and gold/silver/bronze row accents for
// ranks 1-3. Display-only -- ranking/star values come precomputed from
// the published snapshot; filtering never renumbers Bil/Kedudukan.

export type RankingRow = {
  ptjId: string;
  ptjName: string;
  componentA: number;
  componentB: number;
  componentC: number;
  total: number;
  star: number;
  rank: number;
};

export function RankingTable({
  rows,
  componentLabels,
}: {
  rows: RankingRow[];
  componentLabels: { a: string; b: string; c: string };
}) {
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLowerCase();
  const visible = normalized
    ? rows.filter((row) => row.ptjName.toLowerCase().includes(normalized))
    : rows;

  return (
    <div className="ranking-table-wrap">
      <label className="ranking-search">
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Cari PTJ..."
          aria-label="Cari PTJ"
        />
      </label>

      <table className="dashboard-ranking-table data-table">
        <thead>
          <tr>
            <th>Bil</th>
            <th>Nama PTJ</th>
            <th>{componentLabels.a}</th>
            <th>{componentLabels.b}</th>
            <th>{componentLabels.c}</th>
            <th>Peratus (%)</th>
            <th>Bintang</th>
            <th>Kedudukan</th>
          </tr>
        </thead>
        <tbody>
          {visible.map((row, index) => (
            <tr key={row.ptjId} className={row.rank <= 3 ? `ranking-top-${row.rank}` : undefined}>
              <td>{normalized ? row.rank : index + 1}</td>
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

      {visible.length === 0 && <p className="empty-state">Tiada PTJ sepadan dengan carian.</p>}
    </div>
  );
}
