import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { View } from 'react-native';

interface Props {
  icon: string;
  color: string;
  background: string;
  size?: number;
  round?: boolean;
  /** Use MaterialCommunityIcons instead of Feather. */
  mci?: boolean;
}

/** Tinted square/circle with a coloured icon (stat cards, quick actions, goals, notes). */
export function IconTile({ icon, color, background, size = 44, round, mci }: Props) {
  const iconSize = Math.round(size * 0.48);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: round ? size / 2 : size * 0.27,
        backgroundColor: background,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {mci ? (
        <MaterialCommunityIcons
          name={icon as keyof typeof MaterialCommunityIcons.glyphMap}
          size={iconSize}
          color={color}
        />
      ) : (
        <Feather name={icon as keyof typeof Feather.glyphMap} size={iconSize} color={color} />
      )}
    </View>
  );
}

/** Goal icon choices (MaterialCommunityIcons names). */
export const GOAL_ICONS = [
  'school',
  'dumbbell',
  'hand-coin',
  'airplane',
  'book-open-variant',
  'heart-pulse',
  'briefcase',
  'flag',
  'meditation',
  'palette',
] as const;
