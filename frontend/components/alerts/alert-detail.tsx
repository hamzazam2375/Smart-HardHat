"use client";

// Alert detail popup (F26-113 §4.8.3; UC-06..UC-11; FR-34..FR-36). Opened from the Alerts and
// History pages via ?id=<eventId>, so there is no separate detail page. Shows only what the
// urgent-event message (Table 5.1: type, source time quality, sensor snapshot, optional GPS)
// and the server provide. Missing time, worker, location or readings are stated, never filled in.
import { ResponsePanel } from "@/components/alerts/response-panel";
import { EVENT_LABEL, LOCAL_STATE, PRIORITY } from "@/components/overview/alert-list";
import { Badge, DateTime, type Tone } from "@/components/overview/badge";
import { showReading, type Shown } from "@/components/overview/worker-card";
import { Modal } from "@/components/modal";
import type { AlertAction, AlertDetail, AlertDetailEvent, WorkflowState } from "@/lib/alert-types";
import { formatAge } from "@/lib/format";
import { CO_URGENT_PPM, CO_WARNING_PPM } from "@/lib/overview-types";

const WORKFLOW: Record<WorkflowState, { label: string; tone: Tone }> = {
  open: { label: "Open, needs response", tone: "danger" },
  acknowledged: { label: "Acknowledged, not resolved", tone: "info" },
  resolved: { label: "Resolved", tone: "ok" },
};

const ACTION_LABEL: Record<AlertAction["type"], string> = {
  acknowledge: "Acknowledged",
  note: "Note",
  resolve: "Resolved",
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-1.5">
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="text-right text-sm font-medium text-slate-900">{children}</dd>
    </div>
  );
}

function Value({ shown }: { shown: Shown }) {
  return (
    <>
      {shown.text}
      {shown.note && shown.tone && shown.tone !== "muted" && (
        <span className="ml-1.5">
          <Badge tone={shown.tone}>{shown.note}</Badge>
        </span>
      )}
    </>
  );
}

function coShown(alert: AlertDetailEvent): Shown {
  const r = alert.readings!.co;
  const s = showReading(r, "ppm");
  if (r.quality !== "valid" || r.value === null) return s;
  if (r.value >= CO_URGENT_PPM) return { ...s, note: "urgent level", tone: "danger" };
  if (r.value >= CO_WARNING_PPM) return { ...s, note: "warning level", tone: "warning" };
  return s;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-xs font-medium tracking-wide text-slate-500 uppercase">{title}</h3>
      <div className="mt-1">{children}</div>
    </section>
  );
}

function EventInfo({ alert, now }: { alert: AlertDetailEvent; now: number }) {
  const a = alert.assignment;
  return (
    <Section title="Event">
      <p className="text-sm text-slate-700">{alert.detail}</p>
      <dl className="mt-1 divide-y divide-slate-100">
        <Field label="Worker">
          {a.state === "resolved" ? (
            <>
              {a.worker.name} <span className="font-mono text-xs text-slate-500">{a.worker.code}</span>
            </>
          ) : (
            <span className="text-amber-800">Unknown: {a.reason}</span>
          )}
        </Field>
        <Field label="Hardhat">
          <span className="font-mono">{alert.deviceLabel}</span>
        </Field>
        <Field label="Detected on hardhat">
          {alert.detectedAt ? (
            <>
              <DateTime iso={alert.detectedAt} />
              <span className="block text-xs font-normal text-slate-500">
                {formatAge(now - Date.parse(alert.detectedAt))} ago
                {alert.timeQuality === "estimated" && " · estimated time"}
              </span>
            </>
          ) : (
            <span className="text-amber-800">Time unknown</span>
          )}
        </Field>
        <Field label="Received by server">
          <DateTime iso={alert.receivedAt} />
        </Field>
        <Field label="On the hardhat">{LOCAL_STATE[alert.localState]}</Field>
      </dl>
    </Section>
  );
}

function Location({ alert, now }: { alert: AlertDetailEvent; now: number }) {
  const loc = alert.location;
  return (
    <Section title="Location (outdoor GPS)">
      {loc.state === "fix" ? (
        <p className="text-sm">
          <span className="font-mono">
            {loc.lat.toFixed(5)}, {loc.lon.toFixed(5)}
          </span>
          <span className="block text-xs text-slate-500">
            {loc.fixAt ? (
              <>
                fix at <DateTime iso={loc.fixAt} /> ({formatAge(now - Date.parse(loc.fixAt))} ago)
              </>
            ) : loc.fixAgeS !== null ? (
              `fix ${loc.fixAgeS} s old at detection`
            ) : (
              "fix time unknown"
            )}
          </span>
        </p>
      ) : (
        <div className="space-y-1 text-sm">
          <p>
            <Badge tone="muted">No fix with this event</Badge>
          </p>
          {loc.lastKnown ? (
            <p className="text-xs text-slate-600">
              Last known:{" "}
              <span className="font-mono">
                {loc.lastKnown.lat.toFixed(5)}, {loc.lastKnown.lon.toFixed(5)}
              </span>{" "}
              at <DateTime iso={loc.lastKnown.fixAt} />. May not be where the worker is now.
            </p>
          ) : (
            <p className="text-xs text-slate-500">No earlier fix on record.</p>
          )}
        </div>
      )}
    </Section>
  );
}

function Readings({ alert }: { alert: AlertDetailEvent }) {
  const r = alert.readings;
  return (
    <Section title="Readings at detection">
      {r ? (
        <dl className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
          <Field label="CO">
            <Value shown={coShown(alert)} />
          </Field>
          <Field label="Heat index">
            <Value shown={showReading(r.heatIndex, "°C", 1)} />
          </Field>
          <Field label="Temperature">
            <Value shown={showReading(r.temperature, "°C", 1)} />
          </Field>
          <Field label="Humidity">
            <Value shown={showReading(r.humidity, "%")} />
          </Field>
          <Field label="Peak acceleration">
            <Value shown={showReading(r.accelPeak, "g", 2)} />
          </Field>
          <Field label="Battery">
            <Value shown={showReading(r.battery, "%")} />
          </Field>
        </dl>
      ) : (
        <p className="text-sm text-slate-600">No readings were recorded with this event (not a zero reading).</p>
      )}
    </Section>
  );
}

function ResponseHistory({ actions }: { actions: AlertAction[] }) {
  return (
    <Section title="Response history">
      {actions.length === 0 ? (
        <p className="text-sm text-slate-600">No supervisor response yet.</p>
      ) : (
        <ol className="space-y-2 border-l-2 border-slate-200 pl-3">
          {actions.map((a) => (
            <li key={a.id} className="text-sm">
              <span className="font-semibold">{ACTION_LABEL[a.type]}</span>
              <span className="text-slate-600"> by {a.by}</span>
              <span className="block text-xs text-slate-500">
                <DateTime iso={a.at} />
              </span>
              {a.note && <p className="whitespace-pre-wrap text-slate-800">{a.note}</p>}
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}

export function AlertDetailModal({ detail, now, onClose }: { detail: AlertDetail | null; now: number; onClose: () => void }) {
  const alert = detail?.alert;
  const p = alert ? PRIORITY[alert.priority] : null;
  const wf = alert ? WORKFLOW[alert.state] : null;

  return (
    <Modal
      open={Boolean(detail)}
      onClose={onClose}
      size="xl"
      title={
        alert &&
        p &&
        wf && (
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={p.tone}>
              P{alert.priority} · {p.label}
            </Badge>
            <span>{EVENT_LABEL[alert.type]}</span>
            <span className="font-mono text-xs font-normal text-slate-500">{alert.code}</span>
            <Badge tone={wf.tone}>{wf.label}</Badge>
          </span>
        )
      }
    >
      {detail && alert && (
        <div className="grid gap-5 md:grid-cols-5">
          <div className="space-y-5 md:col-span-3">
            {detail.recommendations.length > 0 && (
              <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900">
                <p className="font-semibold">Recommended action</p>
                {detail.recommendations.map((r) => (
                  <p key={r.code}>{r.message}</p>
                ))}
              </div>
            )}
            <EventInfo alert={alert} now={now} />
            <Readings alert={alert} />
            <Location alert={alert} now={now} />
          </div>
          <div className="space-y-5 md:col-span-2">
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Dashboard actions do not silence the hardhat alarm or cancel a fall countdown. Acknowledged means someone has
              taken up the response, not that the worker is safe.
              {alert.supervisorAck && (
                <span className="mt-1 block">
                  Acknowledged by {alert.supervisorAck.by} at <DateTime iso={alert.supervisorAck.at} />.
                </span>
              )}
            </p>
            <ResponsePanel alert={alert} />
            <ResponseHistory actions={detail.actions} />
          </div>
        </div>
      )}
    </Modal>
  );
}
