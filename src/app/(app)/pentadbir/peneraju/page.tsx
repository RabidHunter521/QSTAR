import { redirect } from "next/navigation";
import { getQstarSession } from "@/lib/auth/get-qstar-session";
import {
  getActiveCycle,
  getActivePtjs,
  getAssignedCriterionIdsForUserInCycle,
  getComponentsForCycle,
  getCriteriaForStructure,
  listQstarUsersWithRoles,
  type StructureCriterion,
} from "@/lib/db/queries";
import { AccessForm } from "./access-form";
import {
  createPenerajuAction,
  removePenerajuAction,
  saveAccessAction,
  updatePenerajuAction,
} from "./actions";

// Pentadbir: per-Peneraju criteria access. Pentadbir picks (or creates,
// by name + email) a Peneraju, then checks/unchecks which criteria
// that Peneraju may see and submit a draft for -- the /peneraju pages
// already filter strictly by criterion_assignments (session.criterionIds),
// so this page is the single place that set is edited from a
// Peneraju-centric view, complementing the per-criterion dropdown on
// /pentadbir/criteria.

const COMPONENT_ORDER: Array<"A" | "B" | "C"> = ["A", "B", "C"];

type PentadbirPenerajuPageProps = {
  searchParams: Promise<{ penerajuId?: string }>;
};

export default async function PentadbirPenerajuPage({ searchParams }: PentadbirPenerajuPageProps) {
  const session = await getQstarSession();
  if (!session) redirect("/login");
  if (!session.roles.includes("pentadbir")) redirect("/dashboard");

  const { penerajuId } = await searchParams;

  const [activeCycle, users, ptjs] = await Promise.all([
    getActiveCycle(),
    listQstarUsersWithRoles(),
    getActivePtjs(),
  ]);
  // Active Peneraju only -- "removed" (deactivated) accounts drop off the
  // management list, same convention as the user table on /pentadbir/criteria.
  const penerajuUsers = users.filter((user) => user.isActive && user.roles.includes("peneraju"));
  const selectedPeneraju = penerajuId
    ? penerajuUsers.find((user) => user.id === penerajuId)
    : undefined;

  let criteria: StructureCriterion[] = [];
  let componentNames = new Map<"A" | "B" | "C", string>();
  let assignedCriterionIds = new Set<string>();

  if (activeCycle) {
    const [components, structureCriteria] = await Promise.all([
      getComponentsForCycle(activeCycle.id),
      getCriteriaForStructure(activeCycle.id),
    ]);
    criteria = structureCriteria;
    componentNames = new Map(components.map((component) => [component.componentCode, component.name]));

    if (selectedPeneraju) {
      const assignedIds = await getAssignedCriterionIdsForUserInCycle(activeCycle.id, selectedPeneraju.id);
      assignedCriterionIds = new Set(assignedIds);
    }
  }

  const criteriaByComponent = new Map<"A" | "B" | "C", StructureCriterion[]>();
  for (const criterion of criteria) {
    const list = criteriaByComponent.get(criterion.componentCode) ?? [];
    list.push(criterion);
    criteriaByComponent.set(criterion.componentCode, list);
  }

  return (
    <section className="pentadbir-peneraju-page">
      <h1>Set Akses Pengguna Peneraju</h1>

      <section className="pentadbir-section">
        <h2>Tambah Peneraju baharu</h2>
        <AccessForm action={createPenerajuAction} className="pentadbir-create-user-form">
          <div>
            <label htmlFor="fullName">Nama penuh</label>
            <input id="fullName" name="fullName" type="text" required />
          </div>
          <div>
            <label htmlFor="email">Emel (@upm.edu.my)</label>
            <input id="email" name="email" type="email" required />
          </div>
          <div>
            <label htmlFor="homePtjId">PTJ</label>
            <select id="homePtjId" name="homePtjId" defaultValue="">
              <option value="">- Tiada -</option>
              {ptjs.map((ptj) => (
                <option key={ptj.id} value={ptj.id}>
                  {ptj.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="temporaryPassword">Kata laluan sementara</label>
            <input id="temporaryPassword" name="temporaryPassword" type="password" required minLength={8} />
          </div>
          <button type="submit">Cipta Peneraju</button>
        </AccessForm>
      </section>

      <section className="pentadbir-section">
        <h2>Senarai Peneraju</h2>

        {penerajuUsers.length === 0 ? (
          <p className="pentadbir-empty-state">Tiada Peneraju wujud lagi.</p>
        ) : (
          <table className="pentadbir-user-table">
            <thead>
              <tr>
                <th>Nama</th>
                <th>Emel</th>
                <th>PTJ</th>
                <th aria-label="Tindakan" />
              </tr>
            </thead>
            <tbody>
              {penerajuUsers.map((peneraju) => (
                <tr key={peneraju.id}>
                  <td>{peneraju.fullName}</td>
                  <td>{peneraju.email}</td>
                  <td>{peneraju.homePtjName ?? "-"}</td>
                  <td className="pentadbir-criteria-row-actions">
                    <details>
                      <summary>Sunting</summary>
                      <AccessForm
                        action={updatePenerajuAction.bind(null, peneraju.id)}
                        className="pentadbir-inline-form"
                      >
                        <label>
                          Nama penuh
                          <input type="text" name="fullName" defaultValue={peneraju.fullName} required />
                        </label>
                        <label>
                          PTJ
                          <select name="homePtjId" defaultValue={peneraju.homePtjId ?? ""}>
                            <option value="">- Tiada -</option>
                            {ptjs.map((ptj) => (
                              <option key={ptj.id} value={ptj.id}>
                                {ptj.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button type="submit">Simpan</button>
                      </AccessForm>
                    </details>

                    <AccessForm
                      action={removePenerajuAction.bind(null, peneraju.id)}
                      className="pentadbir-inline-action"
                    >
                      <button type="submit">Buang</button>
                    </AccessForm>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="pentadbir-section">
        <h2>Pilih Peneraju</h2>

        {penerajuUsers.length === 0 ? (
          <p className="pentadbir-empty-state">Tiada Peneraju wujud lagi.</p>
        ) : (
          <form method="get" className="pentadbir-peneraju-picker">
            <select name="penerajuId" defaultValue={selectedPeneraju?.id ?? ""} required>
              <option value="" disabled>
                Pilih Peneraju
              </option>
              {penerajuUsers.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.fullName} ({user.email})
                </option>
              ))}
            </select>
            <button type="submit">Papar akses</button>
          </form>
        )}
      </section>

      {selectedPeneraju && (
        <section className="pentadbir-section">
          <h2>Kriteria yang dibenarkan untuk {selectedPeneraju.fullName}</h2>

          {!activeCycle ? (
            <p className="pentadbir-empty-state">Tiada sesi penilaian aktif buat masa ini.</p>
          ) : criteria.length === 0 ? (
            <p className="pentadbir-empty-state">Tiada kriteria dalam sesi penilaian ini.</p>
          ) : (
            <AccessForm
              action={saveAccessAction.bind(null, selectedPeneraju.id)}
              className="pentadbir-access-checklist"
            >
              <input type="hidden" name="allCriterionIds" value={criteria.map((c) => c.id).join(",")} />

              {COMPONENT_ORDER.map((componentCode) => {
                const componentCriteria = criteriaByComponent.get(componentCode) ?? [];
                if (componentCriteria.length === 0) return null;

                return (
                  <fieldset key={componentCode}>
                    <legend>{componentNames.get(componentCode) ?? componentCode}</legend>
                    {componentCriteria.map((criterion) => (
                      <label key={criterion.id} className="pentadbir-access-checkbox">
                        <input
                          type="checkbox"
                          name="criterionId"
                          value={criterion.id}
                          defaultChecked={assignedCriterionIds.has(criterion.id)}
                        />
                        {criterion.code} — {criterion.name}
                      </label>
                    ))}
                  </fieldset>
                );
              })}

              <button type="submit">Simpan akses</button>
            </AccessForm>
          )}
        </section>
      )}
    </section>
  );
}
