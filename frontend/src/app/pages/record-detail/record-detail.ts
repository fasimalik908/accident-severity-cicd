import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { ClassProbability, RecordDetail, toProbabilityRows } from '../../core/api.models';
import { describeHttpError } from '../../core/http-errors';
import { RecordsService } from '../../core/records.service';
import { DISCLAIMER, FEATURES } from '../../feature-schema';

interface InputRow {
  name: string;
  label: string;
  value: string;
}

function formatValue(value: unknown): string {
  if (value === true) return 'Yes';
  if (value === false) return 'No';
  return String(value);
}

@Component({
  imports: [RouterLink, DatePipe],
  selector: 'app-record-detail',
  template: `
    <p><a routerLink="/records">&larr; Back to history</a></p>
    @if (error(); as message) {
      <div class="api-error" role="alert">{{ message }}</div>
    }
    @if (record(); as r) {
      <div class="detail-grid">
        <section class="card">
          <h2>Record #{{ r.id }}: {{ r.label }}</h2>
          <p class="meta">Created {{ r.created_at | date: 'medium' }} · model version {{ r.model_version }}</p>
          <table class="table probabilities">
            <thead>
              <tr><th>Class</th><th>Probability</th><th></th></tr>
            </thead>
            <tbody>
              @for (row of probabilityRows(); track row.label) {
                <tr [class.predicted]="row.predicted">
                  <td>{{ row.label }}</td>
                  <td class="pct">{{ row.percent }}%</td>
                  <td class="bar-cell"><span class="bar" [style.width.%]="row.percent"></span></td>
                </tr>
              }
            </tbody>
          </table>
          <div class="actions">
            <button type="button" class="danger" (click)="remove()" [disabled]="deleting()">
              {{ deleting() ? 'Deleting...' : 'Delete record' }}
            </button>
          </div>
          <p class="disclaimer">{{ disclaimer }}</p>
        </section>
        <section class="card">
          <h2>Input</h2>
          <table class="table inputs">
            <tbody>
              @for (row of inputRows(); track row.name) {
                <tr><th scope="row">{{ row.label }}</th><td>{{ row.value }}</td></tr>
              }
            </tbody>
          </table>
        </section>
      </div>
    } @else if (!error()) {
      <p class="muted">Loading...</p>
    }
  `,
  styles: `
    .detail-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: 1.25rem;
      align-items: start;
    }
  `,
})
export class RecordDetailPage implements OnInit {
  private readonly records = inject(RecordsService);
  private readonly router = inject(Router);

  /** Route parameter :id (bound by withComponentInputBinding). */
  readonly id = input.required<string>();

  protected readonly disclaimer = DISCLAIMER;
  readonly record = signal<RecordDetail | null>(null);
  readonly error = signal<string | null>(null);
  readonly deleting = signal(false);

  protected readonly probabilityRows = computed<ClassProbability[]>(() => {
    const r = this.record();
    return r ? toProbabilityRows(r.classes, r.probabilities, r.prediction) : [];
  });

  readonly inputRows = computed<InputRow[]>(() => {
    const input = this.record()?.input ?? {};
    const known = FEATURES.filter((f) => f.name in input).map((f) => ({
      name: f.name,
      label: f.label,
      value: formatValue(input[f.name]),
    }));
    const extra = Object.keys(input)
      .filter((name) => !FEATURES.some((f) => f.name === name))
      .map((name) => ({ name, label: name, value: formatValue(input[name]) }));
    return [...known, ...extra];
  });

  ngOnInit(): void {
    this.records.get(this.id()).subscribe({
      next: (r) => this.record.set(r),
      error: (err: HttpErrorResponse) =>
        this.error.set(err.status === 404 ? 'Record not found.' : describeHttpError(err)),
    });
  }

  remove(): void {
    const r = this.record();
    if (!r || this.deleting()) return;
    if (!window.confirm(`Delete record #${r.id}?`)) return;
    this.deleting.set(true);
    this.records.delete(r.id).subscribe({
      next: () => void this.router.navigate(['/records']),
      error: (err: HttpErrorResponse) => {
        this.deleting.set(false);
        this.error.set(describeHttpError(err));
      },
    });
  }
}
