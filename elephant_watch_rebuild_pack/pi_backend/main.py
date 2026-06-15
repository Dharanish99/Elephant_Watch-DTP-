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

Run:
    source venv/bin/activate
    python main.py
"""

import asyncio
import json
import os
import signal
import time
from datetime import datetime, timezone
from typing import Optional, Tuple

import cv2
import numpy as np
import websockets
from ultralytics import YOLO


# =========================
# Configuration
# =========================

HOST = "0.0.0.0"
PORT = 8765

MODEL_PATH = os.getenv("MODEL_PATH", "best.pt")

# Use "picamera2" for Raspberry Pi Camera Module.
# Use "opencv" for USB webcam.
CAMERA_BACKEND = os.getenv("CAMERA_BACKEND", "picamera2").lower()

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


# =========================
# Camera classes
# =========================

class PiCamera2Capture:
    def __init__(self, width: int, height: int):
        from picamera2 import Picamera2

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


def open_camera():
    if CAMERA_BACKEND == "picamera2":
        print("[CAMERA] Opening Raspberry Pi Camera using Picamera2/libcamera...")
        return PiCamera2Capture(FRAME_WIDTH, FRAME_HEIGHT)

    print(f"[CAMERA] Opening USB/OpenCV camera index {CAMERA_INDEX}...")
    return OpenCVCapture(CAMERA_INDEX, FRAME_WIDTH, FRAME_HEIGHT)


# =========================
# Detection helpers
# =========================

def utc_timestamp() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def is_elephant_class(model: YOLO, class_id: int) -> bool:
    names = getattr(model, "names", {}) or {}

    # Custom 1-class elephant model
    if TREAT_SINGLE_CLASS_MODEL_AS_ELEPHANT and len(names) == 1:
        return True

    class_name = str(names.get(class_id, "")).lower()
    return "elephant" in class_name


def analyze_frame(model: YOLO, frame: np.ndarray):
    """
    Returns:
        annotated_frame, detected, max_confidence, elephant_count
    """
    height, width = frame.shape[:2]
    frame_area = float(width * height)

    results = model.predict(
        source=frame,
        imgsz=YOLO_IMGSZ,
        conf=CONFIDENCE_THRESHOLD,
        iou=IOU_THRESHOLD,
        verbose=False
    )

    result = results[0]
    annotated = frame.copy()
    detected = False
    max_conf = 0.0
    count = 0

    if result.boxes is None or len(result.boxes) == 0:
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

        if area_ratio < MIN_BOX_AREA_RATIO:
            continue

        detected = True
        count += 1
        max_conf = max(max_conf, conf)

        if DRAW_BOXES:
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

    if DRAW_BOXES:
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


def encode_jpeg(frame: np.ndarray) -> Optional[bytes]:
    ok, buffer = cv2.imencode(
        ".jpg",
        frame,
        [int(cv2.IMWRITE_JPEG_QUALITY), JPEG_QUALITY]
    )
    if not ok:
        return None
    return buffer.tobytes()


# =========================
# WebSocket server
# =========================

shutdown_event = asyncio.Event()


async def stream_to_client(websocket, *args):
    client = getattr(websocket, "remote_address", "unknown")
    print(f"[WS] Client connected: {client}")

    print(f"[MODEL] Loading model: {MODEL_PATH}")
    model = YOLO(MODEL_PATH)
    print(f"[MODEL] Loaded. Classes: {model.names}")

    camera = None
    last_alert_time = 0.0
    consecutive_detected_frames = 0
    frame_interval = 1.0 / max(TARGET_FPS, 1.0)

    try:
        camera = open_camera()
        print("[CAMERA] Camera opened successfully.")
        print(f"[WS] Streaming at target {TARGET_FPS} FPS, JPEG quality {JPEG_QUALITY}")

        while not shutdown_event.is_set():
            loop_start = time.time()

            ok, frame = camera.read()
            if not ok or frame is None:
                print("[CAMERA] Failed to read frame.")
                await asyncio.sleep(0.2)
                continue

            frame = cv2.resize(frame, (FRAME_WIDTH, FRAME_HEIGHT))

            annotated, detected, confidence, count = analyze_frame(model, frame)

            if detected:
                consecutive_detected_frames += 1
            else:
                consecutive_detected_frames = 0

            jpeg_bytes = encode_jpeg(annotated)
            if jpeg_bytes:
                await websocket.send(jpeg_bytes)

            now = time.time()
            should_alert = (
                detected
                and consecutive_detected_frames >= CONSECUTIVE_FRAMES_REQUIRED
                and (now - last_alert_time) >= ALERT_COOLDOWN_SECONDS
            )

            if should_alert:
                payload = {
                    "type": "ELEPHANT_DETECTED",
                    "confidence": round(float(confidence), 3),
                    "count": int(count),
                    "timestamp": utc_timestamp(),
                    "message": f"Elephant spotted near camera. Count: {count}, confidence: {confidence:.2f}"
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
                "message": str(exc)
            }
            await websocket.send(json.dumps(error_payload))
        except Exception:
            pass
    finally:
        if camera is not None:
            camera.release()
        print(f"[WS] Cleaned up client: {client}")


async def main():
    print("=" * 60)
    print("ElephantWatch Pi Backend")
    print(f"WebSocket URL: ws://<PI_IP>:{PORT}")
    print(f"Host: {HOST}")
    print(f"Port: {PORT}")
    print(f"Model: {MODEL_PATH}")
    print(f"Camera backend: {CAMERA_BACKEND}")
    print("=" * 60)

    async with websockets.serve(
        stream_to_client,
        HOST,
        PORT,
        max_size=None,
        ping_interval=20,
        ping_timeout=20,
    ):
        print("[SERVER] WebSocket server started.")
        await shutdown_event.wait()


def request_shutdown(*_):
    print("\n[SERVER] Shutdown requested.")
    shutdown_event.set()


if __name__ == "__main__":
    signal.signal(signal.SIGINT, request_shutdown)
    signal.signal(signal.SIGTERM, request_shutdown)

    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
