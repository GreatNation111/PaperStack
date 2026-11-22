/**
 * Portrait order for every PaperStack avatar:
 * 1. An uploaded photo, stored on the Firestore user doc as `avatar` when the
 *    value is an http(s) URL (Firebase Storage download URL).
 * 2. The Google account photo on Firebase Auth `photoURL`, when there is no upload.
 * 3. A Blobatar seeded by the Firebase uid, so a rename does not change the face.
 *
 * Older profiles store a DiceBear seed such as "Leo" in `avatar`. Those strings
 * are not photos and fall through to the Google photo or the Blobatar.
 * "Remove photo" clears `avatar`. The next portrait is the Google photo if the
 * account has one, otherwise the Blobatar.
 */

export interface AvatarSubject {
  uid?: string | null;
  id?: string | null;
  name?: string | null;
  displayName?: string | null;
  /** Uploaded download URL, or a legacy DiceBear seed. */
  avatar?: string | null;
  /** Provider photo, usually Google. */
  photoURL?: string | null;
}

const HTTP_URL = /^https?:\/\/\S+$/i;

export function isPhotoUrl(value?: string | null): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!HTTP_URL.test(trimmed)) return false;
  if (/dicebear\.com/i.test(trimmed)) return false;
  return true;
}

export function resolveAvatarPhoto(user?: AvatarSubject | null): string | null {
  const uploaded = user?.avatar?.trim();
  if (isPhotoUrl(uploaded)) return uploaded;
  const provider = user?.photoURL?.trim();
  if (isPhotoUrl(provider)) return provider;
  return null;
}

export type PortraitSource = 'upload' | 'google' | 'blobatar';

export function portraitSource(user?: AvatarSubject | null): PortraitSource {
  if (isPhotoUrl(user?.avatar)) return 'upload';
  if (isPhotoUrl(user?.photoURL)) return 'google';
  return 'blobatar';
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
