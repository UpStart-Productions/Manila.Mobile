import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';

/** Enough of GET /stays for an occupied check (crew-safe; no guest names). */
export interface StayOccupancyRow {
  arrival: string;
  departure: string;
  status: string;
  kind: string;
}

/** Rental stays overlapping a day at one property. */
@Injectable({ providedIn: 'root' })
export class StaysService {
  private readonly api = inject(ApiService);

  listForDay(clientId: string, day: string): Observable<StayOccupancyRow[]> {
    return this.api.get<StayOccupancyRow[]>('/stays', { from: day, to: day, clientId });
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