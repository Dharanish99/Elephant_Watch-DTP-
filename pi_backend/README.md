# ElephantWatch Raspberry Pi Backend

## Final app contract

The Expo app connects to:

```text
ws://<PI_IP>:8765
```

> **Quick local evaluation without Raspberry Pi hardware:** Run `python main.py --demo --host 127.0.0.1` from this directory (using `requirements-dev.txt`) to start a synthetic camera stream and detector on port `8765`.

The Pi backend sends:

1. Binary WebSocket messages: JPEG frames
2. Text WebSocket messages: alert JSON

Alert JSON:

```json
{
  "type": "ELEPHANT_DETECTED",
  "confidence": 0.87,
  "count": 1,
  "timestamp": "2026-06-14T12:00:00Z",
  "message": "Elephant spotted near camera"
}
```

---

## Recommended Raspberry Pi OS

For the 2-day rebuild, use:

```text
Raspberry Pi OS Legacy 64-bit Desktop, Debian 12 Bookworm
```

Reason:
- Ultralytics Raspberry Pi setup is tested on Bookworm.
- Picamera2/libcamera path is supported.
- Desktop image helps camera testing faster.
- Avoid old `picamera`; use `picamera2`.

---

## Flash OS

Use Raspberry Pi Imager.

Recommended settings:
- Device: Raspberry Pi 4
- OS: Raspberry Pi OS (Legacy, 64-bit)
- Version: Desktop Bookworm
- Enable SSH
- Set username/password
- Configure Wi-Fi
- Set locale/timezone

---

## First boot commands

```bash
sudo apt update
sudo apt full-upgrade -y
sudo reboot
```

After reboot:

```bash
python3 --version
uname -a
```

---

## Camera test from terminal

For Raspberry Pi Camera Module:

```bash
rpicam-hello -t 5000
rpicam-still -o test.jpg
```

If those commands do not exist:

```bash
sudo apt install -y rpicam-apps
```

---

## Install system packages

```bash
sudo apt update
sudo apt install -y \
  python3-pip \
  python3-venv \
  python3-picamera2 \
  python3-opencv \
  libopenblas-dev \
  libatlas-base-dev \
  libjpeg-dev \
  libpng-dev
```

---

## Create project and venv

```bash
mkdir -p ~/elephant-watch-pi
cd ~/elephant-watch-pi
```

Copy or run from `pi_backend/` in this repository (adding your trained `best.pt` when using real YOLO inference):

```text
main.py
requirements.txt
requirements-dev.txt
test_camera.py
test_model.py
best.pt
```

Create virtual environment:

```bash
python3 -m venv --system-site-packages venv
source venv/bin/activate
pip install --upgrade pip wheel setuptools
pip install -r requirements.txt
```

Important:
Do not use a normal venv for Picamera2. Use `--system-site-packages`.

---

## Test camera

For Pi Camera Module:

```bash
source venv/bin/activate
python test_camera.py --backend picamera2
```

For USB webcam:

```bash
source venv/bin/activate
python test_camera.py --backend opencv --camera-index 0
```

For synthetic local test (no camera required):

```bash
python test_camera.py --backend synthetic
```

Expected output:

```text
[OK] Saved camera_test.jpg
```

---

## Test model

```bash
source venv/bin/activate
python test_model.py --model best.pt --image camera_test.jpg
```

Expected output:

```text
prediction_test.jpg
```

---

## Run backend

For synthetic local evaluation (no Pi camera or `best.pt` required):

```bash
python main.py --demo --host 127.0.0.1
```

For Pi Camera Module:

```bash
source venv/bin/activate
python main.py
```

For USB webcam:

```bash
source venv/bin/activate
CAMERA_BACKEND=opencv CAMERA_INDEX=0 python main.py
```

Find Pi IP:

```bash
hostname -I
```

Enter only the IP in the Android app settings, for example:

```text
192.168.1.105
```

Do not enter:

```text
ws://192.168.1.105:8765
```

The app already adds `ws://` and port `8765`.

---

## False positive reduction settings

Use these environment variables:

```bash
CONFIDENCE_THRESHOLD=0.65 \
CONSECUTIVE_FRAMES_REQUIRED=4 \
MIN_BOX_AREA_RATIO=0.015 \
python main.py
```

If detection is missing real elephants, lower threshold:

```bash
CONFIDENCE_THRESHOLD=0.50 python main.py
```

---

## Performance settings for Pi 4

Faster:

```bash
YOLO_IMGSZ=416 TARGET_FPS=5 JPEG_QUALITY=65 python main.py
```

More accurate:

```bash
YOLO_IMGSZ=640 TARGET_FPS=3 JPEG_QUALITY=70 python main.py
```

---

## Troubleshooting

### App cannot connect
- Phone and Pi must be on same Wi-Fi.
- Use `hostname -I` to get Pi IP.
- Backend must run on port `8765` (override with `WS_PORT` or `--port` if needed).
- Android may block cleartext `ws://`; enable cleartext traffic in Expo Android config.

### Camera fails
Try:

```bash
rpicam-hello -t 5000
```

If this fails, fix camera cable/OS/camera detection first.

### Picamera2 import fails
Make sure:

```bash
sudo apt install -y python3-picamera2
python3 -m venv --system-site-packages venv
```

### Model too slow
Use:

```bash
YOLO_IMGSZ=416 TARGET_FPS=4 python main.py
```

Or export model to NCNN from Colab and set:

```bash
MODEL_PATH=best_ncnn_model python main.py
```
