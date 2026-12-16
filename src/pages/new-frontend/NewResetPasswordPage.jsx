import { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useNavigate } from 'react-router-dom';
import PasswordField from '@/components/auth/PasswordField';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { PASSWORD_MESSAGES, passwordErrorMessage } from '@/lib/passwordErrors';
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

  // The link signs the client in; without a session once loading ends, the link
  // was already used or has expired. Computed, so it never lingers once the session arrives.
  const linkInvalid = !loading && !user && !done;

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
    const { error: updateError } = await updatePassword(password, { notify: false });
    setSubmitting(false);
    if (updateError) {
      setError(tx(passwordErrorMessage(updateError, 'Could not update password.')));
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
          {done ? <p role="status">{tx('Password updated successfully. Redirecting you to login…')}</p> : null}
          {linkInvalid ? (
            <>
              <p className="nf-error">{tx(PASSWORD_MESSAGES.linkExpired)}</p>
              <button type="button" className="nf-pill border-0" onClick={() => navigate('/new/login', { replace: true })}>{tx('Back to login')}</button>
            </>
          ) : null}
          {!done && loading && !user && <p>{tx('Checking your link…')}</p>}
          {!done && user && (
            <form onSubmit={handleSubmit}>
              <p style={{ fontSize: 14, opacity: 0.8 }}>{tx('Choose a password that is different from your current one, with at least 6 characters.')}</p>
              <PasswordField id="nf-new-password" label={tx('New password')} value={password} onChange={(event) => setPassword(event.target.value)} required minLength="6" />
              <PasswordField id="nf-confirm-password" label={tx('Confirm new password')} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required minLength="6" />
              {error && <p className="nf-error" role="alert">{error}</p>}
              <button type="submit" className="nf-pill border-0" disabled={submitting || loading}>{tx('Update password')}</button>
            </form>
          )}
        </div>
      </section>
    </>
  );
};

export default NewResetPasswordPage;
