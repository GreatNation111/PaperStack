import { AdminActivityCard } from './AdminActivityCard';
import { AdminLayout } from './AdminLayout';
import { AdminLogin } from './AdminLogin';
import { AdminPeople } from './AdminPeople';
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
  if (preview === 'admins') {
    return (
      <AdminLayout currentPage="admins" onNavigate={() => undefined} onLogout={() => undefined} isDarkMode={false} onToggleDarkMode={() => undefined}>
        <AdminPeople />
      </AdminLayout>
    );
  }
  if (preview === 'stats') return <div className="min-h-screen bg-background p-4"><AdminActivityCard /></div>;
  if (preview === 'stacky') return <StackyReports />;
  if (preview === 'scans') return <ScanReports />;
  return <AdminLogin onComplete={() => undefined} />;
}
