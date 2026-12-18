import { HttpErrorResponse } from '@angular/common/http';

/** Field-level messages from a 422 response: `{error, fields: {name: "..."}}`. */
export function fieldErrors(err: HttpErrorResponse): Record<string, string> {
  const fields: unknown = err.error?.fields;
  if (!fields || typeof fields !== 'object') return {};
  return Object.fromEntries(
    Object.entries(fields as Record<string, unknown>).map(([k, v]) => [k, String(v)]),
  );
}

/** Turns an API error (PHP JSON error, ML validation passthrough, network failure) into readable text. */
export function describeHttpError(err: HttpErrorResponse): string {
  if (err.status === 0) {
    return 'Could not reach the API server. Check that the PHP backend is running and try again.';
  }
  const head = `HTTP ${err.status}${err.statusText && err.statusText !== 'OK' ? ' ' + err.statusText : ''}`;
  const body = err.error;
  const parts: string[] = [];
  if (body && typeof body === 'object') {
    if (body.error) parts.push(String(body.error));
    if (body.field) parts.push(`field "${body.field}"`);
    if (body.detail) parts.push(String(body.detail));
    if (Array.isArray(body.missing) && body.missing.length) parts.push(`missing: ${body.missing.join(', ')}`);
    if (Array.isArray(body.extra) && body.extra.length) parts.push(`unexpected: ${body.extra.join(', ')}`);
    const fields = fieldErrors(err);
    for (const [name, message] of Object.entries(fields)) parts.push(`${name} ${message}`);
  } else if (typeof body === 'string' && body.trim() && !body.trimStart().startsWith('<')) {
    parts.push(body.trim().slice(0, 300));
  }
  if (err.status === 503) {
    return `${head}: the ML prediction service is unavailable right now. Please try again in a moment.`;
  }
  if (parts.length) return `${head}: ${parts.join(' - ')}`;
  if (err.status >= 500) return `${head}: the server could not handle the request.`;
  return head;
}
