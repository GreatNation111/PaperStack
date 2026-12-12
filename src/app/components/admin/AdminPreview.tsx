import { AdminActivityCard } from './AdminActivityCard';
import { AdminLogin } from './AdminLogin';
import { AuditLogViewer } from './AuditLogViewer';
import { ScanReports } from './ScanReports';
import { StackyReports } from './StackyReports';

/** Dev-only screens for screenshots. Production builds do not mount this route. */
export function AdminPreview() {
  const preview = new URLSearchParams(window.location.search).get('preview');
  if (preview === 'denied' || preview === 'signin') {
    return <AdminLogin onComplete={() => undefined} />;
  }
  if (preview === 'activity') return <AuditLogViewer />;
  if (preview === 'stats') return <div className="min-h-screen bg-background p-4"><AdminActivityCard /></div>;
  if (preview === 'stacky') return <StackyReports />;
  if (preview === 'scans') return <ScanReports />;
  return <AdminLogin onComplete={() => undefined} />;
}
