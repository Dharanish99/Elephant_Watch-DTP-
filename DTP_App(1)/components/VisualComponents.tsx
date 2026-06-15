import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  useColorScheme,
  ViewStyle,
  TextStyle,
  Pressable,
  StyleProp,
} from 'react-native';
import Colors, { tokens } from '@/constants/colors';

// 1. ScreenContainer
interface ScreenContainerProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function ScreenContainer({ children, style }: ScreenContainerProps) {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const colors = isDark ? Colors.dark : Colors.light;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }, style]}>
      {children}
    </View>
  );
}

// 2. GlassCard
interface GlassCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  activeOpacity?: number;
}

export function GlassCard({ children, style, onPress, activeOpacity = 0.85 }: GlassCardProps) {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const colors = isDark ? Colors.dark : Colors.light;

  const cardStyle = [
    styles.glassCard,
    {
      backgroundColor: isDark ? 'rgba(23, 37, 43, 0.75)' : 'rgba(255, 255, 255, 0.9)',
      borderColor: colors.cardBorder,
      ...tokens.elevation.low,
    },
    style,
  ];

  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [cardStyle, pressed && { opacity: activeOpacity }]}>
        {children}
      </Pressable>
    );
  }

  return <View style={cardStyle}>{children}</View>;
}

// 3. StatusChip
interface StatusChipProps {
  label: string;
  status: 'success' | 'warning' | 'danger' | 'info' | 'inactive';
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

export function StatusChip({ label, status, style, textStyle }: StatusChipProps) {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  let dotColor = Colors.primary;
  let bgColor = 'rgba(36, 195, 106, 0.1)';
  let textColor = Colors.primary;

  switch (status) {
    case 'success':
      dotColor = Colors.primary;
      bgColor = isDark ? 'rgba(36, 195, 106, 0.12)' : 'rgba(36, 195, 106, 0.15)';
      textColor = Colors.primary;
      break;
    case 'warning':
      dotColor = Colors.accent;
      bgColor = isDark ? 'rgba(247, 181, 56, 0.12)' : 'rgba(247, 181, 56, 0.18)';
      textColor = Colors.accent;
      break;
    case 'danger':
      dotColor = Colors.alertRed;
      bgColor = isDark ? 'rgba(255, 90, 90, 0.12)' : 'rgba(255, 90, 90, 0.18)';
      textColor = Colors.alertRed;
      break;
    case 'info':
      dotColor = '#0080FF';
      bgColor = isDark ? 'rgba(0, 128, 255, 0.12)' : 'rgba(0, 128, 255, 0.15)';
      textColor = '#0080FF';
      break;
    case 'inactive':
      dotColor = '#A7B5BA';
      bgColor = isDark ? 'rgba(167, 181, 186, 0.12)' : 'rgba(167, 181, 186, 0.15)';
      textColor = '#A7B5BA';
      break;
  }

  return (
    <View style={[styles.statusChip, { backgroundColor: bgColor }, style]}>
      <View style={[styles.statusDot, { backgroundColor: dotColor }]} />
      <Text style={[styles.statusText, { color: textColor, ...tokens.typography.caption }, textStyle]}>
        {label}
      </Text>
    </View>
  );
}

// 4. MetricCard
interface MetricCardProps {
  value: string | number;
  label: string;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function MetricCard({ value, label, icon, style }: MetricCardProps) {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const colors = isDark ? Colors.dark : Colors.light;

  return (
    <GlassCard style={[styles.metricCard, style]}>
      <View style={styles.metricHeader}>
        <Text style={[styles.metricLabel, { color: colors.subtext, ...tokens.typography.caption }]}>
          {label.toUpperCase()}
        </Text>
        {icon && <View style={styles.metricIconContainer}>{icon}</View>}
      </View>
      <Text style={[styles.metricValue, { color: colors.text, fontFamily: 'Inter_700Bold' }]}>
        {value}
      </Text>
    </GlassCard>
  );
}

// 5. AlertBadge
interface AlertBadgeProps {
  severity: 'CRITICAL' | 'WARNING' | 'CAUTION' | string;
  style?: StyleProp<ViewStyle>;
}

export function AlertBadge({ severity, style }: AlertBadgeProps) {
  let color = Colors.primary;
  let text = 'CAUTION';

  const sevUpper = severity?.toUpperCase();
  if (sevUpper === 'CRITICAL') {
    color = Colors.alertRed;
    text = 'CRITICAL';
  } else if (sevUpper === 'WARNING') {
    color = Colors.accent;
    text = 'WARNING';
  } else {
    color = Colors.primary;
    text = 'CAUTION';
  }

  return (
    <View style={[styles.alertBadge, { backgroundColor: `${color}18`, borderColor: `${color}40` }, style]}>
      <Text style={[styles.alertBadgeText, { color, fontFamily: 'Inter_700Bold' }]}>
        {text}
      </Text>
    </View>
  );
}

// 6. ConfidenceBar
interface ConfidenceBarProps {
  confidence: number;
  style?: StyleProp<ViewStyle>;
}

export function ConfidenceBar({ confidence, style }: ConfidenceBarProps) {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  
  let color = Colors.primary;
  if (confidence >= 0.9) {
    color = Colors.alertRed;
  } else if (confidence >= 0.75) {
    color = Colors.accent;
  }

  const percent = Math.round(confidence * 100);

  return (
    <View style={[styles.confidenceContainer, style]}>
      <View style={styles.confidenceLabelRow}>
        <Text style={[styles.confidenceTitle, { color: isDark ? '#A7B5BA' : '#4A6068', ...tokens.typography.caption }]}>
          CONFIDENCE LEVEL
        </Text>
        <Text style={[styles.confidenceValue, { color, fontFamily: 'Inter_700Bold' }]}>
          {percent}%
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)' }]}>
        <View style={[styles.fill, { width: `${percent}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

// 7. SectionHeader
interface SectionHeaderProps {
  title: string;
  style?: StyleProp<ViewStyle>;
}

export function SectionHeader({ title, style }: SectionHeaderProps) {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const colors = isDark ? Colors.dark : Colors.light;

  return (
    <View style={[styles.sectionHeader, style]}>
      <Text style={[styles.sectionHeaderText, { color: colors.subtext, ...tokens.typography.caption }]}>
        {title.toUpperCase()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  glassCard: {
    borderRadius: tokens.borderRadius.lg,
    borderWidth: 1,
    padding: tokens.spacing.lg,
    overflow: 'hidden',
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: tokens.spacing.md,
    paddingVertical: tokens.spacing.xs + 2,
    borderRadius: tokens.borderRadius.round,
    alignSelf: 'flex-start',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: tokens.spacing.sm,
  },
  statusText: {
    fontSize: 12,
  },
  metricCard: {
    padding: tokens.spacing.lg,
    gap: tokens.spacing.sm,
  },
  metricHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metricLabel: {
    fontSize: 11,
    letterSpacing: 0.8,
  },
  metricValue: {
    fontSize: 28,
  },
  metricIconContainer: {
    opacity: 0.8,
  },
  alertBadge: {
    paddingHorizontal: tokens.spacing.md,
    paddingVertical: tokens.spacing.xs,
    borderRadius: tokens.borderRadius.sm,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  alertBadgeText: {
    fontSize: 11,
    letterSpacing: 0.5,
  },
  confidenceContainer: {
    gap: tokens.spacing.xs + 2,
    width: '100%',
  },
  confidenceLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  confidenceTitle: {
    fontSize: 11,
    letterSpacing: 0.5,
  },
  confidenceValue: {
    fontSize: 13,
  },
  track: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    width: '100%',
  },
  fill: {
    height: '100%',
    borderRadius: 3,
  },
  sectionHeader: {
    marginBottom: tokens.spacing.md,
  },
  sectionHeaderText: {
    fontSize: 11,
    letterSpacing: 1.2,
    fontWeight: '600',
  },
});
