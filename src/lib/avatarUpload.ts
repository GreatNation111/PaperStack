import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from '@/lib/firebase';
import { updateUserProfile } from '@/hooks/useData';
import { isOwnAvatarPath, isPhotoUrl, storagePathFromDownloadUrl, type AvatarMode } from '@/lib/avatar';

async function deleteOwnedAvatar(uid: string, url?: string | null) {
  if (!isPhotoUrl(url)) return;
  const path = storagePathFromDownloadUrl(url);
  if (!isOwnAvatarPath(path, uid)) return;
  try {
    await deleteObject(ref(storage, path));
  } catch (error) {
    console.warn('Could not delete the previous avatar file:', error);
  }
}

/** Uploads a compressed portrait to `avatars/{uid}/...` and stores the download URL on `users/{uid}.avatar`. */
export async function uploadUserAvatar(uid: string, blob: Blob, previousUrl?: string | null): Promise<string> {
  const isWebp = blob.type === 'image/webp';
  const contentType = isWebp ? 'image/webp' : 'image/jpeg';
  const extension = isWebp ? 'webp' : 'jpg';
  const path = `avatars/${uid}/${Date.now()}.${extension}`;
  const fileRef = ref(storage, path);
  await uploadBytes(fileRef, blob, {
    contentType,
    cacheControl: 'public,max-age=31536000',
  });
  const url = await getDownloadURL(fileRef);
  await updateUserProfile(uid, { avatar: url, avatarMode: 'photo' satisfies AvatarMode });
  if (previousUrl && previousUrl !== url) {
    await deleteOwnedAvatar(uid, previousUrl);
  }
  return url;
}

/** Clears the uploaded portrait and records which face should show next. */
export async function removeUserAvatar(uid: string, currentUrl: string | null | undefined, avatarMode: AvatarMode): Promise<void> {
  await updateUserProfile(uid, { avatar: '', avatarMode });
  await deleteOwnedAvatar(uid, currentUrl);
}
