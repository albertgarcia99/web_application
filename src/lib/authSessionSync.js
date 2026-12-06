// Keeps the app's auth state in step with Supabase Auth.
//
// Never await a Supabase call inside the onAuthStateChange callback.
// With @supabase/gotrue-js 2.43 the client's initialisation refreshes an
// expired token and then awaits every onAuthStateChange subscriber
// (TOKEN_REFRESHED). Any query made from that callback asks for the session,
// and getSession() waits for initialisation to finish, so an awaiting
// callback deadlocks the client: `loading` never ends and every later query
// hangs until the page is reloaded. The callback below only records the
// session synchronously and starts the profile load on a later tick, as the
// Supabase docs recommend.

const SIGNED_OUT_STATE = {
  user: null,
  profile: null,
  role: 'student',
  isActive: false,
  loading: false,
};

const defaultDefer = (fn) => setTimeout(fn, 0);

/**
 * @param {object} options
 * @param {object} options.auth            supabase.auth
 * @param {(user: object) => Promise<object|null>} options.loadProfile
 * @param {(patch: object) => void} options.onState  receives partial state
 * @param {(event: string, session: object|null) => boolean} [options.shouldSkipEvent]
 * @param {(fn: () => void) => void} [options.defer]
 * @returns {() => void} stop function
 */
export function startAuthSessionSync({
  auth,
  loadProfile,
  onState,
  shouldSkipEvent = () => false,
  defer = defaultDefer,
}) {
  let stopped = false;
  let latest = 0;
  // One profile load per user at a time: the initial getSession() and the
  // INITIAL_SESSION / SIGNED_IN / TOKEN_REFRESHED events share it.
  let inflight = null;

  const applySession = (session) => {
    if (stopped) return;
    const seq = ++latest;
    const user = session?.user ?? null;

    if (!user) {
      inflight = null;
      onState({ session: session ?? null, ...SIGNED_OUT_STATE });
      return;
    }

    onState({ session, user });

    if (!inflight || inflight.userId !== user.id) {
      const entry = { userId: user.id };
      entry.promise = new Promise((resolve) => {
        defer(() => resolve(loadProfile(user)));
      })
        .catch(() => null)
        .finally(() => {
          if (inflight === entry) inflight = null;
        });
      inflight = entry;
    }

    inflight.promise.then((profile) => {
      // A newer session (sign-out, another user, a later event) owns the state.
      if (stopped || seq !== latest) return;
      // Loading ends only after the role is resolved — otherwise route guards
      // (ProtectedRoute requireAdmin) evaluate with the initial 'student' role
      // and bounce admins on a fresh page load.
      onState({
        profile,
        role: profile?.role || 'student',
        isActive: profile?.is_active !== false && Boolean(profile),
        loading: false,
      });
    });
  };

  const { data: { subscription } } = auth.onAuthStateChange((event, session) => {
    if (shouldSkipEvent(event, session)) return;
    applySession(session);
  });

  auth.getSession()
    .then(({ data }) => applySession(data?.session ?? null))
    .catch((error) => {
      // INITIAL_SESSION from onAuthStateChange still settles the state.
      console.error('getSession failed:', error);
    });

  return () => {
    stopped = true;
    subscription.unsubscribe();
  };
}
