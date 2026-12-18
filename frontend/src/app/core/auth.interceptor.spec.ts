import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { authInterceptor } from './auth.interceptor';
import { AuthService, TOKEN_KEY } from './auth.service';

describe('authInterceptor', () => {
  let http: HttpTestingController;
  let client: HttpClient;
  let router: Router;

  function setup(token: string | null) {
    localStorage.clear();
    if (token) localStorage.setItem(TOKEN_KEY, token);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  }

  afterEach(() => http.verify());

  it('adds the bearer token to API requests', () => {
    setup('secret-token');
    client.get('/api/records').subscribe();
    const req = http.expectOne('/api/records');
    expect(req.request.headers.get('Authorization')).toBe('Bearer secret-token');
    req.flush({});
  });

  it('sends no Authorization header without a token or to non-API URLs', () => {
    setup(null);
    client.get('/api/catalog').subscribe();
    expect(http.expectOne('/api/catalog').request.headers.has('Authorization')).toBe(false);
    localStorage.setItem(TOKEN_KEY, 'x');
    client.get('/assets/data.json').subscribe();
    expect(http.expectOne('/assets/data.json').request.headers.has('Authorization')).toBe(false);
  });

  it('clears the session and goes to /login on 401', () => {
    setup('stale');
    let status = 0;
    client.get('/api/records').subscribe({ error: (e) => (status = e.status) });
    http.expectOne('/api/records').flush({ error: 'Authentication required' }, { status: 401, statusText: 'Unauthorized' });
    expect(status).toBe(401);
    expect(TestBed.inject(AuthService).isLoggedIn()).toBe(false);
    expect(router.navigate).toHaveBeenCalledWith(['/login'], { queryParams: { expired: 1 } });
  });

  it('does not redirect on a failed login (401 is shown on the form)', () => {
    setup(null);
    client.post('/api/auth/login', {}).subscribe({ error: () => undefined });
    http.expectOne('/api/auth/login').flush({ error: 'Invalid email or password' }, { status: 401, statusText: 'Unauthorized' });
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
