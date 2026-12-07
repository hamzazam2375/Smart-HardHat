// Alert detail loader: GET /api/events/{id} (server-side, supervisor session).
// Used by the Alerts and History pages to fill the detail popup (?id=<eventId>).
import type { AlertDetail } from "@/lib/alert-types";
import { api, ApiRequestError } from "@/lib/api";

/** null = no id given, or the event does not exist / is outside retention (popup stays closed). */
export async function loadAlertDetail(token: string, eventId: string | undefined): Promise<AlertDetail | null> {
  if (!eventId) return null;
  try {
    return await api<AlertDetail>(`/api/events/${encodeURIComponent(eventId)}`, { token });
  } catch (e) {
    if (e instanceof ApiRequestError && (e.status === 404 || e.status === 422)) return null;
    throw e;
  }
}
