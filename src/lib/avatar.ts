/**
 * Portrait order when the student has not chosen otherwise:
 * 1. An uploaded photo, stored on the Firestore user doc as `avatar` when the
 *    value is an http(s) URL (Firebase Storage download URL).
 * 2. The Google account photo on Firebase Auth `photoURL`, when there is no upload.
 * 3. A Blobatar seeded by the Firebase uid, so a rename does not change the face.
 *
 * `avatarMode` is an explicit choice on the user profile:
 * - `blob` always shows the Blobatar, even when a Google photo or upload exists.
 * - `google` shows the Google photo when one exists, then falls through.
 * - `photo` (or no mode) keeps the automatic order above.
 *
 * Older profiles store a DiceBear seed such as "Leo" in `avatar`. Those strings
 * are not photos and fall through.
 */

export type AvatarMode = 'photo' | 'google' | 'blob';

export interface AvatarSubject {
  uid?: string | null;
  id?: string | null;
  name?: string | null;
  displayName?: string | null;
  /** Uploaded download URL, or a legacy DiceBear seed. */
  avatar?: string | null;
  /** Provider photo, usually Google. */
  photoURL?: string | null;
  avatarMode?: AvatarMode | string | null;
}

export function readAvatarMode(value?: string | null): AvatarMode | null {
  if (value === 'photo' || value === 'google' || value === 'blob') return value;
  return null;
}

const HTTP_URL = /^https?:\/\/\S+$/i;

export function isPhotoUrl(value?: string | null): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!HTTP_URL.test(trimmed)) return false;
  if (/dicebear\.com/i.test(trimmed)) return false;
  return true;
}

export type PortraitSource = 'upload' | 'google' | 'blobatar';

export function portraitSource(user?: AvatarSubject | null): PortraitSource {
  const mode = readAvatarMode(user?.avatarMode);
  const upload = isPhotoUrl(user?.avatar);
  const google = isPhotoUrl(user?.photoURL);

  if (mode === 'blob') return 'blobatar';

  if (mode === 'google') {
    if (google) return 'google';
    if (upload) return 'upload';
    return 'blobatar';
  }

  if (upload) return 'upload';
  if (google) return 'google';
  return 'blobatar';
}

export function resolveAvatarPhoto(user?: AvatarSubject | null): string | null {
  const source = portraitSource(user);
  if (source === 'upload') return user?.avatar?.trim() || null;
  if (source === 'google') return user?.photoURL?.trim() || null;
  return null;
}

/** Uid first. A display name is only used when a record has no id. */
export function avatarSeed(user?: AvatarSubject | null): string {
  const id = (user?.uid || user?.id || '').trim();
  if (id) return id;
  const name = (user?.name || user?.displayName || '').trim();
  return name || 'paperstack-student';
}

export function avatarLabel(user?: AvatarSubject | null, alt?: string): string {
  const explicit = alt?.trim();
  if (explicit) return explicit;
  const name = (user?.name || user?.displayName || '').trim();
  return name ? `${name}'s portrait` : 'Student portrait';
}

/** Storage object path from a Firebase download URL, or null. */
export function storagePathFromDownloadUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname === 'firebasestorage.googleapis.com') {
      const match = parsed.pathname.match(/\/o\/(.+)$/);
      return match ? decodeURIComponent(match[1]) : null;
    }
    if (parsed.hostname === 'storage.googleapis.com') {
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts.length < 2) return null;
      return parts.slice(1).map(part => decodeURIComponent(part)).join('/');
    }
    return null;
  } catch {
    return null;
  }
}

export function isOwnAvatarPath(path: string | null, uid: string): path is string {
  return !!path && path.startsWith(`avatars/${uid}/`);
}
