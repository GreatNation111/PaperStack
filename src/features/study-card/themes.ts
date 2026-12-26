import { FOLD } from './fold';

export interface CardTheme {
  id: 'fold';
  name: string;
  base: string;
  ink: string;
  accent: string;
  line: string;
}
export const REST_TILT = { x: 0, y: 0 };
export const CARD_THEMES: CardTheme[] = [{ id: 'fold', name: 'The Fold', ...FOLD }];
