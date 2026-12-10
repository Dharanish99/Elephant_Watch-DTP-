import React, {
  createContext,
  useContext,
  useState,
  useMemo,
  ReactNode,
  useEffect,
  useCallback,
  useRef,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiRequest } from '@/lib/query-client';
import { speakAlert, type SeverityType } from '@/services/ttsService';
import {
  useElephantWebSocket,
  type WsStatus,
  type PiAlert,
} from '@/src/hooks/useElephantWebSocket';

export function getSeverity(confidence: number): SeverityType {
  if (confidence >= 0.9) return 'CRITICAL';
  if (confidence >= 0.75) return 'WARNING';
  return 'CAUTION';
}

export interface Alert {
  id: string;
  timestamp: string;
  confidence: number;
  image_url: string;
  latitude: number;
  longitude: number;
}

export interface Node {
  id: string;
  node_id: string;
  latitude: number;
  longitude: number;
  last_detection_timestamp: string | null;
  is_active: boolean;
}

export interface Settings {
  cameraUrl: string;
  notificationsEnabled: boolean;
  piIpAddress: string;
}

export interface VoiceSettings {
  enabled: boolean;
  language: 'en' | 'hi' | 'ta';
}

interface AlertsContextValue {
  alerts: Alert[];
  nodes: Node[];
  settings: Settings;
  voiceSettings: VoiceSettings;
  isOnline: boolean;
  isLoading: boolean;
  wsStatus: WsStatus;
  latestFrame: string | null;
  latestAlert: PiAlert | null;
  reconnectWs: () => void;
  refreshAlerts: () => Promise<void>;
  refreshNodes: () => Promise<void>;
  updateSettings: (s: Partial<Settings>) => Promise<void>;
  updateVoiceSettings: (s: Partial<VoiceSettings>) => Promise<void>;
  clearAlerts: () => Promise<void>;
}

const ALERTS_KEY = '@elephant_alerts';
const SETTINGS_KEY = '@elephant_settings';
const VOICE_KEY = '@elephant_voice';

const DEFAULT_SETTINGS: Settings = {
  cameraUrl: '',
  notificationsEnabled: true,
  piIpAddress: '',
};

const DEFAULT_VOICE: VoiceSettings = {
  enabled: true,
  language: 'en',
};

const AlertsContext = createContext<AlertsContextValue | null>(null);

export function AlertsProvider({ children }: { children: ReactNode }) {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [nodes, setNodes] = useState<Node[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettings>(DEFAULT_VOICE);
  const [isOnline, setIsOnline] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Refs so async callbacks always read the latest state without stale closures
  const lastAlertIdRef = useRef<string | null>(null);
  const isFirstLoadRef = useRef(true);
  const settingsRef = useRef<Settings>(DEFAULT_SETTINGS);
  const voiceSettingsRef = useRef<VoiceSettings>(DEFAULT_VOICE);
  const latestFrameRef = useRef<string | null>(null);
  // Track the last Pi alert timestamp we already processed to avoid duplicates
  const lastPiAlertTimestampRef = useRef<string | null>(null);

  // ── WebSocket ──────────────────────────────────────────────────────────────
  const piIp = settings.piIpAddress.trim() || null;
  const { status: wsStatus, latestFrame, latestAlert: piAlert, reconnect: reconnectWs } = useElephantWebSocket(piIp);

  useEffect(() => {
    latestFrameRef.current = latestFrame;
  }, [latestFrame]);

  // ── AsyncStorage bootstrap ─────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      try {
        const [storedAlerts, storedSettings, storedVoice] = await Promise.all([
          AsyncStorage.getItem(ALERTS_KEY),
          AsyncStorage.getItem(SETTINGS_KEY),
          AsyncStorage.getItem(VOICE_KEY),
        ]);
        if (storedAlerts) {
          try {
            const parsed: Alert[] = JSON.parse(storedAlerts);
            if (Array.isArray(parsed)) {
              setAlerts(parsed);
              lastAlertIdRef.current = parsed[0]?.id ?? null;
            }
          } catch (e) {
            console.error('Failed to parse stored alerts:', e);
          }
        }
        if (storedSettings) {
          try {
            const parsed = { ...DEFAULT_SETTINGS, ...JSON.parse(storedSettings) };
            settingsRef.current = parsed;
            setSettings(parsed);
          } catch (e) {
            console.error('Failed to parse stored settings:', e);
          }
        }
        if (storedVoice) {
          try {
            const parsed = { ...DEFAULT_VOICE, ...JSON.parse(storedVoice) };
            setVoiceSettings(parsed);
            voiceSettingsRef.current = parsed;
          } catch (e) {
            console.error('Failed to parse stored voice settings:', e);
          }
        }
      } catch (e) {
        console.error('Failed to load stored data:', e);
      }
    })();
  }, []);

  // ── HTTP polling ───────────────────────────────────────────────────────────
  const refreshAlerts = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await apiRequest('GET', '/api/alerts');
      const data: Alert[] = await res.json();
      const sorted = [...data].sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
      );
      setIsOnline(true);

      // Detect new alert for voice (HTTP path)
      const newestId = sorted[0]?.id ?? null;
      if (
        !isFirstLoadRef.current &&
        newestId &&
        newestId !== lastAlertIdRef.current &&
        voiceSettingsRef.current.enabled
      ) {
        const newest = sorted[0];
        const severity = getSeverity(newest.confidence);
        speakAlert(newest.confidence, 1, severity, voiceSettingsRef.current.language);
      }

      if (isFirstLoadRef.current) isFirstLoadRef.current = false;
      lastAlertIdRef.current = newestId;

      setAlerts(sorted);
      await AsyncStorage.setItem(ALERTS_KEY, JSON.stringify(sorted));
    } catch {
      setIsOnline(false);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const refreshNodes = useCallback(async () => {
    try {
      const res = await apiRequest('GET', '/api/nodes');
      const data: Node[] = await res.json();
      setNodes(data);
    } catch {
      // keep cached nodes on error
    }
  }, []);

  useEffect(() => {
    refreshAlerts();
    refreshNodes();
    const alertInterval = setInterval(refreshAlerts, 10000);
    const nodeInterval = setInterval(refreshNodes, 15000);
    return () => {
      clearInterval(alertInterval);
      clearInterval(nodeInterval);
    };
  }, [refreshAlerts, refreshNodes]);

  // ── Pi WebSocket alert handler ─────────────────────────────────────────────
  useEffect(() => {
    if (!piAlert) return;
    // Deduplicate: skip if we already processed this exact timestamp
    if (piAlert.timestamp === lastPiAlertTimestampRef.current) return;
    lastPiAlertTimestampRef.current = piAlert.timestamp;

    const frame = latestFrameRef.current;
    const newAlert: Alert = {
      id: `pi-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: piAlert.timestamp,
      confidence: piAlert.confidence,
      image_url: frame ? `data:image/jpeg;base64,${frame}` : '',
      latitude: 0,
      longitude: 0,
    };

    // a) Optimistically prepend to local state
    setAlerts((prev) => {
      const updated = [newAlert, ...prev];
      AsyncStorage.setItem(ALERTS_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });

    // b) POST to Express backend so History / Map stay in sync
    apiRequest('POST', '/api/alerts', {
      timestamp: newAlert.timestamp,
      confidence: newAlert.confidence,
      image_url: newAlert.image_url,
      latitude: newAlert.latitude,
      longitude: newAlert.longitude,
    }).catch(() => {
      // Non-fatal — local state already updated
    });

    // c) Voice alert if enabled
    if (voiceSettingsRef.current.enabled) {
      const severity = getSeverity(newAlert.confidence);
      speakAlert(newAlert.confidence, piAlert.count, severity, voiceSettingsRef.current.language);
    }
  }, [piAlert]);

  // ── Settings / voice persistence ──────────────────────────────────────────
  const updateSettings = useCallback(
    async (newSettings: Partial<Settings>) => {
      const updated = { ...settingsRef.current, ...newSettings };
      settingsRef.current = updated;
      setSettings(updated);
      await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(updated));
    },
    [],
  );

  const updateVoiceSettings = useCallback(
    async (newVoice: Partial<VoiceSettings>) => {
      const updated = { ...voiceSettingsRef.current, ...newVoice };
      voiceSettingsRef.current = updated;
      setVoiceSettings(updated);
      await AsyncStorage.setItem(VOICE_KEY, JSON.stringify(updated));
    },
    [],
  );

  const clearAlerts = useCallback(async () => {
    setAlerts([]);
    lastAlertIdRef.current = null;
    lastPiAlertTimestampRef.current = null;
    await AsyncStorage.removeItem(ALERTS_KEY);
    try {
      await apiRequest('DELETE', '/api/alerts');
    } catch {
      // ignore if offline
    }
  }, []);

  const value = useMemo(
    () => ({
      alerts,
      nodes,
      settings,
      voiceSettings,
      isOnline,
      isLoading,
      wsStatus,
      latestFrame,
      latestAlert: piAlert,
      reconnectWs,
      refreshAlerts,
      refreshNodes,
      updateSettings,
      updateVoiceSettings,
      clearAlerts,
    }),
    [
      alerts,
      nodes,
      settings,
      voiceSettings,
      isOnline,
      isLoading,
      wsStatus,
      latestFrame,
      piAlert,
      reconnectWs,
      refreshAlerts,
      refreshNodes,
      updateSettings,
      updateVoiceSettings,
      clearAlerts,
    ],
  );

  return (
    <AlertsContext.Provider value={value}>{children}</AlertsContext.Provider>
  );
}

export function useAlerts() {
  const context = useContext(AlertsContext);
  if (!context) throw new Error('useAlerts must be used within AlertsProvider');
  return context;
}
