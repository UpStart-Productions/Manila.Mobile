import { PropertyTopic } from '../../core/models';

export type PropertyMessageBadgeOpts = { visitId?: string | null };

/**
 * Messages row badge — unread messages only (opening a topic clears that topic’s unread on the server).
 * Scope: whole property on Visits home, or one visit on visit detail.
 */
export function propertyMessageBadge(
  topics: PropertyTopic[],
  clientId: string,
  opts?: PropertyMessageBadgeOpts,
): { count: number; urgent: boolean } {
  let at = topics.filter((t) => t.clientId === clientId);
  const visitId = opts?.visitId;
  if (visitId) {
    at = at.filter((t) => t.visit?.id === visitId);
  }

  const count = at.reduce((n, t) => n + t.unreadCount, 0);
  const urgent = at.some((t) => t.needsAttention && t.unreadCount > 0);
  return { count, urgent };
}