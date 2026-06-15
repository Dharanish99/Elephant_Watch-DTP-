import React, { useCallback, useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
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
import Colors from '@/constants/colors';
import { useAlerts, getSeverity } from '@/context/AlertsContext';

function formatRelativeTime(isoString: string): string {
  if (!isoString) return '';
  const diff = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function severityColor(severity: string) {
  if (severity === 'CRITICAL') return Colors.alertRed;
  if (severity === 'WARNING') return Colors.severityWarning;
  return Colors.amber;
}

export default function HomeScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const colors = isDark ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();
  const { alerts, wsStatus, isLoading, refreshAlerts } = useAlerts();
  const lastAlert = alerts[0] ?? null;

  const isPiConnected = wsStatus === 'connected';
  const isPiConnecting = wsStatus === 'connecting';

  const topPad = Platform.OS === 'web' ? 67 : insets.top;
  const bottomPad = Platform.OS === 'web' ? 34 : 0;

  // Auto-updating relatively formatted time
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const handleAlertPress = useCallback(() => {
    if (!lastAlert) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({ pathname: '/alert/[id]', params: { id: lastAlert.id } });
  }, [lastAlert]);

  const handleCameraPress = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push('/(tabs)/camera');
  }, []);

  const handleHistoryPress = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push('/(tabs)/history');
  }, []);

  // Threat level
  const pulseAnim = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.4, duration: 800, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim]);

  let threatLevel = 'SAFE';
  let threatColor = Colors.accent;
  let threatText = 'No elephants detected recently';
  
  if (lastAlert) {
    const minsSince = Math.floor((now - new Date(lastAlert.timestamp).getTime()) / 60000);
    if (minsSince < 2) {
      threatLevel = 'ALERT';
      threatColor = Colors.alertRed;
      threatText = 'Elephant detected just now!';
    } else if (minsSince <= 30) {
      threatLevel = 'MONITORING';
      threatColor = Colors.amber;
      threatText = `Last detection ${minsSince} minutes ago`;
    }
  }

  const defaultRefreshMsg = lastAlert ? `Last active ${formatRelativeTime(lastAlert.timestamp)}` : 'Last synced just now';

  // count today's tasks
  const startOfToday = new Date().setHours(0,0,0,0);
  const todaysCount = alerts.filter(a => new Date(a.timestamp).getTime() > startOfToday).length;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: topPad + 16, paddingBottom: bottomPad + 100 },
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
          <Text style={[styles.appTitle, { color: colors.text, fontFamily: 'Inter_700Bold' }]}>
            ElephantWatch
          </Text>
          <Text style={[styles.appSubtitle, { color: colors.subtext, fontFamily: 'Inter_400Regular' }]}>
            Movement Monitoring System
          </Text>
        </View>
        <View
          style={[
            styles.statusBadge,
            {
              backgroundColor: isPiConnected
                ? 'rgba(45,190,108,0.15)'
                : isPiConnecting
                  ? 'rgba(245,166,35,0.15)'
                  : 'rgba(224,59,59,0.15)',
            },
          ]}
        >
          <View
            style={[
              styles.statusDot,
              {
                backgroundColor: isPiConnected
                  ? Colors.accent
                  : isPiConnecting
                    ? Colors.amber
                    : Colors.alertRed,
              },
            ]}
          />
          <Text
            style={[
              styles.statusText,
              {
                color: isPiConnected
                  ? Colors.accent
                  : isPiConnecting
                    ? Colors.amber
                    : Colors.alertRed,
                fontFamily: 'Inter_600SemiBold',
              },
            ]}
          >
            {isPiConnected ? 'Online' : isPiConnecting ? 'Connecting' : 'Offline'}
          </Text>
        </View>
      </View>

      {/* Threat Level */}
      <View style={[styles.threatCard, { borderColor: threatColor, backgroundColor: `${threatColor}11` }]}>
        <Animated.View style={[styles.threatIconPulse, { backgroundColor: threatColor, transform: [{ scale: pulseAnim }] }]} />
        <View style={styles.threatTextCol}>
          <Text style={[styles.threatLevelText, { color: threatColor }]}>{threatLevel}</Text>
          <Text style={[styles.threatSubText, { color: colors.text }]}>{threatText}</Text>
        </View>
      </View>

      {/* Last Detection */}
      <Text style={[styles.sectionLabel, { color: colors.subtext, fontFamily: 'Inter_500Medium', marginTop: 20 }]}>
        LAST DETECTION
      </Text>

      {lastAlert ? (
        <Pressable
          onPress={handleAlertPress}
          activeOpacity={0.75}
          style={({ pressed }) => {
            const severityColorHex = severityColor(getSeverity(lastAlert.confidence));
            return [
              styles.alertCard,
              {
                backgroundColor: colors.card,
                borderColor: colors.cardBorder,
                borderLeftWidth: 4,
                borderLeftColor: severityColorHex,
              },
            ];
          }}
        >
          <View>
            <Image
              source={{ uri: lastAlert.image_url }}
              style={[
                styles.alertImage, 
                lastAlert.image_url.startsWith('data:') && { borderWidth: 1, borderColor: 'rgba(224,59,59,0.3)' }
              ]}
              contentFit="cover"
              transition={300}
            />
            <View style={styles.alertBanner}>
              <View style={styles.alertBannerLeft}>
                <MaterialCommunityIcons
                  name="elephant"
                  size={18}
                  color={Colors.alertRed}
                />
                <Text style={[styles.alertBannerTitle, { fontFamily: 'Inter_700Bold', color: '#FFFFFF' }]}>
                  Elephant Detected
                </Text>
              </View>
              <Text style={[styles.alertTime, { fontFamily: 'Inter_400Regular', color: 'rgba(255,255,255,0.7)' }]}>
                {formatRelativeTime(lastAlert.timestamp)}
              </Text>
            </View>
            {/* Confidence Overlay */}
            <Text style={styles.confOverlayText}>{Math.round(lastAlert.confidence * 100)}%</Text>
          </View>
          <View style={styles.alertDetails}>
            <View style={styles.alertDetailRow}>
              <Ionicons name="location" size={16} color={colors.subtext} />
              <Text style={[styles.alertDetailLabel, { color: colors.subtext, fontFamily: 'Inter_400Regular' }]}>
                Location
              </Text>
              <Text style={[styles.alertDetailValue, { color: colors.text, fontFamily: 'Inter_500Medium' }]}>
                {lastAlert.latitude.toFixed(4)}, {lastAlert.longitude.toFixed(4)}
              </Text>
            </View>
          </View>
          <View style={styles.viewDetailRow}>
            <Text style={[styles.viewDetailText, { color: colors.tint, fontFamily: 'Inter_600SemiBold' }]}>
              View Details
            </Text>
            <Ionicons name="chevron-forward" size={16} color={colors.tint} />
          </View>
        </Pressable>
      ) : (
        <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <MaterialCommunityIcons name="elephant" size={48} color={colors.subtext} />
          <Text style={[styles.emptyTitle, { color: colors.text, fontFamily: 'Inter_600SemiBold' }]}>
            No detections yet
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.subtext, fontFamily: 'Inter_400Regular' }]}>
            Alerts will appear here when elephants are detected
          </Text>
        </View>
      )}

      {/* Quick Actions */}
      <Text style={[styles.sectionLabel, { color: colors.subtext, fontFamily: 'Inter_500Medium', marginTop: 28 }]}>
        QUICK ACCESS
      </Text>

      <View style={styles.actionsRow}>
        <Pressable onPress={handleCameraPress} activeOpacity={0.75} style={[styles.actionCard, { backgroundColor: colors.card, borderColor: colors.cardBorder, flex: 1 }]}>
          <View style={[styles.actionIcon, { backgroundColor: 'rgba(45,190,108,0.12)' }]}>
            <Ionicons name="videocam" size={24} color={Colors.accent} />
          </View>
          <Text style={[styles.actionLabel, { color: colors.text, fontFamily: 'Inter_600SemiBold' }]}>Live Camera</Text>
        </Pressable>

        <Pressable onPress={handleHistoryPress} activeOpacity={0.75} style={[styles.actionCard, { backgroundColor: colors.card, borderColor: colors.cardBorder, flex: 1 }]}>
          <View style={[styles.actionIcon, { backgroundColor: 'rgba(245,166,35,0.12)' }]}>
            <Ionicons name="time" size={24} color={Colors.amber} />
          </View>
          <Text style={[styles.actionLabel, { color: colors.text, fontFamily: 'Inter_600SemiBold' }]}>Alert History</Text>
        </Pressable>
      </View>

      {/* System Stats */}
      <View style={[styles.statsRow, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
        <View style={styles.statItem}>
          <Text style={[styles.statValue, { color: colors.text, fontFamily: 'Inter_700Bold' }]}>{todaysCount}</Text>
          <Text style={[styles.statLabel, { color: colors.subtext, fontFamily: 'Inter_400Regular' }]}>Today's</Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: colors.cardBorder }]} />
        <View style={styles.statItem}>
          <Text style={[styles.statValue, { color: colors.text, fontFamily: 'Inter_700Bold' }]}>{alerts.length}</Text>
          <Text style={[styles.statLabel, { color: colors.subtext, fontFamily: 'Inter_400Regular' }]}>Total Alerts</Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: colors.cardBorder }]} />
        <View style={styles.statItem}>
          <View style={[styles.piDot, { backgroundColor: wsStatus === 'connected' ? Colors.accent : wsStatus === 'connecting' ? Colors.amber : Colors.alertRed }]} />
          <Text style={[styles.statLabel, { color: wsStatus === 'connected' ? Colors.accent : wsStatus === 'connecting' ? Colors.amber : Colors.alertRed, fontFamily: 'Inter_600SemiBold' }]}>
            {wsStatus === 'connected' ? 'Pi Live' : wsStatus === 'connecting' ? 'Pi...' : 'Pi Off'}
          </Text>
          <Text style={[styles.statLabel, { color: colors.subtext, fontFamily: 'Inter_400Regular' }]}>Pi Status</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 20 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 28 },
  appTitle: { fontSize: 28, letterSpacing: -0.5 },
  appSubtitle: { fontSize: 13, marginTop: 2 },
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, marginTop: 4 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontSize: 13 },
  sectionLabel: { fontSize: 11, letterSpacing: 1.2, marginBottom: 12 },
  threatCard: { flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 16, borderWidth: 1, gap: 16 },
  threatIconPulse: { width: 14, height: 14, borderRadius: 7 },
  threatTextCol: { flex: 1, gap: 2 },
  threatLevelText: { fontFamily: 'Inter_700Bold', fontSize: 16 },
  threatSubText: { fontFamily: 'Inter_500Medium', fontSize: 13 },
  alertCard: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  alertImage: { width: '100%', height: 220 },
  alertBanner: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: 'rgba(0,0,0,0.55)' },
  alertBannerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  alertBannerTitle: { fontSize: 15, color: '#fff' },
  alertTime: { fontSize: 13 },
  confOverlayText: { position: 'absolute', bottom: 12, right: 12, color: 'white', fontSize: 40, fontFamily: 'Inter_700Bold', textShadowColor: 'black', textShadowOffset: {width: 1, height: 1}, textShadowRadius: 6 },
  alertDetails: { paddingHorizontal: 16, paddingTop: 14, gap: 8 },
  alertDetailRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  alertDetailLabel: { fontSize: 14, flex: 1 },
  alertDetailValue: { fontSize: 14 },
  viewDetailRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, paddingHorizontal: 16, paddingVertical: 14 },
  viewDetailText: { fontSize: 14 },
  emptyCard: { borderRadius: 16, borderWidth: 1, paddingVertical: 48, alignItems: 'center', gap: 12 },
  emptyTitle: { fontSize: 18 },
  emptySubtitle: { fontSize: 14, textAlign: 'center', paddingHorizontal: 32 },
  actionsRow: { flexDirection: 'row', gap: 12 },
  actionCard: { borderRadius: 14, borderWidth: 1, padding: 16, alignItems: 'center', gap: 8 },
  actionIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { fontSize: 13 },
  statsRow: { flexDirection: 'row', borderRadius: 14, borderWidth: 1, marginTop: 16, paddingVertical: 16 },
  statItem: { flex: 1, alignItems: 'center', gap: 4 },
  statValue: { fontSize: 24 },
  statLabel: { fontSize: 11 },
  statDivider: { width: 1, marginVertical: 4 },
  piDot: { width: 14, height: 14, borderRadius: 7 },
});
