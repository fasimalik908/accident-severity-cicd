import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService, EXPIRES_KEY, TOKEN_KEY, USER_KEY } from './auth.service';

const USER = { id: 7, name: 'Ali', email: 'ali@example.com', created_at: '2026-12-18T10:00:00+00:00' };

describe('AuthService', () => {
  let http: HttpTestingController;

  function create(): AuthService {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    return TestBed.inject(AuthService);
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => http.verify());

  it('starts signed out with an empty storage', () => {
    const auth = create();
    expect(auth.isLoggedIn()).toBe(false);
    expect(auth.user()).toBeNull();
  });

  it('register POSTs name/email/password', () => {
    const auth = create();
    let result: unknown;
    auth.register({ name: 'Ali', email: 'ali@example.com', password: 'secret123' }).subscribe((u) => (result = u));
    const req = http.expectOne('/api/auth/register');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ name: 'Ali', email: 'ali@example.com', password: 'secret123' });
    req.flush(USER, { status: 201, statusText: 'Created' });
    expect(result).toEqual(USER);
    expect(auth.isLoggedIn()).toBe(false);
  });

  it('login stores the token and user in localStorage', () => {
    const auth = create();
    auth.login('ali@example.com', 'secret123').subscribe();
    const req = http.expectOne('/api/auth/login');
    expect(req.request.body).toEqual({ email: 'ali@example.com', password: 'secret123' });
    req.flush({ token: 'abc', token_type: 'Bearer', expires_at: '2999-01-01T00:00:00+00:00', user: USER });
    expect(auth.isLoggedIn()).toBe(true);
    expect(auth.token()).toBe('abc');
    expect(auth.user()).toEqual(USER);
    expect(localStorage.getItem(TOKEN_KEY)).toBe('abc');
    expect(JSON.parse(localStorage.getItem(USER_KEY)!)).toEqual(USER);
  });

  it('restores a stored session and drops an expired one', () => {
    localStorage.setItem(TOKEN_KEY, 'old');
    localStorage.setItem(USER_KEY, JSON.stringify(USER));
    localStorage.setItem(EXPIRES_KEY, '2000-01-01T00:00:00+00:00');
    const auth = create();
    expect(auth.isLoggedIn()).toBe(false);
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('me refreshes the stored user', () => {
    localStorage.setItem(TOKEN_KEY, 'abc');
    const auth = create();
    auth.me().subscribe();
    http.expectOne('/api/auth/me').flush({ ...USER, name: 'Ali Khan' });
    expect(auth.user()?.name).toBe('Ali Khan');
  });

  it('logout calls the API and clears the session even on error', () => {
    localStorage.setItem(TOKEN_KEY, 'abc');
    localStorage.setItem(USER_KEY, JSON.stringify(USER));
    const auth = create();
    expect(auth.isLoggedIn()).toBe(true);
    auth.logout().subscribe({ error: () => undefined });
    const req = http.expectOne('/api/auth/logout');
    expect(req.request.method).toBe('POST');
    req.flush({ error: 'boom' }, { status: 500, statusText: 'Server Error' });
    expect(auth.isLoggedIn()).toBe(false);
    expect(localStorage.getItem(USER_KEY)).toBeNull();
  });
});
