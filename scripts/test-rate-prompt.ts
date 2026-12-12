import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import packageJson from '../package.json';
import {
  APP_VERSION,
  appShareText,
  isPaymentLink,
  moreRowIds,
  NATIVE_WEB_APP_SUBTITLE,
  supportWhatsAppUrl,
  webAppDomain,
  webAppSubtitle,
  webAppUrl,
  type StoreAndSocialLinks,
} from '../src/config/links.ts';
import { WHATSAPP_URL } from '../src/lib/siteConfig.ts';
import {
  COOLDOWN_MS,
  MIN_AGE_MS,
  canAutoPrompt,
  freshRateState,
  noteLaunch,
  recordMoment,
  type RatePromptState,
} from '../src/lib/ratePrompt.ts';

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const now = Date.UTC(2026, 5, 10);

function ready(extra: Partial<RatePromptState> = {}): RatePromptState {
  return {
    ...freshRateState(now - MIN_AGE_MS - 1),
    launchCount: 2,
    ...extra,
  };
}

const created = noteLaunch(null, false, now);
assert.equal(created.state.launchCount, 1);
assert.equal(created.changed, true);
assert.equal(noteLaunch(created.state, true, now + 10).state.launchCount, 1);
assert.equal(noteLaunch(created.state, true, now + 10).changed, false);
assert.equal(noteLaunch(created.state, false, now + 10).state.launchCount, 2);

const firstLaunch = freshRateState(now - MIN_AGE_MS - 1);
assert.equal(recordMoment(firstLaunch, 'payment', now).show, false);
assert.equal(canAutoPrompt(firstLaunch, 'payment', now), false);

const tooSoon = { ...freshRateState(now), launchCount: 2 };
assert.equal(recordMoment(tooSoon, 'payment', now + 1000).show, false);

const exactlyThreeDays = { ...freshRateState(now - MIN_AGE_MS), launchCount: 2 };
assert.equal(recordMoment(exactlyThreeDays, 'payment', now).show, true);

let papers = ready();
for (let index = 0; index < 4; index += 1) {
  const step = recordMoment(papers, 'paper', now, `paper-${index}`);
  assert.equal(step.show, false);
  papers = step.state;
}
assert.equal(papers.papersOpened, 4);
const repeat = recordMoment(papers, 'paper', now, 'paper-0');
assert.equal(repeat.state.papersOpened, 4);
assert.equal(repeat.show, false);
const fifth = recordMoment(papers, 'paper', now, 'paper-4');
assert.equal(fifth.show, true);
assert.equal(fifth.state.papersOpened, 5);

let answers = ready();
for (let index = 0; index < 2; index += 1) {
  const step = recordMoment(answers, 'stacky', now);
  assert.equal(step.show, false);
  answers = step.state;
}
const thirdAnswer = recordMoment(answers, 'stacky', now);
assert.equal(thirdAnswer.show, true);
assert.equal(thirdAnswer.state.stackyAnswers, 3);

const prompted = { ...ready({ papersOpened: 5 }), lastPromptAt: now };
assert.equal(recordMoment(prompted, 'payment', now + 1000).show, false);
assert.equal(recordMoment(prompted, 'payment', now + COOLDOWN_MS).show, true);

const rated = ready({ rated: true, papersOpened: 5 });
assert.equal(recordMoment(rated, 'payment', now).show, false);
assert.equal(recordMoment(rated, 'paper', now, 'another').show, false);

assert.equal(APP_VERSION, packageJson.version);
assert.equal(webAppDomain(), 'paperstack.ng');
assert.equal(webAppUrl(), 'https://paperstack.ng/');
assert.equal(isPaymentLink(webAppUrl()), false);
assert.equal(webAppSubtitle(false), 'paperstack.ng');
assert.equal(webAppSubtitle(true), NATIVE_WEB_APP_SUBTITLE);
assert.equal(NATIVE_WEB_APP_SUBTITLE, 'Use PaperStack on your laptop');
assert.equal(isPaymentLink(NATIVE_WEB_APP_SUBTITLE), false);
assert.doesNotMatch(NATIVE_WEB_APP_SUBTITLE, /https?:|paperstack\.ng|premium|paystack|checkout|billing|\/payment/i);
assert.doesNotMatch(appShareText(webAppUrl()), /premium|paystack|checkout|billing|\/payment/i);
assert.equal(supportWhatsAppUrl(), WHATSAPP_URL);

const emptyLinks: StoreAndSocialLinks = {
  playStore: '',
  ios: '',
  instagram: '',
  tiktok: '',
  x: '',
  whatsappChannel: '',
};
assert.deepEqual(moreRowIds(false, emptyLinks), ['web']);
assert.deepEqual(moreRowIds(true, emptyLinks), ['web']);

const filled: StoreAndSocialLinks = {
  playStore: 'https://play.google.com/store/apps/details?id=ng.paperstack.app',
  ios: 'https://apps.apple.com/app/paperstack',
  instagram: 'https://www.instagram.com/paperstack',
  tiktok: 'https://www.tiktok.com/@paperstack',
  x: 'https://x.com/paperstack',
  whatsappChannel: 'https://www.whatsapp.com/channel/paperstack',
};
assert.deepEqual(moreRowIds(false, filled), ['web', 'android', 'ios', 'instagram', 'tiktok', 'x', 'whatsappChannel']);
assert.deepEqual(moreRowIds(true, filled), ['web', 'instagram', 'tiktok', 'x', 'whatsappChannel']);
assert.deepEqual(moreRowIds(false, { ...filled, playStore: 'javascript:alert(1)', ios: 'https://paperstack.ng/premium' }), ['web', 'instagram', 'tiktok', 'x', 'whatsappChannel']);

function walk(dir: string, files: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, files);
    else if (/\.(tsx?|jsx?)$/.test(name)) files.push(full);
  }
  return files;
}

const banned = [
  /sign out/i,
  /signing out/i,
  />\s*signout\s*</i,
  /['"`]signout['"`]/i,
];
for (const file of walk(path.join(project, 'src'))) {
  const text = readFileSync(file, 'utf8');
  for (const pattern of banned) {
    assert.equal(pattern.test(text), false, `${path.relative(project, file)} still contains ${pattern}`);
  }
}

const extras = readFileSync(path.join(project, 'src/app/components/ProfileExtras.tsx'), 'utf8');
assert.match(extras, /webAppSubtitle\(onNative\)/);
assert.match(extras, /openWebApp/);
assert.match(extras, /data-profile-section="about"/);
assert.doesNotMatch(extras, /\/premium|paystack|\/payment/);

const platform = readFileSync(path.join(project, 'src/lib/platform.ts'), 'utf8');
assert.doesNotMatch(platform, /fetch\s*\(/);
assert.doesNotMatch(platform, /@capacitor-community\/in-app-review/);
assert.match(platform, /navigator\.share/);
assert.match(platform, /InAppReview/);

console.log('rate prompt and profile link checks passed');
