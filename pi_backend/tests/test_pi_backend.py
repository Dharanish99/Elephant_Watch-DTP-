import asyncio
import json
from pathlib import Path
import sys

import numpy as np
import pytest
import websockets

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import main as pi_main  # noqa: E402


class _FakeTensor:
    def __init__(self, data):
        self._data = data

    def item(self):
        return self._data

    def cpu(self):
        return self

    def numpy(self):
        return np.array(self._data)


class _FakeBox:
    def __init__(self, cls_id, conf, xyxy):
        self.cls = [_FakeTensor(cls_id)]
        self.conf = [_FakeTensor(conf)]
        self.xyxy = [_FakeTensor(xyxy)]


class _FakeResult:
    def __init__(self, boxes):
        self.boxes = boxes


class _FakeModel:
    def __init__(self, names, boxes):
        self.names = names
        self._boxes = boxes

    def predict(self, **_kwargs):
        return [_FakeResult(self._boxes)]


def test_is_elephant_class_handles_single_and_multi_class():
    single_class = _FakeModel({0: "object"}, [])
    assert pi_main.is_elephant_class(single_class, 0) is True

    multi_class = _FakeModel({0: "cow", 1: "Asian Elephant"}, [])
    assert pi_main.is_elephant_class(multi_class, 0) is False
    assert pi_main.is_elephant_class(multi_class, 1) is True


def test_analyze_frame_filters_small_boxes_and_non_elephants():
    frame = np.zeros((480, 640, 3), dtype=np.uint8)
    # Box 0: cow (ignored), Box 1: tiny 5x5 elephant (<1% frame area, ignored), Box 2: valid elephant
    boxes = [
        _FakeBox(0, 0.95, [10, 10, 200, 200]),
        _FakeBox(1, 0.88, [10, 10, 15, 15]),
        _FakeBox(1, 0.84, [100, 100, 300, 300]),
    ]
    model = _FakeModel({0: "cow", 1: "elephant"}, boxes)

    annotated, detected, max_conf, count = pi_main.analyze_frame(
        model, frame, min_box_area_ratio=0.01, draw_boxes=True
    )

    assert annotated.shape == frame.shape
    assert detected is True
    assert count == 1
    assert pytest.approx(max_conf, 0.001) == 0.84


def test_encode_jpeg_and_synthetic_capture():
    cam = pi_main.SyntheticCapture(640, 480)
    ok, frame = cam.read()
    assert ok is True
    assert frame is not None
    assert frame.shape == (480, 640, 3)

    jpeg = pi_main.encode_jpeg(frame, quality=70)
    assert jpeg is not None
    assert jpeg[:2] == b"\xff\xd8"


def test_load_model_missing_file_raises_actionable_error(tmp_path):
    missing = tmp_path / "missing_best.pt"
    with pytest.raises(FileNotFoundError, match="YOLO model not found"):
        pi_main.load_model(str(missing), detector_backend="yolo")


def test_runtime_config_validation():
    bad = pi_main.RuntimeConfig(jpeg_quality=150)
    with pytest.raises(ValueError, match="JPEG_QUALITY"):
        bad.validate()


@pytest.mark.asyncio
async def test_websocket_server_streams_jpeg_and_alert_in_synthetic_demo():
    loop = asyncio.get_running_loop()
    ready_future = loop.create_future()
    stop_event = asyncio.Event()

    config = pi_main.RuntimeConfig(
        host="127.0.0.1",
        port=0,
        camera_backend="synthetic",
        detector_backend="synthetic",
        consecutive_frames_required=2,
        alert_cooldown_seconds=0.1,
        target_fps=30.0,
    )

    server_task = asyncio.create_task(
        pi_main.run_server(config, shutdown_event=stop_event, ready_future=ready_future)
    )

    try:
        port = await asyncio.wait_for(ready_future, timeout=5.0)
        received_jpeg = False
        received_alert = None

        async with websockets.connect(f"ws://127.0.0.1:{port}") as ws:
            for _ in range(25):
                msg = await asyncio.wait_for(ws.recv(), timeout=5.0)
                if isinstance(msg, bytes):
                    assert msg[:2] == b"\xff\xd8"
                    received_jpeg = True
                else:
                    payload = json.loads(msg)
                    if payload.get("type") == "ELEPHANT_DETECTED":
                        received_alert = payload
                        break

        assert received_jpeg is True
        assert received_alert is not None
        assert received_alert["count"] == 1
        assert 0.0 <= received_alert["confidence"] <= 1.0
        assert received_alert["timestamp"].endswith("Z")
    finally:
        stop_event.set()
        await asyncio.wait_for(server_task, timeout=5.0)
