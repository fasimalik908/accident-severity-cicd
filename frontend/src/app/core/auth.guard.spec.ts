import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { authGuard, guestGuard } from './auth.guard';
import { TOKEN_KEY } from './auth.service';

function run(guard: typeof authGuard, url = '/records') {
  return TestBed.runInInjectionContext(() =>
    guard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
  );
}

describe('auth guards', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  function configure() {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient()] });
  }

  it('authGuard redirects signed-out users to /login with returnUrl', () => {
    configure();
    const result = run(authGuard, '/records/3');
    expect(result).toBeInstanceOf(UrlTree);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/login?returnUrl=%2Frecords%2F3');
  });

  it('authGuard lets signed-in users through', () => {
    localStorage.setItem(TOKEN_KEY, 'abc');
    configure();
    expect(run(authGuard)).toBe(true);
  });

  it('guestGuard sends signed-in users to /predict', () => {
    localStorage.setItem(TOKEN_KEY, 'abc');
    configure();
    const result = run(guestGuard) as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(result)).toBe('/predict');
  });

  it('guestGuard allows signed-out users', () => {
    configure();
    expect(run(guestGuard)).toBe(true);
  });
});
