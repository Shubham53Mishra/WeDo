export const MIN_PASSWORD = 6;
/** Matches the limit in the Firestore profile rules. */
export const MAX_NAME = 80;

/** Each validator returns a message to show under the field, or null when the value is fine. */
export function nameError(name: string) {
  return name.trim() ? null : 'Enter your name.';
}

export function emailError(email: string) {
  const v = email.trim();
  if (!v) return 'Enter your email.';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? null : 'Enter a valid email address.';
}

export function newPasswordError(password: string) {
  if (!password) return 'Enter a password.';
  return password.length < MIN_PASSWORD ? `Use at least ${MIN_PASSWORD} characters.` : null;
}

export function confirmError(password: string, confirm: string) {
  if (!confirm) return 'Enter the password again.';
  return password === confirm ? null : 'Passwords do not match.';
}
