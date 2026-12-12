import { MessageCircle } from 'lucide-react';
import { SettingsRow, SETTINGS_STROKE, settingsIconClass } from '@/app/components/settings/SettingsList';
import { trackCommunityInviteClicked } from '@/utils/communityInvite';

interface CommunityInviteCardProps {
  userId?: string;
}

export function CommunityInviteCard({ userId }: CommunityInviteCardProps) {
  return (
    <SettingsRow
      icon={<MessageCircle className={settingsIconClass} strokeWidth={SETTINGS_STROKE} />}
      title="Student community on WhatsApp"
      subtitle="Join other students"
      onClick={() => {
        void trackCommunityInviteClicked(userId, 'profile');
      }}
    />
  );
}
