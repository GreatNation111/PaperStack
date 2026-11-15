import { BrowserRouter } from 'react-router-dom';
import { PublicRoutes } from './PublicRoutes';

export function PublicApp() {
  return (
    <BrowserRouter>
      <PublicRoutes />
    </BrowserRouter>
  );
}
