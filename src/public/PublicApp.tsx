import { useLayoutEffect, useState } from 'react';
import { Splash } from '@/app/components/Splash';
import { isLandingPreview } from '@/lib/authHint';
import { BrowserRouter } from 'react-router-dom';
import { PublicRoutes } from './PublicRoutes';

export function PublicApp() {
  // Hydrate the prerendered page first. Direct links must stay immediately usable.
  const [opening, setOpening] = useState(false);
  useLayoutEffect(() => {
    document.documentElement.classList.remove('ps-launch-pending');
    if (location.pathname === '/' && !location.hash && !isLandingPreview(location.search)) {
      setOpening(true);
    }
  }, []);
  return (
    <BrowserRouter>
      <PublicRoutes />
      {opening && <Splash onComplete={() => setOpening(false)} />}
    </BrowserRouter>
  );
}
