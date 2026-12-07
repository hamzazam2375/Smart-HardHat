"use client";

// Administrator-only controls (UC-18; FR-29). The backend enforces the role; these are hidden
// for other roles only for clarity. No key material is entered or shown: only a key-slot reference.
import { useActionState, useState } from "react";
import { registerDevice, setDeviceState } from "@/app/actions/devices";
import { FormMessage, INPUT_CLS, SubmitButton } from "@/components/forms";
import { Modal } from "@/components/modal";
import type { DeviceHealth } from "@/lib/device-types";
import { INITIAL_FORM_STATE } from "@/lib/form-state";

const FIELDS = [
  { name: "label", label: "Label", placeholder: "HAT-004", mono: true },
  { name: "radioId", label: "Radio ID", placeholder: "4", mono: true },
  { name: "hardwareRevision", label: "Hardware revision", placeholder: "HH-A2", mono: false },
  { name: "firmwareVersion", label: "Firmware version", placeholder: "0.3.7", mono: false },
  { name: "keySlotReference", label: "Key slot reference", placeholder: "slot-4 (reference only, never the key)", mono: true },
] as const;

export function RegisterDeviceForm() {
  const [state, action, pending] = useActionState(registerDevice, INITIAL_FORM_STATE);
  const keep = state.ok ? undefined : state.values;
  return (
    <div>
      <form key={state.seq} action={action} className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <div key={f.name} className="space-y-1">
            <label htmlFor={`reg-${f.name}`} className="block text-xs font-medium text-slate-700">
              {f.label}
            </label>
            <input
              id={`reg-${f.name}`}
              name={f.name}
              required
              maxLength={f.name === "keySlotReference" ? 64 : 32}
              inputMode={f.name === "radioId" ? "numeric" : undefined}
              placeholder={f.placeholder}
              defaultValue={keep?.[f.name] ?? ""}
              autoComplete="off"
              className={`${INPUT_CLS} ${f.mono ? "font-mono" : ""}`}
            />
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <SubmitButton pending={pending}>Register hardhat</SubmitButton>
          <FormMessage state={state} />
        </div>
        <p className="text-xs text-slate-500 sm:col-span-2">
          Keys are provisioned during wired setup. Enter only the reference to the key slot; never paste key material here.
        </p>
      </form>
    </div>
  );
}

const SMALL_BTN = "rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap disabled:opacity-50";

/** Row actions on the Devices list: Disable / Retire open a confirmation popup; Return to service submits directly. */
export function DeviceStateControl({ device }: { device: DeviceHealth }) {
  const [state, action, pending] = useActionState(setDeviceState, INITIAL_FORM_STATE);
  const [confirm, setConfirm] = useState<"disabled" | "retired" | null>(null);

  if (device.state === "retired") return null; // final; kept only for retained history

  return (
    <>
      {device.state === "disabled" ? (
        <form action={action} className="inline">
          <input type="hidden" name="deviceId" value={device.deviceId} />
          <input type="hidden" name="state" value="registered" />
          <button type="submit" disabled={pending} className={`${SMALL_BTN} border-slate-300 bg-white text-slate-800 hover:bg-slate-50`}>
            {pending ? "Saving…" : "Return to service"}
          </button>
        </form>
      ) : (
        <button type="button" onClick={() => setConfirm("disabled")} className={`${SMALL_BTN} border-slate-300 bg-white text-slate-800 hover:bg-slate-50`}>
          Disable
        </button>
      )}
      <button type="button" onClick={() => setConfirm("retired")} className={`${SMALL_BTN} border-red-300 bg-white text-red-700 hover:bg-red-50`}>
        Retire
      </button>
      {!confirm && state.message && !state.ok && <FormMessage state={state} />}

      <Modal
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm === "retired" ? `Retire ${device.label}` : `Disable ${device.label}`}
      >
        <form action={action} className="space-y-3 text-left">
          <input type="hidden" name="deviceId" value={device.deviceId} />
          <input type="hidden" name="state" value={confirm ?? ""} />
          {confirm === "retired" ? (
            <p className="text-sm text-red-800">Retiring is permanent. The hardhat can no longer send operational data.</p>
          ) : (
            <p className="text-sm text-slate-700">The hardhat stops being accepted until it is returned to service.</p>
          )}
          <div className="space-y-1.5">
            <label htmlFor={`reason-${device.deviceId}`} className="block text-sm font-medium text-slate-700">
              Reason (optional)
            </label>
            <input id={`reason-${device.deviceId}`} name="reason" maxLength={200} className={INPUT_CLS} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <SubmitButton pending={pending} variant="danger">
              {confirm === "retired" ? "Retire hardhat" : "Disable hardhat"}
            </SubmitButton>
            <button type="button" onClick={() => setConfirm(null)} className="text-sm text-slate-600 hover:underline">
              Cancel
            </button>
          </div>
          <FormMessage state={state} />
        </form>
      </Modal>
    </>
  );
}
