import { usesAndroidNavigation, usesIOSStudentScrollChrome } from '@/native/platform';
import { useLayoutEffect } from 'react';
import { Compass, Home, BookMarked, User } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { StackyBlob } from '@/features/ai/StackyBlob';
import './student-navigation.css';

const tabs = [
  { id: 'home', icon: Home, label: 'Home' },
  { id: 'explore', icon: Compass, label: 'Explore' },
  { id: 'stacky', icon: null, label: 'Stacky' },
  { id: 'library', icon: BookMarked, label: 'Library' },
  { id: 'profile', icon: User, label: 'Profile' },
] as const;

export type AppTab = typeof tabs[number]['id'];

interface BottomNavProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  isPro?: boolean;
}

export function BottomNav({ activeTab, onTabChange, isPro = false }: BottomNavProps) {
  // Home/Explore/Library/Profile use document scrolling. Mark only the
  // student tab shell on iOS; public pages, desktop and nested readers retain
  // their own scroll indicators. Keeping this in BottomNav also cleans up on
  // navigation to detail or admin routes.
  useLayoutEffect(() => {
    if (!usesIOSStudentScrollChrome()) return;
    const root = document.documentElement;
    root.setAttribute('data-ps-ios-student', '');
    return () => root.removeAttribute('data-ps-ios-student');
  }, []);
  const reduced = useReducedMotion();
  const transition = reduced ? { duration: 0 } : { type: 'spring' as const, stiffness: 430, damping: 33 };

  return (
    <nav data-android={usesAndroidNavigation()} aria-label="Main" className="ps-tabs text-foreground">
      {tabs.map(({ id, label, icon: Icon }) => {
        const active = activeTab === id;
        return (
          <motion.button
            key={id}
            type="button"
            layout={reduced ? false : 'position'}
            transition={transition}
            data-tour={id + '-tab'}
            aria-label={label}
            aria-current={active ? 'page' : undefined}
            onClick={() => onTabChange(id)}
          >
            {active && (
              <motion.span layoutId="student-tab-pill" className="ps-tab-pill" transition={transition} />
            )}
            <span className="ps-tab-content" aria-hidden>
              {Icon ? <Icon size={22} strokeWidth={1.85} /> : (
                <StackyBlob mood={active ? 'happy' : 'idle'} size={32} pro={isPro} />
              )}
              <span className="ps-tab-label">{label}</span>
            </span>
          </motion.button>
        );
      })}
    </nav>
  );
}
