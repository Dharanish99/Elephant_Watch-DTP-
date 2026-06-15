import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  useColorScheme,
  Linking,
  Platform,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Colors, { tokens } from '@/constants/colors';
import type { Node } from '@/context/AlertsContext';
import { ScreenContainer, GlassCard } from '@/components/VisualComponents';

type NodeStatus = 'alert' | 'monitoring' | 'safe' | 'inactive';

function getNodeStatus(node: Node): NodeStatus {
  if (!node.is_active) return 'inactive';
  if (!node.last_detection_timestamp) return 'safe';
  const mins =
    (Date.now() - new Date(node.last_detection_timestamp).getTime()) / 60000;
  if (mins <= 30) return 'alert';
  if (mins <= 360) return 'monitoring';
  return 'safe';
}

function timeSince(isoString: string | null): string {
  if (!isoString) return 'Never';
  const diff = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

const STATUS_CONFIG: Record<
  NodeStatus,
  { label: string; color: string }
> = {
  alert: { label: 'Alert', color: Colors.alertRed },
  monitoring: { label: 'Monitoring', color: Colors.accent },
  safe: { label: 'Safe', color: Colors.primary },
  inactive: { label: 'Inactive', color: '#A7B5BA' },
};

interface Props {
  nodes: Node[];
  onRefresh: () => void;
}

export function CommunityMapView({ nodes, onRefresh }: Props) {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const colors = isDark ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();
  const topPad = Platform.OS === 'web' ? 67 : insets.top;

  return (
    <ScreenContainer>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, { paddingTop: topPad + 16, paddingBottom: 120 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.title, { color: colors.text }]}>
              Community Map
            </Text>
            <Text style={[styles.subtitle, { color: colors.subtext }]}>
              {nodes.length} telemetry monitoring sensors found
            </Text>
          </View>
          <Pressable
            onPress={onRefresh}
            style={({ pressed }) => [
              styles.refreshBtn,
              {
                borderColor: colors.cardBorder,
                backgroundColor: isDark ? 'rgba(23,37,43,0.7)' : colors.card,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Ionicons name="refresh" size={16} color={colors.text} />
          </Pressable>
        </View>

        {/* Stats row */}
        <GlassCard style={styles.statsCard}>
          <View style={styles.statsRow}>
            {(['alert', 'monitoring', 'safe', 'inactive'] as NodeStatus[]).map((status, idx) => {
              const count = nodes.filter((n) => getNodeStatus(n) === status).length;
              const config = STATUS_CONFIG[status];
              return (
                <React.Fragment key={status}>
                  {idx > 0 && <View style={[styles.statDivider, { backgroundColor: colors.cardBorder }]} />}
                  <View style={styles.statItem}>
                    <Text style={[styles.statCount, { color: config.color, fontFamily: 'Inter_700Bold' }]}>
                      {count}
                    </Text>
                    <Text style={[styles.statLabel, { color: colors.subtext, fontFamily: 'Inter_600SemiBold' }]}>
                      {config.label.toUpperCase()}
                    </Text>
                  </View>
                </React.Fragment>
              );
            })}
          </View>
        </GlassCard>

        {/* Map link */}
        <Pressable
          onPress={() => {
            if (nodes.length > 0) {
              const first = nodes[0];
              Linking.openURL(
                `https://www.google.com/maps?q=${first.latitude},${first.longitude}`,
              );
            }
          }}
          style={({ pressed }) => [
            styles.mapLinkBtn,
            { backgroundColor: Colors.primary, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Ionicons name="map" size={16} color="#0B1012" />
          <Text style={styles.mapLinkText}>
            Launch Google GIS Map
          </Text>
        </Pressable>

        <Text style={[styles.sectionLabel, { color: colors.subtext, fontFamily: 'Inter_600SemiBold' }]}>
          DETECTION NODES
        </Text>

        {nodes.length === 0 && (
          <View style={styles.emptyState}>
            <MaterialCommunityIcons name="radar" size={40} color={colors.subtext} />
            <Text style={[styles.emptyText, { color: colors.subtext, fontFamily: 'Inter_500Medium' }]}>
              No nodes online
            </Text>
          </View>
        )}

        {nodes.map((node) => {
          const status = getNodeStatus(node);
          const config = STATUS_CONFIG[status];
          return (
            <GlassCard
              key={node.id}
              style={styles.nodeCard}
            >
              <View style={styles.nodeTop}>
                <View style={styles.nodeLeft}>
                  <Text style={[styles.nodeId, { color: colors.text, fontFamily: 'Inter_700Bold' }]}>
                    {node.node_id}
                  </Text>
                  <Text style={[styles.nodeCoords, { color: colors.subtext, fontFamily: 'Inter_500Medium' }]}>
                    {node.latitude.toFixed(5)}N, {node.longitude.toFixed(5)}E
                  </Text>
                </View>
                <View style={[styles.badge, { backgroundColor: `${config.color}12`, borderColor: `${config.color}30` }]}>
                  <View style={[styles.badgeDot, { backgroundColor: config.color }]} />
                  <Text style={[styles.badgeText, { color: config.color, fontFamily: 'Inter_700Bold' }]}>
                    {config.label.toUpperCase()}
                  </Text>
                </View>
              </View>
              <View style={[styles.divider, { backgroundColor: colors.cardBorder }]} />
              <View style={styles.nodeBottom}>
                <Ionicons name="time-outline" size={13} color={colors.subtext} />
                <Text style={[styles.detectionTime, { color: colors.subtext, fontFamily: 'Inter_500Medium' }]}>
                  Last threat window: {timeSince(node.last_detection_timestamp)}
                </Text>
                <View
                  style={[
                    styles.activeIndicator,
                    { backgroundColor: node.is_active ? Colors.primary : '#A7B5BA' },
                  ]}
                />
              </View>
            </GlassCard>
          );
        })}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 20 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 },
  title: { fontSize: 22, fontFamily: 'Inter_700Bold', letterSpacing: -0.8 },
  subtitle: { fontSize: 12, marginTop: 4, fontFamily: 'Inter_400Regular' },
  refreshBtn: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  statsCard: { padding: 0, marginBottom: 16 },
  statsRow: { flexDirection: 'row', paddingVertical: 14, alignItems: 'center', justifyContent: 'space-around' },
  statItem: { flex: 1, alignItems: 'center', gap: 2 },
  statCount: { fontSize: 18 },
  statLabel: { fontSize: 9, letterSpacing: 0.5 },
  statDivider: { width: 1, height: 24, opacity: 0.5 },
  mapLinkBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: tokens.spacing.md, borderRadius: tokens.borderRadius.md, marginBottom: 24 },
  mapLinkText: { fontSize: 13, fontFamily: 'Inter_700Bold', color: '#0B1012' },
  sectionLabel: { fontSize: 10, letterSpacing: 1.2, marginBottom: 12 },
  emptyState: { alignItems: 'center', paddingTop: 40, gap: 12 },
  emptyText: { fontSize: 14 },
  nodeCard: { padding: 0, marginBottom: 12, overflow: 'hidden' },
  nodeTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', padding: 14 },
  nodeLeft: { gap: 3 },
  nodeId: { fontSize: 15 },
  nodeCoords: { fontSize: 11 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: tokens.borderRadius.round, borderWidth: 1 },
  badgeDot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: { fontSize: 10, letterSpacing: 0.5 },
  divider: { height: 1 },
  nodeBottom: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 12 },
  detectionTime: { fontSize: 11, flex: 1 },
  activeIndicator: { width: 6, height: 6, borderRadius: 3 },
});
