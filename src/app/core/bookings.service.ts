import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { Booking } from './models';

@Injectable({ providedIn: 'root' })
export class BookingsService {
  constructor(private readonly api: ApiService) {}

  list(): Observable<Booking[]> {
    return this.api.get<Booking[]>('/booking/admin/bookings');
  }
}