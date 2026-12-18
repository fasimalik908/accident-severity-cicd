import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Catalog } from './api.models';

export const CATALOG_URL = '/api/catalog';

@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly http = inject(HttpClient);

  get(): Observable<Catalog> {
    return this.http.get<Catalog>(CATALOG_URL);
  }
}
