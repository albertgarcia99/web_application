import { describe, expect, it } from 'vitest';
import { canSeeNewWeb, isLiveHost } from './newAccess';

describe('new web access', () => {
  it('closes /new on the live domain except for an Admin', () => {
    expect(isLiveHost('agcpadelacademy.com')).toBe(true);
    expect(isLiveHost('WWW.agcpadelacademy.com')).toBe(true);
    expect(canSeeNewWeb({ hostname: 'agcpadelacademy.com', role: 'client' })).toBe(false);
    expect(canSeeNewWeb({ hostname: 'agcpadelacademy.com', role: null })).toBe(false);
    expect(canSeeNewWeb({ hostname: 'agcpadelacademy.com', role: 'admin' })).toBe(true);
  });

  it('keeps previews and local builds open', () => {
    expect(canSeeNewWeb({ hostname: 'web-application-abc-agc-padel-academy.vercel.app', role: null })).toBe(true);
    expect(canSeeNewWeb({ hostname: 'localhost', role: null })).toBe(true);
  });
});
