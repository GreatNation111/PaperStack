import {ReferralDesk} from './ReferralDesk';
import {SchoolAnalytics} from './SchoolAnalytics';
import { SchoolBar, Schools } from './Schools';
import { lazy, Suspense, useState } from 'react';
import { AdminLayout } from './AdminLayout';

const WrappedAdmin = lazy(() => import('./WrappedAdmin').then(m => ({ default: m.WrappedAdmin })));
const AdminDashboard = lazy(() => import('./AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const NotificationsManager = lazy(() => import('./NotificationsManager').then(m => ({ default: m.NotificationsManager })));
const CoursesManagement = lazy(() => import('./CoursesManagement').then(m => ({ default: m.CoursesManagement })));
const UsersManagement = lazy(() => import('./UsersManagement').then(m => ({ default: m.UsersManagement })));
const AdminSettings = lazy(() => import('./AdminSettings').then(m => ({ default: m.AdminSettings })));
const DepartmentsManager = lazy(() => import('./DepartmentsManager').then(m => ({ default: m.DepartmentsManager })));
const FeedbackViewer = lazy(() => import('./FeedbackViewer').then(m => ({ default: m.FeedbackViewer })));
const TimetableManagement = lazy(() => import('./TimetableManagement').then(m => ({ default: m.TimetableManagement })));
const RepeatedQuestionsManagement = lazy(() => import('./RepeatedQuestionsManagement').then(m => ({ default: m.RepeatedQuestionsManagement })));
const ProUsersManagement = lazy(() => import('./ProUsersManagement').then(m => ({ default: m.ProUsersManagement })));
const AuditLogViewer = lazy(() => import('./AuditLogViewer').then(m => ({ default: m.AuditLogViewer })));
const StackyReports = lazy(() => import('./StackyReports').then(m => ({ default: m.StackyReports })));
const ScanReports = lazy(() => import('./ScanReports').then(m => ({ default: m.ScanReports })));
const AdminPeople = lazy(() => import('./AdminPeople').then(m => ({ default: m.AdminPeople })));

const AdminPageLoader = () => (
  <div className="flex min-h-[320px] items-center justify-center text-[#AAA]">
    Loading...
  </div>
);

interface AdminContainerProps {
  onLogout: () => void;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
}

type AdminPage =
  | 'dashboard'
  | 'analytics'
  | 'wrapped'
  | 'payments'
  | 'referrals'
  | 'notifications'
  | 'courses'
  | 'schools'
  | 'departments'
  | 'users'
  | 'feedback'
  | 'settings'
  | 'timetable'
  | 'repeated-questions'
  | 'pro-users'
  | 'activity'
  | 'stacky-reports'
  | 'scan-reports'
  | 'admins';

export function AdminContainer({ onLogout, isDarkMode, onToggleDarkMode }: AdminContainerProps) {
  const [currentPage, setCurrentPage] = useState<AdminPage>('dashboard');

  const handleNavigate = (page: string) => {
    setCurrentPage(page as AdminPage);
  };

  const renderPage = () => {
    switch (currentPage) {
      case 'schools': return <Schools />;
      case 'wrapped': return <WrappedAdmin />;
      case 'analytics': return <SchoolAnalytics key='analytics'/>;
      case 'payments': return <SchoolAnalytics key='payments' ledger/>;
      case 'referrals': return <ReferralDesk/>;
      case 'dashboard':
        return <AdminDashboard onNavigate={handleNavigate} />;
      case 'notifications':
        return <NotificationsManager />;
      case 'courses':
        return <CoursesManagement />;
      case 'departments':
        return <DepartmentsManager />;
      case 'users':
        return <UsersManagement />;
      case 'feedback':
        return <FeedbackViewer />;
      case 'settings':
        return <AdminSettings />;
      case 'timetable':
        return <TimetableManagement />;
      case 'repeated-questions':
        return <RepeatedQuestionsManagement />;
      case 'pro-users':
        return <ProUsersManagement />;
      case 'activity':
        return <AuditLogViewer />;
      case 'stacky-reports':
        return <StackyReports />;
      case 'scan-reports':
        return <ScanReports />;
      case 'admins':
        return <AdminPeople />;
      default:
        return <AdminDashboard onNavigate={handleNavigate} />;
    }
  };

  return (
    <AdminLayout 
      currentPage={currentPage} 
      onNavigate={handleNavigate} 
      onLogout={onLogout}
      isDarkMode={isDarkMode}
      onToggleDarkMode={onToggleDarkMode}
    >
      <SchoolBar page={currentPage} open={() => handleNavigate('schools')}>
      <Suspense fallback={<AdminPageLoader />}>
        {renderPage()}
      </Suspense>
      </SchoolBar>
    </AdminLayout>
  );
}
