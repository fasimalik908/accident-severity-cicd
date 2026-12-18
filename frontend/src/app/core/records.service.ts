import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { RecordDetail, RecordPage } from './api.models';

export const RECORDS_URL = '/api/records';

@Injectable({ providedIn: 'root' })
export class RecordsService {
  private readonly http = inject(HttpClient);

  list(page = 1, perPage = 10): Observable<RecordPage> {
    const params = new HttpParams().set('page', page).set('per_page', perPage);
    return this.http.get<RecordPage>(RECORDS_URL, { params });
  }

  get(id: number | string): Observable<RecordDetail> {
    return this.http.get<RecordDetail>(`${RECORDS_URL}/${id}`);
  }

  delete(id: number | string): Observable<void> {
    return this.http.delete<void>(`${RECORDS_URL}/${id}`);
  }
}
