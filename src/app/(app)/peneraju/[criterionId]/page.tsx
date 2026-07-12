import Link from "next/link";
import { redirect } from "next/navigation";
import { getQstarSession } from "@/lib/auth/get-qstar-session";
import {
  getActiveCycle,
  getActivePtjs,
  getCriterionDetail,
  getCriterionScores,
  getCriterionSubmissionStatus,
  hasCriterionEvidence,
} from "@/lib/db/queries";
import { CriterionForm } from "./criterion-form";
import { saveDraftAction, submitCriterionAction, uploadEvidenceAction } from "./actions";

// Peneraju criterion detail: 71-PTJ score entry + one evidence upload
// (PRD 8.3). Per this task's resolution #4, this page is the actual
// per-criterion access boundary -- it independently re-checks both the
// "peneraju" role AND that this specific criterionId is one of the
// session's assigned criteria, redirecting to /peneraju otherwise, even
// though /peneraju's own list only ever links to assigned criteria (a
// user could still type this URL directly for a criterion they are not
// assigned to).

const STATUS_LABELS: Record<string, string> = {
  draft: "Draf",
  submitted: "Dihantar",
  returned: "Dikembalikan",
  approved: "Diluluskan",
  locked: "Dikunci",
};

type PeneratjuCriterionPageProps = {
  params: Promise<{ criterionId: string }>;
};

export default async function PeneratjuCriterionPage({ params }: PeneratjuCriterionPageProps) {
  const { criterionId } = await params;
  const session = await getQstarSession();

  if (!session) {
    redirect("/login");
  }

  if (!session.roles.includes("peneraju")) {
    redirect("/dashboard");
  }

  if (!session.criterionIds.includes(criterionId)) {
    redirect("/peneraju");
  }

  const activeCycle = await getActiveCycle();
  if (!activeCycle) {
    redirect("/peneraju");
  }

  const criterion = await getCriterionDetail(activeCycle.id, criterionId);
  if (!criterion) {
    redirect("/peneraju");
  }

  const [ptjs, scores, submission, hasEvidence] = await Promise.all([
    getActivePtjs(),
    getCriterionScores(activeCycle.id, criterionId),
    getCriterionSubmissionStatus(activeCycle.id, criterionId),
    hasCriterionEvidence(activeCycle.id, criterionId),
  ]);

  const boundSaveDraftAction = saveDraftAction.bind(null, criterionId);
  const boundSubmitCriterionAction = submitCriterionAction.bind(null, criterionId);
  const boundUploadEvidenceAction = uploadEvidenceAction.bind(null, criterionId);

  return (
    <section className="peneraju-criterion-page">
      <p className="peneraju-breadcrumb">
        <Link href="/peneraju">Peneraju</Link> / {criterion.code}
      </p>

      <h1>{criterion.name}</h1>
      <p className="peneraju-criterion-meta">
        Sesi Penilaian: {activeCycle.name} &middot; Status:{" "}
        {STATUS_LABELS[submission.status] ?? submission.status}
      </p>

      {submission.status === "returned" && submission.returnedReason && (
        <p role="alert" className="peneraju-returned-reason">
          Sebab dikembalikan: {submission.returnedReason}
        </p>
      )}

      <CriterionForm
        ptjs={ptjs}
        maxScore={criterion.maxScore}
        initialValues={scores}
        initialHasEvidence={hasEvidence}
        saveDraftAction={boundSaveDraftAction}
        submitCriterionAction={boundSubmitCriterionAction}
        uploadEvidenceAction={boundUploadEvidenceAction}
      />
    </section>
  );
}
