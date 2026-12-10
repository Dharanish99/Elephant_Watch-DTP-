# ElephantWatch

Real-time AI elephant detection, live telemetry streaming, and community alert monitoring built with an **Expo React Native** app, an **Express.js** relay API, a **Raspberry Pi / Python YOLOv8** WebSocket edge backend, and a **Google Colab** training pipeline.

> **Note on demo data:** Out of the box, the Express API seeds synthetic monitoring nodes and sample sightings around Amboseli coordinates (`-2.65`, `37.26`), and `pi_backend/main.py --demo` provides a synthetic camera stream and detector so engineers can evaluate the full workflow without Raspberry Pi hardware or trained model weights.

---

## The Problem & Solution

Human-elephant conflict near forest corridors and agricultural borders requires fast, reliable early warnings rather than manual camera review. **ElephantWatch** runs YOLOv8 inference at the edge on a Raspberry Pi camera node, streams annotated JPEG frames and detection alerts over a single WebSocket channel (`ws://<PI_IP>:8765`), and notifies operators on mobile and web with:

- **Live Telemetry Stream:** Real-time MJPEG-over-WebSocket frames (`8765`), live FPS counter, signal quality bars, and reconnect controls ([`mobile/app/(tabs)/camera.tsx`](mobile/app/%28tabs%29/camera.tsx)).
- **Instant Threat Alerts & Voice Broadcast:** Animated global alert banner, severity classification (`CAUTION`, `WARNING` >= 75%, `CRITICAL` >= 90%), and throttled multilingual text-to-speech in English, Hindi, and Tamil via `expo-speech` ([`mobile/services/ttsService.ts`](mobile/services/ttsService.ts)).
- **Alert Vault & Inspection:** Persistent local cache (`AsyncStorage`) synced with the Express relay API, filterable by severity and time window, with detailed coordinate and confidence breakdown ([`mobile/app/(tabs)/history.tsx`](mobile/app/%28tabs%29/history.tsx), [`mobile/app/alert/[id].tsx`](mobile/app/alert/%5Bid%5D.tsx)).
- **GIS Community Node Map:** Interactive native `react-native-maps` view with 500 m alert/monitoring/safe radius overlays and a web fallback node list ([`mobile/components/CommunityMapView.tsx`](mobile/components/CommunityMapView.tsx), [`mobile/components/CommunityMapView.web.tsx`](mobile/components/CommunityMapView.web.tsx)).

---

## Tech Stack

| Layer | Technologies | Location |
| --- | --- | --- |
| **Mobile & Web UI** | Expo SDK 54, React Native 0.81, Expo Router 6, TypeScript, TanStack Query, `expo-speech`, `react-native-maps` | [`mobile/app/`](mobile/app/) |
| **Relay API Server** | Node.js, Express 5, TypeScript (`tsx` / `esbuild`), Drizzle schema (`pg` optional) | [`mobile/server/`](mobile/server/) |
| **Edge Inference Node** | Python 3.11+, OpenCV, `websockets`, Ultralytics YOLOv8, `picamera2` (Pi OS Bookworm) | [`pi_backend/`](pi_backend/) |
| **Model Training** | Ultralytics YOLOv8n (`yolov8n.pt`), Roboflow dataset downloader, optional NCNN export | [`training/`](training/) |
| **CI Automation** | GitHub Actions (`typecheck`, `lint`, API tests, server bundle, Expo web export, `pytest`) | [`.github/workflows/ci.yml`](.github/workflows/ci.yml) |

---

## Repository Structure

```text
.
├── .github/workflows/ci.yml        # GitHub Actions validation pipeline
├── .env.example                    # Environment variable reference across components
├── docs/
│   ├── hardware/                   # Physical Raspberry Pi + camera module prototype photo
│   ├── screenshots/                # Verified UI captures (Expo web + synthetic demo stream)
│   └── samples/                    # Sample annotated JPEG frame and API/WebSocket JSON payloads
├── mobile/                         # Expo React Native app + Express API server
│   ├── app/                        # Expo Router tabs (index, camera, gis, history, settings) & alert/[id]
│   ├── components/                 # Maps, ErrorBoundary, and themed glass UI components
│   ├── context/                    # AlertsContext (polling, AsyncStorage cache, WebSocket forwarding)
│   ├── lib/                        # QueryClient & environment-aware API URL resolver
│   ├── scripts/                    # Cross-platform env runner, Expo dev launcher, static build script
│   ├── server/                     # Express 5 API routes, CORS, landing page, and route tests
│   └── services/                   # Multilingual TTS alert service
├── pi_backend/                     # Raspberry Pi WebSocket server, hardware tests, and pytest suite
│   ├── main.py                     # Edge WebSocket server (picamera2 / opencv / --demo synthetic)
│   ├── test_camera.py              # Camera smoke test (--backend picamera2 | opencv | synthetic)
│   ├── test_model.py               # Single-image YOLO prediction helper
│   └── README.md                   # Raspberry Pi OS Bookworm setup & tuning guide
└── training/                       # Google Colab YOLOv8 training notebook and Python script
```

---

## Architecture & Data Flow

```text
┌───────────────────────────┐      ws://<PI_IP>:8765       ┌──────────────────────────────┐
│   Raspberry Pi Edge Node  │ ───────────────────────────► │   ElephantWatch Mobile App   │
│   (pi_backend/main.py)    │  Binary: annotated JPEG      │   (Expo / React Native)      │
│                           │  Text: ELEPHANT_DETECTED     │                              │
│  • Picamera2 / OpenCV     │                              │  • Live Camera HUD + FPS     │
│  • YOLOv8 (best.pt)       │                              │  • Voice TTS (en / hi / ta)  │
│  • Multi-frame debounce   │                              │  • AsyncStorage cache        │
└───────────────────────────┘                              └──────────────┬───────────────┘
                                                                          │
                                                    HTTP /api/alerts      │  Polling:
                                                    POST / GET / DELETE   ▼  alerts (10s), nodes (15s)
                                                           ┌──────────────────────────────┐
                                                           │   Express Relay API (:5000)  │
                                                           │   (mobile/server/index.ts)   │
                                                           └──────────────────────────────┘
```

### Key Runtime Contracts

- **Pi WebSocket (`ws://<PI_IP>:8765`)**:
  - **Binary frames**: JPEG-encoded video frames (`JPEG_QUALITY`, default `70`).
  - **Text frames**: JSON alert emitted after `CONSECUTIVE_FRAMES_REQUIRED` (default `3`) frames with matching class boxes covering `>= MIN_BOX_AREA_RATIO` (default `0.01`) and respecting `ALERT_COOLDOWN_SECONDS` (default `5`s):
    ```json
    {
      "type": "ELEPHANT_DETECTED",
      "confidence": 0.89,
      "count": 1,
      "timestamp": "2026-12-10T09:24:19Z",
      "message": "Elephant spotted near camera. Count: 1, confidence: 0.89"
    }
    ```
- **Express REST API (`http://localhost:5000`)**:
  - `GET /api/status` — server health, alert count, node count.
  - `GET /api/alerts` — list recorded alerts.
  - `POST /api/alerts` — store an alert `{ timestamp, confidence, image_url, latitude, longitude }` (supports `0, 0` coordinates when forwarded from edge WebSocket alerts).
  - `DELETE /api/alerts` — clear stored alerts.
  - `GET /api/nodes` — list monitoring nodes.
  - `PATCH /api/nodes/:id` — update node `last_detection_timestamp` or `is_active`.

---

## Prerequisites

- **Node.js** `>= 20` (tested on Node `v24.19.0` with `npm 11.6.0`; CI runs Node `22`)
- **Python** `>= 3.10` (tested on Python `3.14.0`; CI runs Python `3.11`)
- **Optional hardware (for live field deployment):**
  - Raspberry Pi 4 running Raspberry Pi OS Legacy 64-bit (Bookworm) with Pi Camera Module or USB webcam ([`pi_backend/README.md`](pi_backend/README.md))
  - Trained YOLOv8 weights (`best.pt` or exported `best_ncnn_model` via [`training/train_elephant_yolo_colab.ipynb`](training/train_elephant_yolo_colab.ipynb))

---

## Quick Start (Fresh Checkout)

### 1. Clone and configure environment

```bash
git clone https://github.com/Dharanish99/Elephant_Watch-DTP-.git
cd Elephant_Watch-DTP-
cp mobile/.env.example mobile/.env
```

### 2. Install dependencies

```bash
# Terminal 1: Mobile & Express API dependencies
cd mobile
npm ci

# Terminal 2: Python edge backend dependencies (desktop/demo & tests)
python -m venv .venv
# Linux/macOS: source .venv/bin/activate
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
pip install -r pi_backend/requirements-dev.txt
```

> On Raspberry Pi hardware, follow [`pi_backend/README.md`](pi_backend/README.md) to create the venv with `--system-site-packages` so `python3-picamera2` and `python3-opencv` are accessible, and install `pi_backend/requirements.txt`.

### 3. Run the end-to-end local demo (no hardware required)

Open three terminals from the repository root:

```bash
# Terminal 1 — Start the Express API server (http://localhost:5000)
cd mobile
npm run server:dev
```

```bash
# Terminal 2 — Start the Pi WebSocket backend in synthetic demo mode (ws://127.0.0.1:8765)
python pi_backend/main.py --demo --host 127.0.0.1 --port 8765
```

```bash
# Terminal 3 — Start the Expo dev client (press 'w' for web, or scan QR with Expo Go)
cd mobile
npm run expo:dev
```

### Usage Example: Connect & Verify Live Telemetry

1. Open the app (web or Expo Go) and go to the **Settings** tab.
2. Under **Pi Telemetry Address**, enter `127.0.0.1` (for the local `--demo` backend) or your Raspberry Pi LAN IP, then tap **Save Telemetry IP**.
3. Confirm the status indicator changes to **STATUS: CONNECTED** and **Hardware System Active · Online**.
4. Switch to **Camera** to watch live annotated frames (`ws://127.0.0.1:8765`) and see the **ELEPHANT DETECTED** banner trigger automatically when the synthetic detection enters the frame.
5. Check **History** (`Alert Vault`) and **Map** (`Community Map`) to inspect persisted detection logs and sensor zone status.

You can also post a test alert directly to the Express API:

```bash
curl -X POST http://localhost:5000/api/alerts \
  -H "Content-Type: application/json" \
  -d '{"timestamp":"2026-12-10T09:00:00Z","confidence":0.94,"image_url":"","latitude":-2.6527,"longitude":37.2606}'
```

---

## Validation Commands

Run all checks locally from a clean install:

```bash
# Mobile & Express API checks (run from mobile/)
cd mobile
npm run typecheck      # TypeScript strict typecheck (tsc --noEmit)
npm run lint           # Expo ESLint suite
npm test               # Express API integration tests (node:test via tsx)
npm run server:build   # Bundle Express server -> server_dist/index.mjs
npx expo export --platform web --output-dir .tmp-web-export
```

```bash
# Python edge backend & training script checks (run from repo root)
python -m py_compile pi_backend/main.py pi_backend/test_camera.py pi_backend/test_model.py training/train_elephant_yolo_colab.py
pytest pi_backend/tests -v
python pi_backend/test_camera.py --backend synthetic
```

---

## Visual Evidence & Sample Outputs

### Hardware Prototype

Benchtop edge-node prototype showing the Raspberry Pi board connected via CSI ribbon cable to the camera module inside a compact enclosure with USB power input:

![Raspberry Pi edge node and CSI camera module prototype](docs/hardware/raspberry-pi-prototype.jpg)

### Mobile & Web Interface

The screenshots below were captured locally from the exported Expo web build (`412x915` dark viewport) connected to the Express API (`localhost:5000`) and `pi_backend/main.py --demo` (`ws://127.0.0.1:8765`).

| Home Dashboard & Live Alert Banner | Live WebSocket Camera Stream | Alert Vault (`History`) | Community Map (`Web`) |
| :---: | :---: | :---: | :---: |
| ![Home Dashboard](docs/screenshots/home-dashboard.png) | ![Live Camera Demo](docs/screenshots/live-camera-demo.png) | ![Alert History](docs/screenshots/alert-history.png) | ![Community Map](docs/screenshots/community-map-web.png) |

Additional captured evidence in `docs/`:
- [`docs/screenshots/alert-detail.png`](docs/screenshots/alert-detail.png) — Detailed alert view with confidence bar and coordinates
- [`docs/screenshots/settings.png`](docs/screenshots/settings.png) — Raspberry Pi IP configuration, stream settings, and voice alert controls
- [`docs/samples/synthetic_detection_frame.jpg`](docs/samples/synthetic_detection_frame.jpg) — Annotated `640x480` JPEG frame received from `pi_backend/main.py --demo`
- [`docs/samples/sample_api_and_ws_outputs.json`](docs/samples/sample_api_and_ws_outputs.json) — Captured JSON payloads from `/api/status`, `/api/nodes`, `/api/alerts`, and WebSocket `ELEPHANT_DETECTED`

---

## Deployment & Training Notes

- **Mobile / Express Server (`mobile/`):**
  - Production server build: `npm run server:build && npm run server:prod` (listens on `0.0.0.0:${PORT:-5000}`).
  - Optional Postgres / Drizzle configuration exists in [`mobile/drizzle.config.ts`](mobile/drizzle.config.ts) and [`mobile/shared/schema.ts`](mobile/shared/schema.ts); runtime alerts and monitoring nodes currently use an in-memory store in [`mobile/server/routes.ts`](mobile/server/routes.ts) paired with client `AsyncStorage` caching.
  - Note on Android cleartext WebSocket (`ws://`): when building a standalone Android APK/AAB, verify Android cleartext networking permits `ws://<PI_IP>:8765` on your local field LAN.
- **Raspberry Pi Edge Node (`pi_backend/`):**
  - See [`pi_backend/README.md`](pi_backend/README.md) for OS imaging, `python3-picamera2` installation, false-positive tuning (`CONFIDENCE_THRESHOLD`, `CONSECUTIVE_FRAMES_REQUIRED`, `MIN_BOX_AREA_RATIO`), and NCNN export performance flags.
- **YOLO Model Training (`training/`):**
  - Open [`training/train_elephant_yolo_colab.ipynb`](training/train_elephant_yolo_colab.ipynb) in Google Colab, provide your `ROBOFLOW_API_KEY` (never commit keys), optionally upload `negatives.zip` hard-negative background frames, train `yolov8n.pt`, and copy the resulting `best.pt` into `pi_backend/best.pt`.
