import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

/** Throw from any route; app.onError turns it into { error: code } with the status. */
export class ApiError extends Error {
  status: ContentfulStatusCode;
  code: string;
  constructor(status: ContentfulStatusCode, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

export const nowS = () => Math.floor(Date.now() / 1000);

export async function readBody(c: Context): Promise<Record<string, unknown>> {
  let b: unknown;
  try {
    b = await c.req.json();
  } catch {
    throw new ApiError(400, 'invalid_json');
  }
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw new ApiError(400, 'invalid_json');
  return b as Record<string, unknown>;
}

export function idParam(c: Context): number {
  const id = Number(c.req.param('id'));
  if (!Number.isSafeInteger(id) || id <= 0) throw new ApiError(400, 'invalid_id');
  return id;
}

export function text(v: unknown, field: string, max: number): string {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s || s.length > max) throw new ApiError(400, `invalid_${field}`);
  return s;
}

export function optText(v: unknown, field: string, max: number): string | null {
  if (v == null || (typeof v === 'string' && !v.trim())) return null;
  return text(v, field, max);
}

export function num(v: unknown, field: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) throw new ApiError(400, `invalid_${field}`);
  return v;
}

export function optNum(v: unknown, field: string, min: number, max: number): number | null {
  return v == null ? null : num(v, field, min, max);
}

export function int(v: unknown, field: string, min: number, max: number): number {
  const n = num(v, field, min, max);
  if (!Number.isInteger(n)) throw new ApiError(400, `invalid_${field}`);
  return n;
}
