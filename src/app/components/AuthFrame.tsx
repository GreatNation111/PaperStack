import { useId, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { PaperStackLogo } from './PaperStackLogo';
import './auth-frame.css';

// Each row describes the left edge, two Bézier handles and right edge of a sheet.
const login = [
  [-1, -1, -1, -1],
  [92, 198, 5, 7],
  [119, 211, 13, 17],
  [142, 224, 52, 52],
  [156, 245, 110, 99],
  [169, 264, 152, 171],
  [186, 286, 180, 206],
  [323, 395, 332, 339],
];
const register = [
  [-1, -1, -1, -1],
  [-260, -300, -50, 141],
  [-210, -150, 120, 244],
  [-165, -60, 80, 293],
  [-125, -24, 100, 315],
  [-105, 12, 107, 354],
  [-70, 30, 148, 373],
  [341, 312, 372, 326],
];
const setup = [
  [-1, -1, -1, -1],
  [0, -210, -120, -110],
  [110, 0, -80, -80],
  [159, 55, -72, -72],
  [205, 43, -26, -45],
  [251, 40, 42, -62],
  [294, 38, 35, 12],
  [330, 364, 306, 347],
];
const colors = [
  ['#0c1048', '#16185c'],
  ['#232578', '#141964'],
  ['#433ade', '#4949fa'],
  ['#696aff', '#64cffe'],
  ['#9376ff', '#9f98ff'],
  ['#ce9bff', '#ffb6ea'],
  ['#151655', '#29267d'],
  ['#fff', '#fff'],
];
function edge([a, b, c, d]: number[]) {
  return 'M-2 ' + a + ' C135 ' + b + ' 248 ' + c + ' 402 ' + d + ' V860 H-2Z';
}
const modes = { login, register, setup };
type Mode = keyof typeof modes;
export function AuthFrame({
  mode,
  title,
  subtitle,
  children,
  from,
  action,
  launch = false,
}: {
  mode: Mode;
  title: ReactNode;
  subtitle?: string;
  children: ReactNode;
  from?: Mode;
  action?: ReactNode;
  launch?: boolean;
}) {
  const id = useId().replace(/:/g, '');
  const reduced = useReducedMotion();
  const intro = !reduced && !from;
  const initial = modes[from || mode];
  const Container = launch ? 'div' : 'main';
  return (
    <Container className="ps-auth" data-launch={launch} data-intro={intro} data-mode={mode}>
      <div className="ps-stage">
        <svg className="ps-waves" viewBox="0 0 400 850" preserveAspectRatio="none" aria-hidden="true">
          {colors.map(([a, b], i) => (
            <linearGradient key={i} id={id + i}>
              <stop stopColor={i === 6 && mode === 'register' ? '#433ad7' : a} />
              <stop offset="1" stopColor={b} />
            </linearGradient>
          ))}
          {modes[mode].map((row, i) => {
            const start = row.map((_, j) => 950 + 110 * j + i * 26);
            const mid = row.map((v, j) => (start[j] + v) / 2 - (j < 2 ? 655 - i * 82 : 55));
            const bend = row.map(
              (v, j) => (initial[i][j] + v) / 2 + (j < 2 ? 100 : -90) * (i === 7 ? 0.25 : 1),
            );
            const end = edge(row);
            return (
              <motion.path
                key={i}
                fill={'url(#' + id + i + ')'}
                initial={{ d: edge(intro ? start : initial[i]) }}
                animate={{
                  d: reduced
                    ? end
                    : intro
                      ? [edge(start), edge(mid), end]
                      : [edge(initial[i]), edge(bend), end],
                }}
                transition={{
                  duration: reduced ? 0 : intro ? 0.975 : 0.8,
                  delay: intro ? 0.97 + i * 0.059 : 0,
                  ease: ['easeIn', 'easeOut'],
                }}
              />
            );
          })}
        </svg>
        <div className="ps-brand">
          <PaperStackLogo />
          <span>PaperStack</span>
        </div>
        {!launch && (
          <>
            <div className="ps-auth-action">{action}</div>
            <div className="ps-greeting" key={mode}>
              <h1>{title}</h1>
              {subtitle && <p>{subtitle}</p>}
            </div>
            <div className="ps-fields">{children}</div>
          </>
        )}
      </div>
    </Container>
  );
}
