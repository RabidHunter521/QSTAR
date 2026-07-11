"use client";

// Client wrapper around <ScoreTable> for the Peneraju criterion detail
// page. Holds the controlled input state ScoreTable needs for inline
// validation, and wires three Server Actions (draft save, submit,
// evidence upload -- ./actions.ts) via useActionState. The "Hantar
// untuk semakan" (submit) button is disabled client-side unless every
// PTJ has a valid score and evidence has been uploaded -- the same
// condition canSubmitCriterion checks -- but this is a UX convenience
// only: submitCriterionAction re-derives everything server-side and
// throws if the condition isn't actually met, mirroring the two-layer
// validation pattern the login form established.

import { useActionState, useMemo, useState } from "react";
import { ScoreTable } from "@/components/score-table";
import { validateScoreValue } from "@/lib/domain/score-validation";
import type { CriterionActionState } from "./actions";

const initialActionState: CriterionActionState = {};

type BoundAction = (
  state: CriterionActionState,
  formData: FormData
) => Promise<CriterionActionState>;

type CriterionFormProps = {
  ptjs: { id: string; name: string }[];
  maxScore: number;
  initialValues: Record<string, string>;
  initialHasEvidence: boolean;
  saveDraftAction: BoundAction;
  submitCriterionAction: BoundAction;
  uploadEvidenceAction: BoundAction;
};

export function CriterionForm({
  ptjs,
  maxScore,
  initialValues,
  initialHasEvidence,
  saveDraftAction,
  submitCriterionAction,
  uploadEvidenceAction,
}: CriterionFormProps) {
  const [values, setValues] = useState<Record<string, string>>(initialValues);
  const [draftState, draftFormAction, draftPending] = useActionState(saveDraftAction, initialActionState);
  const [submitState, submitFormAction, submitPending] = useActionState(
    submitCriterionAction,
    initialActionState
  );
  const [uploadState, uploadFormAction, uploadPending] = useActionState(
    uploadEvidenceAction,
    initialActionState
  );

  const hasEvidence = uploadState.success ? true : initialHasEvidence;

  const canSubmit = useMemo(() => {
    if (ptjs.length !== 71 || !hasEvidence) {
      return false;
    }
    return ptjs.every((ptj) => validateScoreValue(values[ptj.id] ?? "", maxScore) === null);
  }, [ptjs, values, maxScore, hasEvidence]);

  function handleScoreChange(ptjId: string, value: string) {
    setValues((previous) => ({ ...previous, [ptjId]: value }));
  }

  return (
    <div className="criterion-form">
      <form className="criterion-form-scores">
        <ScoreTable ptjs={ptjs} maxScore={maxScore} values={values} onChange={handleScoreChange} />

        <div className="criterion-form-actions">
          <button type="submit" formAction={draftFormAction} disabled={draftPending}>
            {draftPending ? "Menyimpan..." : "Simpan draf"}
          </button>

          <button
            type="submit"
            formAction={submitFormAction}
            disabled={!canSubmit || submitPending}
            title={
              canSubmit
                ? undefined
                : "Lengkapkan kesemua 71 markah PTJ dan muat naik fail bukti sebelum menghantar."
            }
          >
            {submitPending ? "Menghantar..." : "Hantar untuk semakan"}
          </button>
        </div>

        {draftState.error && (
          <p role="alert" className="criterion-form-error">
            {draftState.error}
          </p>
        )}
        {draftState.success && <p className="criterion-form-success">{draftState.success}</p>}

        {submitState.error && (
          <p role="alert" className="criterion-form-error">
            {submitState.error}
          </p>
        )}
        {submitState.success && <p className="criterion-form-success">{submitState.success}</p>}
      </form>

      <form className="criterion-form-evidence">
        <label htmlFor="evidence">Fail bukti (doc, docx, pdf, xls, xlsx, png)</label>
        <input
          id="evidence"
          name="evidence"
          type="file"
          accept=".doc,.docx,.pdf,.xls,.xlsx,.png"
        />
        <button type="submit" formAction={uploadFormAction} disabled={uploadPending}>
          {uploadPending ? "Memuat naik..." : "Muat naik bukti"}
        </button>

        {uploadState.error && (
          <p role="alert" className="criterion-form-error">
            {uploadState.error}
          </p>
        )}
        {uploadState.success && <p className="criterion-form-success">{uploadState.success}</p>}
      </form>
    </div>
  );
}
