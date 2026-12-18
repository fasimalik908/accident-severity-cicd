import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { PredictionResponse } from './core/api.models';
import { PredictionPayload } from './feature-schema';

export type { PredictionResponse } from './core/api.models';

/** PHP API route (same origin: nginx in Docker, proxy.conf.json in `ng serve`). */
export const PREDICT_URL = '/api/predict';

@Injectable({ providedIn: 'root' })
export class PredictionService {
  private readonly http = inject(HttpClient);

  /** Runs the model and saves a record for the signed-in user (HTTP 201). */
  predict(payload: PredictionPayload): Observable<PredictionResponse> {
    return this.http.post<PredictionResponse>(PREDICT_URL, payload);
  }
}
