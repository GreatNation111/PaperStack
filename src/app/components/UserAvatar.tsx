import { useEffect, useState } from 'react';
import { Blobatar } from '@blobatar/react';
import 'blobatar/motion.css';
import { avatarLabel, avatarSeed, resolveAvatarPhoto, type AvatarSubject } from '@/lib/avatar';
import { cn } from '@/app/components/ui/utils';

interface UserAvatarProps {
  user?: AvatarSubject | null;
  size?: number;
  /**
   * Idle motion for a single portrait (profile, header).
   * Leave unset in lists so each face stays a single image.
   */
  animate?: 'hover' | 'always';
  className?: string;
  alt?: string;
  /** Gold ring for a student with Pro on. */
  pro?: boolean;
}

export function UserAvatar({ user, size = 40, animate, className, alt, pro = false }: UserAvatarProps) {
  const photo = resolveAvatarPhoto(user);
  const [broken, setBroken] = useState(false);
  const seed = avatarSeed(user);
  const label = avatarLabel(user, alt);

  useEffect(() => {
    setBroken(false);
  }, [photo]);

  const showPhoto = !!photo && !broken;
  const face = pro ? Math.max(16, size - 5) : size;

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full',
        pro && 'pro-avatar-ring',
        className,
      )}
      style={{ width: size, height: size }}
    >
      <span className="inline-flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-muted">
      {showPhoto ? (
        <img
          src={photo}
          alt={label}
          width={face}
          height={face}
          draggable={false}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
          onError={() => setBroken(true)}
        />
      ) : animate ? (
        <Blobatar name={seed} size={face} animate={animate} role="img" aria-label={label} />
      ) : (
        <Blobatar name={seed} size={face} alt={label} />
      )}
      </span>
    </span>
  );
}
