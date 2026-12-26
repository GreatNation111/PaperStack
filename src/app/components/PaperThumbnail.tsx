import { useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '@/app/context/AuthContext';
import { currentSchool } from '@/lib/currentSchool';
import { createSessionDisplayCache } from '@/lib/sessionDisplayCache';
import type { User } from 'firebase/auth';

// Keep a bounded set of previously loaded image elements alive so browsers can
// reuse their decoded resource across route remounts. The original URL remains
// the only image source; no blob conversion, token persistence or HTTP cache
// override. A browser can still evict decoded pixels under memory pressure.
const warmImages = createSessionDisplayCache<User, HTMLImageElement>(5 * 60_000, 80);

export function PaperThumbnail({ src, className, fallback }: {
  src?: string;
  className?: string;
  fallback: ReactNode;
}) {
  const { user } = useAuth();
  const campus = currentSchool();
  const url = src?.trim();
  const [failed, setFailed] = useState<{ user: User | null; campus: string; url: string } | null>(null);
  useEffect(() => {
    const retry = () => setFailed(null);
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, []);
  if (!url || (failed?.user === user && failed.campus === campus && failed.url === url)) return <>{fallback}</>;
  const warm = user && warmImages.fresh(user, campus, url);
  return (
    <img
      key={url}
      className={className}
      src={url}
      alt=""
      loading={warm ? 'eager' : 'lazy'}
      onLoad={event => {
        if (user && event.currentTarget.naturalWidth > 0 && !warmImages.fresh(user, campus, url)) {
          // A detached clone holds the resource without retaining the entire
          // removed route's DOM and component event closures.
          const image = event.currentTarget.cloneNode(false) as HTMLImageElement;
          image.loading = 'eager';
          warmImages.put(user, campus, url, image);
        }
      }}
      onError={() => {
        if (user) warmImages.delete(user, campus, url);
        setFailed({ user, campus, url });
      }}
    />
  );
}
