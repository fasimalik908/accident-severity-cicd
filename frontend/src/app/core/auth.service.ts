import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, finalize, map, tap } from 'rxjs';
import { LoginResponse, RegisterRequest, User } from './api.models';

export const AUTH_URL = '/api/auth';
export const TOKEN_KEY = 'accident-severity.token';
export const USER_KEY = 'accident-severity.user';
export const EXPIRES_KEY = 'accident-severity.expires_at';

function readUser(): User | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

/** Holds the bearer token and the signed-in user (persisted in localStorage). */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);

  private readonly tokenState = signal<string | null>(localStorage.getItem(TOKEN_KEY));
  private readonly userState = signal<User | null>(readUser());

  readonly token = this.tokenState.asReadonly();
  readonly user = this.userState.asReadonly();
  readonly isLoggedIn = computed(() => this.tokenState() !== null);

  constructor() {
    const expires = localStorage.getItem(EXPIRES_KEY);
    if (expires && Date.parse(expires) <= Date.now()) {
      this.clearSession();
    }
  }

  register(body: RegisterRequest): Observable<User> {
    return this.http.post<User>(`${AUTH_URL}/register`, body);
  }

  login(email: string, password: string): Observable<User> {
    return this.http.post<LoginResponse>(`${AUTH_URL}/login`, { email, password }).pipe(
      tap((res) => this.storeSession(res)),
      map((res) => res.user),
    );
  }

  /** Revokes the token on the server; the local session is cleared even if that call fails. */
  logout(): Observable<void> {
    return this.http.post<void>(`${AUTH_URL}/logout`, null).pipe(finalize(() => this.clearSession()));
  }

  me(): Observable<User> {
    return this.http.get<User>(`${AUTH_URL}/me`).pipe(
      tap((user) => {
        this.userState.set(user);
        localStorage.setItem(USER_KEY, JSON.stringify(user));
      }),
    );
  }

  clearSession(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(EXPIRES_KEY);
    this.tokenState.set(null);
    this.userState.set(null);
  }

  private storeSession(res: LoginResponse): void {
    localStorage.setItem(TOKEN_KEY, res.token);
    localStorage.setItem(USER_KEY, JSON.stringify(res.user));
    localStorage.setItem(EXPIRES_KEY, res.expires_at);
    this.tokenState.set(res.token);
    this.userState.set(res.user);
  }
}
