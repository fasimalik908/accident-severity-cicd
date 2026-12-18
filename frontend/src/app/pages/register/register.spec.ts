import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { RegisterPage } from './register';

describe('RegisterPage', () => {
  let http: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RegisterPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  afterEach(() => http.verify());

  it('validates on the client before calling the API', () => {
    const page = TestBed.createComponent(RegisterPage).componentInstance;
    page.form.setValue({ name: 'A', email: 'nope', password: 'short' });
    page.submit();
    http.expectNone('/api/auth/register');
    expect(page.messageFor('name')).toContain('2-100');
    expect(page.messageFor('password')).toContain('8');
  });

  it('registers and goes to /login', () => {
    const page = TestBed.createComponent(RegisterPage).componentInstance;
    page.form.setValue({ name: 'Ali', email: 'ali@example.com', password: 'secret123' });
    page.submit();
    const req = http.expectOne('/api/auth/register');
    expect(req.request.body).toEqual({ name: 'Ali', email: 'ali@example.com', password: 'secret123' });
    req.flush({ id: 1, name: 'Ali', email: 'ali@example.com', created_at: '' }, { status: 201, statusText: 'Created' });
    expect(router.navigate).toHaveBeenCalledWith(['/login'], { queryParams: { registered: 1, email: 'ali@example.com' } });
  });

  it('shows 422 field errors next to the fields', async () => {
    const fixture = TestBed.createComponent(RegisterPage);
    const page = fixture.componentInstance;
    page.form.setValue({ name: 'Ali', email: 'ali@example.com', password: 'secret123' });
    page.submit();
    http
      .expectOne('/api/auth/register')
      .flush({ error: 'Validation failed', fields: { email: 'must be a valid email address' } }, { status: 422, statusText: 'Unprocessable' });
    await fixture.whenStable();
    fixture.detectChanges();
    const msg = (fixture.nativeElement as HTMLElement).querySelector('[data-field="email"]');
    expect(msg?.textContent).toContain('Email must be a valid email address');
  });

  it('explains a duplicate email (409)', () => {
    const page = TestBed.createComponent(RegisterPage).componentInstance;
    page.form.setValue({ name: 'Ali', email: 'ali@example.com', password: 'secret123' });
    page.submit();
    http.expectOne('/api/auth/register').flush({ error: 'Email is already registered' }, { status: 409, statusText: 'Conflict' });
    expect(page.error()).toContain('already registered');
  });
});
