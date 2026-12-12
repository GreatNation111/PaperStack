import { useState } from 'react';
import { Blobatar } from '@blobatar/react';
import { PaperStackLogo } from '@/app/components/PaperStackLogo';
import type { CardStat, StudyCardModel } from '@/lib/studyCard';
import { CARD_NOISE, type CardTheme } from './themes';

const DISPLAY = '"Fraunces", "Iowan Old Style", Palatino, serif';
const SANS = '"Plus Jakarta Sans", Inter, system-ui, sans-serif';

export function CardAtmosphere({
  theme,
  tilt,
}: {
  theme: CardTheme;
  tilt: { x: number; y: number };
}) {
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, overflow: 'hidden', backgroundColor: theme.base, backgroundImage: theme.mesh, boxShadow: theme.vignette }}>
      <div
        style={{
          position: 'absolute',
          width: '180%',
          height: '180%',
          left: '-40%',
          top: '-40%',
          backgroundImage: theme.sheen,
          transform: `translate3d(${tilt.x * 10}%, ${tilt.y * 8}%, 0)`,
          mixBlendMode: theme.id === 'paper' ? 'multiply' : 'screen',
          opacity: theme.id === 'paper' ? 0.55 : 0.85,
          willChange: 'transform',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: CARD_NOISE,
          backgroundSize: '160px 160px',
          opacity: theme.grain,
          mixBlendMode: theme.grainBlend,
        }}
      />
    </div>
  );
}

function shortLabel(stat: CardStat): string {
  if (stat.id === 'papers') return stat.value === 1 ? 'Paper' : 'Papers';
  if (stat.id === 'stacky') return 'With Stacky';
  if (stat.id === 'streak') return 'Day streak';
  if (stat.id === 'days') return stat.value === 1 ? 'Day in' : 'Days in';
  if (stat.id === 'downloads') return 'Saved offline';
  if (stat.id === 'saved') return 'Saved';
  if (stat.id === 'courses') return stat.value === 1 ? 'Course' : 'Courses';
  return stat.label;
}

function heroSize(display: string, numeric: boolean, px: (n: number) => number): number {
  if (!numeric) return px(78);
  if (display.length >= 4) return px(176);
  if (display.length === 3) return px(228);
  return px(286);
}

function CardPortrait({
  model,
  size,
  theme,
}: {
  model: StudyCardModel;
  size: number;
  theme: CardTheme;
}) {
  const [broken, setBroken] = useState(false);
  const photo = model.photoUrl && !broken;
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        padding: Math.max(3, Math.round(size * 0.045)),
        backgroundImage: theme.ring,
        flexShrink: 0,
      }}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          borderRadius: '50%',
          overflow: 'hidden',
          background: theme.avatarBg,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {photo ? (
          <img
            src={model.photoUrl || ''}
            alt=""
            crossOrigin="anonymous"
            draggable={false}
            onError={() => setBroken(true)}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <Blobatar name={model.seed || model.name} size={Math.round(size * 0.9)} alt="" />
        )}
      </div>
    </div>
  );
}

export function StudyCardFace({
  model,
  theme,
  width,
  tilt,
  heroDisplay,
}: {
  model: StudyCardModel;
  theme: CardTheme;
  width: number;
  tilt: { x: number; y: number };
  /** Final hero text. Pass a count-up string in the live preview. */
  heroDisplay?: string;
}) {
  const px = (n: number) => Math.round((n * width) / 1080);
  const height = px(1920);
  const longest = model.nameLines.reduce((max, line) => Math.max(max, line.length), 0);
  const nameSize = px(longest > 18 ? 54 : longest > 13 ? 68 : 84);
  const shownHero = heroDisplay ?? model.hero.display;
  const numberSize = heroSize(model.hero.display, model.hero.numeric, px);

  return (
    <article
      aria-label={`${model.name}. ${model.hero.display} ${model.hero.label}.`}
      style={{
        position: 'relative',
        width,
        height,
        overflow: 'hidden',
        color: theme.ink,
        backgroundColor: theme.base,
        fontFamily: SANS,
        WebkitFontSmoothing: 'antialiased',
        userSelect: 'none',
      }}
    >
      <CardAtmosphere theme={theme} tilt={tilt} />
      <div
        aria-hidden
        style={{
          position: 'absolute',
          inset: px(28),
          border: `${Math.max(1, px(1.5))}px solid ${theme.frame}`,
          pointerEvents: 'none',
          zIndex: 2,
        }}
      />
      <div
        aria-hidden
        style={{
          position: 'absolute',
          inset: px(36),
          border: `${Math.max(1, px(1))}px solid ${theme.frameSoft}`,
          pointerEvents: 'none',
          zIndex: 2,
        }}
      />
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          height: '100%',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          padding: `${px(56)}px ${px(68)}px 0`,
        }}
      >
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: px(16) }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: px(14), minWidth: 0 }}>
            <div style={{ width: px(72), height: px(76), flexShrink: 0 }}>
              <PaperStackLogo className="h-full w-full" title="PaperStack" />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: px(38), letterSpacing: '-0.045em', lineHeight: 1 }}>PaperStack</div>
              <div style={{ marginTop: px(7), fontWeight: 700, fontSize: px(15), letterSpacing: '0.26em', opacity: 0.72 }}>STUDY CARD</div>
            </div>
          </div>
          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <div style={{ fontWeight: 700, fontSize: px(14), letterSpacing: '0.18em' }}>{model.semesterLabel.toUpperCase()}</div>
            {model.memberText ? (
              <div style={{ marginTop: px(8), fontFamily: DISPLAY, fontWeight: 700, fontSize: px(30), letterSpacing: '0.04em', color: theme.accent, lineHeight: 1 }}>
                {model.memberText}
              </div>
            ) : null}
            {model.pro ? (
              <div
                style={{
                  display: 'inline-block',
                  marginTop: px(10),
                  backgroundImage: 'linear-gradient(135deg, #F8E7B8, #E0B15A)',
                  color: '#3A2A08',
                  fontSize: px(13),
                  fontWeight: 800,
                  letterSpacing: '0.16em',
                  padding: `${px(4)}px ${px(10)}px`,
                  borderRadius: 999,
                }}
              >
                PRO
              </div>
            ) : null}
          </div>
        </header>

        <div style={{ display: 'flex', alignItems: 'center', gap: px(26), marginTop: px(42) }}>
          <CardPortrait model={model} size={px(158)} theme={theme} />
          <div style={{ minWidth: 0, flex: 1 }}>
            {model.nameLines.map((line) => (
              <div
                key={line}
                style={{
                  fontFamily: DISPLAY,
                  fontStyle: 'italic',
                  fontWeight: 700,
                  fontSize: nameSize,
                  lineHeight: 0.92,
                  letterSpacing: '-0.03em',
                  overflowWrap: 'break-word',
                }}
              >
                {line}
              </div>
            ))}
            {model.department ? (
              <div style={{ marginTop: px(16), fontWeight: 700, fontSize: px(18), letterSpacing: '0.12em', textTransform: 'uppercase', lineHeight: 1.25 }}>
                {model.department}
              </div>
            ) : null}
            {model.school ? (
              <div style={{ marginTop: px(6), fontWeight: 500, fontSize: px(20), lineHeight: 1.3, opacity: 0.8 }}>
                {model.school}
              </div>
            ) : null}
            {model.level ? (
              <div style={{ marginTop: px(4), fontWeight: 700, fontSize: px(14), letterSpacing: '0.16em', textTransform: 'uppercase', opacity: 0.62 }}>
                {model.level}
              </div>
            ) : null}
          </div>
        </div>

        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-start', minHeight: 0, paddingTop: px(52) }}>
          <div style={{ fontWeight: 700, fontSize: px(16), letterSpacing: '0.26em', color: theme.accent }}>{model.hero.kicker}</div>
          <div
            style={{
              marginTop: px(8),
              fontFamily: DISPLAY,
              fontStyle: model.hero.numeric ? 'normal' : 'italic',
              fontWeight: 700,
              fontSize: numberSize,
              letterSpacing: model.hero.numeric ? '-0.05em' : '-0.03em',
              lineHeight: 0.86,
            }}
          >
            {shownHero}
          </div>
          <div style={{ width: px(88), height: px(3), background: theme.accent, margin: `${px(20)}px 0 ${px(14)}px` }} />
          <div style={{ fontWeight: 700, fontSize: px(22), letterSpacing: '0.14em', textTransform: 'uppercase' }}>{model.hero.label}</div>
          {model.flex ? (
            <div
              style={{
                marginTop: px(26),
                maxWidth: px(860),
                fontFamily: DISPLAY,
                fontStyle: 'italic',
                fontWeight: 700,
                fontSize: px(36),
                lineHeight: 1.18,
                color: theme.accent,
              }}
            >
              {model.flex.text}
            </div>
          ) : null}
        </div>

        {model.support.length > 0 ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${model.support.length}, minmax(0, 1fr))`,
              gap: px(12),
              padding: `${px(18)}px 0 ${px(20)}px`,
              borderTop: `${Math.max(1, px(1))}px solid ${theme.line}`,
            }}
          >
            {model.support.map((stat) => (
              <div key={stat.id}>
                <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: px(48), letterSpacing: '-0.04em', lineHeight: 1 }}>{stat.display}</div>
                <div style={{ marginTop: px(6), fontWeight: 700, fontSize: px(14), letterSpacing: '0.12em', textTransform: 'uppercase', opacity: 0.72, lineHeight: 1.25 }}>
                  {shortLabel(stat)}
                </div>
              </div>
            ))}
          </div>
        ) : null}

        <footer
          style={{
            marginLeft: px(-68),
            marginRight: px(-68),
            marginTop: model.support.length ? 0 : px(18),
            background: theme.footer,
            color: theme.footerInk,
            padding: `${px(28)}px ${px(68)}px ${px(34)}px`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            gap: px(16),
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: px(30), letterSpacing: '-0.03em', lineHeight: 1 }}>{model.inviteHost}</div>
            {model.inviteCode ? (
              <div style={{ marginTop: px(8), fontWeight: 700, fontSize: px(16), letterSpacing: '0.18em' }}>CODE {model.inviteCode}</div>
            ) : null}
            <div style={{ marginTop: px(12), fontFamily: DISPLAY, fontStyle: 'italic', fontWeight: 700, fontSize: px(26), lineHeight: 1.15 }}>
              Read it before you write it.
            </div>
          </div>
          <div style={{ width: px(52), height: px(54), flexShrink: 0 }}>
            <PaperStackLogo className="h-full w-full" />
          </div>
        </footer>
      </div>
    </article>
  );
}
