import { Booking } from '../../core/models';

export function formatBookingWhen(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatBookingDay(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function formatBookingTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function bookingOrganization(b: Booking): string | null {
  const org = b.guestOrg?.trim() || b.lead?.organization?.trim() || '';
  return org || null;
}

export function isUpcomingBooking(b: Booking, now = Date.now()): boolean {
  return b.status === 'CONFIRMED' && new Date(b.startAt).getTime() >= now;
}