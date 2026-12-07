import { describe, expect, it, vi } from 'vitest';
import { startAuthSessionSync } from '@/lib/authSessionSync';

// Simulates the parts of @supabase/gotrue-js 2.43.1 that matter here:
// - _initialize() -> _recoverAndRefresh() refreshes an expired token and then
//   awaits every subscriber (_notifyAllSubscribers('TOKEN_REFRESHED')).
// - getSession() -> __loadSession() awaits initializePromise.
// - onAuthStateChange() emits INITIAL_SESSION once initialisation is done.
// - Every PostgREST query calls getSession() first (fetchWithAuth).
function createFakeAuth({ refreshedSession }) {
  const subscribers = new Map();
  let releaseRefresh;
  const refreshGate = new Promise((resolve) => { releaseRefresh = resolve; });
  let current = null;

  const notifyAll = async (event, session) => {
    await Promise.all([...subscribers.values()].map(async (cb) => cb(event, session)));
  };

  const initializePromise = (async () => {
    await refreshGate; // the refresh-token request is in flight
    current = refreshedSession;
    await notifyAll('TOKEN_REFRESHED', current);
  })();

  let initialized = false;
  initializePromise.then(() => { initialized = true; });

  const auth = {
    getSession: vi.fn(async () => {
      await initializePromise;
      return { data: { session: current }, error: null };
    }),
    onAuthStateChange: vi.fn((callback) => {
      const id = Symbol('subscriber');
      subscribers.set(id, callback);
      (async () => {
        await initializePromise;
        await subscribers.get(id)?.('INITIAL_SESSION', current);
      })();
      return { data: { subscription: { unsubscribe: () => subscribers.delete(id) } } };
    }),
  };

  return {
    auth,
    releaseRefresh,
    notifyAll,
    isInitialized: () => initialized,
    signOut: async () => {
      current = null;
      await notifyAll('SIGNED_OUT', null);
    },
  };
}

const ADMIN_SESSION = { access_token: 'new-token', user: { id: 'admin-1', email: 'admin@example.test' } };
const ADMIN_PROFILE = { id: 'admin-1', role: 'admin', is_active: true };

// A profile query, as getOrCreateProfile does it: the client asks for the
// session before sending the request.
const makeProfileLoader = (auth, profile = ADMIN_PROFILE) => vi.fn(async () => {
  await auth.getSession();
  return profile;
});

const tick = (ms = 0) => new Promise((resolve) => { setTimeout(resolve, ms); });

async function waitUntil(predicate, ms = 1000) {
  const end = Date.now() + ms;
  while (!predicate()) {
    if (Date.now() > end) throw new Error('timed out');
    await tick(5);
  }
}

function collectState() {
  const patches = [];
  const state = { loading: true, role: 'student' };
  const onState = (patch) => {
    patches.push(patch);
    Object.assign(state, patch);
  };
  return { patches, state, onState };
}

describe('startAuthSessionSync', () => {
  it('the fake client deadlocks when an onAuthStateChange callback awaits a query (the bug)', async () => {
    const fake = createFakeAuth({ refreshedSession: ADMIN_SESSION });
    const loadProfile = makeProfileLoader(fake.auth);

    // The pattern the app used before: await a Supabase call in the callback.
    fake.auth.onAuthStateChange(async (_event, session) => {
      if (session?.user) await loadProfile(session.user);
    });
    fake.releaseRefresh();

    await tick(100);
    expect(fake.isInitialized()).toBe(false);
  });

  it('finishes loading with the admin role after an expired token is refreshed', async () => {
    const fake = createFakeAuth({ refreshedSession: ADMIN_SESSION });
    const loadProfile = makeProfileLoader(fake.auth);
    const { state, onState } = collectState();

    const stop = startAuthSessionSync({ auth: fake.auth, loadProfile, onState });
    fake.releaseRefresh();

    await waitUntil(() => state.loading === false);
    expect(fake.isInitialized()).toBe(true);
    expect(state.user).toEqual(ADMIN_SESSION.user);
    expect(state.session).toBe(ADMIN_SESSION);
    expect(state.role).toBe('admin');
    expect(state.isActive).toBe(true);
    expect(state.profile).toEqual(ADMIN_PROFILE);
    stop();
  });

  it('loads the profile once for the initial getSession and the startup events', async () => {
    const fake = createFakeAuth({ refreshedSession: ADMIN_SESSION });
    const loadProfile = makeProfileLoader(fake.auth);
    const { state, onState } = collectState();

    const stop = startAuthSessionSync({ auth: fake.auth, loadProfile, onState });
    fake.releaseRefresh();

    await waitUntil(() => state.loading === false);
    await tick(20);
    expect(loadProfile).toHaveBeenCalledTimes(1);
    stop();
  });

  it('never ends loading before the role is resolved', async () => {
    const fake = createFakeAuth({ refreshedSession: ADMIN_SESSION });
    const loadProfile = makeProfileLoader(fake.auth);
    const { patches, state, onState } = collectState();

    const stop = startAuthSessionSync({ auth: fake.auth, loadProfile, onState });
    fake.releaseRefresh();
    await waitUntil(() => state.loading === false);

    const firstDone = patches.find((patch) => patch.loading === false);
    expect(firstDone.role).toBe('admin');
    stop();
  });

  it('ignores a profile that arrives after the user signed out', async () => {
    const fake = createFakeAuth({ refreshedSession: ADMIN_SESSION });
    let releaseProfile;
    const loadProfile = vi.fn(async () => {
      await fake.auth.getSession();
      await new Promise((resolve) => { releaseProfile = resolve; });
      return ADMIN_PROFILE;
    });
    const { state, onState } = collectState();

    const stop = startAuthSessionSync({ auth: fake.auth, loadProfile, onState });
    fake.releaseRefresh();
    await waitUntil(() => typeof releaseProfile === 'function');

    await fake.signOut();
    releaseProfile();
    await tick(20);

    expect(state.user).toBeNull();
    expect(state.role).toBe('student');
    expect(state.profile).toBeNull();
    expect(state.loading).toBe(false);
    stop();
  });

  it('finishes loading for a visitor without a session', async () => {
    const fake = createFakeAuth({ refreshedSession: null });
    const loadProfile = vi.fn();
    const { state, onState } = collectState();

    const stop = startAuthSessionSync({ auth: fake.auth, loadProfile, onState });
    fake.releaseRefresh();

    await waitUntil(() => state.loading === false);
    expect(state.user).toBeNull();
    expect(loadProfile).not.toHaveBeenCalled();
    stop();
  });

  it('leaves events the caller skips (password recovery redirect) untouched', async () => {
    const fake = createFakeAuth({ refreshedSession: null });
    const { state, onState } = collectState();
    const stop = startAuthSessionSync({
      auth: fake.auth,
      loadProfile: vi.fn(),
      onState,
      shouldSkipEvent: (event) => event === 'PASSWORD_RECOVERY',
    });
    fake.releaseRefresh();
    await waitUntil(() => state.loading === false);

    const before = { ...state };
    await fake.notifyAll('PASSWORD_RECOVERY', ADMIN_SESSION);
    expect(state).toEqual(before);
    stop();
  });
});
