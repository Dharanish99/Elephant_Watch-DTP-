import type { Express } from 'express';
import { createServer, type Server } from 'node:http';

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

function createInitialAlerts(): Alert[] {
  const now = Date.now();
  return [
    {
      id: '1',
      timestamp: new Date(now - 1000 * 60 * 18).toISOString(),
      confidence: 0.94,
      image_url:
        'https://images.unsplash.com/photo-1564760055775-d63b17a55c44?w=600&q=80',
      latitude: -2.6527,
      longitude: 37.2606,
    },
    {
      id: '2',
      timestamp: new Date(now - 1000 * 60 * 60 * 3).toISOString(),
      confidence: 0.87,
      image_url:
        'https://images.unsplash.com/photo-1557050543-4d5f4e07ef46?w=600&q=80',
      latitude: -2.6512,
      longitude: 37.2598,
    },
    {
      id: '3',
      timestamp: new Date(now - 1000 * 60 * 60 * 9).toISOString(),
      confidence: 0.73,
      image_url:
        'https://images.unsplash.com/photo-1551316679-9c6ae9dec224?w=600&q=80',
      latitude: -2.654,
      longitude: 37.262,
    },
    {
      id: '4',
      timestamp: new Date(now - 1000 * 60 * 60 * 26).toISOString(),
      confidence: 0.61,
      image_url:
        'https://images.unsplash.com/photo-1564760055775-d63b17a55c44?w=600&q=80',
      latitude: -2.6505,
      longitude: 37.259,
    },
    {
      id: '5',
      timestamp: new Date(now - 1000 * 60 * 60 * 48).toISOString(),
      confidence: 0.91,
      image_url:
        'https://images.unsplash.com/photo-1557050543-4d5f4e07ef46?w=600&q=80',
      latitude: -2.653,
      longitude: 37.261,
    },
  ];
}

function createInitialNodes(): Node[] {
  const now = Date.now();
  return [
    {
      id: 'n1',
      node_id: 'NODE-001',
      latitude: -2.652,
      longitude: 37.26,
      last_detection_timestamp: new Date(now - 20 * 60 * 1000).toISOString(),
      is_active: true,
    },
    {
      id: 'n2',
      node_id: 'NODE-002',
      latitude: -2.649,
      longitude: 37.258,
      last_detection_timestamp: new Date(now - 8 * 3600 * 1000).toISOString(),
      is_active: true,
    },
    {
      id: 'n3',
      node_id: 'NODE-003',
      latitude: -2.655,
      longitude: 37.263,
      last_detection_timestamp: new Date(now - 2 * 86400 * 1000).toISOString(),
      is_active: false,
    },
    {
      id: 'n4',
      node_id: 'NODE-004',
      latitude: -2.651,
      longitude: 37.264,
      last_detection_timestamp: new Date(now - 5 * 60 * 1000).toISOString(),
      is_active: true,
    },
    {
      id: 'n5',
      node_id: 'NODE-005',
      latitude: -2.653,
      longitude: 37.257,
      last_detection_timestamp: new Date(now - 3 * 3600 * 1000).toISOString(),
      is_active: true,
    },
    {
      id: 'n6',
      node_id: 'NODE-006',
      latitude: -2.647,
      longitude: 37.265,
      last_detection_timestamp: null,
      is_active: true,
    },
  ];
}

function parseFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Per-server in-memory demo store (synthetic Amboseli corridor seed data)
  let alerts: Alert[] = createInitialAlerts();
  const nodes: Node[] = createInitialNodes();

  app.get('/api/alerts', (_req, res) => {
    res.json(alerts);
  });

  app.post('/api/alerts', (req, res) => {
    const body = req.body ?? {};
    const { timestamp, confidence, image_url, latitude, longitude } = body;

    if (typeof timestamp !== 'string' || timestamp.trim() === '' || Number.isNaN(Date.parse(timestamp))) {
      return res.status(400).json({ error: 'Valid ISO timestamp string is required' });
    }

    const parsedConfidence = parseFiniteNumber(confidence);
    if (parsedConfidence === null || parsedConfidence < 0 || parsedConfidence > 1) {
      return res.status(400).json({ error: 'confidence must be a finite number between 0 and 1' });
    }

    const parsedLat = parseFiniteNumber(latitude);
    const parsedLon = parseFiniteNumber(longitude);
    if (
      parsedLat === null ||
      parsedLon === null ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      parsedLon < -180 ||
      parsedLon > 180
    ) {
      return res.status(400).json({
        error: 'latitude (-90..90) and longitude (-180..180) must be finite numbers',
      });
    }

    if (image_url !== undefined && typeof image_url !== 'string') {
      return res.status(400).json({ error: 'image_url must be a string when provided' });
    }

    const newAlert: Alert = {
      id: Date.now().toString() + Math.random().toString(36).slice(2, 8),
      timestamp,
      confidence: parsedConfidence,
      image_url: image_url || '',
      latitude: parsedLat,
      longitude: parsedLon,
    };
    alerts.unshift(newAlert);
    return res.status(201).json(newAlert);
  });

  app.delete('/api/alerts', (_req, res) => {
    alerts = [];
    res.json({ message: 'All alerts cleared' });
  });

  app.get('/api/nodes', (_req, res) => {
    res.json(nodes);
  });

  app.patch('/api/nodes/:id', (req, res) => {
    const node = nodes.find((n) => n.id === req.params.id);
    if (!node) return res.status(404).json({ error: 'Node not found' });

    const { last_detection_timestamp, is_active } = req.body ?? {};
    if (
      last_detection_timestamp !== undefined &&
      last_detection_timestamp !== null &&
      (typeof last_detection_timestamp !== 'string' || Number.isNaN(Date.parse(last_detection_timestamp)))
    ) {
      return res.status(400).json({ error: 'last_detection_timestamp must be an ISO string or null' });
    }
    if (is_active !== undefined && typeof is_active !== 'boolean') {
      return res.status(400).json({ error: 'is_active must be a boolean' });
    }

    if (last_detection_timestamp !== undefined) {
      node.last_detection_timestamp = last_detection_timestamp;
    }
    if (is_active !== undefined) {
      node.is_active = is_active;
    }
    return res.json(node);
  });

  app.get('/api/status', (_req, res) => {
    res.json({ status: 'online', alertCount: alerts.length, nodeCount: nodes.length });
  });

  const httpServer = createServer(app);
  return httpServer;
}
