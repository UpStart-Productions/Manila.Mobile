import { businessTodayKey, daysBetweenKeys, formatBusinessMoment, getBusinessTimeZone, localDate } from '../../core/dates';

/**
 * When a conversation last had a message, like Slack (and the web app's Messages): 7:51 PM today, Yesterday, the
 * weekday within the last week, then Dec 14 (with the year once it isn't this year). In the business's time zone.
 */
export function messageWhen(iso: string): string {
  const dayKey = localDate(new Date(iso), getBusinessTimeZone());
  const todayKey = businessTodayKey();
  const daysAgo = daysBetweenKeys(dayKey, todayKey);
  if (daysAgo <= 0) return formatBusinessMoment(iso, { hour: 'numeric', minute: '2-digit' });
  if (daysAgo === 1) return 'Yesterday';
  if (daysAgo < 7) return formatBusinessMoment(iso, { weekday: 'long' });
  return dayKey.slice(0, 4) === todayKey.slice(0, 4)
    ? formatBusinessMoment(iso, { month: 'short', day: 'numeric' })
    : formatBusinessMoment(iso, { month: 'short', day: 'numeric', year: 'numeric' });
}
