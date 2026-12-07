"use client";

// Device health (F26-113 §4.8.6; UC-14, UC-15, UC-18; FR-06, FR-23, FR-26, FR-53).
// Hardhats are a filterable list; "Details" opens a popup with each channel's state and the
// function it affects, so a maintenance fault is not confused with a worker emergency and a
// missing GPS fix is not read as a CO/motion failure. Never-reported devices are "Unknown" and
// stale ones "Stale", never healthy. Gateway connectivity is shown separately.
// Re-fetches every 30 s (INTERIM until SSE).
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { INPUT_CLS } from "@/components/forms";
import { Modal, ModalButton, PageHeader } from "@/components/modal";
import { Badge, DateTime, type Tone } from "@/components/overview/badge";
import type { Channel, ChannelState, DeviceHealth, DevicesSnapshot } from "@/lib/device-types";
import { formatAge } from "@/lib/format";
import { STALE_AFTER_S } from "@/lib/overview-types";
import { DeviceStateControl, RegisterDeviceForm } from "./device-admin";

const REFRESH_MS = 30_000;
/** INPUT_CLS without its block/full-width sizing, so filters sit side by side in one row. */
const FILTER_CLS = INPUT_CLS.replace("block w-full", "").replace("py-2", "py-1.5");

const CHANNEL_BADGE: Record<ChannelState, { label: string; tone: Tone }> = {
  valid: { label: "Valid", tone: "ok" },
  partial: { label: "Partial", tone: "warning" },
  invalid: { label: "Fault", tone: "warning" },
  missing: { label: "No data", tone: "muted" },
  low: { label: "Low", tone: "warning" },
  critical: { label: "Critical", tone: "danger" },
  no_fix: { label: "No fix", tone: "muted" },
};

const CHANNEL_NAME = {
  co: "CO",
  environment: "Temperature / humidity",
  motion: "Motion (fall detection)",
  battery: "Battery",
  gps: "GPS (outdoor)",
} as const;
type ChannelKey = keyof typeof CHANNEL_NAME;

const SHORT_NAME: Record<ChannelKey, string> = { co: "CO", environment: "Temp/RH", motion: "Motion", battery: "Battery", gps: "GPS" };

const DEVICE_STATE: Record<DeviceHealth["state"], { label: string; tone: Tone }> = {
  registered: { label: "Registered", tone: "info" },
  disabled: { label: "Disabled", tone: "muted" },
  retired: { label: "Retired", tone: "muted" },
};

type Status = "current" | "stale" | "unknown";

function statusOf(d: DeviceHealth, now: number): Status {
  if (d.status === "unknown" || !d.receivedAt) return "unknown";
  return now - Date.parse(d.receivedAt) > STALE_AFTER_S * 1000 ? "stale" : "current";
}

function StatusBadge({ s }: { s: Status }) {
  if (s === "current") return <Badge tone="ok">Current</Badge>;
  if (s === "stale") return <Badge tone="stale">Stale</Badge>;
  return <Badge tone="muted">Unknown</Badge>;
}

/** Channels needing attention: faults, partial, low/critical battery. "No fix" / "No data" are not faults. */
function issues(d: DeviceHealth): ChannelKey[] {
  if (!d.channels) return [];
  return (Object.keys(CHANNEL_NAME) as ChannelKey[]).filter((k) => {
    const st = d.channels![k].state;
    return st === "invalid" || st === "partial" || st === "low" || st === "critical";
  });
}

function Ago({ iso, now }: { iso: string | null; now: number }) {
  if (!iso) return <span className="text-slate-500">never</span>;
  return <>{formatAge(now - Date.parse(iso))} ago</>;
}

function ChannelRow({ name, ch, stale }: { name: string; ch: Channel; stale: boolean }) {
  const b = CHANNEL_BADGE[ch.state];
  return (
    <div className="py-2">
      <div className="flex items-center justify-between gap-2">
        <dt className="text-sm text-slate-600">{name}</dt>
        <dd>
          <Badge tone={stale ? "stale" : b.tone}>
            {b.label}
            {stale && " (last known)"}
          </Badge>
        </dd>
      </div>
      <p className={`mt-0.5 text-xs ${stale ? "text-slate-400" : "text-slate-700"}`}>{ch.summary}</p>
      {ch.state !== "valid" && ch.affects && (
        <p className="text-xs text-slate-500">
          <span className="font-medium">Affects:</span> {ch.affects}
        </p>
      )}
    </div>
  );
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-2 py-1">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

function DeviceDetails({ d, now, activeConfig }: { d: DeviceHealth; now: number; activeConfig: string | null }) {
  const status = statusOf(d, now);
  const stale = status === "stale";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone={DEVICE_STATE[d.state].tone}>{DEVICE_STATE[d.state].label}</Badge>
        <StatusBadge s={status} />
        {d.openFaults > 0 && (
          <Badge tone="warning">
            {d.openFaults} unresolved sensor fault{d.openFaults > 1 ? "s" : ""}
          </Badge>
        )}
      </div>

      <dl className="divide-y divide-slate-100 text-sm">
        {"worker" in d && (
          <Line label="Worn by">
            {d.worker ? (
              <>
                {d.worker.name} <span className="font-mono text-xs text-slate-500">{d.worker.code}</span>
              </>
            ) : (
              <span className="font-normal text-slate-500">no active assignment</span>
            )}
          </Line>
        )}
        <Line label="Radio last contact">
          <Ago iso={d.lastSeenAt} now={now} />
          {d.lastSeenAt && (
            <span className="block text-xs font-normal text-slate-500">
              <DateTime iso={d.lastSeenAt} />
            </span>
          )}
        </Line>
        <Line label="Latest accepted status">
          <Ago iso={d.receivedAt} now={now} />
          {d.timeQuality && d.timeQuality !== "trusted" && (
            <span className="block text-xs font-normal text-slate-500">device time {d.timeQuality}</span>
          )}
        </Line>
        {d.gateway && (
          <Line label="Via gateway">
            <span className="font-mono">{d.gateway.code}</span>
          </Line>
        )}
        <Line label="Versions">
          <span className="font-mono text-xs">
            radio {d.radioId} · hw {d.hardwareRevision} · fw {d.firmwareVersion}
          </span>
        </Line>
        <Line label="Configuration in last status">
          {d.config ? (
            <span className="font-mono">
              {d.config.version}
              {activeConfig && d.config.version !== activeConfig && (
                <span className="ml-1 font-sans">
                  <Badge tone="warning">differs from active {activeConfig}</Badge>
                </span>
              )}
            </span>
          ) : (
            <span className="font-normal text-slate-500">unknown</span>
          )}
        </Line>
      </dl>

      <section>
        <h3 className="text-xs font-medium tracking-wide text-slate-500 uppercase">Sensor channels</h3>
        {d.channels ? (
          <>
            {stale && (
              <p className="mt-1 rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-700">
                No status for more than {STALE_AFTER_S} s. Channel states are last known, not current.
              </p>
            )}
            <dl className="divide-y divide-slate-100">
              {(Object.keys(CHANNEL_NAME) as ChannelKey[]).map((k) => (
                <ChannelRow key={k} name={CHANNEL_NAME[k]} ch={d.channels![k]} stale={stale} />
              ))}
            </dl>
          </>
        ) : (
          <p className="mt-1 text-sm text-slate-600">No status accepted from this hardhat. Its condition is unknown, not healthy.</p>
        )}
      </section>
    </div>
  );
}

const STATUS_FILTER = { all: "Any status", current: "Current", stale: "Stale", unknown: "Unknown" } as const;
const STATE_FILTER = { service: "In service", registered: "Registered", disabled: "Disabled", retired: "Retired", all: "All states" } as const;

export function DeviceHealthView({ snapshot, isAdmin }: { snapshot: DevicesSnapshot; isAdmin: boolean }) {
  const router = useRouter();
  const [now, setNow] = useState(() => Date.parse(snapshot.generatedAt));
  const [q, setQ] = useState("");
  const [statusF, setStatusF] = useState<keyof typeof STATUS_FILTER>("all");
  const [stateF, setStateF] = useState<keyof typeof STATE_FILTER>("service");
  const [issuesOnly, setIssuesOnly] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const refresh = setInterval(() => router.refresh(), REFRESH_MS);
    return () => {
      clearInterval(tick);
      clearInterval(refresh);
    };
  }, [router]);

  const activeConfig = snapshot.activeConfig?.version ?? null;
  const showWorker = snapshot.devices.some((d) => "worker" in d);
  const needle = q.trim().toLowerCase();
  const shown = snapshot.devices.filter((d) => {
    if (stateF === "service" ? d.state === "retired" : stateF !== "all" && d.state !== stateF) return false;
    if (statusF !== "all" && statusOf(d, now) !== statusF) return false;
    if (issuesOnly && issues(d).length === 0 && d.openFaults === 0) return false;
    if (needle) {
      const hay = `${d.label} ${d.worker?.name ?? ""} ${d.worker?.code ?? ""}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });
  const open = snapshot.devices.find((d) => d.deviceId === openId) ?? null;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 md:px-8">
      <PageHeader
        title="Device health"
        sub={
          <>
            Battery, sensor channels, last contact and versions for each hardhat. Active configuration:{" "}
            {snapshot.activeConfig ? <span className="font-mono text-slate-800">{snapshot.activeConfig.version}</span> : "none"}
          </>
        }
      >
        {isAdmin && (
          <ModalButton label="Register hardhat" title="Register a hardhat" size="lg" variant="brand">
            <RegisterDeviceForm />
          </ModalButton>
        )}
      </PageHeader>

      <section aria-labelledby="gw-heading" className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 id="gw-heading" className="font-semibold">
          Gateways <span className="text-xs font-normal text-slate-500">(hardhat → gateway → server path, shown separately)</span>
        </h2>
        {snapshot.gateways.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">No gateway is registered.</p>
        ) : (
          <ul className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {snapshot.gateways.map((g) => {
              const age = g.lastSeenAt ? now - Date.parse(g.lastSeenAt) : null;
              const online = g.enabled && age !== null && age <= STALE_AFTER_S * 1000;
              return (
                <li key={g.code} className="rounded-lg border border-slate-100 p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono">{g.code}</span>
                    {!g.enabled ? <Badge tone="muted">Disabled</Badge> : online ? <Badge tone="ok">Online</Badge> : <Badge tone="stale">Not heard</Badge>}
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-x-1 gap-y-0.5 text-xs text-slate-600">
                    <span className="whitespace-nowrap">{age !== null ? `Heartbeat ${formatAge(age)} ago` : "Never seen"} ·</span>
                    <span className="whitespace-nowrap">backlog {g.queueDepth} ·</span>
                    <span className="whitespace-nowrap">lost {g.lossCount}</span>
                    {g.lossCount > 0 && <Badge tone="warning">records lost</Badge>}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="devices-heading" className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="space-y-3 p-4">
          <h2 id="devices-heading" className="font-semibold">
            Hardhats{" "}
            <span className="text-sm font-normal text-slate-500">
              ({shown.length} of {snapshot.devices.length})
            </span>
          </h2>
          <div role="group" aria-label="Filter hardhats" className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="dev-q">
              Search
            </label>
            <input
              id="dev-q"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={showWorker ? "Search hardhat or worker" : "Search hardhat"}
              className={`${FILTER_CLS} w-full sm:w-64`}
            />
            <label className="sr-only" htmlFor="dev-status">
              Status
            </label>
            <select id="dev-status" value={statusF} onChange={(e) => setStatusF(e.target.value as keyof typeof STATUS_FILTER)} className={`${FILTER_CLS} w-auto`}>
              {Object.entries(STATUS_FILTER).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <label className="sr-only" htmlFor="dev-state">
              Registration state
            </label>
            <select id="dev-state" value={stateF} onChange={(e) => setStateF(e.target.value as keyof typeof STATE_FILTER)} className={`${FILTER_CLS} w-auto`}>
              {Object.entries(STATE_FILTER).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1.5 text-sm text-slate-700">
              <input type="checkbox" checked={issuesOnly} onChange={(e) => setIssuesOnly(e.target.checked)} />
              Needs attention
            </label>
          </div>
        </div>

        {shown.length === 0 ? (
          <p className="border-t border-slate-100 p-4 text-sm text-slate-600">No hardhat matches these filters.</p>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 border-t border-slate-100">
              <thead>
                <tr>
                  {["Hardhat", ...(showWorker ? ["Worker"] : []), "Status", "Battery", "Attention", ""].map((h, i) => (
                    <th key={i} scope="col" className="px-3 py-2 first:pl-4 last:pr-4 text-left text-xs font-medium tracking-wide whitespace-nowrap text-slate-500 uppercase">
                      {h || <span className="sr-only">Actions</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shown.map((d) => {
                  const s = statusOf(d, now);
                  const bad = issues(d);
                  const bat = d.channels?.battery;
                  return (
                    <tr key={d.deviceId} className="align-top text-sm">
                      <td className="py-2.5 pr-3 pl-4 whitespace-nowrap">
                        <span className="font-mono font-medium">{d.label}</span>
                        {d.state !== "registered" && (
                          <span className="mt-1 block">
                            <Badge tone="muted">{DEVICE_STATE[d.state].label}</Badge>
                          </span>
                        )}
                      </td>
                      {showWorker && (
                        <td className="min-w-28 px-3 py-2.5">{d.worker ? d.worker.name : <span className="text-slate-500">—</span>}</td>
                      )}
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <StatusBadge s={s} />
                        <span className="mt-0.5 block text-xs text-slate-500">
                          {d.lastSeenAt ? <>seen {formatAge(now - Date.parse(d.lastSeenAt))} ago</> : "never seen"}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {bat ? (
                          <span className={s === "stale" ? "text-slate-400" : ""}>
                            {bat.state === "missing" ? <span className="text-slate-500">unavailable</span> : bat.summary.split(",")[0]}
                            {(bat.state === "low" || bat.state === "critical") && s !== "stale" && (
                              <span className="ml-1.5">
                                <Badge tone={CHANNEL_BADGE[bat.state].tone}>{CHANNEL_BADGE[bat.state].label}</Badge>
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="text-slate-500">unknown</span>
                        )}
                      </td>
                      <td className="min-w-32 px-3 py-2.5">
                        {bad.length === 0 && d.openFaults === 0 ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          <span className="flex flex-wrap gap-1 whitespace-nowrap">
                            {bad
                              .filter((k) => k !== "battery")
                              .map((k) => (
                                <Badge key={k} tone={s === "stale" ? "stale" : "warning"}>
                                  {SHORT_NAME[k]} {CHANNEL_BADGE[d.channels![k].state].label.toLowerCase()}
                                </Badge>
                              ))}
                            {d.openFaults > 0 && (
                              <Badge tone="warning">
                                {d.openFaults} open fault{d.openFaults > 1 ? "s" : ""}
                              </Badge>
                            )}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-4 pl-3">
                        {/* Buttons wrap (right-aligned) on narrow screens instead of hiding off the edge. */}
                        <div className="ml-auto flex min-w-32 flex-wrap items-center justify-end gap-1.5">
                          {isAdmin && <DeviceStateControl device={d} />}
                          <button
                            type="button"
                            onClick={() => setOpenId(d.deviceId)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                          >
                            Details
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal open={Boolean(open)} onClose={() => setOpenId(null)} title={open ? <span className="font-mono">{open.label}</span> : null} size="lg">
        {open && <DeviceDetails d={open} now={now} activeConfig={activeConfig} />}
      </Modal>
    </div>
  );
}
