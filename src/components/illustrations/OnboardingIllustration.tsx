import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

/**
 * Vector take on the reference's hero: a person working at a laptop with floating
 * dashboard cards (chart, checklist, list), a plant and a mug.
 */
export function OnboardingIllustration({ width = 320 }: { width?: number }) {
  const height = width * (270 / 320);
  return (
    <Svg width={width} height={height} viewBox="0 0 320 270">
      <Defs>
        <LinearGradient id="card" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#7C7DF8" />
          <Stop offset="1" stopColor="#5B5CF0" />
        </LinearGradient>
        <LinearGradient id="desk" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#E9EAFB" />
          <Stop offset="1" stopColor="#D9DBF5" />
        </LinearGradient>
        <LinearGradient id="screen" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#F4F5FF" />
          <Stop offset="1" stopColor="#E3E5FD" />
        </LinearGradient>
        <LinearGradient id="shirt" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#2B3358" />
          <Stop offset="1" stopColor="#1B2341" />
        </LinearGradient>
      </Defs>

      {/* soft backdrop blobs */}
      <Circle cx="250" cy="90" r="70" fill="#E6E7FD" opacity={0.7} />
      <Circle cx="70" cy="150" r="60" fill="#EEEFFE" opacity={0.8} />

      {/* plant */}
      <G>
        <Path d="M292 170 C 280 140, 300 120, 306 100 C 312 125, 304 150, 296 172 Z" fill="#4CB58B" />
        <Path d="M296 172 C 310 150, 318 140, 320 128 C 322 150, 312 165, 300 176 Z" fill="#3A9E77" />
        <Path d="M288 175 C 270 160, 266 140, 270 125 C 282 140, 290 155, 292 176 Z" fill="#5CC79C" />
        <Rect x="282" y="172" width="28" height="26" rx="6" fill="#F3F4FB" />
      </G>

      {/* floating chart card */}
      <G>
        <Rect x="196" y="32" width="72" height="56" rx="10" fill="#FFFFFF" />
        <Rect x="206" y="62" width="7" height="16" rx="2" fill="#B9BAFB" />
        <Rect x="217" y="54" width="7" height="24" rx="2" fill="#8E8FF8" />
        <Rect x="228" y="46" width="7" height="32" rx="2" fill="#5B5CF0" />
        <Rect x="239" y="58" width="7" height="20" rx="2" fill="#8E8FF8" />
        <Rect x="250" y="42" width="7" height="36" rx="2" fill="#5B5CF0" />
        <Rect x="206" y="40" width="18" height="4" rx="2" fill="#D9DAFB" />
      </G>
      {/* floating list card */}
      <G>
        <Rect x="150" y="52" width="40" height="40" rx="9" fill="url(#card)" />
        <Rect x="158" y="62" width="24" height="4" rx="2" fill="#FFFFFF" opacity={0.9} />
        <Rect x="158" y="70" width="18" height="4" rx="2" fill="#FFFFFF" opacity={0.7} />
        <Rect x="158" y="78" width="22" height="4" rx="2" fill="#FFFFFF" opacity={0.7} />
      </G>
      {/* floating check card */}
      <G>
        <Rect x="150" y="100" width="30" height="30" rx="8" fill="#FFFFFF" />
        <Rect x="156" y="106" width="18" height="18" rx="5" fill="#5B5CF0" />
        <Path d="M160 115 l4 4 l7 -8" stroke="#FFFFFF" strokeWidth={2.4} fill="none" strokeLinecap="round" />
      </G>

      {/* desk */}
      <Rect x="40" y="196" width="280" height="14" rx="7" fill="url(#desk)" />
      <Rect x="40" y="208" width="280" height="62" fill="#EEF0FC" opacity={0.6} />

      {/* laptop */}
      <G>
        <Path d="M176 120 L268 128 L262 194 L170 188 Z" fill="#2A2F45" />
        <Path d="M181 126 L262 133 L257 188 L176 182 Z" fill="url(#screen)" />
        <Rect x="188" y="140" width="40" height="5" rx="2.5" fill="#B9BAFB" transform="rotate(5 188 140)" />
        <Rect x="187" y="152" width="58" height="4" rx="2" fill="#D3D4FB" transform="rotate(5 187 152)" />
        <Rect x="186" y="162" width="50" height="4" rx="2" fill="#D3D4FB" transform="rotate(5 186 162)" />
        <Rect x="185" y="172" width="34" height="4" rx="2" fill="#8E8FF8" transform="rotate(5 185 172)" />
        <Path d="M150 194 L270 196 L262 202 L158 200 Z" fill="#3A4060" />
      </G>

      {/* mug */}
      <G>
        <Rect x="270" y="176" width="20" height="22" rx="4" fill="#1F2740" />
        <Path d="M290 181 q8 0 8 7 q0 7 -8 7" stroke="#1F2740" strokeWidth={3} fill="none" />
      </G>

      {/* chair */}
      <Rect x="54" y="150" width="62" height="92" rx="22" fill="#7C7DF8" />
      <Rect x="62" y="236" width="46" height="10" rx="5" fill="#5B5CF0" />

      {/* person (seen from behind-left) */}
      <G>
        {/* torso */}
        <Path d="M74 198 C 70 160, 86 136, 112 134 C 138 132, 150 152, 150 178 L 150 206 L 78 206 Z" fill="url(#shirt)" />
        {/* arm reaching to laptop */}
        <Path d="M130 156 C 146 160, 160 172, 170 184 L 164 192 C 150 184, 136 176, 124 172 Z" fill="#2B3358" />
        <Ellipse cx="170" cy="188" rx="8" ry="6" fill="#E8B596" />
        {/* neck */}
        <Rect x="104" y="118" width="16" height="18" rx="6" fill="#D9A283" />
        {/* head */}
        <Circle cx="114" cy="104" r="24" fill="#E8B596" />
        {/* ear */}
        <Ellipse cx="128" cy="108" rx="4" ry="6" fill="#D9A283" />
        {/* hair */}
        <Path
          d="M90 104 C 86 80, 104 70, 118 72 C 132 70, 144 82, 138 98 C 134 92, 128 90, 124 96 C 122 88, 112 90, 108 96 C 104 92, 96 96, 96 112 Z"
          fill="#1E2236"
        />
        <Path d="M92 112 C 90 120, 96 128, 104 128 L 104 118 Z" fill="#1E2236" />
        {/* legs */}
        <Path d="M84 204 L 150 204 L 156 236 L 140 238 L 132 216 L 90 220 Z" fill="#3A4366" />
      </G>
    </Svg>
  );
}
