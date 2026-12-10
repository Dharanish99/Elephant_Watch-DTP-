import React, { useCallback, useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  RefreshControl,
  useColorScheme,
  Platform,
  ScrollView,
  Animated,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import Colors, { tokens } from '@/constants/colors';
import { useAlerts, Alert, getSeverity } from '@/context/AlertsContext';
import {
  ScreenContainer,
  GlassCard,
  AlertBadge,
  ConfidenceBar,
} from '@/components/VisualComponents';

type FilterType = 'All' | 'Critical' | 'Warning' | 'Caution' | 'Today' | 'This Week';
const FILTERS: FilterType[] = ['All', 'Critical', 'Warning', 'Caution', 'Today', 'This Week'];

function formatTime(isoString: string, now: number): string {
  if (!isoString) return '';
  const d = new Date(isoString);
  const diff = now - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'Yesterday' : `${days}d ago`;
}

function formatDate(isoString: string): string {
  if (!isoString) return '';
  return new Date(isoString).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function severityColor(severity: string) {
  if (severity === 'CRITICAL') return Colors.alertRed;
  if (severity === 'WARNING') return Colors.accent;
  return Colors.primary;
}

function AlertCard({ alert, colors, index, now, onPress }: { alert: Alert; colors: typeof Colors.dark; index: number; now: number; onPress: () => void }) {
  const conf = alert.confidence;
  const severity = getSeverity(conf);
  const color = severityColor(severity);

  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(opacityAnim, {
      toValue: 1,
      duration: 300,
      delay: index * 40,
      useNativeDriver: true,
    }).start();
  }, [opacityAnim, index]);

  return (
    <Animated.View style={{ opacity: opacityAnim }}>
      <GlassCard
        onPress={onPress}
        style={[
          styles.card,
          {
            borderColor: colors.cardBorder,
            borderLeftColor: color,
            borderLeftWidth: 3,
          },
        ]}
      >
        <View style={styles.cardImageWrapper}>
          {alert.image_url ? (
            <Image
              source={{ uri: alert.image_url }}
              style={styles.cardImage}
              contentFit="cover"
              transition={200}
            />
          ) : (
            <View style={[styles.cardImagePlaceholder, { backgroundColor: 'rgba(255,255,255,0.03)' }]}>
              <MaterialCommunityIcons name="elephant" size={20} color={colors.subtext} />
            </View>
          )}
        </View>

        <View style={styles.cardContent}>
          <View style={styles.cardTop}>
            <View style={styles.cardInfoCol}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                Elephant Sightings
              </Text>
              <Text style={[styles.cardTime, { color: colors.subtext }]}>
                {formatTime(alert.timestamp, now)} · {formatDate(alert.timestamp)}
              </Text>
            </View>
            <AlertBadge severity={severity} />
          </View>

          <View style={styles.cardBottom}>
            <View style={styles.locationContainer}>
              <Ionicons name="location-outline" size={12} color={colors.subtext} />
              <Text style={[styles.locationText, { color: colors.subtext }]}>
                {alert.latitude.toFixed(4)}N, {alert.longitude.toFixed(4)}E
              </Text>
            </View>
            <ConfidenceBar confidence={conf} style={styles.barStyle} />
          </View>
        </View>
      </GlassCard>
    </Animated.View>
  );
}

export default function HistoryScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const colors = isDark ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();
  const { alerts, isLoading, refreshAlerts } = useAlerts();

  const [activeFilter, setActiveFilter] = useState<FilterType>('All');
  const [now, setNow] = useState(Date.now());

  // Auto-updating timestamps
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const topPad = Platform.OS === 'web' ? 67 : insets.top;

  const handlePress = useCallback((id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({ pathname: '/alert/[id]', params: { id } });
  }, []);

  const filteredAlerts = alerts.filter(a => {
    if (activeFilter === 'All') return true;
    if (activeFilter === 'Critical') return getSeverity(a.confidence) === 'CRITICAL';
    if (activeFilter === 'Warning') return getSeverity(a.confidence) === 'WARNING';
    if (activeFilter === 'Caution') return getSeverity(a.confidence) === 'CAUTION';
    
    const alertTime = new Date(a.timestamp).getTime();
    if (activeFilter === 'Today') {
      const startOfToday = new Date().setHours(0,0,0,0);
      return alertTime >= startOfToday;
    }
    if (activeFilter === 'This Week') {
      const startOfWeek = new Date();
      startOfWeek.setDate(startOfWeek.getDate() - 7);
      startOfWeek.setHours(0,0,0,0);
      return alertTime >= startOfWeek.getTime();
    }
    return true;
  });

  const renderItem = useCallback(
    ({ item, index }: { item: Alert; index: number }) => (
      <AlertCard
        alert={item}
        colors={colors}
        index={index}
        now={now}
        onPress={() => handlePress(item.id)}
      />
    ),
    [colors, handlePress, now],
  );

  const lastSyncText = alerts[0] ? `Last synced ${formatTime(alerts[0].timestamp, now)}` : 'Last synced just now';

  const ListHeader = (
    <View style={[styles.listHeader, { paddingTop: topPad + 16 }]}>
      <Text style={[styles.title, { color: colors.text }]}>
        Alert Vault
      </Text>
      <Text style={[styles.subtitle, { color: colors.subtext }]}>
        {filteredAlerts.length} telemetry entry logs recorded
      </Text>
      
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll} contentContainerStyle={styles.filterContent}>
        {FILTERS.map(filter => {
          const isActive = activeFilter === filter;
          return (
            <Pressable
              key={filter}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setActiveFilter(filter);
              }}
              style={[
                styles.filterPill,
                {
                  backgroundColor: isActive ? Colors.primary : isDark ? 'rgba(23,37,43,0.5)' : '#FFFFFF',
                  borderColor: isActive ? Colors.primary : colors.cardBorder,
                }
              ]}
            >
              <Text style={[styles.filterText, { color: isActive ? '#0B1012' : colors.text, fontFamily: isActive ? 'Inter_700Bold' : 'Inter_500Medium' }]}>
                {filter}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );

  // Animated pulsing elephant for loading
  const pulseAnim = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (isLoading) {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.15, duration: 600, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 600, useNativeDriver: true })
        ])
      );
      loop.start();
      return () => loop.stop();
    } else {
      pulseAnim.setValue(1);
    }
  }, [isLoading, pulseAnim]);

  const ListEmpty = (
    <View style={styles.emptyState}>
      {isLoading ? (
        <Animated.Text style={{ fontSize: 44, transform: [{ scale: pulseAnim }] }}>🐘</Animated.Text>
      ) : (
        <View style={[styles.emptyIconContainer, { backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)' }]}>
          <MaterialCommunityIcons name="folder-outline" size={40} color={colors.subtext} />
        </View>
      )}
      <Text style={[styles.emptyTitle, { color: colors.text }]}>
        No Records Located
      </Text>
      <Text style={[styles.emptySubtitle, { color: colors.subtext }]}>
        No threat logs fit the filter requirements.
      </Text>
    </View>
  );

  return (
    <ScreenContainer>
      <FlatList
        data={filteredAlerts}
        renderItem={renderItem}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.contentContainer,
          { paddingBottom: Platform.OS === 'web' ? 120 : insets.bottom + 110 },
        ]}
        ListHeaderComponent={ListHeader}
        ListEmptyComponent={ListEmpty}
        showsVerticalScrollIndicator={false}
        scrollEnabled={alerts.length > 0}
        refreshControl={
          <RefreshControl
            refreshing={isLoading}
            onRefresh={refreshAlerts}
            tintColor={colors.tint}
            title={lastSyncText}
            titleColor={colors.subtext}
          />
        }
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  contentContainer: { paddingHorizontal: tokens.spacing.lg },
  listHeader: { marginBottom: tokens.spacing.md },
  title: { fontSize: 22, fontFamily: 'Inter_700Bold', letterSpacing: -0.8 },
  subtitle: { fontSize: 12, fontFamily: 'Inter_400Regular', marginTop: 4 },
  filterScroll: { marginTop: 16, marginHorizontal: -tokens.spacing.lg },
  filterContent: { paddingHorizontal: tokens.spacing.lg, gap: tokens.spacing.sm, paddingBottom: 4 },
  filterPill: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: tokens.borderRadius.round, borderWidth: 1 },
  filterText: { fontSize: 13 },
  card: {
    padding: tokens.spacing.md,
    marginBottom: tokens.spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing.md,
  },
  cardImageWrapper: {
    borderRadius: tokens.borderRadius.md,
    overflow: 'hidden',
  },
  cardImage: { width: 72, height: 72, borderRadius: tokens.borderRadius.sm },
  cardImagePlaceholder: { width: 72, height: 72, borderRadius: tokens.borderRadius.sm, alignItems: 'center', justifyContent: 'center' },
  cardContent: { flex: 1, gap: tokens.spacing.sm },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  cardInfoCol: { flex: 1, gap: 2 },
  cardTitle: { fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  cardTime: { fontSize: 11, fontFamily: 'Inter_400Regular' },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacing.md,
  },
  locationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  locationText: { fontSize: 11, fontFamily: 'Inter_500Medium' },
  barStyle: {
    width: 90,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    gap: 14,
  },
  emptyIconContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { fontSize: 16, fontFamily: 'Inter_600SemiBold' },
  emptySubtitle: { fontSize: 12, fontFamily: 'Inter_400Regular', textAlign: 'center', paddingHorizontal: 40, opacity: 0.7 },
});
