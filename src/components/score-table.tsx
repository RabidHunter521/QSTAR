"use client";

// 71-row score entry table for the Peneraju criterion detail page
// (src/app/(app)/peneraju/[criterionId]/page.tsx). One numeric input
// per PTJ, with inline client-side validation (empty, non-numeric,
// negative, over-maximum). This is a UX convenience only -- the Server
// Action that ultimately saves/submits scores must independently
// validate every value, mirroring the two-layer pattern already
// established by the login form (src/app/(auth)/login/page.tsx +
// src/app/(auth)/login/actions.ts).

import { validateScoreValue } from "@/lib/domain/score-validation";

export type ScoreTableProps = {
  ptjs: { id: string; name: string }[];
  maxScore: number;
  values: Record<string, string>;
  onChange: (ptjId: string, value: string) => void;
};

export { validateScoreValue };

export function ScoreTable({ ptjs, maxScore, values, onChange }: ScoreTableProps) {
  return (
    <table className="score-table">
      <thead>
        <tr>
          <th>#</th>
          <th>PTJ</th>
          <th>Markah (maks. {maxScore})</th>
        </tr>
      </thead>
      <tbody>
        {ptjs.map((ptj, index) => {
          const rawValue = values[ptj.id] ?? "";
          const error = validateScoreValue(rawValue, maxScore);

          return (
            <tr key={ptj.id}>
              <td>{index + 1}</td>
              <td>
                <label htmlFor={`score-${ptj.id}`}>{ptj.name}</label>
              </td>
              <td>
                <input
                  id={`score-${ptj.id}`}
                  name={`score-${ptj.id}`}
                  type="text"
                  inputMode="decimal"
                  value={rawValue}
                  aria-invalid={error !== null}
                  onChange={(event) => onChange(ptj.id, event.target.value)}
                />
                {error && (
                  <p role="alert" className="score-table-error">
                    {error}
                  </p>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
