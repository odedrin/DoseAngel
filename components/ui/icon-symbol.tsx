// Fallback for using MaterialIcons on Android and web.

import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { SFSymbol, SymbolWeight } from 'expo-symbols';
import { ComponentProps } from 'react';
import { type ColorValue, type StyleProp, type TextStyle } from 'react-native';

// expo-symbols' SymbolViewProps['name'] also accepts a per-platform
// { ios?, android?, web? } object rather than a plain symbol name, which
// can't be used as a Record key type, so the plain-string SFSymbol type is
// used instead: MAPPING's keys are always plain symbol names.
type IconMapping = Partial<Record<SFSymbol, ComponentProps<typeof MaterialIcons>['name']>>;

/**
 * Add your SF Symbols to Material Icons mappings here.
 * - see Material Icons in the [Icons Directory](https://icons.expo.fyi).
 * - see SF Symbols in the [SF Symbols](https://developer.apple.com/sf-symbols/) app.
 */
const MAPPING = {
  'house.fill': 'home',
  'paperplane.fill': 'send',
  'chevron.left.forwardslash.chevron.right': 'code',
  'chevron.right': 'chevron-right',
  'stopwatch.fill': 'timer',
  'waveform.path.ecg': 'show-chart',
  'calendar': 'calendar-today',
  'slider.horizontal.3': 'tune',
  'gearshape.fill': 'settings',
  'exclamationmark.triangle.fill': 'warning',
  'book.fill': 'menu-book',
  'magnifyingglass': 'search',
  'plus.magnifyingglass': 'zoom-in',
  'minus.magnifyingglass': 'zoom-out',
  'eye': 'visibility',
  'eye.slash': 'visibility-off',
  'trash.fill': 'delete',
  'pencil': 'edit',
} as const satisfies IconMapping;

/**
 * Only the names actually in MAPPING. Deriving this from the table rather
 * than from SFSymbol matters: iOS passes the symbol name straight to the
 * system, so an unmapped name renders there and silently renders *nothing*
 * on Android. Typing it this way turns that into a compile error.
 */
type IconSymbolName = keyof typeof MAPPING;

/**
 * An icon component that uses native SF Symbols on iOS, and Material Icons on Android and web.
 * This ensures a consistent look across platforms, and optimal resource usage.
 * Icon `name`s are based on SF Symbols and require manual mapping to Material Icons.
 */
export function IconSymbol({
  name,
  size = 24,
  color,
  style,
}: {
  name: IconSymbolName;
  size?: number;
  color: ColorValue;
  style?: StyleProp<TextStyle>;
  weight?: SymbolWeight;
}) {
  // RN 0.88's ColorValue also admits null and processed-color numbers;
  // MaterialIcons takes neither, so narrow to what it accepts.
  const iconColor = color == null || typeof color === 'number' ? undefined : color;
  return <MaterialIcons color={iconColor} size={size} name={MAPPING[name]} style={style} />;
}
