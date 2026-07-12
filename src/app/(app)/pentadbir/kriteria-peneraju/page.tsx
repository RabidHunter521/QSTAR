import { redirect } from "next/navigation";
import { getQstarSession } from "@/lib/auth/get-qstar-session";
import {
  getActiveCycle,
  getComponentsForCycle,
  getCriteriaWithAssignmentsForCycle,
  listQstarUsersWithRoles,
  type CriterionAssignmentSummary,
} from "@/lib/db/queries";
import { validateComponentTotals } from "@/lib/domain/criteria-structure";
import { componentLabel } from "@/lib/domain/scoring";
import { ActionForm } from "./action-form";
import {
  assignCriterionOwnerAction,
  createCriterionAction,
  deleteCriterionAction,
  setCriterionActiveAction,
  unassignCriterionOwnerAction,
  updateCriterionAction,
} from "./actions";

// Pentadbir "Set Kriteria dan Peneraju" (Phase C1, item 7a): criteria
// CRUD grouped by component, per-criterion PENERAJU short-code, the
// is_active Draft->Activate gate, and owning-Peneraju assignment. Per
// the established per-role pattern (PRD 8.1: hiding a menu item alone is
// not enough), this page independently re-checks the "pentadbir" role.
//
// Sub-criteria are intentionally out of scope here (scrapped from the
// Phase C plan) -- marks stay at criterion level only.

const COMPONENT_ORDER: Array<"A" | "B" | "C"> = ["A", "B", "C"];

export default async function PentadbirKriteriaPenerajuPage() {
  const session = await getQstarSession();
  if (!session) redirect("/login");
  if (!session.roles.includes("pentadbir")) redirect("/dashboard");

  const activeCycle = await getActiveCycle();

  if (!activeCycle) {
    return (
      <section className="pentadbir-kriteria-page">
        <h1>Set Kriteria dan Peneraju</h1>
        <p className="pentadbir-empty-state">Tiada sesi penilaian aktif buat masa ini.</p>
      </section>
    );
  }

  const [components, criteria, users] = await Promise.all([
    getComponentsForCycle(activeCycle.id),
    getCriteriaWithAssignmentsForCycle(activeCycle.id),
    listQstarUsersWithRoles(),
  ]);

  const penerajuUsers = users.filter((user) => user.isActive && user.roles.includes("peneraju"));

  const criteriaByComponent = new Map<"A" | "B" | "C", CriterionAssignmentSummary[]>();
  for (const criterion of criteria) {
    const list = criteriaByComponent.get(criterion.componentCode) ?? [];
    list.push(criterion);
    criteriaByComponent.set(criterion.componentCode, list);
  }

  return (
    <section className="pentadbir-kriteria-page">
      <h1>Set Kriteria dan Peneraju</h1>
      <p className="pentadbir-cycle-name">Sesi Penilaian aktif: {activeCycle.name}</p>

      {COMPONENT_ORDER.map((code) => {
        const component = components.find((c) => c.componentCode === code);
        if (!component) return null;

        const componentCriteria = (criteriaByComponent.get(code) ?? [])
          .slice()
          .sort((a, b) => a.code.localeCompare(b.code, "ms"));
        const activeCriteria = componentCriteria.filter((c) => c.isActive);
        const validity = validateComponentTotals(
          { componentCode: code, maxScore: component.maxScore, countsTopN: component.countsTopN },
          activeCriteria.map((c) => ({ maxScore: c.maxScore }))
        );

        return (
          <section className="pentadbir-section" key={code}>
            <h2>
              {componentLabel(code)} — {component.maxScore}%{" "}
              <span className={validity.valid ? "pentadbir-validity-ok" : "pentadbir-validity-bad"}>
                {validity.valid
                  ? `(Sah: ${validity.configuredMax}/${validity.requiredMax})`
                  : `(Tidak sah: ${validity.configuredMax}/${validity.requiredMax})`}
              </span>
            </h2>

            {componentCriteria.length === 0 ? (
              <p className="pentadbir-empty-state">Tiada kriteria dalam komponen ini.</p>
            ) : (
              <table className="pentadbir-criteria-table">
                <thead>
                  <tr>
                    <th>Kod</th>
                    <th>Nama</th>
                    <th>Markah Maks</th>
                    <th>Kod Peneraju</th>
                    <th>Peneraju ditugaskan</th>
                    <th>Status</th>
                    <th aria-label="Tindakan" />
                  </tr>
                </thead>
                <tbody>
                  {componentCriteria.map((criterion) => (
                    <tr key={criterion.id}>
                      <td>{criterion.code}</td>
                      <td>{criterion.name}</td>
                      <td>{criterion.maxScore.toFixed(2)}</td>
                      <td>{criterion.penerajuCode ?? "-"}</td>
                      <td>
                        {criterion.assignedUsers.length === 0 ? (
                          "-"
                        ) : (
                          <ul className="pentadbir-owner-list">
                            {criterion.assignedUsers.map((assignedUser) => (
                              <li key={assignedUser.id}>
                                {assignedUser.fullName}{" "}
                                <ActionForm
                                  action={unassignCriterionOwnerAction.bind(
                                    null,
                                    criterion.id,
                                    assignedUser.id
                                  )}
                                  className="pentadbir-inline-action"
                                >
                                  <button type="submit">Buang</button>
                                </ActionForm>
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                      <td>{criterion.isActive ? "Aktif" : "Draf"}</td>
                      <td className="pentadbir-criteria-row-actions">
                        <details>
                          <summary>Sunting</summary>
                          <ActionForm
                            action={updateCriterionAction.bind(null, criterion.id)}
                            className="pentadbir-inline-form"
                          >
                            <input type="hidden" name="componentCode" value={criterion.componentCode} />
                            <input type="hidden" name="sortOrder" value={criterion.sortOrder} />
                            <label>
                              Nama
                              <input type="text" name="name" defaultValue={criterion.name} required />
                            </label>
                            <label>
                              Keterangan
                              <textarea name="description" defaultValue={criterion.description ?? ""} />
                            </label>
                            <label>
                              Markah maksimum
                              <input
                                type="number"
                                name="maxScore"
                                step="0.01"
                                min="0"
                                defaultValue={criterion.maxScore}
                                required
                              />
                            </label>
                            <label>
                              Kod Peneraju
                              <input
                                type="text"
                                name="penerajuCode"
                                defaultValue={criterion.penerajuCode ?? ""}
                              />
                            </label>
                            <label>
                              Sebab perubahan
                              <input type="text" name="reason" required />
                            </label>
                            <button type="submit">Simpan</button>
                          </ActionForm>
                        </details>

                        <ActionForm
                          action={setCriterionActiveAction.bind(null, criterion.id, !criterion.isActive)}
                          className="pentadbir-inline-action"
                        >
                          <button type="submit">{criterion.isActive ? "Nyahaktifkan" : "Aktifkan"}</button>
                        </ActionForm>

                        <ActionForm
                          action={deleteCriterionAction.bind(null, criterion.id)}
                          className="pentadbir-inline-action"
                        >
                          <button type="submit">Padam</button>
                        </ActionForm>

                        {penerajuUsers.length > 0 && (
                          <ActionForm
                            action={assignCriterionOwnerAction.bind(null, criterion.id)}
                            className="pentadbir-inline-form"
                          >
                            <select name={`peneraju-${criterion.id}`} defaultValue="" required>
                              <option value="" disabled>
                                Tugaskan Peneraju
                              </option>
                              {penerajuUsers.map((penerajuUser) => (
                                <option key={penerajuUser.id} value={penerajuUser.id}>
                                  {penerajuUser.fullName}
                                </option>
                              ))}
                            </select>
                            <button type="submit">Tugaskan</button>
                          </ActionForm>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            <details className="pentadbir-add-criterion">
              <summary>Tambah kriteria baharu ({componentLabel(code)})</summary>
              <ActionForm
                action={createCriterionAction.bind(null, activeCycle.id, code)}
                className="pentadbir-inline-form"
              >
                <label>
                  Kod
                  <input type="text" name="code" required />
                </label>
                <label>
                  Nama
                  <input type="text" name="name" required />
                </label>
                <label>
                  Keterangan
                  <textarea name="description" />
                </label>
                <label>
                  Markah maksimum
                  <input type="number" name="maxScore" step="0.01" min="0" required />
                </label>
                <label>
                  Kod Peneraju
                  <input type="text" name="penerajuCode" />
                </label>
                <button type="submit">Cipta kriteria (draf)</button>
              </ActionForm>
            </details>
          </section>
        );
      })}
    </section>
  );
}
