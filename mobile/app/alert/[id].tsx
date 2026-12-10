import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Linking,
  useColorScheme,
  Platform,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import Colors, { tokens } from '@/constants/colors';
import { useAlerts, getSeverity } from '@/context/AlertsContext';
import { DetectionMap } from '@/components/DetectionMap';
import {
  ScreenContainer,
  GlassCard,
  AlertBadge,
  ConfidenceBar,
} from '@/components/VisualComponents';

function severityColor(severity: string) {
  if (severity === 'CRITICAL') return Colors.alertRed;
  if (severity === 'WARNING') return Colors.accent;
  return Colors.primary;
}

function formatDateTime(isoString: string): string {
  return new Date(isoString).toLocaleString('en-US', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function AlertDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const colors = isDark ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();
  const { alerts } = useAlerts();

  const alert = alerts.find((a) => a.id === id);

  const bottomPad = Platform.OS === 'web' ? 34 : insets.bottom;

  if (!alert) {
    return (
      <ScreenContainer style={styles.centerContainer}>
        <MaterialCommunityIcons name="elephant" size={48} color={colors.subtext} />
        <Text style={[styles.notFoundText, { color: colors.subtext }]}>
          Alert Details Not Located
        </Text>
      </ScreenContainer>
    );
  }

  const conf = alert.confidence;
  const severity = getSeverity(conf);
  const confColor = severityColor(severity);

  const openInMaps = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const url = Platform.select({
      ios: `maps://app?ll=${alert.latitude},${alert.longitude}&q=Elephant+Detection`,
      android: `geo:${alert.latitude},${alert.longitude}?q=${alert.latitude},${alert.longitude}(Elephant+Detection)`,
      default: `https://www.google.com/maps?q=${alert.latitude},${alert.longitude}`,
    });
    if (url) Linking.openURL(url);
  };

  return (
    <ScreenContainer>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: bottomPad + 40 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Detection Image */}
        <View style={styles.imageWrapper}>
          {alert.image_url ? (
            <Image
              source={{ uri: alert.image_url }}
              style={styles.heroImage}
              contentFit="cover"
              transition={300}
            />
          ) : (
            <View
              style={[
                styles.heroPlaceholder,
                { backgroundColor: isDark ? '#121D22' : '#DCE5E8' },
              ]}
            >
              <MaterialCommunityIcons name="elephant" size={56} color={colors.subtext} />
              <Text style={[styles.notFoundText, { color: colors.subtext, fontSize: 13 }]}>
                No Snapshot Attached
              </Text>
            </View>
          )}
          {/* Badge Overlay */}
          <View style={styles.imageOverlay}>
            <AlertBadge severity={severity} />
          </View>
        </View>

        {/* Alert Banner */}
        <View style={[styles.alertBanner, { backgroundColor: isDark ? 'rgba(23, 37, 43, 0.95)' : '#FFFFFF', borderLeftColor: confColor, borderBottomColor: colors.cardBorder }]}>
          <MaterialCommunityIcons name="elephant" size={20} color={confColor} />
          <Text style={[styles.alertBannerText, { color: colors.text }]}>
            {severity} ALERT · SIGHTING CONFIRMED
          </Text>
        </View>

        <View style={styles.body}>
          {/* Confidence Analytics Card */}
          <GlassCard style={styles.confCard}>
            <View style={styles.confLeft}>
              <Text style={[styles.confLabel, { color: colors.subtext }]}>
                TELEMETRY EVALUATION
              </Text>
              <Text style={[styles.confSubLabel, { color: colors.text }]}>
                Sensor confidence match verified
              </Text>
            </View>
            <ConfidenceBar confidence={conf} style={styles.barStyle} />
          </GlassCard>

          {/* Info rows */}
          <GlassCard style={styles.infoCard}>
            <View style={styles.infoRow}>
              <View style={[styles.infoIcon, { backgroundColor: 'rgba(247, 181, 56, 0.1)' }]}>
                <Ionicons name="time" size={16} color={Colors.accent} />
              </View>
              <View style={styles.infoContent}>
                <Text style={[styles.infoLabel, { color: colors.subtext }]}>
                  TIMESTAMP LOGGED
                </Text>
                <Text style={[styles.infoValue, { color: colors.text }]}>
                  {formatDateTime(alert.timestamp)}
                </Text>
              </View>
            </View>
            
            <View style={[styles.divider, { backgroundColor: colors.cardBorder }]} />
            
            <View style={styles.infoRow}>
              <View style={[styles.infoIcon, { backgroundColor: 'rgba(36, 195, 106, 0.1)' }]}>
                <Ionicons name="location" size={16} color={Colors.primary} />
              </View>
              <View style={styles.infoContent}>
                <Text style={[styles.infoLabel, { color: colors.subtext }]}>
                  GEOGRAPHIC COORDINATES
                </Text>
                <Text style={[styles.infoValue, { color: colors.text }]}>
                  {alert.latitude.toFixed(6)}N, {alert.longitude.toFixed(6)}E
                </Text>
              </View>
            </View>
            
            <View style={[styles.divider, { backgroundColor: colors.cardBorder }]} />
            
            <View style={styles.infoRow}>
              <View style={[styles.infoIcon, { backgroundColor: 'rgba(255, 90, 90, 0.1)' }]}>
                <Ionicons name="analytics" size={16} color={Colors.alertRed} />
              </View>
              <View style={styles.infoContent}>
                <Text style={[styles.infoLabel, { color: colors.subtext }]}>
                  TELEMETRY ALERT ID
                </Text>
                <Text style={[styles.infoValue, { color: colors.text }]}>
                  #{alert.id.toUpperCase()}
                </Text>
              </View>
            </View>
          </GlassCard>

          {/* Map Section */}
          <GlassCard style={styles.mapCard}>
            <Text style={[styles.mapTitle, { color: colors.text }]}>
              GIS Tracking Sector
            </Text>
            <View style={styles.mapContainer}>
              <DetectionMap
                latitude={alert.latitude}
                longitude={alert.longitude}
                confidence={alert.confidence}
              />
            </View>
          </GlassCard>

          {/* Open in Maps button */}
          <Pressable
            onPress={openInMaps}
            style={({ pressed }) => [
              styles.mapsBtn,
              { backgroundColor: Colors.primary, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Ionicons name="navigate" size={18} color="#0B1012" />
            <Text style={styles.mapsBtnText}>
              Launch External Navigation Maps
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  imageWrapper: {
    position: 'relative',
    width: '100%',
    height: 280,
  },
  heroImage: { width: '100%', height: '100%' },
  heroPlaceholder: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  imageOverlay: {
    position: 'absolute',
    top: tokens.spacing.md,
    right: tokens.spacing.md,
  },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderLeftWidth: 4,
    borderBottomWidth: 1,
  },
  alertBannerText: { fontSize: 13, fontFamily: 'Inter_700Bold', letterSpacing: 0.5 },
  body: { paddingHorizontal: 20, paddingTop: 16, gap: 16 },
  notFoundText: { fontSize: 16, fontFamily: 'Inter_600SemiBold' },
  confCard: {
    gap: tokens.spacing.md,
  },
  confLeft: { gap: tokens.spacing.xs },
  confLabel: { fontSize: 10, fontFamily: 'Inter_700Bold', letterSpacing: 0.5 },
  confSubLabel: { fontSize: 13, fontFamily: 'Inter_400Regular' },
  barStyle: {
    width: '100%',
  },
  infoCard: {
    padding: 0,
    overflow: 'hidden',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 14,
  },
  infoIcon: {
    width: 34,
    height: 34,
    borderRadius: tokens.borderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoContent: { flex: 1, gap: 2 },
  infoLabel: { fontSize: 9, fontFamily: 'Inter_700Bold', letterSpacing: 0.5 },
  infoValue: { fontSize: 14, fontFamily: 'Inter_500Medium' },
  divider: { height: 1 },
  mapCard: {
    padding: 0,
    overflow: 'hidden',
  },
  mapTitle: { fontSize: 13, fontFamily: 'Inter_700Bold', padding: 14, letterSpacing: 0.5 },
  mapContainer: {
    height: 200,
    width: '100%',
  },
  mapsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 14,
    borderRadius: tokens.borderRadius.sm,
  },
  mapsBtnText: { fontSize: 13, fontFamily: 'Inter_700Bold', color: '#0B1012' },
});
