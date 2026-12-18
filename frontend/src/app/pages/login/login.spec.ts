import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { LoginPage } from './login';

describe('LoginPage', () => {
  let http: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  afterEach(() => http.verify());

  it('logs in and goes to the return URL', () => {
    const fixture = TestBed.createComponent(LoginPage);
    fixture.componentRef.setInput('returnUrl', '/records');
    const page = fixture.componentInstance;
    page.form.setValue({ email: 'a@b.com', password: 'secret123' });
    page.submit();
    http.expectOne('/api/auth/login').flush({
      token: 't',
      token_type: 'Bearer',
      expires_at: '2999-01-01T00:00:00+00:00',
      user: { id: 1, name: 'A', email: 'a@b.com', created_at: '' },
    });
    expect(TestBed.inject(AuthService).isLoggedIn()).toBe(true);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/records');
  });

  it('shows a clear message on 401', async () => {
    const fixture = TestBed.createComponent(LoginPage);
    const page = fixture.componentInstance;
    page.form.setValue({ email: 'a@b.com', password: 'wrongpass' });
    page.submit();
    http.expectOne('/api/auth/login').flush({ error: 'Invalid email or password' }, { status: 401, statusText: 'Unauthorized' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.api-error')?.textContent).toContain('Invalid email or password');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('pre-fills the email after registration', () => {
    const fixture = TestBed.createComponent(LoginPage);
    fixture.componentRef.setInput('email', 'new@b.com');
    fixture.componentRef.setInput('registered', '1');
    fixture.detectChanges();
    expect(fixture.componentInstance.form.controls.email.value).toBe('new@b.com');
    expect((fixture.nativeElement as HTMLElement).querySelector('.notice')?.textContent).toContain('Account created');
  });
});
