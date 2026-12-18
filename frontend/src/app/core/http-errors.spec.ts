import { HttpErrorResponse } from '@angular/common/http';
import { describeHttpError, fieldErrors } from './http-errors';

const err = (status: number, error: unknown) => new HttpErrorResponse({ status, statusText: 'X', error });

describe('describeHttpError', () => {
  it('explains a network failure', () => {
    expect(describeHttpError(err(0, null))).toContain('Could not reach the API server');
  });

  it('includes model validation details from a 400', () => {
    const text = describeHttpError(err(400, { error: 'Value out of range', field: 'Hour', detail: 'must be 0-23' }));
    expect(text).toContain('HTTP 400');
    expect(text).toContain('Value out of range');
    expect(text).toContain('field "Hour"');
    expect(text).toContain('must be 0-23');
  });

  it('says the ML service is down on 503', () => {
    expect(describeHttpError(err(503, { error: 'ML service unavailable' }))).toContain('ML prediction service is unavailable');
  });

  it('reads 422 field errors', () => {
    const e = err(422, { error: 'Validation failed', fields: { email: 'must be a valid email address' } });
    expect(fieldErrors(e)).toEqual({ email: 'must be a valid email address' });
    expect(describeHttpError(e)).toContain('email must be a valid email address');
  });
});
