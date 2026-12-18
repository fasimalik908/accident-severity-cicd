import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth.interceptor';
import { AuthService, TOKEN_KEY, USER_KEY } from './core/auth.service';

const USER = { id: 1, name: 'Demo User', email: 'demo@example.com', created_at: '2026-12-18T10:00:00+00:00' };

describe('App shell', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  function setup() {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    const fixture = TestBed.createComponent(App);
    return { fixture, http: TestBed.inject(HttpTestingController), router: TestBed.inject(Router) };
  }

  it('should create the app', () => {
    const { fixture } = setup();
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render exactly one non-empty heading', async () => {
    const { fixture } = setup();
    await fixture.whenStable();
    const headings = (fixture.nativeElement as HTMLElement).querySelectorAll('h1');
    expect(headings.length).toBe(1);
    expect(headings[0].textContent?.trim().length ?? 0).toBeGreaterThan(0);
  });

  it('shows login/register links when signed out and redirects / to /login', async () => {
    const { fixture, router } = setup();
    await router.navigateByUrl('/');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(router.url.startsWith('/login')).toBe(true);
    const nav = (fixture.nativeElement as HTMLElement).querySelector('nav')!.textContent ?? '';
    expect(nav).toContain('Log in');
    expect(nav).toContain('Register');
    expect(nav).not.toContain('Log out');
  });

  it('shows the user name and logs out via the API', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok');
    localStorage.setItem(USER_KEY, JSON.stringify(USER));
    const { fixture, http, router } = setup();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.user')?.textContent).toContain('Demo User');

    const logoutButton = Array.from(el.querySelectorAll('nav button')).find((b) => b.textContent?.includes('Log out'));
    (logoutButton as HTMLButtonElement).click();
    const req = http.expectOne('/api/auth/logout');
    expect(req.request.headers.get('Authorization')).toBe('Bearer tok');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();
    expect(TestBed.inject(AuthService).isLoggedIn()).toBe(false);
    expect(router.url.startsWith('/login')).toBe(true);
    http.verify();
  });
});
