import { beforeEach, describe, expect, it, vi } from 'vitest';

// Tests run in Node: a small in-memory localStorage stands in for the browser's.
const store = new Map();
globalThis.window = {
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    clear: () => store.clear(),
  },
};

const rpc = vi.fn();
const invoke = vi.fn();
vi.mock('@/lib/customSupabaseClient', () => ({
  supabase: {
    rpc: (...args) => rpc(...args),
    functions: { invoke: (...args) => invoke(...args) },
    auth: { getSession: () => Promise.resolve({ data: { session: { access_token: 't' } } }) },
  },
}));

const { requestWelcomeEmail, syncLanguage } = await import('./clientNotifications');

beforeEach(() => {
  rpc.mockReset();
  invoke.mockReset();
  window.localStorage.clear();
});

describe('syncLanguage', () => {
  it('saves the language once per value', async () => {
    rpc.mockResolvedValue({ error: null });
    await syncLanguage('u1', 'ES');
    await syncLanguage('u1', 'ES');
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('set_my_language', { p_language: 'ES' });
    await syncLanguage('u1', 'FR');
    expect(rpc).toHaveBeenCalledTimes(2);
  });
  it('ignores unknown languages and retries after an error', async () => {
    await syncLanguage('u1', 'XX');
    expect(rpc).not.toHaveBeenCalled();
    rpc.mockResolvedValueOnce({ error: { message: 'down' } }).mockResolvedValueOnce({ error: null });
    await syncLanguage('u1', 'DE');
    await syncLanguage('u1', 'DE');
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});

describe('requestWelcomeEmail', () => {
  it('asks once when the answer is final', async () => {
    invoke.mockResolvedValue({ data: { sent: false, reason: 'already' }, error: null });
    await requestWelcomeEmail('u1', 'ES');
    await requestWelcomeEmail('u1', 'ES');
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke.mock.calls[0][1].body).toEqual({ language: 'ES' });
  });
  it('asks again on the next visit after a failure', async () => {
    invoke.mockResolvedValueOnce({ data: null, error: { message: 'not found' } })
      .mockResolvedValueOnce({ data: { sent: false, reason: 'send_failed' }, error: null })
      .mockResolvedValueOnce({ data: { sent: true }, error: null });
    await requestWelcomeEmail('u1', 'DE');
    await requestWelcomeEmail('u1', 'DE');
    await requestWelcomeEmail('u1', 'DE');
    await requestWelcomeEmail('u1', 'DE');
    expect(invoke).toHaveBeenCalledTimes(3);
  });
});
