// Active alerts list (UC-05, UC-11). Supervisor roles only (Table 4.34).
import type { Metadata } from "next";
import { Suspense } from "react";
import { AlertsBoard } from "@/components/alerts/alerts-board";
import { PageSkeleton, SupervisorOnly } from "@/components/layout/supervisor-only";
import { canSupervise } from "@/lib/accounts";
import { loadAlertDetail } from "@/lib/alerts";
import { api } from "@/lib/api";
import type { ActiveAlert } from "@/lib/overview-types";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "Alerts" };

async function AlertsContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { account, token } = await requireSession();
  if (!canSupervise(account.role)) return <SupervisorOnly name={account.displayName} />;
  const { id } = await searchParams;
  // ?id=<eventId> opens that alert's detail popup (section 4.8.3) on this page.
  const [{ alerts, generatedAt }, detail] = await Promise.all([
    api<{ alerts: ActiveAlert[]; generatedAt: string }>("/api/events", { token }),
    loadAlertDetail(token, typeof id === "string" ? id : undefined),
  ]);
  return <AlertsBoard alerts={alerts} generatedAt={generatedAt} detail={detail} />;
}

export default function AlertsRoute(props: PageProps<"/alerts">) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading alerts…" />}>
      <AlertsContent searchParams={props.searchParams} />
    </Suspense>
  );
}
