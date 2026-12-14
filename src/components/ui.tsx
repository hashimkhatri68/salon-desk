import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, LayoutChangeEvent, Linking, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleProp, StyleSheet, TextInput, TextInputProps, TextStyle, useWindowDimensions, View, ViewStyle } from 'react-native';
import { Text } from '@/components/Text';
import { tr, useDirection, useLang } from '@/i18n';
import { withBrandFont } from '@/lib/fonts';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import { PinnedHeaderContext } from '@/components/pinnedHeader';
import { APP_VERSION } from '@/lib/version';
import { colors, font, metricColor, radius, shadow, space, statusStyle, tint } from '@/theme';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

/** Tablet-aware: content is centred and capped in width on big screens. */
export function useLayout() {
  const { width, height } = useWindowDimensions();
  const isTablet = Math.min(width, height) >= 600;
  const contentWidth = Math.min(width, isTablet ? 1100 : width);
  return { width, height, isTablet, contentWidth, columns: width >= 900 ? 4 : width >= 600 ? 3 : 2 };
}

export function Screen({
  children, scroll = true, refreshing, onRefresh, padded = true, edges = ['top'], footer, dark,
}: {
  children: React.ReactNode; scroll?: boolean; refreshing?: boolean; onRefresh?: () => void;
  padded?: boolean; edges?: ('top' | 'bottom')[]; footer?: React.ReactNode;
  /** navy page with no cream band (welcome page) */
  dark?: string;
}) {
  const { contentWidth } = useLayout();
  const pinned = React.useContext(PinnedHeaderContext);
  const insets = useSafeAreaInsets();
  if (pinned) edges = edges.filter((e) => e !== 'top');
  // Keep the end of the page and any footer clear of the phone's navigation bar / home indicator.
  // (Inside the tabs, the tab bar already does this.)
  const inTabs = React.useContext(BottomTabBarHeightContext) !== undefined;
  const bottomGap = edges.includes('bottom') || inTabs ? 0 : insets.bottom;
  const inner = (
    <View>
      {padded && !dark && <View pointerEvents="none" style={styles.band} />}
      <View style={[{ width: contentWidth, alignSelf: 'center' }, padded && { padding: space(4) }]}>{children}</View>
    </View>
  );
  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: dark ?? colors.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {scroll ? (
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={{ paddingBottom: space(10) + bottomGap }}
            refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}
          >
            {inner}
          </ScrollView>
        ) : (
          <View style={{ flex: 1 }}>{inner}</View>
        )}
        {footer ? <View style={{ paddingBottom: bottomGap, backgroundColor: colors.card }}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function H1({ children, style, numberOfLines }: { children: React.ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  return <Text numberOfLines={numberOfLines} style={[styles.h1, style]}>{children}</Text>;
}
export function H2({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.h2, style]}>{children}</Text>;
}
export function Label({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.label, style]}>{children}</Text>;
}
export function Body({ children, style, numberOfLines }: { children: React.ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  return <Text numberOfLines={numberOfLines} style={[styles.body, style]}>{children}</Text>;
}
export function Muted({ children, style, numberOfLines }: { children: React.ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  return <Text numberOfLines={numberOfLines} style={[styles.muted, style]}>{children}</Text>;
}

export function Card({ children, style, onPress }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }, style]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Row({ children, style, gap = 8 }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Spacer({ h = 12 }: { h?: number }) {
  return <View style={{ height: h }} />;
}

export function Divider() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginVertical: space(2) }} />;
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
export function Button({
  title, onPress, variant = 'primary', icon, disabled, loading, size = 'lg', style,
}: {
  title: string; onPress?: () => void; variant?: ButtonVariant; icon?: IconName; disabled?: boolean;
  loading?: boolean; size?: 'md' | 'lg'; style?: StyleProp<ViewStyle>;
}) {
  const v = {
    primary: { bg: colors.primary, fg: '#fff', border: colors.primary },
    success: { bg: colors.gold, fg: colors.primary, border: colors.gold },
    secondary: { bg: colors.card, fg: colors.primary, border: colors.line },
    ghost: { bg: 'transparent', fg: colors.primary, border: 'transparent' },
    danger: { bg: colors.dangerSoft, fg: colors.danger, border: colors.dangerSoft },
  }[variant];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: v.bg, borderColor: v.border, minHeight: size === 'lg' ? 54 : 42, opacity: off ? 0.5 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.fg} />
      ) : (
        <Row gap={8} style={{ justifyContent: 'center' }}>
          {icon && <Ionicons name={icon} size={size === 'lg' ? 20 : 17} color={v.fg} />}
          <Text style={{ color: v.fg, fontSize: size === 'lg' ? 17 : 15, fontWeight: '700' }}>{title}</Text>
        </Row>
      )}
    </Pressable>
  );
}

export function IconButton({ icon, onPress, color = colors.primary, label }: { icon: IconName; onPress: () => void; color?: string; label: string }) {
  return (
    <Pressable accessibilityLabel={label} hitSlop={10} onPress={onPress} style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.6 }]}>
      <Ionicons name={icon} size={22} color={color} />
    </Pressable>
  );
}

export function Field({ label, hint, error, style, ...props }: TextInputProps & { label: string; hint?: string; error?: string | null }) {
  const lang = useLang();
  return (
    <View style={[{ marginBottom: space(3) }, style as StyleProp<ViewStyle>]}>
      <Label>{label}</Label>
      <TextInput placeholderTextColor={colors.muted} {...props} placeholder={props.placeholder ? tr(props.placeholder) : undefined} style={withBrandFont([styles.input, error ? { borderColor: colors.danger } : null], lang === 'ar')} />
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Muted style={{ marginTop: 4 }}>{hint}</Muted> : null}
    </View>
  );
}

export function Chip({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName }) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, selected && { backgroundColor: colors.primary, borderColor: colors.primary }]}
    >
      <Row gap={6}>
        {icon && <Ionicons name={icon} size={16} color={selected ? '#fff' : colors.inkSoft} />}
        <Text style={{ color: selected ? '#fff' : colors.ink, fontWeight: '600', fontSize: font.small }}>{label}</Text>
      </Row>
    </Pressable>
  );
}

export function Segmented<T extends string>({ options, value, onChange }: { options: { key: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={styles.segment}>
      {options.map((o) => (
        <Pressable key={o.key} onPress={() => onChange(o.key)} style={[styles.segmentItem, value === o.key && styles.segmentOn]}>
          <Text style={{ fontWeight: '700', fontSize: font.small, color: value === o.key ? colors.primary : colors.inkSoft }}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function KpiCard({ label, value, sub, icon, tone = 'primary', hero, color, style }: {
  label: string; value: string; sub?: string; icon?: IconName; tone?: 'primary' | 'accent' | 'warn' | 'ink';
  /** Solid coloured tile for the headline number. */
  hero?: boolean; color?: string; style?: StyleProp<ViewStyle>;
}) {
  const goldHero = tone === 'accent';
  const c = color ?? (icon && metricColor[icon as string]) ?? colors.primary;
  // Shrink long numbers to the card's real width so they never get cut off (web/iPhone has no auto-fit).
  const [cardW, setCardW] = useState(0);
  const fit = (base: number) => (cardW ? Math.max(13, Math.min(base, Math.floor((cardW - space(8)) / (value.length * 0.62)))) : base);
  const onCardLayout = (e: LayoutChangeEvent) => setCardW(e.nativeEvent.layout.width);
  if (hero) {
    const bg = goldHero ? colors.gold : colors.primary;
    const fg = goldHero ? colors.primary : '#fff';
    const fgSoft = goldHero ? 'rgba(5,15,46,0.8)' : 'rgba(255,255,255,0.85)';
    return (
      <View onLayout={onCardLayout} style={[styles.card, { padding: space(4), flex: 1, minWidth: 150, backgroundColor: bg, overflow: 'hidden' }, style]}>
        <View style={{ position: 'absolute', right: -45, top: -45, width: 110, height: 110, borderRadius: 55, borderWidth: 12, borderColor: goldHero ? 'rgba(255,255,255,0.25)' : tint(colors.gold, 0.35) }} />
        <Row gap={8}>
          {icon && (
            <View style={{ backgroundColor: goldHero ? colors.primary : colors.gold, borderRadius: 10, padding: 6 }}>
              <Ionicons name={icon} size={16} color={goldHero ? colors.gold : colors.primary} />
            </View>
          )}
          <Text style={{ flex: 1, color: goldHero ? colors.primary : colors.gold, fontSize: font.small, fontWeight: '700' }} numberOfLines={2}>{label}</Text>
        </Row>
        <Text adjustsFontSizeToFit numberOfLines={1} style={{ fontSize: fit(value.length > 14 ? 22 : 26), fontWeight: '800', color: fg, marginTop: space(2) }}>{value}</Text>
        {sub ? <Text style={{ marginTop: 2, color: fgSoft, fontSize: font.small }} numberOfLines={2}>{sub}</Text> : null}
      </View>
    );
  }
  return (
    <View onLayout={onCardLayout} style={[styles.card, { padding: space(4), flex: 1, minWidth: 150, borderWidth: 1, borderColor: tint(colors.gold, 0.35) }, style]}>
      <Row gap={8}>
        {icon && (
          <View style={{ backgroundColor: c, borderRadius: 10, padding: 6 }}>
            <Ionicons name={icon} size={16} color={colors.gold} />
          </View>
        )}
        <Muted style={{ flex: 1 }} numberOfLines={2}>{label}</Muted>
      </Row>
      <Text adjustsFontSizeToFit numberOfLines={1} style={{ fontSize: fit(value.length > 11 ? 18 : value.length > 9 ? 20 : 24), fontWeight: '800', color: colors.ink, marginTop: space(2) }}>{value}</Text>
      {sub ? <Muted style={{ marginTop: 2 }} numberOfLines={2}>{sub}</Muted> : null}
    </View>
  );
}

export function StatusPill({ status }: { status: string }) {
  const s = statusStyle[status] ?? statusStyle.unpaid;
  return (
    <View style={{ backgroundColor: s.bg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}>
      <Text style={{ color: s.fg, fontSize: font.tiny, fontWeight: '800' }}>{s.label.toUpperCase()}</Text>
    </View>
  );
}

export function EmptyState({ icon = 'receipt-outline', title, body }: { icon?: IconName; title: string; body?: string }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: space(10), paddingHorizontal: space(6) }}>
      <Ionicons name={icon} size={40} color={colors.muted} />
      <Body style={{ fontWeight: '700', marginTop: space(3), textAlign: 'center' }}>{title}</Body>
      {body ? <Muted style={{ textAlign: 'center', marginTop: 4 }}>{body}</Muted> : null}
    </View>
  );
}

export function ErrorBox({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <View style={{ backgroundColor: colors.dangerSoft, padding: space(3), borderRadius: radius.md, marginBottom: space(3) }}>
      <Text style={{ color: colors.danger, fontWeight: '600' }}>{message}</Text>
    </View>
  );
}

export function Loading() {
  return (
    <View style={{ padding: space(10), alignItems: 'center' }}>
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}

/** "Using the Salon24/7 platform" badge shown under each shop's name. */
export function PlatformBadge({ shopName, compact }: { shopName?: string; compact?: boolean }) {
  const h = compact ? 21 : 27;
  return (
    <Row gap={8} style={{ marginTop: compact ? 4 : 6 }}>
      <View style={{ backgroundColor: '#01072F', borderRadius: compact ? 6 : 8, paddingHorizontal: compact ? 5 : 6, paddingVertical: compact ? 2 : 3, borderWidth: 1, borderColor: tint(colors.gold, 0.6) }}>
        <Image source={require('../../assets/salon247-wordmark.png')} accessibilityLabel="Salon24/7"
          style={{ width: Math.round(h * 4.66), height: h }} resizeMode="contain" />
      </View>
      <Muted style={[{ flex: 1 }, compact && { fontSize: 13 }]} numberOfLines={2}>{shopName ? `${shopName}\n` : ''}Using the Salon24/7 platform</Muted>
    </Row>
  );
}

export function SectionHeader({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <Row style={{ justifyContent: 'space-between', marginTop: space(5), marginBottom: space(2) }}>
      <Row gap={8} style={{ flex: 1 }}>
        <View style={{ width: 5, height: 20, borderRadius: 3, backgroundColor: colors.gold }} />
        <H2 style={{ flex: 1 }}>{title}</H2>
      </Row>
      {action}
    </Row>
  );
}

export function ListRow({ title, subtitle, right, onPress, icon, iconColor }: {
  title: string; subtitle?: string; right?: React.ReactNode; onPress?: () => void; icon?: IconName; iconColor?: string;
}) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.listRow, pressed && { backgroundColor: colors.bg }]}>
      {icon && (
        <View style={{ backgroundColor: iconColor ?? colors.primary, width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginRight: space(3) }}>
          <Ionicons name={icon} size={19} color={colors.gold} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Body style={{ fontWeight: '600' }} numberOfLines={2}>{title}</Body>
        {subtitle ? <Muted numberOfLines={3}>{subtitle}</Muted> : null}
      </View>
      {right}
      {onPress && <Ionicons name="chevron-forward" size={18} color={colors.muted} style={{ marginLeft: 6 }} />}
    </Pressable>
  );
}

/** Bottom sheet style modal used for payments, adjustments and forms. */
export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const { isTablet } = useLayout();
  const dir = useDirection();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheetBackdrop}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View style={[styles.sheet, dir, isTablet && { maxWidth: 560, alignSelf: 'center', width: '100%', marginBottom: space(8), borderRadius: radius.xl }]}>
          <Row style={{ justifyContent: 'space-between', marginBottom: space(3) }}>
            <H2>{title}</H2>
            <IconButton icon="close" onPress={onClose} label="Close" color={colors.inkSoft} />
          </Row>
          <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 560 }}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  h1: { fontSize: font.h1, fontWeight: '800', color: colors.ink },
  h2: { fontSize: font.h2, fontWeight: '800', color: colors.ink },
  label: { fontSize: font.small, fontWeight: '700', color: colors.inkSoft, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.4 },
  body: { fontSize: font.body, color: colors.ink },
  muted: { fontSize: font.small, color: colors.inkSoft },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: space(4), ...shadow },
  button: { borderRadius: radius.md, paddingHorizontal: space(5), alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  iconBtn: { padding: 6 },
  input: {
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md,
    paddingHorizontal: space(4), paddingVertical: Platform.OS === 'ios' ? 14 : 10, fontSize: 17, color: colors.ink,
  },
  error: { color: colors.danger, marginTop: 4, fontSize: font.small },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card },
  segment: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius.md, padding: 3, borderWidth: 1, borderColor: colors.line },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: radius.sm },
  segmentOn: { backgroundColor: colors.gold, ...shadow },
  listRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: space(3), paddingHorizontal: space(1), minHeight: 56 },
  band: {
    position: 'absolute', top: -400, left: 0, right: 0, height: 560, backgroundColor: colors.goldSoft,
    borderBottomLeftRadius: 40, borderBottomRightRadius: 40,
  },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space(5), paddingBottom: space(8) },
});

export function PoweredBy({ compact, onDark, help }: { compact?: boolean; onDark?: boolean; help?: boolean } = {}) {
  const soft = onDark ? 'rgba(255,255,255,0.72)' : colors.inkSoft;
  const link = { color: onDark ? '#fff' : colors.primary, fontSize: 12, fontWeight: '600', textDecorationLine: 'underline' } as const;
  return (
    <View style={{ alignItems: 'center', paddingTop: compact ? space(2) : space(4), paddingBottom: compact ? 0 : space(4), marginTop: compact ? space(2) : space(4) }}>
      <Row gap={14} style={{ marginBottom: space(2) }}>
        <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.push('/legal/terms')}><Text style={link}>Terms of Use</Text></Pressable>
        <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.push('/legal/privacy')}><Text style={link}>Privacy Policy</Text></Pressable>
        {help && <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.push('/help')}><Text style={link}>Help</Text></Pressable>}
      </Row>
      <Pressable accessibilityRole="link" onPress={() => Linking.openURL('https://mhkdigitals.com')} style={({ pressed }) => [{ alignItems: 'center' }, pressed && { opacity: 0.6 }]}>
        <Text style={{ color: soft, fontSize: 13 }}>
          Powered by <Text style={{ color: onDark ? colors.gold : colors.goldDeep, fontWeight: '700', textDecorationLine: 'underline' }}>MHK Digital Solutions</Text>
        </Text>
        <Text style={{ color: soft, fontSize: 9, marginTop: 2, opacity: 0.8 }}>Ver. {APP_VERSION}</Text>
      </Pressable>
    </View>
  );
}
