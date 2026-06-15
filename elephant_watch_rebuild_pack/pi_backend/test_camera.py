"""
Camera test for Raspberry Pi.

Examples:
    python test_camera.py --backend picamera2
    python test_camera.py --backend opencv --camera-index 0

It saves a frame as camera_test.jpg.
Use --display only if you have a desktop/display attached.
"""

import argparse
import time
from pathlib import Path

import cv2


def test_picamera2(width, height, display):
    from picamera2 import Picamera2

    picam2 = Picamera2()
    config = picam2.create_preview_configuration(
        main={"size": (width, height), "format": "RGB888"}
    )
    picam2.configure(config)
    picam2.start()
    time.sleep(1.0)

    print("[OK] Picamera2 started. Capturing frames...")
    last_frame = None

    for i in range(60):
        frame_rgb = picam2.capture_array()
        frame_bgr = cv2.cvtColor(frame_rgb, cv2.COLOR_RGB2BGR)
        last_frame = frame_bgr

        if display:
            cv2.imshow("Picamera2 Test - press q to exit", frame_bgr)
            if cv2.waitKey(1) & 0xFF == ord("q"):
                break

    picam2.stop()

    if last_frame is not None:
        cv2.imwrite("camera_test.jpg", last_frame)
        print("[OK] Saved camera_test.jpg")

    if display:
        cv2.destroyAllWindows()


def test_opencv(camera_index, width, height, display):
    cap = cv2.VideoCapture(camera_index)
    cap.set(cv2.CAP_PROP_FRAME_WIDTH, width)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, height)

    if not cap.isOpened():
        raise RuntimeError(f"Could not open OpenCV camera index {camera_index}")

    print("[OK] OpenCV camera started. Capturing frames...")
    last_frame = None

    for i in range(60):
        ok, frame = cap.read()
        if not ok:
            print("[WARN] Failed to read frame")
            continue

        last_frame = frame

        if display:
            cv2.imshow("OpenCV Camera Test - press q to exit", frame)
            if cv2.waitKey(1) & 0xFF == ord("q"):
                break

    cap.release()

    if last_frame is not None:
        cv2.imwrite("camera_test.jpg", last_frame)
        print("[OK] Saved camera_test.jpg")

    if display:
        cv2.destroyAllWindows()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--backend", choices=["picamera2", "opencv"], default="picamera2")
    parser.add_argument("--camera-index", type=int, default=0)
    parser.add_argument("--width", type=int, default=640)
    parser.add_argument("--height", type=int, default=480)
    parser.add_argument("--display", action="store_true")
    args = parser.parse_args()

    if args.backend == "picamera2":
        test_picamera2(args.width, args.height, args.display)
    else:
        test_opencv(args.camera_index, args.width, args.height, args.display)


if __name__ == "__main__":
    main()
