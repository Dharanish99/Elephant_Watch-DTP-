"""
Test YOLO model on a single image.

Usage:
    python test_model.py --model best.pt --image camera_test.jpg
"""

import argparse
from pathlib import Path

import cv2


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", default="best.pt")
    parser.add_argument("--image", default="camera_test.jpg")
    parser.add_argument("--conf", type=float, default=0.60)
    parser.add_argument("--imgsz", type=int, default=640)
    args = parser.parse_args()

    model_path = Path(args.model)
    image_path = Path(args.image)
    if not model_path.exists():
        raise FileNotFoundError(f"Model path not found: {model_path}")
    if not image_path.exists():
        raise FileNotFoundError(f"Input image not found: {image_path}")

    from ultralytics import YOLO  # pyright: ignore[reportMissingImports]

    model = YOLO(str(model_path))
    print("Model classes:", model.names)

    results = model.predict(str(image_path), conf=args.conf, imgsz=args.imgsz, verbose=True)
    annotated = results[0].plot()

    out_path = "prediction_test.jpg"
    cv2.imwrite(out_path, annotated)
    print(f"[OK] Saved {out_path}")


if __name__ == "__main__":
    main()
