import { describe, expect, it } from 'vitest';
import { PASSWORD_MESSAGES, passwordErrorMessage } from './passwordErrors';

describe('passwordErrorMessage', () => {
  it('explains that the new password must differ from the current one', () => {
    expect(passwordErrorMessage({ message: 'New password should be different from the old password.' }, 'x'))
      .toBe(PASSWORD_MESSAGES.samePassword);
    expect(passwordErrorMessage({ code: 'same_password', message: '' }, 'x')).toBe(PASSWORD_MESSAGES.samePassword);
  });

  it('explains weak passwords', () => {
    expect(passwordErrorMessage({ message: 'Password should be at least 8 characters.' }, 'x')).toBe(PASSWORD_MESSAGES.weakPassword);
    expect(passwordErrorMessage({ code: 'weak_password', message: 'Password is known to be weak' }, 'x')).toBe(PASSWORD_MESSAGES.weakPassword);
  });

  it('explains an expired link and the email rate limit', () => {
    expect(passwordErrorMessage({ message: 'Auth session missing!' }, 'x')).toBe(PASSWORD_MESSAGES.linkExpired);
    expect(passwordErrorMessage({ message: 'For security purposes, you can only request this once every 60 seconds' }, 'x'))
      .toBe(PASSWORD_MESSAGES.rateLimited);
  });

  it('falls back for anything else', () => {
    expect(passwordErrorMessage({ message: 'Network down' }, 'Could not update password.')).toBe('Could not update password.');
    expect(passwordErrorMessage(null, 'fallback')).toBe('fallback');
  });
});
