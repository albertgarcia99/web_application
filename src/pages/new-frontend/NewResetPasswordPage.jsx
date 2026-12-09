import { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useNavigate } from 'react-router-dom';
import PasswordField from '@/components/auth/PasswordField';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import NewMasthead from './NewMasthead';
import { useTx } from './newLanguage';

const NewResetPasswordPage = () => {
  const tx = useTx();
  const { user, loading, updatePassword } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!loading && !user && !done) {
      setError(tx('This reset link is invalid or has expired. Please request a new one.'));
    }
  }, [loading, user, done]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    if (password.length < 6) {
      setError(tx('Password must be at least 6 characters long.'));
      return;
    }
    if (password !== confirmPassword) {
      setError(tx('Passwords do not match.'));
      return;
    }
    setSubmitting(true);
    const { error: updateError } = await updatePassword(password);
    setSubmitting(false);
    if (updateError) {
      setError(updateError.message || tx('Could not update password.'));
      return;
    }
    setDone(true);
    setTimeout(() => navigate('/new/login', { replace: true }), 2500);
  };

  return (
    <>
      <Helmet>
        <title>{tx('AGC Padel Academy — Reset password')}</title>
      </Helmet>
      <NewMasthead title={tx('Reset password')} lead={done ? tx('Your password has been updated.') : tx('Choose a new password for your account.')} />
      <section className="nf-page">
        <div className="nf-card nf-form" style={{ maxWidth: 480, margin: '0 auto' }}>
          {done ? <p>{tx('Password updated successfully. Redirecting you to login…')}</p> : null}
          {!done && error && !user ? (
            <>
              <p className="nf-error">{error}</p>
              <button type="button" className="nf-pill border-0" onClick={() => navigate('/new/login', { replace: true })}>{tx('Back to login')}</button>
            </>
          ) : null}
          {!done && (user || loading) && (
            <form onSubmit={handleSubmit}>
              <PasswordField id="nf-new-password" label={tx('New password')} value={password} onChange={(event) => setPassword(event.target.value)} required minLength="6" />
              <PasswordField id="nf-confirm-password" label={tx('Confirm new password')} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required minLength="6" />
              {error && <p className="nf-error">{error}</p>}
              <button type="submit" className="nf-pill border-0" disabled={submitting || loading}>{tx('Update password')}</button>
            </form>
          )}
        </div>
      </section>
    </>
  );
};

export default NewResetPasswordPage;
