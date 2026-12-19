import { Injectable, inject } from '@angular/core';
import { getBusinessTimeZone, localDate } from './dates';
import { Observable, map } from 'rxjs';
import { ApiService } from './api.service';
import { PropertyGuideItem } from './models';

/** Enough of GET /stays for an occupied check (crew-safe; no guest names). */
export interface StayOccupancyRow {
  arrival: string;
  departure: string;
  status: string;
  kind: string;
}

/** A stay on the rental calendar (GET /stays; crew never get guest names). */
export interface CalendarStay extends StayOccupancyRow {
  id: string;
  clientId: string;
  clientName: string;
  kind: 'GUEST' | 'OWNER' | 'BLOCK' | 'WORK_ORDER';
  checkInTime: string;
  checkOutTime: string;
  adults: number | null;
  children: number | null;
  guestName?: string | null;
}

/** Address on GET /stays/properties (account fields). */
export interface RentalPropertyAddress {
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
}

/**
 * A rental the signed-in person reaches (GET /stays/properties). For crew that is only
 * properties on their People list — never every rental in the workspace.
 */
export interface RentalProperty {
  clientId: string;
  clientName: string;
  photoUrl: string | null;
  propertyType: string | null;
  address: RentalPropertyAddress;
  timezone: string;
  checkInTime: string;
  checkOutTime: string;
}

/** GET /stays/properties/:clientId — setup, guest contact and owner. */
export interface RentalPropertyDetail extends RentalProperty {
  owner: { id: string; name: string } | null;
  ownerRezPropertyId?: number | null;
  contactWebsiteUrl: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contactTextPhone: string | null;
  contactTextingOk?: boolean;
}

/** "24495 Sandlake Road, Cloverdale, OR 97112", or null. */
export function propertyAddressLine(a: RentalPropertyAddress | null | undefined): string | null {
  if (!a) return null;
  const cityState = [a.city, a.state].filter(Boolean).join(', ');
  const tail = [cityState, a.zip].filter(Boolean).join(' ');
  return [a.address, tail].filter(Boolean).join(', ') || null;
}

/** Next booked guest/owner stay on or after `fromDay` (crew-safe; no guest names). */
export function nextCheckInFromStays(
  stays: CalendarStay[],
  fromDay: string,
  fallbackCheckInTime: string,
): { date: string; time: string; partySize: number | null } | null {
  const next = stays
    .filter((s) => s.status === 'BOOKED' && s.kind !== 'BLOCK' && s.arrival >= fromDay)
    .sort((a, b) => a.arrival.localeCompare(b.arrival))[0];
  if (!next) return null;
  const party =
    next.adults != null || next.children != null ? (next.adults ?? 0) + (next.children ?? 0) : null;
  return { date: next.arrival, time: next.checkInTime || fallbackCheckInTime, partySize: party };
}

/** Rental stays at the properties the person works at. */
@Injectable({ providedIn: 'root' })
export class StaysService {
  private readonly api = inject(ApiService);

  listForDay(clientId: string, day: string): Observable<StayOccupancyRow[]> {
    return this.api.get<StayOccupancyRow[]>('/stays', { from: day, to: day, clientId });
  }

  /** Stays overlapping from–to (local "YYYY-MM-DD"), every property or one. */
  list(from: string, to: string, clientId?: string | null): Observable<CalendarStay[]> {
    return this.api.get<CalendarStay[]>('/stays', { from, to, clientId: clientId ?? undefined });
  }

  /** Assigned rentals only (People). Ordered by name on the API. */
  properties(): Observable<RentalProperty[]> {
    return this.api.get<RentalProperty[]>('/stays/properties');
  }

  /** One rental; null when out of reach. */
  property(clientId: string): Observable<RentalPropertyDetail | null> {
    return this.api.get<RentalPropertyDetail | null>(`/stays/properties/${clientId}`);
  }

  /**
   * The property guide for working a property: crew entries, plus admins-only ones for admins. Guest-only entries
   * (Guests on, Crew off) are left out for everyone, admins too; the web's editor gets them from the same endpoint.
   */
  guide(clientId: string): Observable<PropertyGuideItem[]> {
    return this.api
      .get<PropertyGuideItem[]>(`/stays/properties/${clientId}/guide`)
      .pipe(map((entries) => entries.filter((e) => e.crewVisible !== false || !e.guestVisible)));
  }
}

/** Same rule as Properties on the web: a booked stay covering today (not a block). */
export function propertyOccupiedToday(stays: StayOccupancyRow[], today: string): boolean {
  return stays.some((s) => s.status === 'BOOKED' && s.kind !== 'BLOCK' && s.arrival <= today && s.departure > today);
}

/** Today, "YYYY-MM-DD", in the property's time zone when known, else the business's. */
export function todayDateKey(timeZone?: string): string {
  return localDate(new Date(), timeZone || getBusinessTimeZone());
}
