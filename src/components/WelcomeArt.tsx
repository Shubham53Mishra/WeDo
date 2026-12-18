import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

/**
 * The Welcome screen's illustration, drawn for the coral hero in both themes: a phone with the day's
 * plan, a calendar card, a goal chip and the Daily Planner's sun. Vector, so it stays sharp on every
 * screen density; brand colours are fixed because the hero is always coral.
 */
const AUBERGINE = '#3D0B38';
const DEEP = '#2E0729';
const CORAL = '#FF5C49';
const BLUSH = '#FFE6E2';
const LINE = '#E2D3DE';
const WHITE = '#FFFFFF';

/** The tick every check in the app is drawn with. */
const TICK = 'M3 13 L10 23 L21 3';

const RATIO = 280 / 320;

function Row({ y, done, width }: { y: number; done: boolean; width: number }) {
  return (
    <G>
      {done ? (
        <>
          <Rect x={114} y={y} width={18} height={18} rx={5} fill={CORAL} />
          <Path d={TICK} transform={`translate(117.5 ${y + 3.2}) scale(0.48)`} stroke={WHITE} strokeWidth={5} fill="none" strokeLinecap="square" />
        </>
      ) : (
        <Rect x={115} y={y + 1} width={16} height={16} rx={4.5} fill="none" stroke={LINE} strokeWidth={2} />
      )}
      <Rect x={140} y={y + 2} width={width} height={6} rx={3} fill={AUBERGINE} opacity={done ? 0.3 : 0.9} />
      <Rect x={140} y={y + 12} width={width * 0.55} height={4} rx={2} fill={LINE} />
    </G>
  );
}

function Sparkle({ x, y, size, opacity = 0.9 }: { x: number; y: number; size: number; opacity?: number }) {
  const s = size;
  return (
    <Path
      d={`M${x} ${y - s} Q${x} ${y} ${x + s} ${y} Q${x} ${y} ${x} ${y + s} Q${x} ${y} ${x - s} ${y} Q${x} ${y} ${x} ${y - s} Z`}
      fill={WHITE}
      opacity={opacity}
    />
  );
}

export function WelcomeArt({ width }: { width: number }) {
  return (
    <Svg width={width} height={width * RATIO} viewBox="0 0 320 280" accessible={false}>
      {/* Soft light behind the scene */}
      <Circle cx={160} cy={150} r={122} fill={WHITE} opacity={0.14} />
      <Circle cx={160} cy={150} r={88} fill={WHITE} opacity={0.12} />
      <Path d={TICK} transform="translate(18 26) scale(2.1)" stroke={WHITE} strokeWidth={5} fill="none" opacity={0.16} strokeLinecap="square" />

      {/* The Daily Planner's sun */}
      <G>
        {Array.from({ length: 8 }, (_, i) => {
          const a = (i * Math.PI) / 4;
          return (
            <Path
              key={i}
              d={`M${258 + Math.cos(a) * 30} ${58 + Math.sin(a) * 30} L${258 + Math.cos(a) * 38} ${58 + Math.sin(a) * 38}`}
              stroke={WHITE}
              strokeWidth={4}
              strokeLinecap="round"
              opacity={0.85}
            />
          );
        })}
        <Circle cx={258} cy={58} r={22} fill={BLUSH} />
        <Circle cx={258} cy={58} r={14} fill={WHITE} />
      </G>

      {/* Phone with today's plan */}
      <G transform="rotate(-6 160 150)">
        <Rect x={98} y={60} width={136} height={196} rx={24} fill={DEEP} opacity={0.22} />
        <Rect x={92} y={52} width={136} height={196} rx={24} fill={AUBERGINE} />
        <Rect x={102} y={66} width={116} height={170} rx={15} fill={WHITE} />
        <Rect x={140} y={57} width={40} height={4} rx={2} fill={WHITE} opacity={0.3} />
        <Rect x={114} y={80} width={56} height={9} rx={4.5} fill={DEEP} />
        <Rect x={114} y={95} width={36} height={6} rx={3} fill={LINE} />
        <Circle cx={200} cy={88} r={9} fill={BLUSH} />
        <Circle cx={200} cy={88} r={4} fill={CORAL} />
        <Rect x={114} y={112} width={92} height={8} rx={4} fill={BLUSH} />
        <Rect x={114} y={112} width={60} height={8} rx={4} fill={CORAL} />
        <Row y={134} done width={58} />
        <Row y={164} done width={50} />
        <Row y={194} done={false} width={62} />
      </G>

      {/* Calendar card */}
      <G transform="rotate(-10 70 158)">
        <Rect x={38} y={126} width={70} height={76} rx={16} fill={DEEP} opacity={0.2} />
        <Rect x={33} y={119} width={70} height={76} rx={16} fill={WHITE} />
        <Path d="M33 135 a16 16 0 0 1 16 -16 h38 a16 16 0 0 1 16 16 v6 h-70 Z" fill={AUBERGINE} />
        <Circle cx={52} cy={130} r={2.5} fill={WHITE} opacity={0.7} />
        <Circle cx={84} cy={130} r={2.5} fill={WHITE} opacity={0.7} />
        {[0, 1, 2].map((r) =>
          [0, 1, 2].map((c) => (
            <Circle
              key={`${r}-${c}`}
              cx={50 + c * 18}
              cy={156 + r * 14}
              r={r === 1 && c === 1 ? 6 : 3.5}
              fill={r === 1 && c === 1 ? CORAL : LINE}
            />
          )),
        )}
      </G>

      {/* Goal chip */}
      <G transform="rotate(6 254 210)">
        <Rect x={217} y={192} width={86} height={42} rx={21} fill={DEEP} opacity={0.22} />
        <Rect x={212} y={186} width={86} height={42} rx={21} fill={DEEP} />
        <Circle cx={233} cy={207} r={12} fill={CORAL} />
        <Path d="M229 214 V200 M229 200 h9 l-2.5 4 l2.5 4 h-9" stroke={WHITE} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        <Rect x={252} y={200} width={34} height={5} rx={2.5} fill={WHITE} opacity={0.9} />
        <Rect x={252} y={210} width={22} height={4} rx={2} fill={WHITE} opacity={0.45} />
      </G>

      <Sparkle x={58} y={74} size={7} />
      <Sparkle x={290} y={140} size={5} opacity={0.75} />
      <Sparkle x={196} y={30} size={4} opacity={0.6} />
      <Sparkle x={40} y={236} size={5} opacity={0.6} />
    </Svg>
  );
}
