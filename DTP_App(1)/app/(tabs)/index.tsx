import React, { useCallback, useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  useColorScheme,
  Platform,
  Animated,
} from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import Colors, { tokens } from '@/constants/colors';
import { useAlerts, getSeverity } from '@/context/AlertsContext';
import {
  ScreenContainer,
  GlassCard,
  StatusChip,
  SectionHeader,
} from '@/components/VisualComponents';

function formatRelativeTime(isoString: string): string {
  const diff = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function severityColor(severity: string) {
  if (severity === 'CRITICAL') return Colors.alertRed;
  if (severity === 'WARNING') return Colors.accent;
  return Colors.primary;
}

export default function HomeScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const colors = isDark ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();
  const {
    alerts,
    wsStatus,
    isLoading,
    refreshAlerts,
  } = useAlerts();

  const isPiConnected = wsStatus === 'connected';
  const isPiConnecting = wsStatus === 'connecting';

  const [now, setNow] = useState(Date.now());
  const topPad = Platform.OS === 'web' ? 67 : insets.top;
  const bottomPad = Platform.OS === 'web' ? 34 : 0;

  // Periodically refresh the "time ago" indicators
  useEffect(() => {
    const interval = setInterval(() => {
      setNow(Date.now());
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  const handleAlertPress = useCallback(() => {
    if (alerts[0]) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      router.push({
        pathname: '/alert/[id]',
        params: { id: alerts[0].id },
      });
    }
  }, [alerts]);

  const handleCameraPress = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push('/(tabs)/camera');
  }, []);

  const handleHistoryPress = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push('/(tabs)/history');
  }, []);

  // Threat level pulse animation
  const pulseAnim = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.3, duration: 1200, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 1200, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim]);

  let threatLevel = 'SYSTEM SAFE';
  let threatColor = Colors.primary; // Green
  let threatText = 'No movement detected in monitoring range';
  
  const lastAlert = alerts[0];
  if (lastAlert) {
    const minsSince = Math.floor((now - new Date(lastAlert.timestamp).getTime()) / 60000);
    if (minsSince < 2) {
      threatLevel = 'ACTIVE THREAT ALERT';
      threatColor = Colors.alertRed;
      threatText = 'Elephant activity detected in primary sector!';
    } else if (minsSince <= 30) {
      threatLevel = 'MONITORING SECTOR';
      threatColor = Colors.accent;
      threatText = `Recent activity logged ${minsSince}m ago`;
    }
  }

  const defaultRefreshMsg = lastAlert ? `Last active ${formatRelativeTime(lastAlert.timestamp)}` : 'Last synced just now';

  // count today's tasks
  const startOfToday = new Date().setHours(0,0,0,0);
  const todaysCount = alerts.filter(a => new Date(a.timestamp).getTime() > startOfToday).length;

  return (
    <ScreenContainer>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.content,
          { paddingTop: topPad + 16, paddingBottom: bottomPad + 110 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isLoading}
            onRefresh={refreshAlerts}
            tintColor={colors.tint}
            title={defaultRefreshMsg}
            titleColor={colors.subtext}
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={[styles.appTitle, { color: colors.text }]}>
              ELEPHANT<Text style={{ color: Colors.primary }}>WATCH</Text>
            </Text>
            <Text style={[styles.appSubtitle, { color: colors.subtext }]}>
              Tactical Wildlife Monitoring Command
            </Text>
          </View>
          <StatusChip
            label={isPiConnected ? 'Sensor Online' : isPiConnecting ? 'Syncing...' : 'Sensor Offline'}
            status={isPiConnected ? 'success' : isPiConnecting ? 'warning' : 'danger'}
          />
        </View>

        {/* Hero Threat Level Status Card */}
        <GlassCard style={[styles.threatCard, { borderColor: `${threatColor}30` }]}>
          <View style={styles.threatHeader}>
            <View style={styles.pulseContainer}>
              <Animated.View style={[styles.threatIconPulse, { backgroundColor: threatColor, transform: [{ scale: pulseAnim }] }]} />
              <View style={[styles.threatIconDot, { backgroundColor: threatColor }]} />
            </View>
            <Text style={[styles.threatLevelText, { color: threatColor }]}>
              {threatLevel}
            </Text>
          </View>
          <Text style={[styles.threatSubText, { color: colors.text }]}>
            {threatText}
          </Text>
        </GlassCard>

        {/* Latest Detection Section */}
        <SectionHeader title="Latest Detection" style={{ marginTop: tokens.spacing.xl }} />

        {lastAlert ? (
          <GlassCard
            onPress={handleAlertPress}
            style={styles.alertCard}
          >
            <View style={styles.imageWrapper}>
              <Image
                source={{ uri: lastAlert.image_url }}
                style={styles.alertImage}
                contentFit="cover"
                transition={300}
              />
              {/* Translucent Tech Overlay Banner */}
              <View style={styles.alertImageOverlay}>
                <View style={styles.alertOverlayLeft}>
                  <MaterialCommunityIcons
                    name="elephant"
                    size={16}
                    color={Colors.alertRed}
                  />
                  <Text style={styles.alertOverlayTitle}>
                    Threat Frame ID #{lastAlert.id.slice(-4).toUpperCase()}
                  </Text>
                </View>
                <Text style={styles.alertOverlayTime}>
                  {formatRelativeTime(lastAlert.timestamp)}
                </Text>
              </View>

              {/* Confidence Badge Overlay */}
              <View style={styles.confidenceBadge}>
                <Text style={[styles.confidenceBadgeText, { color: severityColor(getSeverity(lastAlert.confidence)) }]}>
                  {Math.round(lastAlert.confidence * 100)}% Match
                </Text>
              </View>
            </View>

            <View style={styles.alertDetails}>
              <View style={styles.alertDetailRow}>
                <Ionicons name="location" size={14} color={colors.subtext} />
                <Text style={[styles.alertDetailLabel, { color: colors.subtext }]}>
                  COORDINATES
                </Text>
                <Text style={[styles.alertDetailValue, { color: colors.text }]}>
                  {lastAlert.latitude.toFixed(4)}N, {lastAlert.longitude.toFixed(4)}E
                </Text>
              </View>
              
              <View style={styles.divider} />
              
              <View style={styles.viewDetailRow}>
                <Text style={[styles.viewDetailText, { color: colors.tint }]}>
                  Analyze Telemetry
                </Text>
                <Ionicons name="chevron-forward" size={14} color={colors.tint} />
              </View>
            </View>
          </GlassCard>
        ) : (
          <GlassCard style={styles.emptyCard}>
            <View style={[styles.emptyIconContainer, { backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)' }]}>
              <MaterialCommunityIcons name="elephant" size={40} color={colors.subtext} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              Monitoring Clear
            </Text>
            <Text style={[styles.emptySubtitle, { color: colors.subtext }]}>
              No detections recorded. The system will alert you upon sensor trigger.
            </Text>
          </GlassCard>
        )}

        {/* Quick Actions */}
        <SectionHeader title="Tactical Operations" style={{ marginTop: tokens.spacing.xl }} />

        <View style={styles.actionsRow}>
          <GlassCard onPress={handleCameraPress} style={styles.actionCard}>
            <View style={[styles.actionIcon, { backgroundColor: 'rgba(36, 195, 106, 0.1)' }]}>
              <Ionicons name="videocam" size={20} color={Colors.primary} />
            </View>
            <Text style={[styles.actionLabel, { color: colors.text }]}>Live Stream</Text>
          </GlassCard>

          <GlassCard onPress={handleHistoryPress} style={styles.actionCard}>
            <View style={[styles.actionIcon, { backgroundColor: 'rgba(247, 181, 56, 0.1)' }]}>
              <Ionicons name="time" size={20} color={Colors.accent} />
            </View>
            <Text style={[styles.actionLabel, { color: colors.text }]}>Alert Vault</Text>
          </GlassCard>
        </View>

        {/* System Dashboard Metrics */}
        <SectionHeader title="Telemetry Metrics" style={{ marginTop: tokens.spacing.xl }} />
        
        <GlassCard style={styles.statsCard}>
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={[styles.statValue, { color: colors.text }]}>{todaysCount}</Text>
              <Text style={[styles.statLabel, { color: colors.subtext }]}>TODAY</Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: colors.cardBorder }]} />
            <View style={styles.statItem}>
              <Text style={[styles.statValue, { color: colors.text }]}>{alerts.length}</Text>
              <Text style={[styles.statLabel, { color: colors.subtext }]}>TOTAL LOGS</Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: colors.cardBorder }]} />
            <View style={styles.statItem}>
              <View style={[styles.piIndicatorCircle, { backgroundColor: wsStatus === 'connected' ? 'rgba(36, 195, 106, 0.15)' : 'rgba(255, 90, 90, 0.15)' }]}>
                <View style={[styles.piDot, { backgroundColor: wsStatus === 'connected' ? Colors.primary : wsStatus === 'connecting' ? Colors.accent : Colors.alertRed }]} />
              </View>
              <Text style={[styles.statLabel, { color: colors.subtext, marginTop: 4 }]}>SENSOR</Text>
            </View>
          </View>
        </GlassCard>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scrollView: { flex: 1 },
  content: { paddingHorizontal: tokens.spacing.lg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: tokens.spacing.xl,
  },
  appTitle: {
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
    letterSpacing: -0.8,
  },
  appSubtitle: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    marginTop: 2,
  },
  threatCard: {
    padding: tokens.spacing.lg,
    gap: tokens.spacing.sm,
    backgroundColor: 'rgba(23, 37, 43, 0.4)',
  },
  threatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing.md,
  },
  pulseContainer: {
    width: 14,
    height: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  threatIconPulse: {
    width: 20,
    height: 20,
    borderRadius: 10,
    position: 'absolute',
    opacity: 0.4,
  },
  threatIconDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  threatLevelText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    letterSpacing: 1,
  },
  threatSubText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    lineHeight: 18,
    opacity: 0.9,
  },
  alertCard: {
    padding: 0,
    overflow: 'hidden',
  },
  imageWrapper: {
    position: 'relative',
    height: 200,
    width: '100%',
  },
  alertImage: {
    width: '100%',
    height: '100%',
  },
  alertImageOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: tokens.spacing.md,
    paddingVertical: tokens.spacing.sm,
    backgroundColor: 'rgba(0,0,0,0.65)',
  },
  alertOverlayLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing.sm,
  },
  alertOverlayTitle: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  alertOverlayTime: {
    fontSize: 11,
    fontFamily: 'Inter_400Regular',
    color: '#A7B5BA',
  },
  confidenceBadge: {
    position: 'absolute',
    bottom: tokens.spacing.md,
    right: tokens.spacing.md,
    backgroundColor: 'rgba(8, 16, 20, 0.85)',
    paddingHorizontal: tokens.spacing.md,
    paddingVertical: tokens.spacing.xs,
    borderRadius: tokens.borderRadius.sm,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  confidenceBadgeText: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
  },
  alertDetails: {
    padding: tokens.spacing.md,
    gap: tokens.spacing.sm,
  },
  alertDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing.sm,
  },
  alertDetailLabel: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    width: 100,
    letterSpacing: 0.5,
  },
  alertDetailValue: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
    flex: 1,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
    marginVertical: tokens.spacing.xs,
  },
  viewDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: tokens.spacing.xs,
  },
  viewDetailText: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
  },
  emptyCard: {
    paddingVertical: tokens.spacing.xl * 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.spacing.md,
  },
  emptyIconContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
  },
  emptySubtitle: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    paddingHorizontal: tokens.spacing.xl,
    lineHeight: 18,
    opacity: 0.7,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: tokens.spacing.md,
  },
  actionCard: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: tokens.spacing.lg,
    gap: tokens.spacing.sm,
  },
  actionIcon: {
    width: 44,
    height: 44,
    borderRadius: tokens.borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
  },
  statsCard: {
    paddingVertical: tokens.spacing.lg,
    paddingHorizontal: tokens.spacing.sm,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: {
    fontSize: 24,
    fontFamily: 'Inter_700Bold',
  },
  statLabel: {
    fontSize: 10,
    fontFamily: 'Inter_600SemiBold',
    letterSpacing: 0.5,
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 32,
    opacity: 0.5,
  },
  piIndicatorCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  piDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
});
