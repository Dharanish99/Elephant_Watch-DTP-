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
import Colors from '@/constants/colors';
import { useAlerts, Alert, getSeverity } from '@/context/AlertsContext';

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
  if (severity === 'WARNING') return Colors.severityWarning;
  return Colors.amber;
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
      delay: index * 50,
      useNativeDriver: true,
    }).start();
  }, [opacityAnim, index]);

  return (
    <Animated.View style={{ opacity: opacityAnim }}>
      <Pressable
        onPress={onPress}
        activeOpacity={0.75}
        style={({ pressed }) => [
          styles.card,
          {
            backgroundColor: colors.card,
            borderColor: colors.cardBorder,
            borderLeftColor: color,
            borderLeftWidth: 4,
            opacity: pressed ? 0.88 : 1,
            transform: [{ scale: pressed ? 0.985 : 1 }],
          },
        ]}
      >
        <View style={styles.cardImageContainer}>
          {alert.image_url ? (
            <Image
              source={{ uri: alert.image_url }}
              style={styles.cardImage}
              contentFit="cover"
              transition={200}
            />
          ) : (
            <View style={[styles.cardImagePlaceholder, { backgroundColor: colors.cardBorder }]}>
              <Text style={{ fontSize: 24 }}>🐘</Text>
            </View>
          )}
        </View>

        <View style={styles.cardContent}>
          <View style={styles.cardTop}>
            <View style={styles.cardLeft}>
              <View style={styles.titleRow}>
                <Text style={[styles.cardTitle, { color: colors.text, fontFamily: 'Inter_600SemiBold' }]}>
                  Elephant Detected
                </Text>
              </View>
              <Text style={[styles.cardTime, { color: colors.subtext, fontFamily: 'Inter_400Regular' }]}>
                {formatTime(alert.timestamp, now)} · {formatDate(alert.timestamp)}
              </Text>
            </View>
            <View style={styles.cardRight}>
              <View style={[styles.severityPill, { backgroundColor: `${color}22` }]}>
                <Text style={[styles.severityLabel, { color, fontFamily: 'Inter_700Bold' }]}>
                  {severity}
                </Text>
              </View>
            </View>
          </View>
          <View style={styles.locationRow}>
            <Ionicons name="location-outline" size={12} color={colors.subtext} />
            <Text style={[styles.locationText, { color: colors.subtext, fontFamily: 'Inter_400Regular' }]}>
              {alert.latitude.toFixed(4)}, {alert.longitude.toFixed(4)}
            </Text>
            <Text style={[styles.confText, { color: colors.subtext, fontFamily: 'Inter_500Medium' }]}>
              {Math.round(conf * 100)}%
            </Text>
          </View>
        </View>
      </Pressable>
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
      <Text style={[styles.title, { color: colors.text, fontFamily: 'Inter_700Bold' }]}>
        Alert History
      </Text>
      <Text style={[styles.subtitle, { color: colors.subtext, fontFamily: 'Inter_400Regular' }]}>
        {filteredAlerts.length} detection{filteredAlerts.length !== 1 ? 's' : ''} found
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
                  backgroundColor: isActive ? Colors.accent : colors.card,
                  borderColor: isActive ? Colors.accent : colors.cardBorder,
                }
              ]}
            >
              <Text style={[styles.filterText, { color: isActive ? '#FFF' : colors.text, fontFamily: isActive ? 'Inter_600SemiBold' : 'Inter_500Medium' }]}>
                {filter}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );

  // Animated pulsing elephant
  const pulseAnim = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (isLoading) {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.1, duration: 600, useNativeDriver: true }),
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
        <Animated.Text style={{ fontSize: 48, transform: [{ scale: pulseAnim }] }}>🐘</Animated.Text>
      ) : (
        <Text style={{ fontSize: 56, opacity: 0.5 }}>🐘</Text>
      )}
      <Text style={[styles.emptyTitle, { color: colors.text, fontFamily: 'Inter_600SemiBold' }]}>
        No {activeFilter.toLowerCase()} detections
      </Text>
      <Text style={[styles.emptySubtitle, { color: colors.subtext, fontFamily: 'Inter_400Regular' }]}>
        Elephants will appear here when detected
      </Text>
    </View>
  );

  return (
    <FlatList
      data={filteredAlerts}
      renderItem={renderItem}
      keyExtractor={(item) => item.id}
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.contentContainer,
        { paddingBottom: Platform.OS === 'web' ? 120 : insets.bottom + 100 },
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
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  contentContainer: { paddingHorizontal: 20 },
  listHeader: { marginBottom: 20 },
  title: { fontSize: 28, letterSpacing: -0.5 },
  subtitle: { fontSize: 14, marginTop: 4 },
  filterScroll: { marginTop: 16, marginHorizontal: -20 },
  filterContent: { paddingHorizontal: 20, gap: 10, paddingBottom: 4 },
  filterPill: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, borderWidth: 1 },
  filterText: { fontSize: 14 },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 12,
    flexDirection: 'row',
    overflow: 'hidden',
    alignItems: 'center',
    paddingRight: 12,
  },
  cardImageContainer: { padding: 12, paddingRight: 0 },
  cardImage: { width: 60, height: 60, borderRadius: 10 },
  cardImagePlaceholder: { width: 60, height: 60, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  cardContent: { flex: 1, padding: 12, justifyContent: 'space-between' },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  cardLeft: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitle: { fontSize: 15 },
  cardTime: { fontSize: 12, marginTop: 2 },
  cardRight: { alignItems: 'flex-end', gap: 4 },
  severityPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  severityLabel: { fontSize: 10, letterSpacing: 0.5 },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
  },
  locationText: { fontSize: 12, flex: 1 },
  confText: { fontSize: 13 },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 80,
    gap: 14,
  },
  emptyTitle: { fontSize: 20 },
  emptySubtitle: { fontSize: 14, textAlign: 'center', paddingHorizontal: 40 },
});
