import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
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
  kind: 'GUEST' | 'OWNER' | 'BLOCK';
  checkInTime: string;
  checkOutTime: string;
  adults: number | null;
  children: number | null;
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

  /** Property guide entries the signed-in user may see (crew: no private rows). */
  guide(clientId: string): Observable<PropertyGuideItem[]> {
    return this.api.get<PropertyGuideItem[]>(`/stays/properties/${clientId}/guide`);
  }
}

/** Same rule as Properties on the web: a booked stay covering today (not a block). */
export function propertyOccupiedToday(stays: StayOccupancyRow[], today: string): boolean {
  return stays.some((s) => s.status === 'BOOKED' && s.kind !== 'BLOCK' && s.arrival <= today && s.departure > today);
}

/** Local "YYYY-MM-DD" for occupancy (property time zone when known). */
export function todayDateKey(timeZone?: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
