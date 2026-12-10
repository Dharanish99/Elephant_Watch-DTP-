"""
ElephantWatch Raspberry Pi Backend
----------------------------------
Single WebSocket server for Expo React Native app.

App expects:
    ws://<PI_IP>:8765

This server sends:
1. Binary messages: raw JPEG frames
2. Text messages: JSON alert payloads when elephant is detected

Recommended OS:
    Raspberry Pi OS Legacy 64-bit Bookworm

Camera support:
    - Picamera2/libcamera for Raspberry Pi Camera Module
    - OpenCV VideoCapture fallback for USB webcam
    - Synthetic generator (--demo / CAMERA_BACKEND=synthetic) for local testing

Run:
    source venv/bin/activate
    python main.py
"""

import argparse
import asyncio
from dataclasses import dataclass
import json
import os
from pathlib import Path
import signal
import time
from datetime import datetime, timezone
from typing import Any, Optional, Tuple

import cv2
import numpy as np
import websockets


# =========================
# Default Configuration (env-overridable)
# =========================

HOST = os.getenv("HOST", "0.0.0.0")
PORT = int(os.getenv("WS_PORT", "8765"))

MODEL_PATH = os.getenv("MODEL_PATH", "best.pt")

# Use "picamera2" for Raspberry Pi Camera Module, "opencv" for USB webcam,
# or "synthetic" for local evaluation without camera hardware.
CAMERA_BACKEND = os.getenv("CAMERA_BACKEND", "picamera2").lower()

# Use "yolo" for real Ultralytics inference or "synthetic" for demo testing.
DETECTOR_BACKEND = os.getenv("DETECTOR_BACKEND", "yolo").lower()

# Used only when CAMERA_BACKEND="opencv"
CAMERA_INDEX = int(os.getenv("CAMERA_INDEX", "0"))

FRAME_WIDTH = int(os.getenv("FRAME_WIDTH", "640"))
FRAME_HEIGHT = int(os.getenv("FRAME_HEIGHT", "480"))

# YOLO inference image size. 416 is faster on Pi 4, 640 is more accurate.
YOLO_IMGSZ = int(os.getenv("YOLO_IMGSZ", "416"))

# Start with 0.60 or 0.65 to reduce false positives.
CONFIDENCE_THRESHOLD = float(os.getenv("CONFIDENCE_THRESHOLD", "0.60"))
IOU_THRESHOLD = float(os.getenv("IOU_THRESHOLD", "0.45"))

# Require detection for several continuous frames before alerting.
CONSECUTIVE_FRAMES_REQUIRED = int(os.getenv("CONSECUTIVE_FRAMES_REQUIRED", "3"))

# Ignore tiny detections that are often false positives.
# Example: 0.01 means box must cover at least 1% of frame area.
MIN_BOX_AREA_RATIO = float(os.getenv("MIN_BOX_AREA_RATIO", "0.01"))

# Alert cooldown while elephant remains visible.
ALERT_COOLDOWN_SECONDS = float(os.getenv("ALERT_COOLDOWN_SECONDS", "5"))

# Stream quality/performance.
JPEG_QUALITY = int(os.getenv("JPEG_QUALITY", "70"))
TARGET_FPS = float(os.getenv("TARGET_FPS", "6"))

# Draw detection boxes on stream.
DRAW_BOXES = os.getenv("DRAW_BOXES", "1") == "1"

# If your trained model has only one class, all detections are treated as elephant.
# If model has multiple classes, class name must contain "elephant".
TREAT_SINGLE_CLASS_MODEL_AS_ELEPHANT = True


@dataclass
class RuntimeConfig:
    """Validated runtime settings for the Pi backend WebSocket server."""

    host: str = HOST
    port: int = PORT
    model_path: str = MODEL_PATH
    camera_backend: str = CAMERA_BACKEND
    detector_backend: str = DETECTOR_BACKEND
    camera_index: int = CAMERA_INDEX
    frame_width: int = FRAME_WIDTH
    frame_height: int = FRAME_HEIGHT
    yolo_imgsz: int = YOLO_IMGSZ
    confidence_threshold: float = CONFIDENCE_THRESHOLD
    iou_threshold: float = IOU_THRESHOLD
    consecutive_frames_required: int = CONSECUTIVE_FRAMES_REQUIRED
    min_box_area_ratio: float = MIN_BOX_AREA_RATIO
    alert_cooldown_seconds: float = ALERT_COOLDOWN_SECONDS
    jpeg_quality: int = JPEG_QUALITY
    target_fps: float = TARGET_FPS
    draw_boxes: bool = DRAW_BOXES

    def validate(self) -> None:
        if self.camera_backend not in {"picamera2", "opencv", "synthetic"}:
            raise ValueError(
                f"Unsupported CAMERA_BACKEND '{self.camera_backend}'. "
                "Choose 'picamera2', 'opencv', or 'synthetic'."
            )
        if self.detector_backend not in {"yolo", "synthetic"}:
            raise ValueError(
                f"Unsupported DETECTOR_BACKEND '{self.detector_backend}'. "
                "Choose 'yolo' or 'synthetic'."
            )
        if not (0.0 <= self.confidence_threshold <= 1.0):
            raise ValueError("CONFIDENCE_THRESHOLD must be between 0.0 and 1.0.")
        if not (0.0 <= self.iou_threshold <= 1.0):
            raise ValueError("IOU_THRESHOLD must be between 0.0 and 1.0.")
        if self.frame_width <= 0 or self.frame_height <= 0:
            raise ValueError("FRAME_WIDTH and FRAME_HEIGHT must be positive integers.")
        if not (1 <= self.jpeg_quality <= 100):
            raise ValueError("JPEG_QUALITY must be between 1 and 100.")
        if self.target_fps <= 0:
            raise ValueError("TARGET_FPS must be greater than 0.")
        if self.consecutive_frames_required < 1:
            raise ValueError("CONSECUTIVE_FRAMES_REQUIRED must be at least 1.")


# =========================
# Camera classes
# =========================

class PiCamera2Capture:
    def __init__(self, width: int, height: int):
        try:
            from picamera2 import Picamera2  # pyright: ignore[reportMissingImports]
        except ImportError as exc:
            raise RuntimeError(
                "Picamera2 is not available. On Raspberry Pi OS run: "
                "sudo apt install -y python3-picamera2 and use --system-site-packages."
            ) from exc

        self.picam2 = Picamera2()
        config = self.picam2.create_preview_configuration(
            main={"size": (width, height), "format": "RGB888"}
        )
        self.picam2.configure(config)
        self.picam2.start()
        time.sleep(1.0)

    def read(self) -> Tuple[bool, Optional[np.ndarray]]:
        try:
            frame_rgb = self.picam2.capture_array()
            frame_bgr = cv2.cvtColor(frame_rgb, cv2.COLOR_RGB2BGR)
            return True, frame_bgr
        except Exception as exc:
            print(f"[CAMERA] Picamera2 read error: {exc}")
            return False, None

    def release(self):
        try:
            self.picam2.stop()
        except Exception:
            pass


class OpenCVCapture:
    def __init__(self, camera_index: int, width: int, height: int):
        self.cap = cv2.VideoCapture(camera_index)
        self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, width)
        self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, height)
        self.cap.set(cv2.CAP_PROP_FPS, 30)

        if not self.cap.isOpened():
            raise RuntimeError(f"Could not open OpenCV camera index {camera_index}")

    def read(self) -> Tuple[bool, Optional[np.ndarray]]:
        return self.cap.read()

    def release(self):
        self.cap.release()


class SyntheticCapture:
    """Generates labeled synthetic camera frames for local evaluation without hardware."""

    def __init__(self, width: int, height: int):
        self.width = width
        self.height = height
        self.frame_num = 0

    def read(self) -> Tuple[bool, Optional[np.ndarray]]:
        frame = np.zeros((self.height, self.width, 3), dtype=np.uint8)
        frame[:, :] = (28, 36, 30)

        # Simulated night-vision grid
        for x in range(0, self.width, 64):
            cv2.line(frame, (x, 0), (x, self.height), (38, 48, 40), 1)
        for y in range(0, self.height, 64):
            cv2.line(frame, (0, y), (self.width, y), (38, 48, 40), 1)

        # Periodically render a moving synthetic silhouette across the frame
        cycle = self.frame_num % 18
        if 4 <= cycle <= 11:
            cx = int(self.width * (0.25 + 0.06 * (cycle - 4)))
            cy = int(self.height * 0.56)
            cv2.ellipse(frame, (cx, cy), (90, 56), 0, 0, 360, (92, 108, 96), -1)
            cv2.circle(frame, (cx + 78, cy - 18), 32, (92, 108, 96), -1)
            cv2.line(frame, (cx + 104, cy - 8), (cx + 114, cy + 44), (92, 108, 96), 12)

        cv2.putText(
            frame,
            f"SYNTHETIC DEMO STREAM #{self.frame_num}",
            (12, self.height - 16),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.55,
            (180, 210, 190),
            1,
            cv2.LINE_AA,
        )
        self.frame_num += 1
        return True, frame

    def release(self):
        pass


def open_camera(
    camera_backend: Optional[str] = None,
    camera_index: Optional[int] = None,
    width: Optional[int] = None,
    height: Optional[int] = None,
):
    backend = (camera_backend or CAMERA_BACKEND).lower()
    idx = CAMERA_INDEX if camera_index is None else camera_index
    w = FRAME_WIDTH if width is None else width
    h = FRAME_HEIGHT if height is None else height

    if backend == "picamera2":
        print("[CAMERA] Opening Raspberry Pi Camera using Picamera2/libcamera...")
        return PiCamera2Capture(w, h)
    if backend == "synthetic":
        print("[CAMERA] Starting synthetic demo camera stream...")
        return SyntheticCapture(w, h)

    print(f"[CAMERA] Opening USB/OpenCV camera index {idx}...")
    return OpenCVCapture(idx, w, h)


# =========================
# Detection helpers
# =========================

def utc_timestamp() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def is_elephant_class(model: Any, class_id: int) -> bool:
    names = getattr(model, "names", {}) or {}

    # Custom 1-class elephant model
    if TREAT_SINGLE_CLASS_MODEL_AS_ELEPHANT and len(names) == 1:
        return True

    class_name = str(names.get(class_id, "")).lower()
    return "elephant" in class_name


class SyntheticDetector:
    """Deterministic detector paired with SyntheticCapture for local demo runs."""

    names = {0: "elephant"}

    def detect(self, frame: np.ndarray, draw_boxes: bool = True) -> Tuple[np.ndarray, bool, float, int]:
        annotated = frame.copy()

        # Locate the synthetic silhouette drawn by SyntheticCapture (BGR: 92, 108, 96)
        mask = (
            (frame[:, :, 0] == 92)
            & (frame[:, :, 1] == 108)
            & (frame[:, :, 2] == 96)
        )
        ys, xs = np.where(mask)
        detected = len(xs) > 100
        conf = 0.89 if detected else 0.0
        count = 1 if detected else 0

        if detected and draw_boxes:
            x1, y1 = max(0, int(xs.min()) - 8), max(0, int(ys.min()) - 8)
            x2, y2 = min(frame.shape[1] - 1, int(xs.max()) + 8), min(frame.shape[0] - 1, int(ys.max()) + 8)
            cv2.rectangle(annotated, (x1, y1), (x2, y2), (0, 255, 0), 2)
            cv2.putText(
                annotated,
                f"Elephant {conf:.2f} (synthetic)",
                (x1, max(25, y1 - 8)),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.65,
                (0, 255, 0),
                2,
                cv2.LINE_AA,
            )

        if draw_boxes:
            status = "ELEPHANT DETECTED (DEMO)" if detected else "Monitoring (Demo)..."
            status_color = (0, 0, 255) if detected else (255, 255, 255)
            cv2.putText(
                annotated,
                status,
                (12, 32),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.75,
                status_color,
                2,
                cv2.LINE_AA,
            )

        return annotated, detected, conf, count


def load_model(model_path: str = MODEL_PATH, detector_backend: str = DETECTOR_BACKEND) -> Any:
    if detector_backend == "synthetic":
        print("[MODEL] Using synthetic demo detector (no YOLO weights required).")
        return SyntheticDetector()

    resolved = Path(model_path)
    if not resolved.exists():
        raise FileNotFoundError(
            f"YOLO model not found at '{resolved}'. Place your trained best.pt in pi_backend/, "
            "set MODEL_PATH, or run with --demo for synthetic evaluation."
        )

    try:
        from ultralytics import YOLO  # pyright: ignore[reportMissingImports]
    except ImportError as exc:
        raise RuntimeError(
            "ultralytics is not installed. Install pi_backend/requirements.txt or run with --demo."
        ) from exc

    print(f"[MODEL] Loading model: {resolved}")
    model = YOLO(str(resolved))
    print(f"[MODEL] Loaded. Classes: {getattr(model, 'names', {})}")
    return model


def analyze_frame(
    model: Any,
    frame: np.ndarray,
    *,
    imgsz: int = YOLO_IMGSZ,
    conf_threshold: float = CONFIDENCE_THRESHOLD,
    iou_threshold: float = IOU_THRESHOLD,
    min_box_area_ratio: float = MIN_BOX_AREA_RATIO,
    draw_boxes: bool = DRAW_BOXES,
):
    """
    Returns:
        annotated_frame, detected, max_confidence, elephant_count
    """
    if isinstance(model, SyntheticDetector):
        return model.detect(frame, draw_boxes=draw_boxes)

    height, width = frame.shape[:2]
    frame_area = float(width * height)
    if frame_area <= 0:
        return frame.copy(), False, 0.0, 0

    results = model.predict(
        source=frame,
        imgsz=imgsz,
        conf=conf_threshold,
        iou=iou_threshold,
        verbose=False,
    )

    result = results[0]
    annotated = frame.copy()
    detected = False
    max_conf = 0.0
    count = 0

    if result.boxes is None or len(result.boxes) == 0:
        if draw_boxes:
            cv2.putText(
                annotated,
                "Monitoring...",
                (12, 32),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.8,
                (255, 255, 255),
                2,
                cv2.LINE_AA,
            )
        return annotated, detected, max_conf, count

    boxes = result.boxes

    for box in boxes:
        cls_id = int(box.cls[0].item())
        conf = float(box.conf[0].item())

        if not is_elephant_class(model, cls_id):
            continue

        x1, y1, x2, y2 = box.xyxy[0].cpu().numpy().astype(int).tolist()
        box_area = max(0, x2 - x1) * max(0, y2 - y1)
        area_ratio = box_area / frame_area

        if area_ratio < min_box_area_ratio:
            continue

        detected = True
        count += 1
        max_conf = max(max_conf, conf)

        if draw_boxes:
            label = f"Elephant {conf:.2f}"
            cv2.rectangle(annotated, (x1, y1), (x2, y2), (0, 255, 0), 2)
            cv2.putText(
                annotated,
                label,
                (x1, max(25, y1 - 8)),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.7,
                (0, 255, 0),
                2,
                cv2.LINE_AA,
            )

    if draw_boxes:
        status = "ELEPHANT DETECTED" if detected else "Monitoring..."
        status_color = (0, 0, 255) if detected else (255, 255, 255)
        cv2.putText(
            annotated,
            status,
            (12, 32),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.8,
            status_color,
            2,
            cv2.LINE_AA,
        )

    return annotated, detected, max_conf, count


def encode_jpeg(frame: np.ndarray, quality: int = JPEG_QUALITY) -> Optional[bytes]:
    ok, buffer = cv2.imencode(
        ".jpg",
        frame,
        [int(cv2.IMWRITE_JPEG_QUALITY), quality],
    )
    if not ok:
        return None
    return buffer.tobytes()


# =========================
# WebSocket server
# =========================

async def stream_to_client(
    websocket: Any,
    model: Any,
    config: RuntimeConfig,
    shutdown_event: asyncio.Event,
    camera_lock: asyncio.Lock,
):
    client = getattr(websocket, "remote_address", "unknown")
    print(f"[WS] Client connected: {client}")

    camera = None
    last_alert_time = 0.0
    consecutive_detected_frames = 0
    frame_interval = 1.0 / max(config.target_fps, 1.0)

    try:
        async with camera_lock:
            camera = open_camera(
                camera_backend=config.camera_backend,
                camera_index=config.camera_index,
                width=config.frame_width,
                height=config.frame_height,
            )
            print("[CAMERA] Camera opened successfully.")
            print(f"[WS] Streaming at target {config.target_fps} FPS, JPEG quality {config.jpeg_quality}")

            while not shutdown_event.is_set():
                loop_start = time.time()

                ok, frame = camera.read()
                if not ok or frame is None:
                    print("[CAMERA] Failed to read frame.")
                    await asyncio.sleep(0.2)
                    continue

                frame = cv2.resize(frame, (config.frame_width, config.frame_height))

                annotated, detected, confidence, count = analyze_frame(
                    model,
                    frame,
                    imgsz=config.yolo_imgsz,
                    conf_threshold=config.confidence_threshold,
                    iou_threshold=config.iou_threshold,
                    min_box_area_ratio=config.min_box_area_ratio,
                    draw_boxes=config.draw_boxes,
                )

                if detected:
                    consecutive_detected_frames += 1
                else:
                    consecutive_detected_frames = 0

                jpeg_bytes = encode_jpeg(annotated, quality=config.jpeg_quality)
                if jpeg_bytes:
                    await websocket.send(jpeg_bytes)

                now = time.time()
                should_alert = (
                    detected
                    and consecutive_detected_frames >= config.consecutive_frames_required
                    and (now - last_alert_time) >= config.alert_cooldown_seconds
                )

                if should_alert:
                    payload = {
                        "type": "ELEPHANT_DETECTED",
                        "confidence": round(float(confidence), 3),
                        "count": int(count),
                        "timestamp": utc_timestamp(),
                        "message": f"Elephant spotted near camera. Count: {count}, confidence: {confidence:.2f}",
                    }
                    await websocket.send(json.dumps(payload))
                    print(f"[ALERT] {payload}")
                    last_alert_time = now

                elapsed = time.time() - loop_start
                sleep_for = max(0.0, frame_interval - elapsed)
                await asyncio.sleep(sleep_for)

    except websockets.exceptions.ConnectionClosed:
        print(f"[WS] Client disconnected: {client}")
    except Exception as exc:
        print(f"[ERROR] {type(exc).__name__}: {exc}")
        try:
            error_payload = {
                "type": "ERROR",
                "timestamp": utc_timestamp(),
                "message": str(exc),
            }
            await websocket.send(json.dumps(error_payload))
        except Exception:
            pass
    finally:
        if camera is not None:
            camera.release()
        print(f"[WS] Cleaned up client: {client}")


async def run_server(
    config: RuntimeConfig,
    shutdown_event: Optional[asyncio.Event] = None,
    ready_future: Optional[asyncio.Future] = None,
):
    config.validate()
    model = load_model(config.model_path, config.detector_backend)
    stop_event = shutdown_event or asyncio.Event()
    camera_lock = asyncio.Lock()

    print("=" * 60)
    print("ElephantWatch Pi Backend")
    print(f"WebSocket URL: ws://<PI_IP>:{config.port}")
    print(f"Host: {config.host}")
    print(f"Port: {config.port}")
    print(f"Model: {config.model_path} ({config.detector_backend})")
    print(f"Camera backend: {config.camera_backend}")
    print("=" * 60)

    async def handler(websocket, *_args):
        await stream_to_client(websocket, model, config, stop_event, camera_lock)

    async with websockets.serve(
        handler,
        config.host,
        config.port,
        max_size=None,
        ping_interval=20,
        ping_timeout=20,
    ) as server:
        bound_port = server.sockets[0].getsockname()[1] if server.sockets else config.port
        print(f"[SERVER] WebSocket server started on port {bound_port}.")
        if ready_future is not None and not ready_future.done():
            ready_future.set_result(bound_port)
        await stop_event.wait()


def build_config_from_args(argv: Optional[list] = None) -> RuntimeConfig:
    parser = argparse.ArgumentParser(description="ElephantWatch Raspberry Pi WebSocket server")
    parser.add_argument("--host", default=HOST)
    parser.add_argument("--port", type=int, default=PORT)
    parser.add_argument("--model", default=MODEL_PATH)
    parser.add_argument(
        "--camera-backend",
        choices=["picamera2", "opencv", "synthetic"],
        default=CAMERA_BACKEND,
    )
    parser.add_argument(
        "--detector-backend",
        choices=["yolo", "synthetic"],
        default=DETECTOR_BACKEND,
    )
    parser.add_argument("--camera-index", type=int, default=CAMERA_INDEX)
    parser.add_argument("--target-fps", type=float, default=TARGET_FPS)
    parser.add_argument("--conf", type=float, default=CONFIDENCE_THRESHOLD)
    parser.add_argument(
        "--demo",
        action="store_true",
        help="Run with synthetic camera and synthetic detector (no Pi hardware or best.pt needed)",
    )
    args = parser.parse_args(argv)

    camera_backend = "synthetic" if args.demo else args.camera_backend
    detector_backend = "synthetic" if args.demo else args.detector_backend

    return RuntimeConfig(
        host=args.host,
        port=args.port,
        model_path=args.model,
        camera_backend=camera_backend,
        detector_backend=detector_backend,
        camera_index=args.camera_index,
        target_fps=args.target_fps,
        confidence_threshold=args.conf,
    )


async def main(argv: Optional[list] = None):
    config = build_config_from_args(argv)
    stop_event = asyncio.Event()

    def request_shutdown(*_):
        print("\n[SERVER] Shutdown requested.")
        stop_event.set()

    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            signal.signal(sig, request_shutdown)
        except (ValueError, OSError):
            pass

    await run_server(config, shutdown_event=stop_event)


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
