import { redirect } from "next/navigation";
import { getQstarSession } from "@/lib/auth/get-qstar-session";
import {
  getActiveCycle,
  getCriteriaWithAssignmentsForCycle,
  getPtjsWithAssignmentsForCycle,
  listQstarUsersWithRoles,
  type CriterionAssignmentSummary,
  type PtjAssignmentSummary,
} from "@/lib/db/queries";
import { ActionForm } from "./action-form";
import { CreateUserForm } from "./create-user-form";
import {
  assignCriterionAction,
  assignPtjUserAction,
  assignRoleAction,
  createUserAction,
  deactivateUserAction,
} from "./actions";

// Pentadbir user/role/assignment setup (Task 6). Per this task's
// resolution #4 (PRD 8.1: "menyembunyikan item menu sahaja tidak
// mencukupi" -- hiding a menu item alone is not enough), this page
// independently re-checks the "pentadbir" role before rendering, same
// as /pentadbir and the Peneraju pages Task 5 established. Cycle/
// criteria authoring itself is out of scope here (seeded by Task 9's
// seed script) -- this page only owns the "assignment setup" half:
// user creation/deactivation, Peneraju-to-criterion assignment, and
// PTJ-user-to-PTJ assignment.

const ROLE_LABELS: Record<string, string> = {
  pentadbir: "Pentadbir",
  peneraju: "Peneraju",
  ptj: "PTJ",
};

const ALL_ROLES = ["pentadbir", "peneraju", "ptj"] as const;

export default async function PentadbirCriteriaPage() {
  const session = await getQstarSession();

  if (!session) {
    redirect("/login");
  }

  if (!session.roles.includes("pentadbir")) {
    redirect("/dashboard");
  }

  const activeCycle = await getActiveCycle();
  const users = await listQstarUsersWithRoles();
  const penerajuUsers = users.filter((user) => user.roles.includes("peneraju"));
  const ptjUsers = users.filter((user) => user.roles.includes("ptj"));

  let criteria: CriterionAssignmentSummary[] = [];
  let ptjs: PtjAssignmentSummary[] = [];

  if (activeCycle) {
    [criteria, ptjs] = await Promise.all([
      getCriteriaWithAssignmentsForCycle(activeCycle.id),
      getPtjsWithAssignmentsForCycle(activeCycle.id),
    ]);
  }

  return (
    <section className="pentadbir-criteria-page">
      <h1>Persediaan pengguna &amp; penugasan</h1>

      <section className="pentadbir-section">
        <h2>Pengguna</h2>

        <CreateUserForm createUserAction={createUserAction} />

        <table className="pentadbir-user-table">
          <thead>
            <tr>
              <th>Nama</th>
              <th>Emel</th>
              <th>Peranan</th>
              <th>Status</th>
              <th aria-label="Tindakan" />
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <td>{user.fullName}</td>
                <td>{user.email}</td>
                <td>{user.roles.map((role) => ROLE_LABELS[role] ?? role).join(", ") || "-"}</td>
                <td>{user.isActive ? "Aktif" : "Tidak aktif"}</td>
                <td>
                  {user.isActive && (
                    <div className="pentadbir-user-actions">
                      {(() => {
                        const missingRoles = ALL_ROLES.filter((role) => !user.roles.includes(role));
                        return missingRoles.length === 0 ? null : (
                          <ActionForm action={assignRoleAction.bind(null, user.id)}>
                            <select name={`role-${user.id}`} defaultValue="" required aria-label="Tambah peranan">
                              <option value="" disabled>
                                Tambah peranan
                              </option>
                              {missingRoles.map((role) => (
                                <option key={role} value={role}>
                                  {ROLE_LABELS[role]}
                                </option>
                              ))}
                            </select>
                            <button type="submit">Tambah peranan</button>
                          </ActionForm>
                        );
                      })()}
                      <ActionForm action={deactivateUserAction.bind(null, user.id)}>
                        <button type="submit">Nyahaktifkan</button>
                      </ActionForm>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="pentadbir-section">
        <h2>Penugasan kriteria (Peneraju)</h2>

        {!activeCycle ? (
          <p className="pentadbir-empty-state">Tiada sesi penilaian aktif buat masa ini.</p>
        ) : criteria.length === 0 ? (
          <p className="pentadbir-empty-state">Tiada kriteria dalam sesi penilaian ini.</p>
        ) : (
          <table className="pentadbir-criteria-table">
            <thead>
              <tr>
                <th>Kod</th>
                <th>Nama</th>
                <th>Peneraju ditugaskan</th>
                <th>Tugaskan Peneraju</th>
              </tr>
            </thead>
            <tbody>
              {criteria.map((criterion) => (
                <tr key={criterion.id}>
                  <td>{criterion.code}</td>
                  <td>{criterion.name}</td>
                  <td>
                    {criterion.assignedUsers.length === 0
                      ? "-"
                      : criterion.assignedUsers.map((user) => user.fullName).join(", ")}
                  </td>
                  <td>
                    <ActionForm action={assignCriterionAction.bind(null, criterion.id)}>
                      <select name={`peneraju-${criterion.id}`} defaultValue="" required>
                        <option value="" disabled>
                          Pilih Peneraju
                        </option>
                        {penerajuUsers.map((user) => (
                          <option key={user.id} value={user.id}>
                            {user.fullName}
                          </option>
                        ))}
                      </select>
                      <button type="submit">Tugaskan</button>
                    </ActionForm>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="pentadbir-section">
        <h2>Penugasan PTJ</h2>

        {!activeCycle ? (
          <p className="pentadbir-empty-state">Tiada sesi penilaian aktif buat masa ini.</p>
        ) : (
          <table className="pentadbir-ptj-table">
            <thead>
              <tr>
                <th>PTJ</th>
                <th>Pengguna ditugaskan</th>
                <th>Tugaskan pengguna</th>
              </tr>
            </thead>
            <tbody>
              {ptjs.map((ptj) => (
                <tr key={ptj.id}>
                  <td>{ptj.name}</td>
                  <td>
                    {ptj.assignedUsers.length === 0
                      ? "-"
                      : ptj.assignedUsers.map((user) => user.fullName).join(", ")}
                  </td>
                  <td>
                    <ActionForm action={assignPtjUserAction.bind(null, activeCycle.id, ptj.id)}>
                      <select name={`ptj-user-${ptj.id}`} defaultValue="" required>
                        <option value="" disabled>
                          Pilih pengguna
                        </option>
                        {ptjUsers.map((user) => (
                          <option key={user.id} value={user.id}>
                            {user.fullName}
                          </option>
                        ))}
                      </select>
                      <button type="submit">Tugaskan</button>
                    </ActionForm>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </section>
  );
}
