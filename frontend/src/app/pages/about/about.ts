import { Component, OnInit, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Catalog } from '../../core/api.models';
import { CatalogService } from '../../core/catalog.service';
import { describeHttpError } from '../../core/http-errors';
import { DISCLAIMER } from '../../feature-schema';

/** Public page: severity level meanings and research results from GET /api/catalog. */
@Component({
  imports: [DecimalPipe],
  selector: 'app-about',
  template: `
    @if (error(); as message) {
      <div class="api-error" role="alert">{{ message }}</div>
    }
    @if (catalog(); as c) {
      <div class="about-grid">
        <section class="card">
          <h2>Severity levels</h2>
          <table class="table levels">
            <thead>
              <tr><th>Level</th><th>Meaning</th></tr>
            </thead>
            <tbody>
              @for (level of c.severity_levels; track level.level) {
                <tr><td>{{ level.label }}</td><td>{{ level.meaning }}</td></tr>
              }
            </tbody>
          </table>
          <p class="meta">
            Deployed model:
            @if (c.deployed_model) {
              online (version {{ c.deployed_model['model_version'] ?? 'unknown' }})
            } @else {
              currently unavailable
            }
          </p>
        </section>
        <section class="card">
          <h2>Research</h2>
          <p><strong>{{ c.research.title }}</strong></p>
          <p class="meta">Dataset: {{ c.research.dataset }}</p>
          <p class="meta">Base paper: {{ c.research.base_paper }}</p>
          <table class="table results">
            <tbody>
              <tr><th scope="row">Final model macro-F1</th><td>{{ c.research.paper_results.final_model_macro_f1 | number: '1.2-2' }}%</td></tr>
              <tr><th scope="row">Final model accuracy</th><td>{{ c.research.paper_results.final_model_accuracy | number: '1.2-2' }}%</td></tr>
              <tr><th scope="row">Base paper macro-F1</th><td>{{ c.research.paper_results.base_paper_macro_f1 | number: '1.2-2' }}%</td></tr>
            </tbody>
          </table>
          <p class="meta">{{ c.research.deployed_model_note }}</p>
        </section>
      </div>
    } @else if (!error()) {
      <p class="muted">Loading...</p>
    }
    <p class="disclaimer">{{ disclaimer }}</p>
  `,
  styles: `
    .about-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: 1.25rem;
      align-items: start;
    }
  `,
})
export class AboutPage implements OnInit {
  private readonly catalogService = inject(CatalogService);

  protected readonly disclaimer = DISCLAIMER;
  readonly catalog = signal<Catalog | null>(null);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.catalogService.get().subscribe({
      next: (c) => this.catalog.set(c),
      error: (err: HttpErrorResponse) => this.error.set(describeHttpError(err)),
    });
  }
}
