import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { RecordPage } from '../../core/api.models';
import { describeHttpError } from '../../core/http-errors';
import { RecordsService } from '../../core/records.service';

export const RECORDS_PER_PAGE = 10;

@Component({
  imports: [RouterLink, DatePipe],
  selector: 'app-records',
  template: `
    <section class="card">
      <h2>Prediction history</h2>
      @if (error(); as message) {
        <div class="api-error" role="alert">{{ message }}</div>
      }
      @if (loading()) {
        <p class="muted">Loading...</p>
      } @else if (data(); as d) {
        @if (d.items.length === 0) {
          <p class="muted">No predictions yet. <a routerLink="/predict">Make your first prediction</a>.</p>
        } @else {
          <table class="table records">
            <thead>
              <tr><th>#</th><th>Result</th><th>Model</th><th>Created</th><th></th></tr>
            </thead>
            <tbody>
              @for (item of d.items; track item.id) {
                <tr>
                  <td>{{ item.id }}</td>
                  <td>{{ item.label }}</td>
                  <td>{{ item.model_version }}</td>
                  <td>{{ item.created_at | date: 'medium' }}</td>
                  <td><a [routerLink]="['/records', item.id]">Details</a></td>
                </tr>
              }
            </tbody>
          </table>
          <div class="actions pager">
            <button type="button" class="secondary" (click)="go(page() - 1)" [disabled]="page() <= 1">Previous</button>
            <span class="muted page-info">Page {{ page() }} of {{ totalPages() }} ({{ d.total }} records)</span>
            <button type="button" class="secondary" (click)="go(page() + 1)" [disabled]="page() >= totalPages()">Next</button>
          </div>
        }
      }
    </section>
  `,
  styles: `
    .pager {
      align-items: center;
    }
  `,
})
export class RecordsPage implements OnInit {
  private readonly records = inject(RecordsService);

  readonly page = signal(1);
  readonly data = signal<RecordPage | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  readonly totalPages = computed(() => {
    const d = this.data();
    return d ? Math.max(1, Math.ceil(d.total / d.per_page)) : 1;
  });

  ngOnInit(): void {
    this.load(1);
  }

  go(page: number): void {
    if (page < 1 || page > this.totalPages()) return;
    this.load(page);
  }

  private load(page: number): void {
    this.loading.set(true);
    this.error.set(null);
    this.records.list(page, RECORDS_PER_PAGE).subscribe({
      next: (res) => {
        this.data.set(res);
        this.page.set(res.page);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(describeHttpError(err));
        this.loading.set(false);
      },
    });
  }
}
