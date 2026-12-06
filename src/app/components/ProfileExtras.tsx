import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Apple, ChevronRight, Flag, Globe, HelpCircle, Instagram, MessageCircle, Music2, Share2, Smartphone, Star } from 'lucide-react';
import { Pressable } from '@/app/components/ui/pressable';
import { lightHaptic } from '@/lib/haptics';
import {
  APP_VERSION,
  configuredUrl,
  defaultStoreAndSocialLinks,
  isPaymentLink,
  moreRowIds,
  supportWhatsAppUrl,
  webAppSubtitle,
  type MoreRowId,
  type StoreAndSocialLinks,
} from '@/config/links';
import { openRatePrompt } from '@/lib/ratePrompt';
import { openExternal, openWebApp, readNativePlatform, shareMessageFor, shareWithDevice } from '@/lib/platform';
import { openReportIssue } from '@/lib/reportIssue';
import { toast } from '@/lib/toast';

const TERMS_PATH = '/terms';
const PRIVACY_PATH = '/privacy';
const COPYRIGHT_PATH = '/copyright';
const REFUNDS_PATH = '/refunds';

function XGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor">
      <path d="M14.7 10.3 22.4 2h-1.8l-6.7 7.2L8.2 2H2l8.1 10.9L2 22h1.8l7.1-7.6L15.6 22H22l-7.3-11.7Zm-2.5 2.7-.8-1.1L4.6 3.3h2.8l5.3 7 .8 1.1 6.9 9.2h-2.8l-5.4-7.6Z" />
    </svg>
  );
}

function useNativeApp(forced?: boolean): boolean {
  const [detected, setDetected] = useState(() => readNativePlatform() !== 'web');
  useEffect(() => {
    setDetected(readNativePlatform() !== 'web');
  }, []);
  return forced ?? detected;
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="mb-3 px-1 text-xs font-bold uppercase tracking-widest text-secondary">{title}</h2>
      <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">{children}</div>
    </section>
  );
}

function Row({
  icon,
  title,
  subtitle,
  onClick,
  expanded,
}: {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  onClick: () => void;
  expanded?: boolean;
}) {
  return (
    <Pressable
      onClick={() => {
        lightHaptic();
        onClick();
      }}
      aria-expanded={expanded}
      className="flex w-full items-center justify-between gap-4 p-4 text-left hover:bg-muted/30"
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          {icon}
        </div>
        <div className="min-w-0">
          <span className="block truncate font-medium text-foreground">{title}</span>
          {subtitle && <span className="block truncate text-xs text-secondary">{subtitle}</span>}
        </div>
      </div>
      <ChevronRight
        className={`h-5 w-5 shrink-0 text-secondary transition-transform ${expanded ? 'rotate-90' : ''}`}
        strokeWidth={2}
      />
    </Pressable>
  );
}

const iconClass = 'h-5 w-5';

export function ProfileExtras({
  inviteUrl = null,
  native,
  links,
  onRate,
  onReport,
}: {
  inviteUrl?: string | null;
  /** Pass true in a preview to show the laptop subtitle. Omit to detect Capacitor. */
  native?: boolean;
  links?: StoreAndSocialLinks;
  onRate?: () => void;
  onReport?: () => void;
}) {
  const navigate = useNavigate();
  const onNative = useNativeApp(native);
  const storeLinks = links ?? defaultStoreAndSocialLinks();
  const whatsapp = supportWhatsAppUrl();

  const openLink = (value: string) => {
    const url = configuredUrl(value);
    if (!url || isPaymentLink(url)) return;
    openExternal(url);
  };

  const share = async () => {
    const message = shareMessageFor(inviteUrl);
    const result = await shareWithDevice(message.text, message.url);
    if (result === 'copied') toast.success('Link copied');
    else if (result === 'unavailable') toast.error('Could not share just now.');
  };

  const moreIcons: Record<MoreRowId, ReactNode> = {
    web: <Globe className={iconClass} strokeWidth={2} />,
    android: <Smartphone className={iconClass} strokeWidth={2} />,
    ios: <Apple className={iconClass} strokeWidth={2} />,
    instagram: <Instagram className={iconClass} strokeWidth={2} />,
    tiktok: <Music2 className={iconClass} strokeWidth={2} />,
    x: <XGlyph className="h-4 w-4" />,
    whatsappChannel: <MessageCircle className={iconClass} strokeWidth={2} />,
  };

  const moreCopy: Record<MoreRowId, { title: string; subtitle?: string; onClick: () => void }> = {
    web: {
      title: 'Web app',
      subtitle: webAppSubtitle(onNative),
      onClick: openWebApp,
    },
    android: {
      title: 'Get the Android app',
      subtitle: 'Google Play',
      onClick: () => openLink(storeLinks.playStore),
    },
    ios: {
      title: 'iOS app',
      subtitle: 'App Store',
      onClick: () => openLink(storeLinks.ios),
    },
    instagram: {
      title: 'Instagram',
      subtitle: 'Follow along',
      onClick: () => openLink(storeLinks.instagram),
    },
    tiktok: {
      title: 'TikTok',
      subtitle: 'Follow along',
      onClick: () => openLink(storeLinks.tiktok),
    },
    x: {
      title: 'X',
      subtitle: 'Follow along',
      onClick: () => openLink(storeLinks.x),
    },
    whatsappChannel: {
      title: 'WhatsApp channel',
      subtitle: 'News and updates',
      onClick: () => openLink(storeLinks.whatsappChannel),
    },
  };

  return (
    <>
      <Group title="More from PaperStack">
        {moreRowIds(onNative, storeLinks).map((id) => {
          const row = moreCopy[id];
          return (
            <Row
              key={id}
              icon={moreIcons[id]}
              title={row.title}
              subtitle={row.subtitle}
              onClick={row.onClick}
            />
          );
        })}
      </Group>

      <Group title="Support">
        {whatsapp && (
          <Row
            icon={<MessageCircle className={iconClass} strokeWidth={2} />}
            title="Contact us on WhatsApp"
            subtitle="Chat with us"
            onClick={() => openExternal(whatsapp)}
          />
        )}
        <Row
          icon={<Flag className={iconClass} strokeWidth={2} />}
          title="Report an issue"
          subtitle="Tell us what went wrong"
          onClick={onReport ?? openReportIssue}
        />
        <Row
          icon={<Share2 className={iconClass} strokeWidth={2} />}
          title="Share app"
          subtitle="Send it to a friend"
          onClick={() => void share()}
        />
        <Row
          icon={<Star className={iconClass} strokeWidth={2} />}
          title="Rate us"
          subtitle="It really helps"
          onClick={onRate ?? openRatePrompt}
        />
        <Row
          icon={<HelpCircle className={iconClass} strokeWidth={2} />}
          title="Help & Support"
          subtitle="Questions and answers"
          onClick={() => navigate('/help')}
        />
      </Group>

      {/* Last profile section. Legal pages can add links here without moving Support. */}
      <section className="mb-8" data-profile-section="about">
        <h2 className="mb-3 px-1 text-xs font-bold uppercase tracking-widest text-secondary">About</h2>
        <div className="overflow-hidden rounded-xl border border-border bg-card px-4 py-4">
          <p className="text-sm font-medium text-foreground">Version {APP_VERSION}</p>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
            <Link to={TERMS_PATH} className="pressable text-sm font-medium text-foreground">Terms</Link>
            <Link to={PRIVACY_PATH} className="pressable text-sm font-medium text-foreground">Privacy</Link>
            <Link to={COPYRIGHT_PATH} className="pressable text-sm font-medium text-foreground">Copyright</Link>
            <Link to={REFUNDS_PATH} className="pressable text-sm font-medium text-foreground">Refunds</Link>
          </div>
        </div>
      </section>
    </>
  );
}
