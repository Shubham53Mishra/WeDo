export type Palette = {
  primary: string;
  primarySoft: string;
  primaryTint: string;
  background: string;
  surface: string;
  surfaceAlt: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  navy: string;
  navySoft: string;
  onNavy: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  teal: string;
  tealSoft: string;
  pink: string;
  pinkSoft: string;
  orange: string;
  orangeSoft: string;
  blue: string;
  blueSoft: string;
  gray: string;
  shadow: string;
  overlay: string;
};

export const lightPalette: Palette = {
  primary: '#5B5CF0',
  primarySoft: '#ECECFE',
  primaryTint: '#F4F4FF',
  background: '#F7F8FC',
  surface: '#FFFFFF',
  surfaceAlt: '#F3F4FA',
  text: '#171A2C',
  textSecondary: '#5F6477',
  textMuted: '#9A9EB0',
  border: '#ECEEF4',
  navy: '#1B2341',
  navySoft: '#283153',
  onNavy: '#FFFFFF',
  success: '#22B07D',
  successSoft: '#E3F6EE',
  warning: '#F2A93B',
  warningSoft: '#FEF3E0',
  danger: '#F0526B',
  dangerSoft: '#FDE8EC',
  teal: '#2BB8A3',
  tealSoft: '#E2F6F2',
  pink: '#EE5FAE',
  pinkSoft: '#FCE8F3',
  orange: '#F59E3B',
  orangeSoft: '#FFF1E2',
  blue: '#3B8BF6',
  blueSoft: '#E5F0FE',
  gray: '#C9CCD6',
  shadow: '#5B5CF0',
  overlay: 'rgba(17, 20, 40, 0.45)',
};

export const darkPalette: Palette = {
  ...lightPalette,
  primary: '#7172F7',
  primarySoft: '#2A2C55',
  primaryTint: '#1E2040',
  background: '#0E1120',
  surface: '#181C30',
  surfaceAlt: '#20253C',
  text: '#F2F3F8',
  textSecondary: '#B4B8CC',
  textMuted: '#7D8299',
  border: '#272C44',
  navy: '#161B33',
  navySoft: '#232A48',
  successSoft: '#163A30',
  warningSoft: '#3A2F1A',
  dangerSoft: '#3D1D26',
  tealSoft: '#153833',
  pinkSoft: '#3B1D31',
  orangeSoft: '#3B2A17',
  blueSoft: '#182B47',
  gray: '#4A4F66',
  shadow: '#000000',
  overlay: 'rgba(0, 0, 0, 0.6)',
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
      return { solid: p.primary, soft: p.primarySoft };
  }
}
