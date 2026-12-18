import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AboutPage } from './about';

describe('AboutPage', () => {
  it('shows severity meanings and research results from /api/catalog', async () => {
    TestBed.configureTestingModule({
      imports: [AboutPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AboutPage);
    fixture.detectChanges();
    http.expectOne('/api/catalog').flush({
      severity_levels: [
        { level: 1, label: 'Severity 1', meaning: 'Lowest traffic impact' },
        { level: 4, label: 'Severity 4', meaning: 'Highest traffic impact' },
      ],
      deployed_model: { model_version: '1.0', status: 'ok' },
      research: {
        title: 'Leakage-Aware Prediction',
        dataset: 'US-Accidents',
        base_paper: 'Alobidan et al.',
        deployed_model_note: 'note',
        paper_results: { final_model_macro_f1: 58.44, final_model_accuracy: 87.27, base_paper_macro_f1: 54.76 },
      },
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.levels tbody tr').length).toBe(2);
    expect(el.textContent).toContain('Highest traffic impact');
    expect(el.querySelector('.results')?.textContent).toContain('58.44%');
    expect(el.textContent).toContain('online (version 1.0)');
    http.verify();
  });
});
