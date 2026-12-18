import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { SAMPLE_INPUT } from '../../feature-schema';
import { RecordDetailPage } from './record-detail';

const RECORD = {
  id: 5,
  input: SAMPLE_INPUT,
  prediction: 3,
  label: 'Severity 3',
  classes: [1, 2, 3, 4],
  probabilities: [0.05, 0.15, 0.7, 0.1],
  model_version: '1.0',
  created_at: '2026-12-18T10:00:00+00:00',
};

describe('RecordDetailPage', () => {
  let http: HttpTestingController;
  let router: Router;

  function create() {
    const fixture = TestBed.createComponent(RecordDetailPage);
    fixture.componentRef.setInput('id', '5');
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RecordDetailPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  it('shows the input table and probability per class', async () => {
    const fixture = create();
    http.expectOne('/api/records/5').flush(RECORD);
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h2')?.textContent).toContain('Severity 3');
    expect(el.querySelectorAll('.inputs tr').length).toBe(12);
    expect(el.querySelector('.inputs')?.textContent).toContain('PA');
    expect(el.querySelectorAll('.probabilities tbody tr').length).toBe(4);
    expect(el.querySelector('.probabilities tr.predicted')?.textContent).toContain('70%');
  });

  it('deletes the record after confirmation and returns to the list', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const fixture = create();
    http.expectOne('/api/records/5').flush(RECORD);
    fixture.componentInstance.remove();
    const req = http.expectOne('/api/records/5');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    expect(router.navigate).toHaveBeenCalledWith(['/records']);
  });

  it('does nothing when deletion is cancelled', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const fixture = create();
    http.expectOne('/api/records/5').flush(RECORD);
    fixture.componentInstance.remove();
    http.expectNone('/api/records/5');
  });

  it('shows "Record not found" on 404', () => {
    const fixture = create();
    http.expectOne('/api/records/5').flush({ error: 'Record not found' }, { status: 404, statusText: 'Not Found' });
    expect(fixture.componentInstance.error()).toBe('Record not found.');
  });
});
