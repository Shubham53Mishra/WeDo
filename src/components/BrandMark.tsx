import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@/context/ThemeContext';

/** The stroke every tick in the app is drawn with. Two of them side by side make the WeDo "W". */
const TICK = 'M3 13 L10 23 L21 3';

/** WeDo mark: two ticks that read as a W. */
export function BrandMark({ width = 48, first, second }: { width?: number; first?: string; second?: string }) {
  const { colors } = useTheme();
  return (
    <Svg width={width} height={width * (29.2 / 45)} viewBox="-1 -1 45 29.2" fill="none">
      <Path d={TICK} stroke={first ?? colors.panel} strokeWidth={5} strokeLinecap="square" strokeLinejoin="miter" />
      <Path
        d={TICK}
        transform="translate(19 0)"
        stroke={second ?? colors.text}
        strokeWidth={5}
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </Svg>
  );
}

/** A single tick from the mark, used inside checkboxes. */
export function Tick({ size = 12, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="-1 -1 26 29.2" fill="none">
      <Path d={TICK} stroke={color} strokeWidth={5} strokeLinecap="square" strokeLinejoin="miter" />
    </Svg>
  );
}
