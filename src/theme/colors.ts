/**
 * WeDo palette: coral and aubergine on clean white, or on deep aubergine in dark mode.
 * Coral marks what is live; everything else stays quiet. Text pairings meet WCAG AA in both themes.
 */
export type Palette = {
  /** Links and focus. */
  primary: string;
  onPrimary: string;
  primarySoft: string;
  background: string;
  surface: string;
  surfaceAlt: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  /** Main buttons and selected controls. */
  ink: string;
  onInk: string;
  /** Coral: the one focus block on a screen, progress, ticks and the + button. */
  panel: string;
  /** Pale coral, for tinted blocks. */
  panelSoft: string;
  onPanel: string;
  onPanelMuted: string;
  panelTrack: string;
  /** Success messages and low priority. */
  success: string;
  successSoft: string;
  /** Errors, overdue and destructive actions. */
  danger: string;
  dangerSoft: string;
  orange: string;
  orangeSoft: string;
  /** teal, pink, blue and orange are colours people can pick for goals, notes and events. */
  teal: string;
  tealSoft: string;
  pink: string;
  pinkSoft: string;
  blue: string;
  blueSoft: string;
  gray: string;
  overlay: string;
};

export const lightPalette: Palette = {
  primary: '#3D0B38',
  onPrimary: '#FFFFFF',
  primarySoft: '#F6EFF4',
  background: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceAlt: '#F6EFF4',
  text: '#260823',
  textSecondary: '#67505F',
  textMuted: '#756070',
  border: '#E2D3DE',
  ink: '#3D0B38',
  onInk: '#FFFFFF',
  panel: '#FF5C49',
  panelSoft: '#FFE6E2',
  onPanel: '#2E0729',
  onPanelMuted: '#430D30',
  panelTrack: '#E23F2D',
  success: '#187344',
  successSoft: '#DDF3E6',
  danger: '#B8102B',
  dangerSoft: '#FDE8EA',
  orange: '#964900',
  orangeSoft: '#FFEBD3',
  teal: '#0A7468',
  tealSoft: '#D9F3EF',
  pink: '#B0246F',
  pinkSoft: '#FBE1EF',
  blue: '#2559C7',
  blueSoft: '#E0E9FD',
  gray: '#8F7A89',
  overlay: 'rgba(38, 8, 35, 0.5)',
};

export const darkPalette: Palette = {
  primary: '#FFA396',
  onPrimary: '#2E0729',
  primarySoft: '#341630',
  background: '#1C0719',
  surface: '#1C0719',
  surfaceAlt: '#341630',
  text: '#FCF4FA',
  textSecondary: '#D0B8CB',
  textMuted: '#B79DB1',
  border: '#4C2A47',
  ink: '#FF5C49',
  onInk: '#2E0729',
  panel: '#FF5C49',
  panelSoft: '#4F1B27',
  onPanel: '#2E0729',
  onPanelMuted: '#430D30',
  panelTrack: '#E23F2D',
  success: '#6FD39B',
  successSoft: '#143625',
  danger: '#FF9DA4',
  dangerSoft: '#4A1426',
  orange: '#FFB066',
  orangeSoft: '#43270F',
  teal: '#5FD0C2',
  tealSoft: '#103A36',
  pink: '#FF8FC4',
  pinkSoft: '#4A1736',
  blue: '#8FB0FF',
  blueSoft: '#1E2A52',
  gray: '#8E7488',
  overlay: 'rgba(12, 2, 11, 0.7)',
};

/** Accent colours users can pick for notes, goals and events. */
export const accentKeys = ['primary', 'blue', 'teal', 'warning', 'pink', 'gray'] as const;
export type AccentKey = (typeof accentKeys)[number];

export function accentColor(p: Palette, key: AccentKey | string | undefined) {
  switch (key) {
    case 'blue':
      return { solid: p.blue, soft: p.blueSoft };
    case 'teal':
      return { solid: p.teal, soft: p.tealSoft };
    case 'warning':
    case 'orange':
      return { solid: p.orange, soft: p.orangeSoft };
    case 'pink':
      return { solid: p.pink, soft: p.pinkSoft };
    case 'gray':
      return { solid: p.textMuted, soft: p.surfaceAlt };
    case 'success':
      return { solid: p.success, soft: p.successSoft };
    case 'danger':
      return { solid: p.danger, soft: p.dangerSoft };
    default:
      return { solid: p.panel, soft: p.panelSoft }; // 'primary' is the brand coral
  }
}
