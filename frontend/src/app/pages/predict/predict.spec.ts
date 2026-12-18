import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { FEATURES, SAMPLE_INPUT } from '../../feature-schema';
import { PREDICT_URL } from '../../prediction.service';
import { PredictPage } from './predict';

const RESPONSE = {
  record_id: 42,
  created_at: '2026-12-18T10:00:00+00:00',
  prediction: 3,
  label: 'Severity 3',
  classes: [1, 2, 3, 4],
  probabilities: [0.1, 0.2, 0.6, 0.1],
  task: 'classification',
  model_version: '1.0',
  disclaimer: 'Research prototype',
};

describe('PredictPage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PredictPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('should render one input per schema feature (12)', async () => {
    const fixture = TestBed.createComponent(PredictPage);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(FEATURES.length).toBe(12);
    expect(compiled.querySelectorAll('.field').length).toBe(12);
    expect(compiled.querySelectorAll('.field select, .field input').length).toBe(12);
  });

  it('should show the research-prototype disclaimer before predicting', async () => {
    const fixture = TestBed.createComponent(PredictPage);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('.disclaimer')?.textContent?.trim().length).toBeGreaterThan(0);
  });

  it('should keep the form invalid until values are filled', () => {
    const fixture = TestBed.createComponent(PredictPage);
    expect(fixture.componentInstance.form.invalid).toBe(true);
    fixture.componentInstance.fillSample();
    expect(fixture.componentInstance.form.valid).toBe(true);
  });

  it('should reject out-of-range and non-integer numbers', () => {
    const page = TestBed.createComponent(PredictPage).componentInstance;
    page.fillSample();
    page.form.controls['Humidity(%)'].setValue(150);
    expect(page.form.controls['Humidity(%)'].hasError('max')).toBe(true);
    page.form.controls['Hour'].setValue(3.5);
    expect(page.form.controls['Hour'].hasError('integer')).toBe(true);
  });

  it('should build the payload exactly as the API contract expects', () => {
    const page = TestBed.createComponent(PredictPage).componentInstance;
    page.fillSample();
    expect(page.buildPayload()).toEqual(SAMPLE_INPUT);
  });

  it('should not call the API while the form is invalid', () => {
    const page = TestBed.createComponent(PredictPage).componentInstance;
    page.submit();
    TestBed.inject(HttpTestingController).expectNone(PREDICT_URL);
  });

  it('should POST to /api/predict and link to the saved record (HTTP 201)', async () => {
    const fixture = TestBed.createComponent(PredictPage);
    const page = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    page.fillSample();
    page.submit();
    expect(page.loading()).toBe(true);
    const req = http.expectOne(PREDICT_URL);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(SAMPLE_INPUT);
    req.flush(RESPONSE, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(page.result()?.record_id).toBe(42);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.prediction')?.textContent).toContain('Severity 3');
    expect(el.querySelectorAll('.probabilities tbody tr').length).toBe(4);
    expect(el.querySelector('.probabilities tr.predicted')?.textContent).toContain('60%');
    const link = el.querySelector('.saved a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/records/42');
    http.verify();
  });

  it('should show model validation errors (400)', async () => {
    const fixture = TestBed.createComponent(PredictPage);
    const page = fixture.componentInstance;
    page.fillSample();
    page.submit();
    TestBed.inject(HttpTestingController)
      .expectOne(PREDICT_URL)
      .flush({ error: 'Unknown category', field: 'State' }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    fixture.detectChanges();
    const alert = (fixture.nativeElement as HTMLElement).querySelector('.api-error');
    expect(alert?.textContent).toContain('Unknown category');
    expect(alert?.textContent).toContain('State');
    expect(page.loading()).toBe(false);
  });

  it('should explain that the ML service is down (503)', () => {
    const page = TestBed.createComponent(PredictPage).componentInstance;
    page.fillSample();
    page.submit();
    TestBed.inject(HttpTestingController)
      .expectOne(PREDICT_URL)
      .flush({ error: 'ML service unavailable' }, { status: 503, statusText: 'Service Unavailable' });
    expect(page.apiError()).toContain('ML prediction service is unavailable');
  });
});
