import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { RECORDS_PER_PAGE, RecordsPage } from './records';

function page(n: number, total: number) {
  return {
    items: [{ id: 100 - n, prediction: 2, label: 'Severity 2', model_version: '1.0', created_at: '2026-12-18T10:00:00+00:00' }],
    page: n,
    per_page: RECORDS_PER_PAGE,
    total,
  };
}

describe('RecordsPage', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RecordsPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const expectList = (n: number) =>
    http.expectOne((r) => r.url === '/api/records' && r.params.get('page') === String(n));

  it('renders the first page with links to details', async () => {
    const fixture = TestBed.createComponent(RecordsPage);
    fixture.detectChanges();
    expectList(1).flush(page(1, 25));
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.records tbody tr').length).toBe(1);
    expect(el.querySelector('.records a')?.getAttribute('href')).toBe('/records/99');
    expect(el.querySelector('.page-info')?.textContent).toContain('Page 1 of 3');
  });

  it('pages forward and back', () => {
    const fixture = TestBed.createComponent(RecordsPage);
    fixture.detectChanges();
    expectList(1).flush(page(1, 25));
    const comp = fixture.componentInstance;
    comp.go(0);
    http.expectNone('/api/records');
    comp.go(2);
    expectList(2).flush(page(2, 25));
    expect(comp.page()).toBe(2);
    comp.go(4);
    expect(comp.page()).toBe(2);
  });

  it('shows an empty state', async () => {
    const fixture = TestBed.createComponent(RecordsPage);
    fixture.detectChanges();
    expectList(1).flush({ items: [], page: 1, per_page: RECORDS_PER_PAGE, total: 0 });
    await fixture.whenStable();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('No predictions yet');
  });
});
