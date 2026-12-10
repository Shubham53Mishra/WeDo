import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { useTheme } from '@/context/ThemeContext';
import { AppText } from '../ui/AppText';

interface Props {
  /** Values 0–100; null = no data for that point. */
  values: (number | null)[];
  labels: string[];
  height?: number;
}

/** Smooth area line chart with 0/50/100% guide lines (Task Completion card). */
export function LineChart({ values, labels, height = 150 }: Props) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const axisW = 34;
  const padTop = 8;
  const chartW = Math.max(0, width - axisW);
  const chartH = height - padTop - 6;

  // Carry the previous value forward so gaps don't drop to 0.
  let last = 0;
  const filled = values.map((v) => (v == null ? last : (last = v)));
  const pts = filled.map((v, i) => ({
    x: axisW + (filled.length > 1 ? (i / (filled.length - 1)) * (chartW - 8) + 4 : chartW / 2),
    y: padTop + chartH - (v / 100) * chartH,
  }));

  let line = '';
  pts.forEach((p, i) => {
    if (i === 0) line = `M ${p.x} ${p.y}`;
    else {
      const prev = pts[i - 1];
      const cx = (prev.x + p.x) / 2;
      line += ` C ${cx} ${prev.y}, ${cx} ${p.y}, ${p.x} ${p.y}`;
    }
  });
  const area = pts.length
    ? `${line} L ${pts[pts.length - 1].x} ${padTop + chartH} L ${pts[0].x} ${padTop + chartH} Z`
    : '';

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id="area" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.primary} stopOpacity={0.28} />
              <Stop offset="1" stopColor={colors.primary} stopOpacity={0.02} />
            </LinearGradient>
          </Defs>
          {[0, 50, 100].map((g) => {
            const y = padTop + chartH - (g / 100) * chartH;
            return (
              <Line key={g} x1={axisW} x2={width} y1={y} y2={y} stroke={colors.border} strokeDasharray="4 4" />
            );
          })}
          <Path d={area} fill="url(#area)" />
          <Path d={line} stroke={colors.primary} strokeWidth={2.5} fill="none" />
          {pts.map((p, i) => (
            <Circle key={i} cx={p.x} cy={p.y} r={3.5} fill={colors.surface} stroke={colors.primary} strokeWidth={2} />
          ))}
        </Svg>
      )}
      {/* Y axis labels */}
      {width > 0 &&
        [100, 50, 0].map((g) => (
          <AppText
            key={g}
            size={10}
            tone="muted"
            style={{ position: 'absolute', left: 0, top: padTop + chartH - (g / 100) * chartH - 7 }}
          >
            {g}%
          </AppText>
        ))}
      <View style={{ flexDirection: 'row', marginLeft: axisW, marginTop: 4 }}>
        {labels.map((l) => (
          <AppText key={l} size={10} tone="muted" align="center" style={{ flex: 1 }}>
            {l}
          </AppText>
        ))}
      </View>
    </View>
  );
}
