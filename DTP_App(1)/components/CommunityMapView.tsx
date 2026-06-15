import { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Modal,
  ScrollView,
  useColorScheme,
} from 'react-native';
import MapView, {
  Marker,
  Circle,
  PROVIDER_DEFAULT,
} from 'react-native-maps';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Colors, { tokens } from '@/constants/colors';
import type { Node } from '@/context/AlertsContext';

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

function formatFull(isoString: string | null): string {
  if (!isoString) return '—';
  return new Date(isoString).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const STATUS_CONFIG: Record<
  NodeStatus,
  { label: string; color: string; markerColor: string }
> = {
  alert: { label: 'Alert', color: Colors.alertRed, markerColor: Colors.alertRed },
  monitoring: { label: 'Monitoring', color: Colors.accent, markerColor: Colors.accent },
  safe: { label: 'Safe', color: Colors.primary, markerColor: Colors.primary },
  inactive: { label: 'Inactive', color: '#A7B5BA', markerColor: '#A7B5BA' },
};

const ZONE_CONFIG: Record<
  Exclude<NodeStatus, 'inactive'>,
  { fill: string; stroke: string; label: string }
> = {
  alert: {
    fill: 'rgba(255, 90, 90, 0.15)',
    stroke: Colors.alertRed,
    label: 'High Risk Zone',
  },
  monitoring: {
    fill: 'rgba(247, 181, 56, 0.12)',
    stroke: Colors.accent,
    label: 'Monitoring Zone',
  },
  safe: {
    fill: 'rgba(36, 195, 106, 0.12)',
    stroke: Colors.primary,
    label: 'Safe Zone',
  },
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

  const [showZones, setShowZones] = useState(true);
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  const [showLegend, setShowLegend] = useState(false);

  const handleMarkerPress = useCallback((node: Node) => {
    setSelectedNode(node);
  }, []);

  const handleCloseSheet = useCallback(() => setSelectedNode(null), []);

  const selectedStatus = selectedNode ? getNodeStatus(selectedNode) : null;

  return (
    <View style={styles.container}>
      <MapView
        style={styles.map}
        provider={PROVIDER_DEFAULT}
        initialRegion={{
          latitude: -2.651,
          longitude: 37.261,
          latitudeDelta: 0.04,
          longitudeDelta: 0.04,
        }}
      >
        {showZones
          ? nodes
              .filter((n) => getNodeStatus(n) !== 'inactive')
              .map((node) => {
                const status = getNodeStatus(node) as Exclude<NodeStatus, 'inactive'>;
                return (
                  <Circle
                    key={`zone-${node.id}`}
                    center={{ latitude: node.latitude, longitude: node.longitude }}
                    radius={500}
                    fillColor={ZONE_CONFIG[status].fill}
                    strokeColor={ZONE_CONFIG[status].stroke}
                    strokeWidth={1.5}
                  />
                );
              })
          : null}
        {nodes.map((node) => {
          const status = getNodeStatus(node);
          const config = STATUS_CONFIG[status];
          return (
            <Marker
              key={`marker-${node.id}`}
              coordinate={{ latitude: node.latitude, longitude: node.longitude }}
              onPress={() => handleMarkerPress(node)}
              pinColor={config.markerColor}
              title={node.node_id}
            />
          );
        })}
      </MapView>

      {/* Top Controls */}
      <View style={[styles.topControls, { paddingTop: insets.top + 12 }]}>
        <Pressable
          onPress={() => setShowZones((v) => !v)}
          style={({ pressed }) => [
            styles.toggleBtn,
            {
              backgroundColor: showZones ? Colors.primary : 'rgba(18, 29, 34, 0.9)',
              borderColor: showZones ? Colors.primary : 'rgba(255,255,255,0.08)',
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <Ionicons
            name="radio-button-on"
            size={14}
            color={showZones ? '#0B1012' : Colors.primary}
          />
          <Text
            style={[
              styles.toggleBtnText,
              {
                color: showZones ? '#0B1012' : '#FFFFFF',
                fontFamily: 'Inter_700Bold',
              },
            ]}
          >
            {showZones ? 'Zones On' : 'Zones Off'}
          </Text>
        </Pressable>

        <View style={styles.topRight}>
          <Pressable
            onPress={() => setShowLegend((v) => !v)}
            style={({ pressed }) => [
              styles.iconBtn,
              {
                backgroundColor: showLegend ? Colors.primary : 'rgba(18, 29, 34, 0.9)',
                borderColor: showLegend ? Colors.primary : 'rgba(255,255,255,0.08)',
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Ionicons name="information-circle" size={18} color={showLegend ? '#0B1012' : '#FFFFFF'} />
          </Pressable>
          <Pressable
            onPress={onRefresh}
            style={({ pressed }) => [
              styles.iconBtn,
              {
                backgroundColor: 'rgba(18, 29, 34, 0.9)',
                borderColor: 'rgba(255,255,255,0.08)',
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Ionicons name="refresh" size={16} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>

      {/* Legend */}
      {showLegend && (
        <View
          style={[
            styles.legend,
            {
              bottom: insets.bottom + 140,
              backgroundColor: isDark
                ? 'rgba(18, 29, 34, 0.96)'
                : 'rgba(255, 255, 255, 0.96)',
              borderColor: colors.cardBorder,
            },
          ]}
        >
          <Text
            style={[
              styles.legendTitle,
              { color: colors.text, fontFamily: 'Inter_700Bold' },
            ]}
          >
            SECTOR LEGEND
          </Text>
          <View style={styles.legendRow}>
            <View style={[styles.legendDot, { backgroundColor: Colors.alertRed }]} />
            <Text
              style={[
                styles.legendLabel,
                { color: colors.text, fontFamily: 'Inter_500Medium' },
              ]}
            >
              Alert Zone ({"<"}30 min)
            </Text>
          </View>
          <View style={styles.legendRow}>
            <View style={[styles.legendDot, { backgroundColor: Colors.accent }]} />
            <Text
              style={[
                styles.legendLabel,
                { color: colors.text, fontFamily: 'Inter_500Medium' },
              ]}
            >
              Monitoring (30 min – 6h)
            </Text>
          </View>
          <View style={styles.legendRow}>
            <View style={[styles.legendDot, { backgroundColor: Colors.primary }]} />
            <Text
              style={[
                styles.legendLabel,
                { color: colors.text, fontFamily: 'Inter_500Medium' },
              ]}
            >
              Safe Zone ({">"}6 hours)
            </Text>
          </View>
          <View style={styles.legendRow}>
            <View style={[styles.legendDot, { backgroundColor: Colors.primary }]} />
            <Text
              style={[
                styles.legendLabel,
                { color: colors.text, fontFamily: 'Inter_500Medium' },
              ]}
            >
              Active Sensor
            </Text>
          </View>
          <View style={styles.legendRow}>
            <View style={[styles.legendDot, { backgroundColor: '#A7B5BA' }]} />
            <Text
              style={[
                styles.legendLabel,
                { color: colors.text, fontFamily: 'Inter_500Medium' },
              ]}
            >
              Inactive Sensor
            </Text>
          </View>
        </View>
      )}

      {/* Node Stats Bar */}
      <View
        style={[
          styles.statsBar,
          {
            bottom: insets.bottom + 80,
            backgroundColor: isDark
              ? 'rgba(18, 29, 34, 0.95)'
              : 'rgba(255, 255, 255, 0.95)',
            borderColor: colors.cardBorder,
          },
        ]}
      >
        {(
          [
            ['alert', Colors.alertRed, nodes.filter((n) => getNodeStatus(n) === 'alert').length],
            ['monitoring', Colors.accent, nodes.filter((n) => getNodeStatus(n) === 'monitoring').length],
            ['safe', Colors.primary, nodes.filter((n) => getNodeStatus(n) === 'safe').length],
            ['inactive', '#A7B5BA', nodes.filter((n) => getNodeStatus(n) === 'inactive').length],
          ] as [string, string, number][]
        ).map(([label, color, count], idx) => (
          <View key={label} style={styles.statContainer}>
            {idx > 0 && <View style={[styles.statSeparator, { backgroundColor: colors.cardBorder }]} />}
            <View style={styles.statItem}>
              <Text
                style={[
                  styles.statCount,
                  { color, fontFamily: 'Inter_700Bold' },
                ]}
              >
                {count}
              </Text>
              <Text
                style={[
                  styles.statLabel,
                  { color: colors.subtext, fontFamily: 'Inter_600SemiBold' },
                ]}
              >
                {label.toUpperCase()}
              </Text>
            </View>
          </View>
        ))}
      </View>

      {/* Node Bottom Sheet */}
      <Modal
        visible={!!selectedNode}
        transparent
        animationType="slide"
        onRequestClose={handleCloseSheet}
      >
        <Pressable style={styles.modalBackdrop} onPress={handleCloseSheet}>
          <Pressable
            style={[
              styles.bottomSheet,
              {
                backgroundColor: isDark ? '#121D22' : '#FFFFFF',
                borderTopColor: colors.cardBorder,
                paddingBottom: insets.bottom + 20,
              },
            ]}
            onPress={() => {}}
          >
            {/* Handle */}
            <View
              style={[
                styles.handle,
                { backgroundColor: isDark ? '#2A3840' : '#D5E0E4' },
              ]}
            />

            {selectedNode && selectedStatus && (
              <ScrollView showsVerticalScrollIndicator={false}>
                {/* Node Header */}
                <View style={styles.sheetHeader}>
                  <View>
                    <Text
                      style={[
                        styles.nodeId,
                        { color: colors.text, fontFamily: 'Inter_700Bold' },
                      ]}
                    >
                      {selectedNode.node_id}
                    </Text>
                    <Text
                      style={[
                        styles.nodeCoords,
                        { color: colors.subtext, fontFamily: 'Inter_500Medium' },
                      ]}
                    >
                      {selectedNode.latitude.toFixed(5)}N,{' '}
                      {selectedNode.longitude.toFixed(5)}E
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor: `${STATUS_CONFIG[selectedStatus].color}12`,
                        borderColor: `${STATUS_CONFIG[selectedStatus].color}30`,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.statusDot,
                        { backgroundColor: STATUS_CONFIG[selectedStatus].color },
                      ]}
                    />
                    <Text
                      style={[
                        styles.statusLabel,
                        {
                          color: STATUS_CONFIG[selectedStatus].color,
                          fontFamily: 'Inter_700Bold',
                        },
                      ]}
                    >
                      {STATUS_CONFIG[selectedStatus].label.toUpperCase()}
                    </Text>
                  </View>
                </View>

                {/* Detail Rows */}
                {[
                  {
                    icon: 'time',
                    iconColor: Colors.accent,
                    label: 'Last Detection',
                    value: formatFull(selectedNode.last_detection_timestamp),
                  },
                  {
                    icon: 'timer-outline',
                    iconColor: Colors.primary,
                    label: 'Time Since',
                    value: timeSince(selectedNode.last_detection_timestamp),
                  },
                  {
                    icon: 'radio',
                    iconColor: selectedNode.is_active ? Colors.primary : '#A7B5BA',
                    label: 'Node Hardware Status',
                    value: selectedNode.is_active ? 'Online / Operational' : 'Offline / Inactive',
                  },
                ].map((row) => (
                  <View
                    key={row.label}
                    style={[
                      styles.detailRow,
                      {
                        borderBottomColor: colors.cardBorder,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.detailIcon,
                        { backgroundColor: `${row.iconColor}15` },
                      ]}
                    >
                      <Ionicons
                        name={row.icon as any}
                        size={16}
                        color={row.iconColor}
                      />
                    </View>
                    <View style={styles.detailContent}>
                      <Text
                        style={[
                          styles.detailLabel,
                          {
                            color: colors.subtext,
                            fontFamily: 'Inter_500Medium',
                          },
                        ]}
                      >
                        {row.label.toUpperCase()}
                      </Text>
                      <Text
                        style={[
                          styles.detailValue,
                          {
                            color: colors.text,
                            fontFamily: 'Inter_600SemiBold',
                          },
                        ]}
                      >
                        {row.value}
                      </Text>
                    </View>
                  </View>
                ))}

                {/* Zone label */}
                {selectedStatus !== 'inactive' && (
                  <View
                    style={[
                      styles.zoneLabel,
                      {
                        backgroundColor: `${ZONE_CONFIG[selectedStatus].stroke}10`,
                        borderColor: `${ZONE_CONFIG[selectedStatus].stroke}30`,
                      },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="map-marker-radius"
                      size={16}
                      color={ZONE_CONFIG[selectedStatus].stroke}
                    />
                    <Text
                      style={[
                        styles.zoneLabelText,
                        {
                          color: ZONE_CONFIG[selectedStatus].stroke,
                          fontFamily: 'Inter_600SemiBold',
                        },
                      ]}
                    >
                      {ZONE_CONFIG[selectedStatus].label.toUpperCase()} — 500m radius
                    </Text>
                  </View>
                )}
              </ScrollView>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  map: { ...StyleSheet.absoluteFillObject },
  topControls: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  toggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: tokens.borderRadius.round,
    borderWidth: 1,
  },
  toggleBtnText: { fontSize: 12 },
  topRight: { flexDirection: 'row', gap: 8 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legend: {
    position: 'absolute',
    left: 16,
    borderRadius: tokens.borderRadius.lg,
    borderWidth: 1,
    padding: 14,
    gap: 8,
    minWidth: 220,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
  legendTitle: { fontSize: 11, marginBottom: 2, letterSpacing: 0.8 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendLabel: { fontSize: 12 },
  statsBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    borderRadius: tokens.borderRadius.lg,
    borderWidth: 1,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-around',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
  statContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  statSeparator: {
    width: 1,
    height: 20,
    opacity: 0.5,
  },
  statItem: { flex: 1, alignItems: 'center', gap: 1 },
  statCount: { fontSize: 18 },
  statLabel: { fontSize: 9, letterSpacing: 0.5 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  bottomSheet: {
    borderTopLeftRadius: tokens.borderRadius.xl,
    borderTopRightRadius: tokens.borderRadius.xl,
    borderTopWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
    maxHeight: '70%',
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 20,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 20,
  },
  nodeId: { fontSize: 20 },
  nodeCoords: { fontSize: 12, marginTop: 4 },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: tokens.borderRadius.round,
    borderWidth: 1,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusLabel: { fontSize: 11, letterSpacing: 0.5 },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  detailIcon: {
    width: 32,
    height: 32,
    borderRadius: tokens.borderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailContent: { flex: 1, gap: 2 },
  detailLabel: { fontSize: 9, letterSpacing: 0.5 },
  detailValue: { fontSize: 14 },
  zoneLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: tokens.borderRadius.sm,
    borderWidth: 1,
  },
  zoneLabelText: { fontSize: 11, letterSpacing: 0.3 },
});
