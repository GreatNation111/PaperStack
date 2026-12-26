import { forwardRef, useEffect, useState, type ReactNode } from 'react';
import { Camera, ImagePlus, Trash2 } from 'lucide-react';
import { UserAvatar } from './UserAvatar';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import type { AvatarSubject } from '@/lib/avatar';
import { cn } from '@/app/components/ui/utils';

interface ProfilePhotoMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  portrait: AvatarSubject;
  displayName: string;
  pro?: boolean;
  busy?: boolean;
  showUseAvatar: boolean;
  showUseGoogle: boolean;
  showRemove: boolean;
  googlePhotoUrl?: string | null;
  onTakePhoto: () => void;
  onChooseGallery: () => void;
  onUseAvatar: () => void;
  onUseGoogle: () => void;
  onRemove: () => void;
}

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(min-width: 640px)').matches,
  );

  useEffect(() => {
    const media = window.matchMedia('(min-width: 640px)');
    const onChange = () => setIsDesktop(media.matches);
    onChange();
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

function OptionButton({
  label,
  onClick,
  disabled,
  destructive,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  destructive?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex min-h-12 w-full items-center gap-3 rounded-2xl px-2 text-left text-[15px] font-semibold hover:bg-muted focus-visible:bg-muted focus-visible:outline-none active:bg-muted disabled:opacity-50',
        destructive ? 'text-red-600 dark:text-red-400' : 'text-foreground',
      )}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full">
        {children}
      </span>
      <span className="min-w-0 truncate">{label}</span>
    </button>
  );
}

function PhotoOptions({
  portrait,
  pro = false,
  busy,
  showUseAvatar,
  showUseGoogle,
  showRemove,
  googlePhotoUrl,
  onTakePhoto,
  onChooseGallery,
  onUseAvatar,
  onUseGoogle,
  onRemove,
}: Omit<ProfilePhotoMenuProps, 'open' | 'onOpenChange' | 'displayName'>) {
  return (
    <div className="flex flex-col">
      <OptionButton label="Take photo" onClick={onTakePhoto} disabled={busy}>
        <Camera className="h-5 w-5 text-secondary" />
      </OptionButton>
      <OptionButton label="Choose from gallery" onClick={onChooseGallery} disabled={busy}>
        <ImagePlus className="h-5 w-5 text-secondary" />
      </OptionButton>
      {showUseAvatar && (
        <OptionButton label="Use avatar" onClick={onUseAvatar} disabled={busy}>
          <UserAvatar
            user={{ uid: portrait.uid, id: portrait.id, name: portrait.name, avatarMode: 'blob' }}
            size={36}
            alt=""
            pro={pro}
          />
        </OptionButton>
      )}
      {showUseGoogle && googlePhotoUrl && (
        <OptionButton label="Use Google photo" onClick={onUseGoogle} disabled={busy}>
          <img
            src={googlePhotoUrl}
            alt=""
            width={36}
            height={36}
            referrerPolicy="no-referrer"
            className="h-9 w-9 rounded-full object-cover"
          />
        </OptionButton>
      )}
      {showRemove && (
        <>
          <div className="mx-2 my-1 h-px bg-border" />
          <OptionButton label="Remove photo" onClick={onRemove} disabled={busy} destructive>
            <Trash2 className="h-5 w-5" />
          </OptionButton>
        </>
      )}
    </div>
  );
}

const AvatarButton = forwardRef<HTMLButtonElement, {
  portrait: AvatarSubject;
  displayName: string;
  pro?: boolean;
  open: boolean;
  onClick?: () => void;
}>(function AvatarButton({ portrait, displayName, pro = false, open, onClick }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      className="relative shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      aria-label="Edit profile photo"
      aria-haspopup="dialog"
      aria-expanded={open}
    >
      <UserAvatar
        user={portrait}
        size={72}
        animate="hover"
        pro={pro}
        className={pro ? '' : 'ring-2 ring-background'}
        alt={displayName}
      />
      <span
        aria-hidden
        className="absolute bottom-0 right-0 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm"
      >
        <Camera className="h-3 w-3" strokeWidth={2} />
      </span>
    </button>
  );
});

export function ProfilePhotoMenu(props: ProfilePhotoMenuProps) {
  const { open, onOpenChange, portrait, displayName, pro } = props;
  const isDesktop = useIsDesktop();

  useEffect(() => {
    if (!open || isDesktop) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onOpenChange(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, isDesktop, onOpenChange]);

  const options = <PhotoOptions {...props} />;

  if (isDesktop) {
    return (
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger asChild>
          <AvatarButton portrait={portrait} displayName={displayName} pro={pro} open={open} />
        </PopoverTrigger>
        <PopoverContent
          align="center"
          side="bottom"
          sideOffset={8}
          className="z-[80] w-[min(17.5rem,calc(100vw-2rem))] rounded-2xl p-2"
        >
          <p className="px-2 pb-1 pt-1 text-center text-sm font-semibold text-foreground">Profile photo</p>
          {options}
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <>
      <AvatarButton
        portrait={portrait}
        displayName={displayName}
        pro={pro}
        open={open}
        onClick={() => onOpenChange(true)}
      />
      {open && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/45" onClick={() => onOpenChange(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-photo-title"
            className="w-full max-w-xl rounded-t-3xl bg-card shadow-2xl"
            style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-muted-foreground/30" />
            <h2 id="profile-photo-title" className="px-5 pb-1 pt-3 text-center text-base font-semibold">
              Profile photo
            </h2>
            <div className="px-3">
              {options}
              <button
                type="button"
                data-ps-back-dismiss
                onClick={() => onOpenChange(false)}
                className="mt-1 flex min-h-12 w-full items-center justify-center rounded-2xl text-[15px] font-semibold text-secondary active:bg-muted"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
