"use client";

// Supervisor overview (F26-113 §4.8.2; UC-04, UC-05, UC-12, UC-15; FR-31..FR-34).
// A summary only: counts, the most urgent alerts, one line per worker and the connection/model
// state. Full alert detail is on /alerts, live readings per worker on /workers, gateway and
// hardhat health on /devices. Ticks once a second so ages and the stale state stay correct,
// and re-fetches every 30 s. INTERIM: polling until SSE (/api/stream) exists.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { ActiveAlert, OverviewSnapshot } from "@/lib/overview-types";
import { STALE_AFTER_S } from "@/lib/overview-types";
import { formatAge } from "@/lib/format";
import { EVENT_LABEL, PRIORITY, sortAlerts } from "./alert-list";
import { Badge, Clock, type Tone } from "./badge";
import { freshness } from "./worker-card";

const REFRESH_MS = 30_000;
/** Overview shows only the top few alerts; the rest are one click away on /alerts. */
const MAX_ALERTS = 5;

const RISK_TONE: Record<string, Tone> = { low: "ok", moderate: "warning", high: "danger", critical: "danger" };

function Tile({ label, value, sub, tone = "default" }: { label: string; value: string; sub?: string; tone?: "default" | "danger" | "warning" }) {
  const ring = tone === "danger" ? "border-red-300 bg-red-50" : tone === "warning" ? "border-amber-300 bg-amber-50" : "border-slate-200 bg-white";
  return (
    <div className={`rounded-xl border p-4 shadow-sm ${ring}`}>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-slate-600">{sub}</p>}
    </div>
  );
}

function Panel({ title, href, linkText, children }: { title: string; href: string; linkText: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-baseline justify-between gap-2 p-4 pb-2">
        <h2 className="font-semibold">{title}</h2>
        <Link href={href} className="text-sm font-medium text-slate-700 underline-offset-2 hover:underline">
          {linkText} →
        </Link>
      </div>
      {children}
    </section>
  );
}

function AlertLine({ alert, now }: { alert: ActiveAlert; now: number }) {
  const p = PRIORITY[alert.priority];
  const at = alert.detectedAt ?? alert.receivedAt;
  return (
    <li>
      <Link href={`/alerts?id=${alert.eventId}`} className={`flex flex-wrap items-center gap-x-3 gap-y-1 border-l-4 px-4 py-2.5 hover:bg-slate-50 ${p.border}`}>
        <Badge tone={p.tone}>P{alert.priority}</Badge>
        <span className="font-medium">{EVENT_LABEL[alert.type]}</span>
        <span className="text-sm text-slate-600">
          {alert.worker ? alert.worker.name : "Worker unknown"} · <span className="font-mono">{alert.deviceLabel}</span>
        </span>
        <span className="ml-auto flex items-center gap-2 text-xs text-slate-500">
          {formatAge(now - Date.parse(at))} ago
          {alert.state === "open" ? <Badge tone="danger">Open</Badge> : <Badge tone="info">Acknowledged</Badge>}
        </span>
      </Link>
    </li>
  );
}

export function OverviewDashboard({ initial: snap }: { initial: OverviewSnapshot }) {
  const router = useRouter();
  const [now, setNow] = useState(() => Date.parse(snap.generatedAt));

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const refresh = setInterval(() => router.refresh(), REFRESH_MS);
    return () => {
      clearInterval(tick);
      clearInterval(refresh);
    };
  }, [router]);

  const assigned = snap.devices.filter((d) => d.worker);
  const unassignedCount = snap.devices.length - assigned.length;
  const sorted = sortAlerts(snap.alerts);
  const urgent = sorted.filter((a) => a.priority <= 2);
  const urgentOpen = urgent.filter((a) => a.state === "open");
  const others = sorted.length - urgent.length;
  const staleCount = assigned.filter((d) => freshness(d, now) !== "current").length;
  const latest = Math.max(0, ...snap.devices.map((d) => (d.receivedAt ? Date.parse(d.receivedAt) : 0)));

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Overview</h1>
          <p className="text-sm text-slate-500">{snap.site} · current shift</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <Badge tone="info">Refreshes every 30 s</Badge>
          <span>
            Data as of <Clock iso={snap.generatedAt} />
          </span>
        </div>
      </header>

      <section aria-label="Summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Assigned workers" value={String(assigned.length)} sub={staleCount ? `${staleCount} not current (stale)` : "all current"} />
        <Tile
          label="Urgent alerts"
          value={String(urgent.length)}
          sub={urgent.length ? `${urgentOpen.length} open, ${urgent.length - urgentOpen.length} acknowledged` : "none unresolved"}
          tone={urgent.length ? "danger" : "default"}
        />
        <Tile label="Warnings and faults" value={String(others)} sub="unresolved, lower priority" tone={others ? "warning" : "default"} />
        <Tile label="Last update" value={latest ? `${formatAge(now - latest)} ago` : "None"} sub="newest accepted status" />
      </section>

      {/* Alerts come before less urgent status, also on narrow screens (§4.8.2). */}
      <Panel title="Active alerts" href="/alerts" linkText={sorted.length > MAX_ALERTS ? `All ${sorted.length} alerts` : "Alerts"}>
        {sorted.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-slate-600">
            No unresolved alerts from accepted data. This does not cover devices that are stale or not reporting.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {sorted.slice(0, MAX_ALERTS).map((a) => (
              <AlertLine key={a.eventId} alert={a} now={now} />
            ))}
          </ul>
        )}
      </Panel>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <Panel title="Workers on shift" href="/workers" linkText="Live readings">
            {assigned.length === 0 ? (
              <p className="px-4 pb-4 text-sm text-slate-600">No hardhat is assigned to a worker.</p>
            ) : (
              <ul className="divide-y divide-slate-100 border-t border-slate-100">
                {assigned.map((d) => {
                  const f = freshness(d, now);
                  const top = sorted.find((a) => a.deviceLabel === d.label);
                  return (
                    <li key={d.deviceId} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
                      <span className="min-w-0">
                        <span className="font-medium">{d.worker!.name}</span>
                        <span className="text-slate-500">
                          {" "}
                          · <span className="font-mono">{d.label}</span>
                        </span>
                      </span>
                      <span className="ml-auto flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        {top && <Badge tone={PRIORITY[top.priority].tone}>{EVENT_LABEL[top.type]}</Badge>}
                        {d.risk.state === "available" && (
                          <Badge tone={f === "current" ? RISK_TONE[d.risk.level] : "stale"}>Risk: {d.risk.level}</Badge>
                        )}
                        {f === "current" && <Badge tone="ok">Current</Badge>}
                        {f === "stale" && <Badge tone="stale">Stale</Badge>}
                        {f === "never" && <Badge tone="muted">Never reported</Badge>}
                        {d.receivedAt && <span>{formatAge(now - Date.parse(d.receivedAt))} ago</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">Stale after {STALE_AFTER_S} s without an update</p>
          </Panel>
        </div>

        <Panel title="System" href="/devices" linkText="Device health">
          <dl className="divide-y divide-slate-100 border-t border-slate-100 text-sm">
            {snap.gateways.map((g) => {
              const age = g.lastSeenAt ? now - Date.parse(g.lastSeenAt) : null;
              const online = g.enabled && age !== null && age <= STALE_AFTER_S * 1000;
              return (
                <div key={g.code} className="flex items-center justify-between gap-2 px-4 py-2.5">
                  <dt>
                    Gateway <span className="font-mono whitespace-nowrap">{g.code}</span>
                  </dt>
                  <dd>
                    {!g.enabled ? <Badge tone="muted">Disabled</Badge> : online ? <Badge tone="ok">Online</Badge> : <Badge tone="stale">Not heard</Badge>}
                  </dd>
                </div>
              );
            })}
            {snap.gateways.length === 0 && (
              <div className="flex items-center justify-between gap-2 px-4 py-2.5">
                <dt>Gateway</dt>
                <dd>
                  <Badge tone="muted">None registered</Badge>
                </dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-2 px-4 py-2.5">
              <dt>Risk model</dt>
              <dd>{snap.model.state === "active" ? <Badge tone="ok">Active</Badge> : <Badge tone="muted">Unavailable</Badge>}</dd>
            </div>
            <div className="flex items-center justify-between gap-2 px-4 py-2.5">
              <dt>Unassigned hardhats</dt>
              <dd className="tabular-nums">{unassignedCount}</dd>
            </div>
          </dl>
          <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">
            {snap.model.state === "unavailable" && `Model: ${snap.model.reason}. `}
            Assessments are advisory. SOS, fall and CO rules run on the hardhat and always take priority.
          </p>
        </Panel>
      </div>
    </div>
  );
}
