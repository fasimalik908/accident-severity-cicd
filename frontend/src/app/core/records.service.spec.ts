import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { RecordsService } from './records.service';

describe('RecordsService', () => {
  let http: HttpTestingController;
  let service: RecordsService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(RecordsService);
  });

  afterEach(() => http.verify());

  it('lists records with page and per_page', () => {
    service.list(2, 5).subscribe();
    const req = http.expectOne((r) => r.url === '/api/records');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('per_page')).toBe('5');
    req.flush({ items: [], page: 2, per_page: 5, total: 0 });
  });

  it('gets and deletes a record by id', () => {
    service.get(4).subscribe();
    expect(http.expectOne('/api/records/4').request.method).toBe('GET');
    service.delete(4).subscribe();
    expect(http.expectOne('/api/records/4').request.method).toBe('DELETE');
  });
});
