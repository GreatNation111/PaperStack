import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Apple, Copyright, FileText, Flag, Globe, HelpCircle, Info, Instagram, MessageCircle, Music2, Receipt, Share2, Shield, Smartphone, Star } from 'lucide-react';
import {
  SettingsRow,
  SettingsSection,
  SettingsValueRow,
  SETTINGS_STROKE,
  settingsIconClass,
} from '@/app/components/settings/SettingsList';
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
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={SETTINGS_STROKE} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 4.5 10.2 12 5.2 19.5" />
      <path d="M19 4.5 13.8 12 18.8 19.5" />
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

const iconProps = { className: settingsIconClass, strokeWidth: SETTINGS_STROKE };

export function ProfileExtras({
  inviteUrl = null,
  onPrepareInvite,
  native,
  links,
  onRate,
  onReport,
  afterWeb,
  afterStores,
}: {
  inviteUrl?: string | null;
  onPrepareInvite?: () => void;
  /** Pass true in a preview to show the laptop subtitle. Omit to detect Capacitor. */
  native?: boolean;
  links?: StoreAndSocialLinks;
  onRate?: () => void;
  onReport?: () => void;
  /** Install row, placed after Web app and before store links. */
  afterWeb?: ReactNode;
  /** Student community and anything else that closes the More list. */
  afterStores?: ReactNode;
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
    if (!inviteUrl && onPrepareInvite) return onPrepareInvite();
    const message = shareMessageFor(inviteUrl);
    const result = await shareWithDevice(message.text, message.url);
    if (result === 'copied') toast.success('Link copied');
    else if (result === 'unavailable') toast.error('Could not share just now.');
  };

  const moreIcons: Record<MoreRowId, ReactNode> = {
    web: <Globe {...iconProps} />,
    android: <Smartphone {...iconProps} />,
    ios: <Apple {...iconProps} />,
    instagram: <Instagram {...iconProps} />,
    tiktok: <Music2 {...iconProps} />,
    x: <XGlyph className={settingsIconClass} />,
    whatsappChannel: <MessageCircle {...iconProps} />,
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

  const moreIds = moreRowIds(onNative, storeLinks);
  const webIds = moreIds.filter((id) => id === 'web');
  const storeIds = moreIds.filter((id) => id !== 'web');

  const moreRow = (id: MoreRowId) => {
    const row = moreCopy[id];
    return (
      <SettingsRow
        key={id}
        icon={moreIcons[id]}
        title={row.title}
        subtitle={row.subtitle}
        onClick={row.onClick}
      />
    );
  };

  return (
    <>
      <SettingsSection title="More from PaperStack">
        {webIds.map(moreRow)}
        {afterWeb}
        {storeIds.map(moreRow)}
        {afterStores}
      </SettingsSection>

      <SettingsSection title="Support">
        {whatsapp ? (
          <SettingsRow
            icon={<MessageCircle {...iconProps} />}
            title="WhatsApp"
            subtitle="Chat with us"
            onClick={() => openExternal(whatsapp)}
          />
        ) : null}
        <SettingsRow
          icon={<Flag {...iconProps} />}
          title="Report a problem"
          subtitle="Tell us what went wrong"
          onClick={onReport ?? openReportIssue}
        />
        <SettingsRow
          icon={<Share2 {...iconProps} />}
          title="Share app"
          subtitle="Send it to a friend"
          onClick={() => void share()}
        />
        <SettingsRow
          icon={<Star {...iconProps} />}
          title="Rate us"
          subtitle="It really helps"
          onClick={onRate ?? openRatePrompt}
        />
        <SettingsRow
          icon={<HelpCircle {...iconProps} />}
          title="Help"
          subtitle="Questions and answers"
          onClick={() => navigate('/help')}
        />
      </SettingsSection>

      <SettingsSection title="About" data-profile-section="about">
        <SettingsRow
          icon={<FileText {...iconProps} />}
          title="Terms"
          onClick={() => navigate(TERMS_PATH)}
        />
        <SettingsRow
          icon={<Shield {...iconProps} />}
          title="Privacy"
          onClick={() => navigate(PRIVACY_PATH)}
        />
        <SettingsRow
          icon={<Copyright {...iconProps} />}
          title="Copyright"
          onClick={() => navigate(COPYRIGHT_PATH)}
        />
        <SettingsRow
          icon={<Receipt {...iconProps} />}
          title="Refunds"
          onClick={() => navigate(REFUNDS_PATH)}
        />
        <SettingsValueRow icon={<Info {...iconProps} />} title="Version" value={APP_VERSION} />
      </SettingsSection>
    </>
  );
}
