import { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { X, ArrowUpRight } from 'lucide-react';
import {
  trackCommunityInviteDismissed,
  trackCommunityInviteClicked,
} from '@/utils/communityInvite';

interface CommunityInviteBannerProps {
  userId?: string;
  onDismissed?: () => void;
  onJoined?: () => void;
}

function WhatsAppIcon({ className = 'w-3.5 h-3.5' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.746.953 3.71 1.456 5.711 1.457h.005c6.554 0 11.89-5.335 11.893-11.893a11.82 11.82 0 00-3.48-8.413z" />
    </svg>
  );
}

function CommunityNetworkArtwork() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute right-0 top-0 h-full w-2/5 max-w-[220px] text-emerald-600/10 dark:text-emerald-400/10 select-none overflow-visible"
      viewBox="0 0 240 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient
          id="floating-comm-grad"
          x1="0"
          y1="0"
          x2="240"
          y2="160"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="currentColor" stopOpacity="0.2" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0.8" />
        </linearGradient>
      </defs>
      <path
        d="M20 70 L80 40 L160 55 L210 30"
        stroke="url(#floating-comm-grad)"
        strokeWidth="1.25"
        strokeDasharray="3 3"
      />
      <path
        d="M80 40 L120 115 L195 105"
        stroke="url(#floating-comm-grad)"
        strokeWidth="1.25"
        strokeDasharray="3 3"
      />
      <path
        d="M20 70 L120 115"
        stroke="url(#floating-comm-grad)"
        strokeWidth="1.25"
        strokeDasharray="3 3"
      />
      <path
        d="M160 55 L195 105"
        stroke="url(#floating-comm-grad)"
        strokeWidth="1.25"
        strokeDasharray="3 3"
      />
      <circle cx="20" cy="70" r="3" fill="currentColor" />
      <circle cx="80" cy="40" r="4" fill="currentColor" />
      <circle cx="160" cy="55" r="4" fill="currentColor" />
      <circle cx="210" cy="30" r="2.5" fill="currentColor" />
      <circle cx="120" cy="115" r="3.5" fill="currentColor" />
      <circle cx="195" cy="105" r="4.5" fill="currentColor" />
      <circle
        cx="160"
        cy="55"
        r="14"
        stroke="currentColor"
        strokeWidth="0.75"
        strokeOpacity="0.5"
      />
    </svg>
  );
}

export function CommunityInviteBanner({
  userId,
  onDismissed,
  onJoined,
}: CommunityInviteBannerProps) {
  const [isVisible, setIsVisible] = useState(true);
  const shouldReduceMotion = useReducedMotion();

  const handleDismiss = async () => {
    setIsVisible(false);
    await trackCommunityInviteDismissed(userId);
    onDismissed?.();
  };

  const handleJoin = async () => {
    setIsVisible(false);
    await trackCommunityInviteClicked(userId, 'home_banner');
    onJoined?.();
  };

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          key="community-floating-overlay-card"
          initial={
            shouldReduceMotion
              ? { opacity: 0 }
              : { opacity: 0, x: 80, scale: 0.96 }
          }
          animate={
            shouldReduceMotion
              ? { opacity: 1 }
              : { opacity: 1, x: 0, scale: 1 }
          }
          exit={
            shouldReduceMotion
              ? { opacity: 0 }
              : { opacity: 0, x: 80, scale: 0.96 }
          }
          transition={{
            type: 'spring',
            damping: 24,
            stiffness: 220,
          }}
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] right-4 left-4 sm:left-auto sm:right-6 sm:bottom-6 sm:max-w-md z-[60] rounded-2xl sm:rounded-3xl border border-border/90 bg-card/95 backdrop-blur-md p-4 sm:p-5 shadow-2xl shadow-black/15 dark:shadow-black/40 overflow-hidden"
          role="region"
          aria-label="PaperStack WhatsApp Student Community Invitation"
        >
          {/* Subtle atmospheric glow & SVG community network background */}
          <div className="pointer-events-none absolute -top-12 -right-12 w-40 h-40 rounded-full bg-emerald-500/[0.08] dark:bg-emerald-400/[0.08] blur-3xl" />
          <CommunityNetworkArtwork />

          {/* Accessible dismiss button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void handleDismiss();
            }}
            aria-label="Dismiss community invitation"
            className="absolute top-3 right-3 sm:top-3.5 sm:right-3.5 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-muted/70 hover:bg-muted text-secondary hover:text-foreground flex items-center justify-center transition-colors z-20 focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            <X className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>

          {/* Main card content */}
          <div className="relative z-10 pr-8">
            {/* Subtle WhatsApp community badge */}
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 dark:bg-emerald-400/10 border border-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 mb-2">
              <WhatsAppIcon className="w-3.5 h-3.5" />
              <span>Student Community</span>
            </div>

            {/* Headline */}
            <h3 className="text-sm sm:text-base font-black text-foreground tracking-tight mb-1">
              PaperStack is better with you in it.
            </h3>

            {/* Supporting text */}
            <p className="text-xs text-secondary leading-relaxed max-w-sm mb-3.5">
              We&apos;re building more than a past-question library. Join other students,
              share your ideas and help shape what PaperStack becomes.
            </p>

            {/* CTA Button */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleJoin}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-primary-foreground font-bold text-xs hover:opacity-95 active:scale-[0.99] transition-all shadow-xs focus:outline-none focus:ring-2 focus:ring-primary/40"
              >
                <span>Join the community</span>
                <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
              </button>
              <span className="text-[11px] text-secondary/70 font-medium">
                Official WhatsApp group
              </span>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
