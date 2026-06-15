"""
Test YOLO model on a single image.

Usage:
    python test_model.py --model best.pt --image camera_test.jpg
"""

import argparse
from pathlib import Path

import cv2
from ultralytics import YOLO


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", default="best.pt")
    parser.add_argument("--image", default="camera_test.jpg")
    parser.add_argument("--conf", type=float, default=0.60)
    parser.add_argument("--imgsz", type=int, default=640)
    args = parser.parse_args()

    model = YOLO(args.model)
    print("Model classes:", model.names)

    results = model.predict(args.image, conf=args.conf, imgsz=args.imgsz, verbose=True)
    annotated = results[0].plot()

    out_path = "prediction_test.jpg"
    cv2.imwrite(out_path, annotated)
    print(f"[OK] Saved {out_path}")


if __name__ == "__main__":
    main()
