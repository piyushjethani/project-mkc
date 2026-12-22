import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { csrfProtection } from '../src/middleware/csrf.js';

function makeReq({ method = 'POST', path = '/api/orders', headers = {}, cookies = {} } = {}) {
  return { method, path, originalUrl: path, headers, cookies };
}

function makeRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  return res;
}

describe('CSRF protection', () => {
  const oldEnv = { ...process.env };

  beforeEach(() => {
    process.env.FRONTEND_URL = 'https://shop.example.com';
    process.env.NODE_ENV = 'production';
    delete process.env.VITEST;
  });

  afterEach(() => {
    process.env = { ...oldEnv };
    vi.restoreAllMocks();
  });

  it('allows safe methods without origin checks', () => {
    const req = makeReq({ method: 'GET', cookies: { customer_token: 'x' } });
    const res = makeRes();
    const next = vi.fn();
    csrfProtection(req, res, next);
    expect(next).toHaveBeenCalledOnce();
  });

  it('rejects a state-changing cookie request from an unknown origin', () => {
    const req = makeReq({
      headers: { origin: 'https://evil.example.com' },
      cookies: { customer_token: 'x' },
    });
    const res = makeRes();
    const next = vi.fn();
    csrfProtection(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(403);
  });

  it('allows a state-changing cookie request from the configured frontend origin', () => {
    const req = makeReq({
      headers: { origin: 'https://shop.example.com' },
      cookies: { customer_token: 'x' },
    });
    const res = makeRes();
    const next = vi.fn();
    csrfProtection(req, res, next);
    expect(next).toHaveBeenCalledOnce();
  });

  it('does not block webhook requests without browser cookies', () => {
    const req = makeReq({
      path: '/api/webhooks/razorpay',
      originalUrl: '/api/webhooks/razorpay',
      cookies: { customer_token: 'x' },
    });
    const res = makeRes();
    const next = vi.fn();
    csrfProtection(req, res, next);
    expect(next).toHaveBeenCalledOnce();
  });
});
