export interface CardTheme {
  id: 'midnight' | 'indigo' | 'paper';
  name: string;
  base: string;
  mesh: string;
  ink: string;
  accent: string;
  line: string;
  frame: string;
  frameSoft: string;
  footer: string;
  footerInk: string;
  sheen: string;
  grain: number;
  grainBlend: 'overlay' | 'multiply';
  vignette: string;
  avatarBg: string;
  ring: string;
}

export const REST_TILT = { x: 0.46, y: -0.2 };

export const CARD_THEMES: CardTheme[] = [
  {
    id: 'midnight',
    name: 'Midnight',
    base: '#08111D',
    mesh: [
      'radial-gradient(ellipse 92% 58% at 112% -8%, rgba(79,70,229,0.95), transparent 54%)',
      'radial-gradient(ellipse 74% 50% at -12% 108%, rgba(16,48,112,0.95), transparent 52%)',
      'radial-gradient(ellipse 46% 32% at 74% 76%, rgba(214,170,92,0.42), transparent 64%)',
      'radial-gradient(ellipse 38% 28% at 16% 36%, rgba(88,110,220,0.4), transparent 62%)',
      'linear-gradient(165deg, #142844 0%, #08111D 48%, #0B1A30 100%)',
    ].join(', '),
    ink: '#F6F1E6',
    accent: '#E8C98A',
    line: 'rgba(246,241,230,0.22)',
    frame: 'rgba(232,201,138,0.55)',
    frameSoft: 'rgba(255,255,255,0.22)',
    footer: '#050910',
    footerInk: '#F6F1E6',
    sheen: 'linear-gradient(118deg, transparent 30%, rgba(255,255,255,0.16) 42%, rgba(255,236,190,0.55) 49%, rgba(210,225,255,0.42) 55%, rgba(255,255,255,0.08) 63%, transparent 74%)',
    grain: 0.32,
    grainBlend: 'overlay',
    vignette: 'inset 0 0 180px rgba(0,0,0,0.42)',
    avatarBg: '#10203A',
    ring: 'conic-gradient(from 140deg, #F8E7C0, #FFFFFF, #C5D4FF, #E4C07A, #F8E7C0)',
  },
  {
    id: 'indigo',
    name: 'Indigo',
    base: '#140E32',
    mesh: [
      'radial-gradient(ellipse 88% 56% at 100% -6%, rgba(124,132,255,0.98), transparent 52%)',
      'radial-gradient(ellipse 70% 48% at -8% 104%, rgba(79,70,229,0.9), transparent 54%)',
      'radial-gradient(ellipse 42% 34% at 68% 72%, rgba(255,176,214,0.38), transparent 62%)',
      'radial-gradient(ellipse 34% 26% at 18% 32%, rgba(255,220,170,0.28), transparent 64%)',
      'linear-gradient(158deg, #2C2078 0%, #16103C 50%, #0E0A24 100%)',
    ].join(', '),
    ink: '#F7F4FF',
    accent: '#F3D7B0',
    line: 'rgba(247,244,255,0.22)',
    frame: 'rgba(243,215,176,0.5)',
    frameSoft: 'rgba(255,255,255,0.28)',
    footer: '#090714',
    footerInk: '#F7F4FF',
    sheen: 'linear-gradient(112deg, transparent 24%, rgba(255,255,255,0.2) 38%, rgba(255,228,186,0.7) 46%, rgba(198,214,255,0.62) 53%, rgba(255,186,220,0.5) 59%, transparent 72%)',
    grain: 0.28,
    grainBlend: 'overlay',
    vignette: 'inset 0 0 160px rgba(0,0,0,0.38)',
    avatarBg: '#241A58',
    ring: 'conic-gradient(from 80deg, #FFFFFF, #D7C4FF, #FFE0B0, #BFD4FF, #FFFFFF)',
  },
  {
    id: 'paper',
    name: 'Paper',
    base: '#E7D3B0',
    mesh: [
      'radial-gradient(ellipse 86% 52% at 100% 0%, rgba(255,248,236,0.98), transparent 50%)',
      'radial-gradient(ellipse 64% 42% at 0% 100%, rgba(176,124,58,0.42), transparent 56%)',
      'radial-gradient(ellipse 40% 30% at 78% 68%, rgba(30,58,138,0.1), transparent 64%)',
      'linear-gradient(165deg, #F6E7CC 0%, #E6CFAE 46%, #D4B88C 100%)',
    ].join(', '),
    ink: '#0A2540',
    accent: '#1E3A8A',
    line: 'rgba(10,37,64,0.16)',
    frame: 'rgba(138,96,32,0.55)',
    frameSoft: 'rgba(255,255,255,0.7)',
    footer: '#0A2540',
    footerInk: '#F6F1E6',
    sheen: 'linear-gradient(118deg, transparent 30%, rgba(255,255,255,0.35) 44%, rgba(90,60,20,0.18) 52%, rgba(255,255,255,0.55) 58%, transparent 70%)',
    grain: 0.16,
    grainBlend: 'multiply',
    vignette: 'inset 0 0 90px rgba(90,52,16,0.12)',
    avatarBg: '#F3E4C8',
    ring: 'conic-gradient(from 160deg, #FFF8EC, #E7C98A, #FFFFFF, #C9B48A, #FFF8EC)',
  },
];

export const CARD_NOISE = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>",
)}")`;
