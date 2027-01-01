import { BrowserRouter as Router, Routes, Route, Outlet, Navigate, useLocation, useParams } from 'react-router-dom';
import { Toaster } from '@/components/ui/toaster';
import NewLayout from '@/pages/new-frontend/NewLayout';
import NewHomePage from '@/pages/new-frontend/NewHomePage';
import NewKidsPage from '@/pages/new-frontend/NewKidsPage';
import NewKidsRegisterPage from '@/pages/new-frontend/NewKidsRegisterPage';
import NewAdultsPage from '@/pages/new-frontend/NewAdultsPage';
import NewTripsPage from '@/pages/new-frontend/NewTripsPage';
import NewTripDetailPage from '@/pages/new-frontend/NewTripDetailPage';
import NewClothingPage from '@/pages/new-frontend/NewClothingPage';
import NewTournamentsPage from '@/pages/new-frontend/NewTournamentsPage';
import NewContactPage from '@/pages/new-frontend/NewContactPage';
import NewTermsPage from '@/pages/new-frontend/NewTermsPage';
import NewLoginPage from '@/pages/new-frontend/NewLoginPage';
import NewCampDetailPage from '@/pages/new-frontend/NewCampDetailPage';
import NewResetPasswordPage from '@/pages/new-frontend/NewResetPasswordPage';
import NewAuthCallbackPage from '@/pages/new-frontend/NewAuthCallbackPage';
import NewProfilePage from '@/pages/new-frontend/NewProfilePage';
import NewChildrenPage from '@/pages/new-frontend/NewChildrenPage';
import NewChildProfilePage from '@/pages/new-frontend/NewChildProfilePage';
import NewPaymentsPage from '@/pages/new-frontend/NewPaymentsPage';
import NewAdminPage from '@/pages/new-frontend/NewAdminPage';
import NewCoachRosterPage from '@/pages/new-frontend/NewCoachRosterPage';
import NewProtectedRoute from '@/pages/new-frontend/NewProtectedRoute';

import { AuthProvider } from '@/contexts/SupabaseAuthContext';
import { TOURNAMENTS_ENABLED } from '@/lib/featureFlags';

// The new website is the main site. Its pages live under /new; every old
// address sends the visitor to its new equivalent, keeping ?query and #hash
// (sign-in and password-reset links from Supabase emails carry them).
// The old page files stay in src/pages for reference, without a route.
const OLD_PATHS = [
  { path: 'lessons', to: '/new/adults' },
  { path: 'trips', to: '/new/trips' },
  { path: 'camps', to: '/new/kids' },
  { path: 'camps/:slug', to: ({ slug }) => `/new/kids/${slug}` },
  { path: 'kids/register', to: '/new/kids/register' },
  { path: 'tournaments', to: '/new/tournaments' },
  { path: 'contact', to: '/new/contact' },
  { path: 'login', to: '/new/login' },
  { path: 'terms', to: '/new/terms' },
  { path: 'auth/callback', to: '/new/auth/callback' },
  { path: 'reset-password', to: '/new/reset-password' },
  { path: 'profile', to: '/new/profile' },
  { path: 'children', to: '/new/children' },
  { path: 'children/:childId', to: ({ childId }) => `/new/children/${childId}` },
  { path: 'payments', to: '/new/payments' },
  { path: 'admin', to: '/new/admin' },
  { path: 'admin/*', to: '/new/admin' },
  { path: 'coach/roster', to: '/new/coach/roster' },
];

const ToNew = ({ to }) => {
  const { search, hash } = useLocation();
  const params = useParams();
  const pathname = typeof to === 'function' ? to(params) : to;
  return <Navigate replace to={{ pathname, search, hash }} />;
};

const AppLayout = () => (
  <div className="min-h-screen bg-background text-white flex flex-col w-full">
    <main className="flex-grow flex flex-col w-full">
      <Outlet />
    </main>
    <Toaster />
  </div>
);

function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          <Route path="/" element={<AppLayout />}>
            <Route index element={<ToNew to="/new" />} />
            <Route path="new" element={<NewLayout />}>
              <Route index element={<NewHomePage />} />
              <Route path="kids" element={<NewKidsPage />} />
              <Route path="kids/register" element={<NewProtectedRoute><NewKidsRegisterPage /></NewProtectedRoute>} />
              <Route path="kids/:slug" element={<NewCampDetailPage />} />
              <Route path="adults" element={<NewAdultsPage />} />
              <Route path="trips" element={<NewTripsPage />} />
              <Route path="trips/:key" element={<NewTripDetailPage />} />
              <Route path="clothing" element={<NewClothingPage />} />
              <Route
                path="tournaments"
                element={TOURNAMENTS_ENABLED ? <NewTournamentsPage /> : <Navigate to="/new" replace />}
              />
              <Route path="contact" element={<NewContactPage />} />
              <Route path="lessons" element={<Navigate to="/new/adults" replace />} />
              <Route path="camps" element={<Navigate to="/new/kids" replace />} />
              <Route path="terms" element={<NewTermsPage />} />
              <Route path="login" element={<NewLoginPage />} />
              <Route path="reset-password" element={<NewResetPasswordPage />} />
              <Route path="auth/callback" element={<NewAuthCallbackPage />} />
              <Route path="profile" element={<NewProtectedRoute><NewProfilePage /></NewProtectedRoute>} />
              <Route path="children" element={<NewProtectedRoute><NewChildrenPage /></NewProtectedRoute>} />
              <Route path="children/:childId" element={<NewProtectedRoute><NewChildProfilePage /></NewProtectedRoute>} />
              <Route path="payments" element={<NewProtectedRoute><NewPaymentsPage /></NewProtectedRoute>} />
              <Route path="admin" element={<NewProtectedRoute requireAdmin><NewAdminPage /></NewProtectedRoute>} />
              <Route path="coach/roster" element={<NewProtectedRoute allowedRoles={['coach']}><NewCoachRosterPage /></NewProtectedRoute>} />
              <Route path="*" element={<Navigate to="/new" replace />} />
            </Route>
            {OLD_PATHS.map(({ path, to }) => (
              <Route key={path} path={path} element={<ToNew to={to} />} />
            ))}
            <Route path="*" element={<Navigate to="/new" replace />} />
          </Route>
        </Routes>
      </Router>
    </AuthProvider>
  );
}

export default App;
