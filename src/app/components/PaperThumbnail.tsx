import { useState, type ReactNode } from 'react';

export function PaperThumbnail({ src, className, fallback }: {
  src?: string;
  className?: string;
  fallback: ReactNode;
}) {
  const [broken, setBroken] = useState('');
  const url = src?.trim();
  if (!url || broken === url) return <>{fallback}</>;
  return <img key={url} className={className} src={url} alt="" loading="lazy" onError={() => setBroken(url)} />;
}
