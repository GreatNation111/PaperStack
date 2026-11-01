const CODE_MESSAGES: Record<string, string> = {
  'permission-denied': 'You do not have access to do that. Sign in again and try once more.',
  'unauthenticated': 'Please sign in again and try that.',
  'auth/user-not-found': 'No account was found with those details.',
  'auth/wrong-password': 'That email or password is incorrect.',
  'auth/invalid-credential': 'That email or password is incorrect.',
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/too-many-requests': 'Too many attempts. Wait a moment and try again.',
  'auth/network-request-failed': 'Check your internet connection and try again.',
  'unavailable': 'PaperStack could not connect. Check your internet and try again.',
  'not-found': 'That item is no longer available.',
  'failed-precondition': 'This is not ready yet. Please try again in a moment.',
  'deadline-exceeded': 'That took too long. Please try again.',
  'resource-exhausted': 'Too many requests. Wait a moment and try again.',
  'cancelled': 'That was cancelled.',
  'already-exists': 'That already exists.',
  'invalid-argument': 'Some of those details could not be saved. Check them and try again.',
  'storage/unauthorized': 'You do not have access to save that file.',
};

const TECHNICAL_PATTERN = /missing or insufficient permissions|permission-denied|unauthenticated|failed-precondition|firebase\s*error|\[code=|firestore|grpc|stack trace|internal assertion|cannot use ["']undefined["']|quota exceeded|deadline_exceeded|unavailable|https?:\/\/|at Object\.|TypeError|ReferenceError|function skipped|status code 5\d\d/i;

function readCode(error: unknown) {
  if (!error || typeof error !== 'object') return '';
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : '';
}

function readMessage(error: unknown) {
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error && typeof (error as { message: unknown }).message === 'string') {
    return (error as { message: string }).message;
  }
  return '';
}

function isTechnicalMessage(message: string) {
  const text = message.trim();
  if (!text) return true;
  if (text.length > 180) return true;
  return TECHNICAL_PATTERN.test(text);
}

export function userFacingError(error: unknown, fallback: string) {
  const code = readCode(error);
  if (code && CODE_MESSAGES[code]) return CODE_MESSAGES[code];

  const shortCode = code.includes('/') ? code.slice(code.indexOf('/') + 1) : code;
  if (shortCode && CODE_MESSAGES[shortCode]) return CODE_MESSAGES[shortCode];

  const message = readMessage(error);
  if (message && !isTechnicalMessage(message)) return message;

  return fallback;
}
