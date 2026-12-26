import {useSchoolDirectory} from '@/hooks/useSchoolDirectory';
import {schoolPath} from '@/lib/campus';
import { adminSchool } from '@/lib/currentSchool';
import { schoolOfProfile } from '@/lib/campus';
import { campusPath } from '@/lib/currentSchool';
import { ReactNode, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Menu,
  X,
  LayoutDashboard,
  Bell,
  BookOpen,
  Building2,
  Users,
  Settings,
  LogOut,
  Calendar,
  MessageCircleQuestion,
  MessageSquareText,
  Sun,
  Moon,
  Crown,
  Ticket,
  ClipboardList,
  AlertTriangle,
  ImageOff,
  Shield,
  Sparkles,
} from 'lucide-react';
import { PaperStackLogo } from '@/app/components/PaperStackLogo';
import { LOG_OUT_LABEL } from '@/copy/logout';
import { collection, onSnapshot, getDocs, addDoc, deleteDoc, doc, query, where, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';

interface AdminLayoutProps {
  children: ReactNode;
  currentPage: string;
  onNavigate: (page: string) => void;
  onLogout: () => void;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
}

export function AdminLayout({ children, currentPage, onNavigate, onLogout, isDarkMode, onToggleDarkMode }: AdminLayoutProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [feedbackCount, setFeedbackCount] = useState(0);
  const [timetableCorrectionCount, setTimetableCorrectionCount] = useState(0);

  const {schools}=useSchoolDirectory(true)
  const schoolIds=schools.map(s=>s.id).join(',')
  useEffect(()=>{
    const counts=new Map<string,number>()
    const stops=schoolIds.split(',').filter(Boolean).map(id=>onSnapshot(collection(db,schoolPath(id,'student_feedback')),snap=>{
      counts.set(id,snap.size)
      setFeedbackCount([...counts.values()].reduce((sum,n)=>sum+n,0))
    }))
    return ()=>stops.forEach(stop=>stop())
  },[schoolIds])

  useEffect(() => {
    const q = query(collection(db, campusPath('admin_submissions')), where('type', '==', 'timetable_correction'));
    const unsub = onSnapshot(q, (snap) => {
      const pending = snap.docs.filter(d => (d.data() as any).status === 'pending');
      setTimetableCorrectionCount(pending.length);
    }, (err) => console.warn('Could not listen to timetable corrections:', err));
    return () => unsub();
  }, []);

  // Cron worker for Scheduled Notifications
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const q = query(
          collection(db, campusPath('admin_notifications_queue')),
          where('status', '==', 'scheduled')
        );
        const snap = await getDocs(q);
        const now = new Date();

        for (const d of snap.docs) {
          const n = { id: d.id, ...d.data() } as any;
          if (n.scheduledDate && n.scheduledDate.toDate() <= now) {
            console.log(`Processing scheduled notification: ${n.title}`);
            // 1. Move to live notifications
            await addDoc(collection(db, campusPath('notifications')), {
              title: n.title,
              body: n.body,
              type: n.type || 'info',
              target: n.target,
              targetId: n.targetId || '',
              targetName: n.targetName || '',
              createdAt: serverTimestamp(),
              status: 'sent'
            });

            // 2. Delete from queue
            await deleteDoc(doc(db, campusPath('admin_notifications_queue'), n.id));

            // 3. Send Push Notification
            let usersQuery: any = collection(db, 'users');
            if (n.target === 'department' && n.targetId) {
              usersQuery = query(collection(db, 'users'), where('departmentId', '==', n.targetId));
            }

            const usersSnap = await getDocs(usersQuery);
            const tokens: string[] = [];

            usersSnap.forEach(docSnap => {
              if (schoolOfProfile(docSnap.data()) !== adminSchool) return;
              const data = docSnap.data() as any;
              if (data.notificationSettings?.pushEnabled === false) return;
              if (Array.isArray(data.fcmTokens)) {
                tokens.push(...data.fcmTokens);
              }
            });

            if (tokens.length > 0) {
              const uniqueTokens = [...new Set(tokens)];
              const currentUser = auth.currentUser;
              if (!currentUser) {
                console.error('Scheduled notification skipped: no authenticated administrator session.');
                continue;
              }
              await fetch('/api/send-push', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${await currentUser.getIdToken()}`,
                },
                body: JSON.stringify({
                  title: n.title,
                  body: n.body,
                  tokens: uniqueTokens,
                  data: { target: n.target, targetId: n.targetId }
                })
              }).catch(err => console.error('Push API err:', err));
            }
          }
        }
      } catch (err) {
        console.error("Scheduled notification error:", err);
      }
    }, 60000); // Check every minute

    return () => clearInterval(interval);
  }, []);

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'wrapped', label: 'Study Card / Wrapped', icon: Sparkles },
    { id: 'analytics', label: 'Schools analytics', icon: LayoutDashboard },
    { id: 'payments', label: 'Payments', icon: Crown },
    { id: 'referrals', label: 'Referrals', icon: Ticket },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'schools', label: 'Schools', icon: Building2 },
    { id: 'departments', label: 'Departments', icon: Building2 },
    { id: 'courses', label: 'Courses', icon: BookOpen },
    { id: 'timetable', label: 'Timetable', icon: Calendar, badge: timetableCorrectionCount },
    { id: 'repeated-questions', label: 'Repeated Questions', icon: MessageCircleQuestion },
    { id: 'users', label: 'Users', icon: Users },
    { id: 'admins', label: 'Admins', icon: Shield },
    { id: 'pro-users', label: 'Pro students', icon: Crown },
    { id: 'feedback', label: 'Feedback', icon: MessageSquareText, badge: feedbackCount },
    { id: 'stacky-reports', label: 'Stacky reports', icon: AlertTriangle },
    { id: 'scan-reports', label: 'Bad scans', icon: ImageOff },
    { id: 'activity', label: 'Activity', icon: ClipboardList },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className={`admin-shell min-h-screen transition-colors duration-500 flex flex-col lg:flex-row bg-background text-foreground`}>
      {/* Mobile Header */}
      <header
        className="lg:hidden fixed top-0 left-0 right-0 z-40 transition-colors bg-card border-b border-border"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="h-16 flex items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <PaperStackLogo className="w-6 h-6 shrink-0" />
            <span className="font-black uppercase tracking-tighter text-sm text-foreground">PaperStack Admin</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onToggleDarkMode}
              className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all ${!isDarkMode ? 'bg-indigo-50 text-indigo-600' : 'bg-white/5 text-amber-400'}`}
              aria-label="Toggle dark mode"
            >
              {!isDarkMode ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
            </button>
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="w-10 h-10 flex items-center justify-center transition-colors text-secondary hover:text-foreground"
              aria-label="Open navigation menu"
            >
              <Menu className="w-6 h-6" strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </header>

      {/* Sidebar - Desktop */}
      <aside className={`hidden lg:flex lg:flex-col w-72 border-r fixed left-0 top-0 bottom-0 z-50 transition-colors bg-card border-border`}>
        {/* Logo */}
        <div className={`h-24 px-8 flex items-center gap-3 border-b transition-colors border-border`}>
          <PaperStackLogo className="w-9 h-9 shrink-0" />
          <span className={`font-black text-lg uppercase tracking-tighter text-foreground`}>PaperStack</span>
        </div>

        {/* Nav Items */}
        <nav className="flex-1 overflow-y-auto py-8 px-4 space-y-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentPage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onNavigate(item.id)}
                className={`w-full h-12 px-4 rounded-xl flex items-center gap-4 transition-all relative group ${isActive
                  ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600'
                  : 'text-secondary hover:text-foreground hover:bg-muted'
                  }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="active-pill"
                    className="absolute left-0 w-1 h-6 bg-indigo-600 rounded-full"
                  />
                )}
                <Icon className={`w-5 h-5 flex-shrink-0 transition-colors ${isActive ? 'text-indigo-600' : ''}`} strokeWidth={isActive ? 2.5 : 1.5} />
                <span className={`text-xs font-black uppercase tracking-[0.1em] flex-1 text-left ${isActive ? 'opacity-100' : 'opacity-60 group-hover:opacity-100'}`}>{item.label}</span>
                {item.badge && item.badge > 0 && (
                  <span className="px-2 py-0.5 bg-pink-500 text-white text-[10px] font-black rounded-full shadow-lg shadow-pink-500/20">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Action Section */}
        <div className={`p-4 space-y-4 border-t transition-colors border-border`}>
          {/* Theme Toggle Button */}
          <button
            onClick={onToggleDarkMode}
            className={`w-full h-12 px-4 rounded-xl flex items-center gap-4 transition-all bg-muted text-secondary hover:text-foreground hover:bg-muted/80`}
          >
            {!isDarkMode ? <Moon className="w-5 h-5 text-indigo-600" strokeWidth={1.5} /> : <Sun className="w-5 h-5 text-amber-400" strokeWidth={1.5} />}
            <span className="text-[10px] font-black uppercase tracking-[0.2em]">{!isDarkMode ? 'Deep Focus Mode' : 'Bright Mode'}</span>
          </button>

          <button
            onClick={onLogout}
            className={`w-full h-12 px-4 rounded-xl flex items-center gap-4 transition-all text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10`}
          >
            <LogOut className="w-5 h-5" strokeWidth={1.5} />
            <span className="text-[10px] font-black uppercase tracking-[0.2em]">{LOG_OUT_LABEL}</span>
          </button>
        </div>
      </aside>

      {/* Sidebar - Mobile Overlay */}
      <AnimatePresence>
        {isSidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSidebarOpen(false)}
              className="lg:hidden fixed inset-0 bg-black/60 z-50"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', damping: 25, stiffness: 180 }}
              className="lg:hidden fixed left-0 top-0 bottom-0 w-80 z-50 flex flex-col transition-colors bg-card border-r border-border"
              style={{
                paddingTop: 'env(safe-area-inset-top, 0px)',
                paddingBottom: 'env(safe-area-inset-bottom, 0px)',
              }}
            >
              {/* Header */}
              <div className="h-16 px-6 flex items-center justify-between border-b transition-colors border-border shrink-0">
                <div className="flex items-center gap-2.5">
                  <PaperStackLogo className="w-7 h-7 shrink-0" />
                  <span className="font-black uppercase tracking-tighter text-foreground">PaperStack</span>
                </div>
                <button
                  onClick={() => setIsSidebarOpen(false)}
                  className="w-10 h-10 flex items-center justify-center transition-colors text-secondary hover:text-foreground"
                  aria-label="Close navigation menu"
                >
                  <X className="w-6 h-6" strokeWidth={1.5} />
                </button>
              </div>

              {/* Nav Items */}
              <nav className="flex-1 overflow-y-auto py-8 px-4 space-y-2">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = currentPage === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        onNavigate(item.id);
                        setIsSidebarOpen(false);
                      }}
                      className={`w-full h-14 px-4 rounded-xl flex items-center gap-4 transition-colors ${isActive
                        ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600'
                        : 'text-secondary hover:text-foreground hover:bg-muted'
                        }`}
                    >
                      <Icon className="w-5 h-5 flex-shrink-0" strokeWidth={isActive ? 2.5 : 1.5} />
                      <span className="text-xs font-black uppercase tracking-[0.1em] flex-1 text-left">{item.label}</span>
                      {item.badge && item.badge > 0 && (
                        <span className="px-2 py-0.5 bg-pink-500 text-white text-[10px] font-black rounded-full shadow-lg shadow-pink-500/20">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>

              {/* Logout */}
              <div className="p-4 border-t transition-colors border-border shrink-0">
                <button
                  onClick={() => {
                    onLogout();
                    setIsSidebarOpen(false);
                  }}
                  className="w-full h-14 px-4 rounded-xl flex items-center gap-4 transition-colors text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10"
                >
                  <LogOut className="w-5 h-5" strokeWidth={1.5} />
                  <span className="text-xs font-black uppercase tracking-[0.1em]">{LOG_OUT_LABEL}</span>
                </button>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 lg:ml-72 min-h-screen overflow-x-hidden admin-main-content">
        <div className="max-w-[1600px] mx-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
