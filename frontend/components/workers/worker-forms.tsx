"use client";

import { useActionState } from "react";
import { createWorker, endAssignment } from "@/app/actions/assignments";
import { FormMessage, INPUT_CLS, SubmitButton } from "@/components/forms";
import { ModalButton } from "@/components/modal";
import type { Assignment } from "@/lib/assignment-types";
import { INITIAL_FORM_STATE } from "@/lib/form-state";

/** UC-02: minimum worker record only (FR-27). No medical, address or employment fields. */
export function AddWorkerForm() {
  const [state, action, pending] = useActionState(createWorker, INITIAL_FORM_STATE);
  const keep = state.ok ? undefined : state.values;
  return (
    <div>
      {/* key: remount after each result, keeping typed values only when the submit was refused */}
      <form key={state.seq} action={action} className="space-y-3">
        <div className="space-y-1.5">
          <label htmlFor="worker-code" className="block text-sm font-medium text-slate-700">
            Internal worker ID
          </label>
          <input
            id="worker-code"
            name="code"
            required
            maxLength={32}
            placeholder="W-004"
            defaultValue={keep?.code ?? ""}
            autoComplete="off"
            className={`${INPUT_CLS} font-mono uppercase`}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="worker-name" className="block text-sm font-medium text-slate-700">
            Display name
          </label>
          <input
            id="worker-name"
            name="name"
            required
            maxLength={100}
            defaultValue={keep?.name ?? ""}
            autoComplete="off"
            className={INPUT_CLS}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton pending={pending}>Create worker</SubmitButton>
          <FormMessage state={state} />
        </div>
        <p className="text-xs text-slate-500">
          Only the ID and display name are stored. Do not enter medical, address or employment details.
        </p>
      </form>
    </div>
  );
}

/** Close an active interval (POST /api/assignments/{id}/end), confirmed in a popup. */
export function EndAssignmentControl({ assignment }: { assignment: Assignment }) {
  return (
    <ModalButton label="End…" variant="small" title={`End assignment: ${assignment.worker.code} on ${assignment.device.label}`}>
      {(close) => <EndAssignmentForm assignment={assignment} onCancel={close} />}
    </ModalButton>
  );
}

function EndAssignmentForm({ assignment, onCancel }: { assignment: Assignment; onCancel: () => void }) {
  const [state, action, pending] = useActionState(endAssignment, INITIAL_FORM_STATE);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="assignmentId" value={assignment.id} />
      <p className="text-sm text-slate-700">
        {assignment.worker.name} stops wearing <span className="font-mono">{assignment.device.label}</span> now. Earlier
        events keep this worker.
      </p>
      <div className="space-y-1.5">
        <label htmlFor={`end-${assignment.id}`} className="block text-sm font-medium text-slate-700">
          Reason (optional)
        </label>
        <input
          key={state.seq}
          id={`end-${assignment.id}`}
          name="reason"
          maxLength={200}
          placeholder="e.g. end of shift"
          defaultValue={state.ok ? "" : (state.values?.reason ?? "")}
          className={INPUT_CLS}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pending={pending} variant="danger">
          End assignment
        </SubmitButton>
        <button type="button" onClick={onCancel} className="text-sm text-slate-600 hover:underline">
          {state.ok ? "Close" : "Cancel"}
        </button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
