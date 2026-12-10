"""
Camera test for Raspberry Pi (and synthetic local verification).

Examples:
    python test_camera.py --backend picamera2
    python test_camera.py --backend opencv --camera-index 0
    python test_camera.py --backend synthetic

It saves a frame as camera_test.jpg.
Use --display only if you have a desktop/display attached.
"""

import argparse
import time

import cv2
import numpy as np


def test_picamera2(width: int, height: int, display: bool):
    try:
        from picamera2 import Picamera2  # pyright: ignore[reportMissingImports]
    except ImportError as exc:
        raise RuntimeError(
            "Picamera2 is not installed. Run on Raspberry Pi OS with python3-picamera2 "
            "or test with --backend opencv / --backend synthetic."
        ) from exc

    picam2 = Picamera2()
    config = picam2.create_preview_configuration(
        main={"size": (width, height), "format": "RGB888"}
    )
    picam2.configure(config)
    picam2.start()
    time.sleep(1.0)

    print("[OK] Picamera2 started. Capturing frames...")
    last_frame = None

    try:
        for _ in range(60):
            frame_rgb = picam2.capture_array()
            frame_bgr = cv2.cvtColor(frame_rgb, cv2.COLOR_RGB2BGR)
            last_frame = frame_bgr

            if display:
                cv2.imshow("Picamera2 Test - press q to exit", frame_bgr)
                if cv2.waitKey(1) & 0xFF == ord("q"):
                    break
    finally:
        picam2.stop()

    if last_frame is not None:
        cv2.imwrite("camera_test.jpg", last_frame)
        print("[OK] Saved camera_test.jpg")

    if display:
        cv2.destroyAllWindows()


def test_opencv(camera_index: int, width: int, height: int, display: bool):
    cap = cv2.VideoCapture(camera_index)
    cap.set(cv2.CAP_PROP_FRAME_WIDTH, width)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, height)

    if not cap.isOpened():
        raise RuntimeError(f"Could not open OpenCV camera index {camera_index}")

    print("[OK] OpenCV camera started. Capturing frames...")
    last_frame = None

    try:
        for _ in range(60):
            ok, frame = cap.read()
            if not ok:
                print("[WARN] Failed to read frame")
                continue

            last_frame = frame

            if display:
                cv2.imshow("OpenCV Camera Test - press q to exit", frame)
                if cv2.waitKey(1) & 0xFF == ord("q"):
                    break
    finally:
        cap.release()

    if last_frame is not None:
        cv2.imwrite("camera_test.jpg", last_frame)
        print("[OK] Saved camera_test.jpg")

    if display:
        cv2.destroyAllWindows()


def test_synthetic(width: int, height: int):
    frame = np.zeros((height, width, 3), dtype=np.uint8)
    frame[:, :] = (32, 42, 36)
    cv2.putText(
        frame,
        "ElephantWatch Synthetic Camera Test",
        (20, height // 2),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.7,
        (200, 230, 210),
        2,
        cv2.LINE_AA,
    )
    cv2.imwrite("camera_test.jpg", frame)
    print("[OK] Saved camera_test.jpg")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--backend",
        choices=["picamera2", "opencv", "synthetic"],
        default="picamera2",
    )
    parser.add_argument("--camera-index", type=int, default=0)
    parser.add_argument("--width", type=int, default=640)
    parser.add_argument("--height", type=int, default=480)
    parser.add_argument("--display", action="store_true")
    args = parser.parse_args()

    if args.backend == "picamera2":
        test_picamera2(args.width, args.height, args.display)
    elif args.backend == "synthetic":
        test_synthetic(args.width, args.height)
    else:
        test_opencv(args.camera_index, args.width, args.height, args.display)


if __name__ == "__main__":
    main()
