import { Component, OnInit, inject, input, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { describeHttpError } from '../../core/http-errors';

@Component({
  imports: [ReactiveFormsModule, RouterLink],
  selector: 'app-login',
  template: `
    <form class="card narrow" [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <h2>Log in</h2>
      @if (registered()) {
        <div class="notice" role="status">Account created. You can log in now.</div>
      }
      @if (expired()) {
        <div class="notice" role="status">Your session has ended. Please log in again.</div>
      }
      @if (error(); as message) {
        <div class="api-error" role="alert">{{ message }}</div>
      }
      <div class="field">
        <label for="login-email">Email</label>
        <input id="login-email" type="email" formControlName="email" autocomplete="username" />
      </div>
      <div class="field">
        <label for="login-password">Password</label>
        <input id="login-password" type="password" formControlName="password" autocomplete="current-password" />
      </div>
      <div class="actions">
        <button type="submit" class="primary" [disabled]="loading()">
          {{ loading() ? 'Signing in...' : 'Log in' }}
        </button>
      </div>
      <p class="muted">No account yet? <a routerLink="/register">Register</a></p>
    </form>
  `,
})
export class LoginPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /** Query parameters (bound by withComponentInputBinding). */
  readonly returnUrl = input<string>();
  readonly registered = input<string>();
  readonly expired = input<string>();
  readonly email = input<string>();

  readonly form = new FormGroup({
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    const email = this.email();
    if (email) this.form.controls.email.setValue(email);
  }

  submit(): void {
    if (this.form.invalid) {
      this.error.set('Enter your email and password.');
      return;
    }
    const { email, password } = this.form.getRawValue();
    this.loading.set(true);
    this.error.set(null);
    this.auth.login(email.trim(), password).subscribe({
      next: () => {
        this.loading.set(false);
        const target = this.returnUrl();
        void this.router.navigateByUrl(target && target.startsWith('/') ? target : '/predict');
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.error.set(err.status === 401 ? 'Invalid email or password.' : describeHttpError(err));
      },
    });
  }
}
