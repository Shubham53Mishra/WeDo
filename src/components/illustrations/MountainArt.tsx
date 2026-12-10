import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

/** Mountain peak with a pink flag, used in the Goals "Build a Better You" banner. */
export function MountainArt({ width = 150, height = 96 }: { width?: number; height?: number }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 150 96">
      <Defs>
        <LinearGradient id="m1" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#B8B9FF" />
          <Stop offset="1" stopColor="#5B5CF0" />
        </LinearGradient>
        <LinearGradient id="m2" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#8D8EFA" />
          <Stop offset="1" stopColor="#3E3FB8" />
        </LinearGradient>
      </Defs>
      <Circle cx="30" cy="26" r="2" fill="#FFFFFF" opacity={0.6} />
      <Circle cx="58" cy="12" r="1.5" fill="#FFFFFF" opacity={0.5} />
      <Circle cx="132" cy="30" r="1.5" fill="#FFFFFF" opacity={0.5} />
      {/* back mountain */}
      <Path d="M60 96 L105 40 L150 96 Z" fill="url(#m2)" opacity={0.8} />
      {/* front mountain */}
      <Path d="M20 96 L84 26 L140 96 Z" fill="url(#m1)" />
      {/* snow cap */}
      <Path d="M84 26 L96 40 L90 38 L86 44 L80 38 L74 42 Z" fill="#FFFFFF" />
      {/* shadow face */}
      <Path d="M84 26 L140 96 L96 96 Z" fill="#3E3FB8" opacity={0.35} />
      {/* flag */}
      <Path d="M84 27 L84 4" stroke="#FFFFFF" strokeWidth={1.8} />
      <Path d="M84 4 L102 9 L84 15 Z" fill="#EE5FAE" />
    </Svg>
  );
}
