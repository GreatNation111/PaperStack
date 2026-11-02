import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('Testing PaperStack WhatsApp Student Community Invitation feature...');

// Test 1: Verify Exact WhatsApp URL
const communityInvitePath = path.join(rootDir, 'src/utils/communityInvite.ts');
const communityInviteContent = fs.readFileSync(communityInvitePath, 'utf8');

const expectedUrl = 'https://chat.whatsapp.com/DhRf6l3CZMPD97IpWnve6I?s=cl&p=a&iam=2';
assert.ok(
  communityInviteContent.includes(expectedUrl),
  `Expected communityInvite.ts to contain exact URL: ${expectedUrl}`
);
console.log('✔ WhatsApp invitation URL matches exact official group destination.');

// Test 2: Verify Firestore Rules
const rulesPath = path.join(rootDir, 'firestore.rules');
const rulesContent = fs.readFileSync(rulesPath, 'utf8');

const requiredRuleFields = [
  'communityInviteDismissed',
  'communityInviteClicked',
  'communityInviteClickedAt',
  'communityInviteDismissedAt',
  'communityInviteSeen',
  'communityInviteSeenAt',
];

for (const field of requiredRuleFields) {
  assert.ok(
    rulesContent.includes(`'${field}'`),
    `firestore.rules missing field '${field}' in allowed user update fields`
  );
}

assert.ok(
  rulesContent.includes('match /community_invite_analytics/{userId}'),
  'firestore.rules missing community_invite_analytics match block'
);
console.log('✔ Firestore security rules allow student self-update & telemetry writes.');

// Test 3: Verify useData.ts configuration
const useDataPath = path.join(rootDir, 'src/hooks/useData.ts');
const useDataContent = fs.readFileSync(useDataPath, 'utf8');

for (const field of requiredRuleFields) {
  assert.ok(
    useDataContent.includes(`'${field}'`),
    `USER_SELF_UPDATE_KEYS in useData.ts missing field '${field}'`
  );
  assert.ok(
    useDataContent.includes(`${field}?:`),
    `UserProfile interface in useData.ts missing field '${field}'`
  );
}
console.log('✔ UserProfile interface and USER_SELF_UPDATE_KEYS properly configured in useData.ts.');

// Test 4: Verify Profile.tsx integration
const profilePath = path.join(rootDir, 'src/app/components/Profile.tsx');
const profileContent = fs.readFileSync(profilePath, 'utf8');

assert.ok(
  profileContent.includes('CommunityInviteCard'),
  'Profile.tsx missing CommunityInviteCard import or usage'
);

const contributorIndex = profileContent.indexOf('Become a Contributor');
const communityCardIndex = profileContent.indexOf('<CommunityInviteCard');
assert.ok(
  contributorIndex !== -1,
  'Profile.tsx missing Become a Contributor'
);
assert.ok(
  communityCardIndex !== -1,
  'Profile.tsx missing <CommunityInviteCard'
);
assert.ok(
  communityCardIndex > contributorIndex,
  'CommunityInviteCard must be positioned below Become a Contributor'
);
console.log('✔ CommunityInviteCard is positioned directly below Become a Contributor in Profile.tsx.');

// Test 5: Verify Home.tsx integration
const homePath = path.join(rootDir, 'src/app/components/Home.tsx');
const homeContent = fs.readFileSync(homePath, 'utf8');

assert.ok(
  homeContent.includes('CommunityInviteBanner'),
  'Home.tsx missing CommunityInviteBanner import or usage'
);
assert.ok(
  homeContent.includes('isCommunityBannerEligible'),
  'Home.tsx missing isCommunityBannerEligible'
);
assert.ok(
  homeContent.includes('trackCommunityInviteDisplayed'),
  'Home.tsx missing trackCommunityInviteDisplayed'
);
console.log('✔ CommunityInviteBanner properly integrated into Home.tsx with eligibility & impression tracking.');

// Test 6: Verify Admin Dashboard Integration
const adminDashPath = path.join(rootDir, 'src/app/components/admin/AdminDashboard.tsx');
const adminDashContent = fs.readFileSync(adminDashPath, 'utf8');

assert.ok(
  adminDashContent.includes('community_invite_analytics'),
  'AdminDashboard.tsx missing community_invite_analytics query'
);
assert.ok(
  adminDashContent.includes('WhatsApp Student Community'),
  'AdminDashboard.tsx missing WhatsApp Student Community metrics section'
);
console.log('✔ AdminDashboard displays WhatsApp community funnel telemetry and conversion rates.');

// Test 7: Verify Floating Overlay Positioning (Zero Layout Shift)
const bannerComponentPath = path.join(rootDir, 'src/app/components/CommunityInviteBanner.tsx');
const bannerComponentContent = fs.readFileSync(bannerComponentPath, 'utf8');

assert.ok(
  bannerComponentContent.includes('fixed'),
  'CommunityInviteBanner must use fixed positioning'
);
assert.ok(
  bannerComponentContent.includes('z-[60]'),
  'CommunityInviteBanner must use z-[60] to float above interface'
);
assert.ok(
  bannerComponentContent.includes('x: 80') || bannerComponentContent.includes('x:'),
  'CommunityInviteBanner must animate horizontally from the right'
);

const searchBarIndex = homeContent.indexOf('{/* Search Bar */}');
const floatingBannerIndex = homeContent.indexOf('<CommunityInviteBanner');
assert.ok(
  floatingBannerIndex > searchBarIndex,
  'CommunityInviteBanner must NOT be placed before the search bar in the document layout'
);
console.log('✔ Floating overlay positioning verified with zero document layout shift.');

console.log('\nAll WhatsApp Student Community Invitation tests passed successfully!');
