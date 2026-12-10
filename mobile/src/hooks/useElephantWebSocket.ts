import { useEffect, useRef, useState, useCallback } from 'react';

export interface PiAlert {
  type: 'ELEPHANT_DETECTED';
  confidence: number;
  count: number;
  timestamp: string;
  message: string;
}

export type WsStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

interface UseElephantWebSocketResult {
  status: WsStatus;
  latestFrame: string | null;
  latestAlert: PiAlert | null;
  reconnect: () => void;
}

const RECONNECT_DELAY_MS = 3000;
const WS_PORT = 8765;

/**
 * Strips an accidental ws:// prefix, path, or port so both "192.168.1.100"
 * and "ws://192.168.1.100:8765" resolve to a clean hostname/IP.
 */
export function normalizePiHost(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let cleaned = raw.trim();
  if (!cleaned) return null;
  cleaned = cleaned.replace(/^wss?:\/\//i, '');
  cleaned = cleaned.split('/')[0] ?? '';
  cleaned = cleaned.replace(/:\d+$/, '').trim();
  if (!cleaned || /\s/.test(cleaned)) return null;
  return cleaned;
}

export function useElephantWebSocket(
  piIpAddress: string | null,
): UseElephantWebSocketResult {
  const [status, setStatus] = useState<WsStatus>('disconnected');
  const [latestFrame, setLatestFrame] = useState<string | null>(null);
  const [latestAlert, setLatestAlert] = useState<PiAlert | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Tracks whether the hook is still mounted / the current piIpAddress is still valid
  const activeRef = useRef(false);

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const closeSocket = useCallback(() => {
    if (wsRef.current) {
      // Prevent the onclose handler from scheduling a reconnect after an
      // intentional close by nulling the ref first.
      const ws = wsRef.current;
      wsRef.current = null;
      ws.onopen = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      ws.close();
    }
  }, []);

  const connect = useCallback((ip: string) => {
    closeSocket();
    clearReconnectTimer();

    setStatus('connecting');

    const ws = new WebSocket(`ws://${ip}:${WS_PORT}`);
    wsRef.current = ws;

    ws.onopen = () => {
      if (wsRef.current !== ws) return;
      setStatus('connected');
    };

    ws.onmessage = (event: WebSocketMessageEvent) => {
      if (wsRef.current !== ws) return;

      if (typeof event.data === 'string') {
        // TEXT message — JSON alert
        try {
          const parsed = JSON.parse(event.data) as Record<string, unknown>;
          if (parsed.type === 'ELEPHANT_DETECTED') {
            setLatestAlert(parsed as unknown as PiAlert);
          }
        } catch {
          // malformed JSON — ignore
        }
      } else if (event.data instanceof Blob) {
        // BINARY message — raw JPEG frame
        const reader = new FileReader();
        reader.onloadend = () => {
          if (wsRef.current !== ws) return;
          const result = reader.result as string;
          // result is "data:application/octet-stream;base64,<data>" — strip prefix
          const base64 = result.split(',')[1];
          if (base64) setLatestFrame(base64);
        };
        reader.readAsDataURL(event.data);
      } else if (event.data instanceof ArrayBuffer) {
        // Some RN environments deliver ArrayBuffer instead of Blob
        const bytes = new Uint8Array(event.data);
        let binary = '';
        for (let i = 0; i < bytes.byteLength; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        const base64 = btoa(binary);
        setLatestFrame(base64);
      }
    };

    ws.onerror = () => {
      if (wsRef.current !== ws) return;
      setStatus('error');
    };

    ws.onclose = () => {
      if (wsRef.current !== ws) return;
      wsRef.current = null;
      if (!activeRef.current) return;
      setStatus('disconnected');
      // Schedule auto-reconnect
      reconnectTimerRef.current = setTimeout(() => {
        if (activeRef.current) connect(ip);
      }, RECONNECT_DELAY_MS);
    };
  }, [closeSocket, clearReconnectTimer]);

  // Main effect: runs when piIpAddress changes
  useEffect(() => {
    const ip = normalizePiHost(piIpAddress);

    if (!ip) {
      // No address — stay disconnected, clean up any existing connection
      activeRef.current = false;
      clearReconnectTimer();
      closeSocket();
      setStatus('disconnected');
      setLatestFrame(null);
      return;
    }

    activeRef.current = true;
    connect(ip);

    return () => {
      // Cleanup on unmount or when piIpAddress changes
      activeRef.current = false;
      clearReconnectTimer();
      closeSocket();
    };
  }, [piIpAddress, connect, closeSocket, clearReconnectTimer]);

  const reconnect = useCallback(() => {
    const ip = normalizePiHost(piIpAddress);
    if (!ip) return;
    activeRef.current = true;
    connect(ip);
  }, [piIpAddress, connect]);

  return { status, latestFrame, latestAlert, reconnect };
}
