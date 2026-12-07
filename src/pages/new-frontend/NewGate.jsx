import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { canSeeNewWeb } from './newAccess';

/** Wraps every /new page: visitors on the live domain go back to the current site. */
const NewGate = ({ children }) => {
  const { role, loading } = useAuth();
  if (loading) return null;
  if (!canSeeNewWeb({ hostname: window.location.hostname, role })) return <Navigate to="/" replace />;
  return children;
};

export default NewGate;
