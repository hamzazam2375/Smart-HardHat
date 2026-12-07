"use client";

// Workers: live readings per assigned worker (§4.8.2 worker cards, kept off the Overview so it
// stays a summary) and worker-to-device assignment (F26-113 §4.8.4; UC-02, UC-03; FR-27, FR-28).
// Layout: live cards, then one roster table (worker, hardhat, since, end). Add worker, assign
// and the assignment history open as popups. Re-fetches every 30 s (INTERIM until SSE).
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ModalButton, PageHeader } from "@/components/modal";
import { Badge, DateTime } from "@/components/overview/badge";
import { WorkerCard } from "@/components/overview/worker-card";
import type { Assignment, AssignmentsSnapshot } from "@/lib/assignment-types";
import { formatAge } from "@/lib/format";
import { STALE_AFTER_S, type OverviewSnapshot } from "@/lib/overview-types";
import { AssignForm } from "./assign-form";
import { AddWorkerForm, EndAssignmentControl } from "./worker-forms";

const REFRESH_MS = 30_000;

const TH = "px-4 py-2 text-left text-xs font-medium uppercase tracking-wide text-slate-500";
const TD = "px-4 py-2.5 align-top text-sm";

function HistoryTable({ history }: { history: Assignment[] }) {
  if (history.length === 0) return <p className="text-sm text-slate-600">No ended assignments in the retention period.</p>;
  return (
    <div className="relative -mx-5 overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-100">
        <thead>
          <tr>
            <th scope="col" className={TH}>Worker</th>
            <th scope="col" className={TH}>Hardhat</th>
            <th scope="col" className={TH}>Interval</th>
            <th scope="col" className={TH}>Ended by</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {history.map((a) => (
            <tr key={a.id}>
              <td className={`${TD} min-w-32`}>
                <span className="font-mono text-xs whitespace-nowrap text-slate-500">{a.worker.code}</span>
                <span className="block">{a.worker.name}</span>
              </td>
              <td className={`${TD} font-mono whitespace-nowrap`}>{a.device.label}</td>
              <td className={`${TD} whitespace-nowrap`}>
                <DateTime iso={a.startAt} /> – {a.endAt && <DateTime iso={a.endAt} />}
                {a.endAt && (
                  <span className="block text-xs text-slate-500">{formatAge(Date.parse(a.endAt) - Date.parse(a.startAt))}</span>
                )}
              </td>
              <td className={`${TD} min-w-32`}>
                {a.endedBy ?? "—"}
                {a.reason && <span className="block text-xs text-slate-500">{a.reason}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One row per worker: merges the old "Active assignments" and "Workers" lists. */
function Roster({ snapshot }: { snapshot: AssignmentsSnapshot }) {
  const byId = new Map(snapshot.active.map((a) => [a.id, a]));
  const rank = (w: AssignmentsSnapshot["workers"][number]) => (!w.active ? 2 : w.currentAssignment ? 0 : 1);
  const workers = [...snapshot.workers].sort((a, b) => rank(a) - rank(b) || a.code.localeCompare(b.code));

  return (
    <section aria-labelledby="roster-heading" className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2 p-4 pb-2">
        <h2 id="roster-heading" className="font-semibold">
          Workers and assignments <span className="text-sm font-normal text-slate-500">({workers.length})</span>
        </h2>
        <p className="text-xs text-slate-500">
          {snapshot.active.length} assigned · {snapshot.workers.filter((w) => w.active && !w.currentAssignment).length} without a
          hardhat
        </p>
      </div>
      {workers.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-slate-600">No worker records yet. Use Add worker above.</p>
      ) : (
        <div className="relative overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100">
            <thead>
              <tr>
                <th scope="col" className={TH}>Worker</th>
                <th scope="col" className={TH}>Hardhat</th>
                <th scope="col" className={TH}>Assigned since</th>
                <th scope="col" className={TH}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {workers.map((w) => {
                const a = w.currentAssignment ? byId.get(w.currentAssignment.assignmentId) : undefined;
                return (
                  <tr key={w.id} className={w.active ? "" : "text-slate-500"}>
                    <td className={`${TD} min-w-36`}>
                      <span className="font-mono text-xs whitespace-nowrap text-slate-500">{w.code}</span>
                      <span className="block">{w.name}</span>
                    </td>
                    <td className={TD}>
                      {!w.active ? (
                        <Badge tone="muted">Inactive</Badge>
                      ) : w.currentAssignment ? (
                        <Badge tone="ok">{w.currentAssignment.deviceLabel}</Badge>
                      ) : (
                        <span className="text-xs text-slate-500">Not assigned</span>
                      )}
                    </td>
                    <td className={`${TD} min-w-40`}>
                      {w.currentAssignment ? (
                        <>
                          <DateTime iso={w.currentAssignment.startAt} />
                          {a && <span className="block text-xs text-slate-500">by {a.createdBy}</span>}
                        </>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className={`${TD} text-right`}>{a && <EndAssignmentControl assignment={a} />}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function LiveStatus({ live, now }: { live: OverviewSnapshot; now: number }) {
  const assigned = live.devices.filter((d) => d.worker);
  return (
    <section aria-labelledby="live-heading">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="live-heading" className="text-lg font-semibold">
          Live status
        </h2>
        <p className="text-xs text-slate-500">Latest accepted readings · stale after {STALE_AFTER_S} s without an update</p>
      </div>
      {assigned.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">No hardhat is assigned to a worker.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {assigned.map((d) => (
            <WorkerCard key={d.deviceId} device={d} now={now} alerts={live.alerts.filter((a) => a.deviceLabel === d.label)} />
          ))}
        </div>
      )}
    </section>
  );
}

export function WorkersPage({ snapshot, live }: { snapshot: AssignmentsSnapshot; live: OverviewSnapshot }) {
  const router = useRouter();
  const [now, setNow] = useState(() => Date.parse(live.generatedAt));
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const refresh = setInterval(() => router.refresh(), REFRESH_MS);
    return () => {
      clearInterval(tick);
      clearInterval(refresh);
    };
  }, [router]);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 md:px-8">
      <PageHeader title="Workers" sub="Live readings for assigned workers, and worker-to-hardhat assignment.">
        <ModalButton label="Assignment history" title="Assignment history (last 30 days, newest first)" size="xl">
          <HistoryTable history={snapshot.history} />
        </ModalButton>
        <ModalButton label="Add worker" title="Add worker">
          <AddWorkerForm />
        </ModalButton>
        <ModalButton label="Assign hardhat" title="Assign a hardhat" size="lg" variant="brand">
          <AssignForm snapshot={snapshot} />
        </ModalButton>
      </PageHeader>

      <LiveStatus live={live} now={now} />
      <Roster snapshot={snapshot} />
    </div>
  );
}
