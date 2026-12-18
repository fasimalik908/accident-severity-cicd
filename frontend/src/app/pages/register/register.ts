import { Component, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { describeHttpError, fieldErrors } from '../../core/http-errors';

type FieldName = 'name' | 'email' | 'password';

@Component({
  imports: [ReactiveFormsModule, RouterLink],
  selector: 'app-register',
  template: `
    <form class="card narrow" [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <h2>Create an account</h2>
      @if (error(); as message) {
        <div class="api-error" role="alert">{{ message }}</div>
      }
      @for (f of fieldList; track f.name) {
        <div class="field" [class.invalid]="!!messageFor(f.name)">
          <label [for]="'reg-' + f.name">{{ f.label }}</label>
          <input [id]="'reg-' + f.name" [type]="f.type" [formControlName]="f.name" [attr.autocomplete]="f.autocomplete" />
          @if (messageFor(f.name); as msg) {
            <small class="error" [attr.data-field]="f.name">{{ msg }}</small>
          }
        </div>
      }
      <div class="actions">
        <button type="submit" class="primary" [disabled]="loading()">
          {{ loading() ? 'Creating account...' : 'Register' }}
        </button>
      </div>
      <p class="muted">Already registered? <a routerLink="/login">Log in</a></p>
    </form>
  `,
})
export class RegisterPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly fieldList: { name: FieldName; label: string; type: string; autocomplete: string }[] = [
    { name: 'name', label: 'Name', type: 'text', autocomplete: 'name' },
    { name: 'email', label: 'Email', type: 'email', autocomplete: 'email' },
    { name: 'password', label: 'Password (at least 8 characters)', type: 'password', autocomplete: 'new-password' },
  ];

  readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(2), Validators.maxLength(100)],
    }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(8)] }),
  });

  readonly loading = signal(false);
  readonly submitted = signal(false);
  readonly error = signal<string | null>(null);
  /** Field errors returned by the API (HTTP 422). */
  readonly serverErrors = signal<Record<string, string>>({});

  messageFor(name: FieldName): string | null {
    const server = this.serverErrors()[name];
    if (server) return `${this.label(name)} ${server}.`;
    const control = this.form.controls[name];
    if (!control.invalid || !(control.touched || this.submitted())) return null;
    if (name === 'name') return 'Name must be 2-100 characters.';
    if (name === 'email') return 'Enter a valid email address.';
    return 'Password must be at least 8 characters.';
  }

  submit(): void {
    this.submitted.set(true);
    this.serverErrors.set({});
    this.error.set(null);
    if (this.form.invalid || this.loading()) return;
    const value = this.form.getRawValue();
    this.loading.set(true);
    this.auth.register({ name: value.name.trim(), email: value.email.trim(), password: value.password }).subscribe({
      next: (user) => {
        this.loading.set(false);
        void this.router.navigate(['/login'], { queryParams: { registered: 1, email: user.email } });
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        if (err.status === 422) {
          this.serverErrors.set(fieldErrors(err));
          this.error.set('Please correct the highlighted fields.');
        } else if (err.status === 409) {
          this.error.set('This email is already registered. Try logging in instead.');
        } else {
          this.error.set(describeHttpError(err));
        }
      },
    });
  }

  private label(name: FieldName): string {
    return name.charAt(0).toUpperCase() + name.slice(1);
  }
}
