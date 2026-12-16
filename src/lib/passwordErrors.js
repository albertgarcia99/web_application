// Turns Supabase Auth errors from the password reset flow into short English
// texts that the website translates with tx() (keys in uiStrings.js).

export const PASSWORD_MESSAGES = {
  samePassword: 'Your new password must be different from your current one. If you remember your current password, you can simply sign in with it.',
  weakPassword: 'This password is not accepted. Please choose a longer password that is harder to guess (at least 6 characters).',
  linkExpired: 'This reset link is invalid or has expired. Please request a new one.',
  rateLimited: 'Please wait about 60 seconds before requesting another reset link.',
};

/** English message key for a Supabase Auth error; `fallback` when it is not one we know. */
export function passwordErrorMessage(error, fallback) {
  const text = `${error?.code ?? ''} ${error?.message ?? ''}`;
  if (/same_password|different from the old password/i.test(text)) return PASSWORD_MESSAGES.samePassword;
  if (/weak_password|weak|at least|should contain|characters/i.test(text)) return PASSWORD_MESSAGES.weakPassword;
  if (/session missing|session_not_found|expired|invalid.*(token|jwt)|otp/i.test(text)) return PASSWORD_MESSAGES.linkExpired;
  if (/once every|rate limit|too many|over_email_send_rate_limit/i.test(text)) return PASSWORD_MESSAGES.rateLimited;
  return fallback;
}
