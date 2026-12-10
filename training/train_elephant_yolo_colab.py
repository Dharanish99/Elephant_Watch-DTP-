"""
Google Colab training script for ElephantWatch YOLO model.

Run this in Google Colab.

Goal:
- Download Roboflow elephant detection dataset in YOLOv8 format.
- Validate labels.
- Optionally add hard negative images with empty labels.
- Train YOLOv8 nano.
- Validate.
- Test predictions.
- Download best.pt.
- Optional: export to NCNN for Raspberry Pi.

Important:
You need a Roboflow API key.
Get it from Roboflow account settings.
"""

# ============================================================
# 1. Install dependencies (uncomment in Colab if needed)
# ============================================================
# In Google Colab / Jupyter, install dependencies with:
#   pip install -q ultralytics roboflow pyyaml

import os
import shutil
import random
from pathlib import Path
import yaml
from ultralytics import YOLO  # pyright: ignore[reportMissingImports]

try:
    from google.colab import files  # pyright: ignore[reportMissingImports]
except ImportError:
    files = None

# ============================================================
# 2. Download Elephant dataset from Roboflow Universe
# ============================================================

# Set ROBOFLOW_API_KEY in Colab secrets/environment or replace the placeholder locally.
ROBOFLOW_API_KEY = os.getenv("ROBOFLOW_API_KEY", "PASTE_YOUR_ROBOFLOW_API_KEY_HERE")
if not ROBOFLOW_API_KEY or ROBOFLOW_API_KEY == "PASTE_YOUR_ROBOFLOW_API_KEY_HERE":
    raise ValueError(
        "Set ROBOFLOW_API_KEY environment variable or replace the placeholder before downloading the dataset."
    )

from roboflow import Roboflow  # pyright: ignore[reportMissingImports]

rf = Roboflow(api_key=ROBOFLOW_API_KEY)

# Dataset:
# https://universe.roboflow.com/public-wrijq/elephant-detection-tllln
#
# If this workspace/project name fails, open the dataset page,
# click Download Dataset -> YOLOv8 -> Show Download Code,
# then replace this block with the generated Roboflow code.
project = rf.workspace("public-wrijq").project("elephant-detection-tllln")
version = project.version(1)
dataset = version.download("yolov8")

DATASET_DIR = Path(dataset.location)
DATA_YAML = DATASET_DIR / "data.yaml"

print("Dataset downloaded to:", DATASET_DIR)
print("data.yaml:", DATA_YAML)

# ============================================================
# 3. Inspect and fix data.yaml labels
# ============================================================

with open(DATA_YAML, "r") as f:
    data = yaml.safe_load(f)

print("Original data.yaml:")
print(data)

# Normalize class name to lowercase elephant.
data["names"] = ["elephant"]
data["nc"] = 1

# Roboflow sometimes writes relative paths correctly.
# Keep paths as generated unless they are missing.
with open(DATA_YAML, "w") as f:
    yaml.safe_dump(data, f, sort_keys=False)

print("Fixed data.yaml:")
print(data)

# ============================================================
# 4. Validate YOLO labels
# ============================================================

def validate_yolo_labels(dataset_root: Path):
    label_files = list(dataset_root.glob("**/labels/*.txt"))
    bad_lines = []
    total_boxes = 0

    for label_file in label_files:
        clean_lines = []
        changed = False

        text = label_file.read_text().strip()
        if not text:
            continue

        for idx, line in enumerate(text.splitlines(), start=1):
            parts = line.strip().split()
            if len(parts) != 5:
                bad_lines.append((str(label_file), idx, line, "wrong number of fields"))
                changed = True
                continue

            try:
                cls = int(float(parts[0]))
                vals = [float(x) for x in parts[1:]]
            except ValueError:
                bad_lines.append((str(label_file), idx, line, "not numeric"))
                changed = True
                continue

            # Force all classes to 0 because this is a one-class elephant model.
            cls = 0

            # Clamp values into valid YOLO range.
            vals = [min(max(v, 0.0), 1.0) for v in vals]

            # Skip invalid width/height boxes.
            if vals[2] <= 0 or vals[3] <= 0:
                bad_lines.append((str(label_file), idx, line, "zero width/height"))
                changed = True
                continue

            clean_lines.append(f"{cls} {vals[0]:.6f} {vals[1]:.6f} {vals[2]:.6f} {vals[3]:.6f}")
            total_boxes += 1

        if changed:
            label_file.write_text("\n".join(clean_lines) + ("\n" if clean_lines else ""))

    print(f"Checked {len(label_files)} label files.")
    print(f"Total boxes after cleanup: {total_boxes}")
    print(f"Bad/cleaned lines: {len(bad_lines)}")

    if bad_lines[:10]:
        print("First bad lines:")
        for item in bad_lines[:10]:
            print(item)

validate_yolo_labels(DATASET_DIR)

# ============================================================
# 5. Optional but strongly recommended: Add hard negative images
# ============================================================

"""
Why:
Your previous model detected random objects as elephants. This usually happens when:
- dataset has only positive elephant images,
- not enough local background examples,
- no hard negatives like cows, buffaloes, trees, rocks, tractors, humans, etc.

Prepare a zip named negatives.zip containing images with NO ELEPHANTS.
Examples:
- cows
- buffaloes
- goats
- tractors
- trees
- rocks
- roads
- farm fields
- people
- forest paths

Upload it when Colab asks. The code creates empty YOLO label files.
Empty label file = image has no target object.
"""

USE_NEGATIVES = True

if USE_NEGATIVES:
    if files is not None:
        print("Upload negatives.zip now, or cancel if you do not have it.")
        uploaded = files.upload()
    else:
        uploaded = {}

    if "negatives.zip" in uploaded:
        NEG_DIR = Path("/content/negative_images")
        shutil.unpack_archive("/content/negatives.zip", NEG_DIR)
        print("Extracted negatives to:", NEG_DIR)

        train_img_dir = DATASET_DIR / "train" / "images"
        train_lbl_dir = DATASET_DIR / "train" / "labels"
        train_img_dir.mkdir(parents=True, exist_ok=True)
        train_lbl_dir.mkdir(parents=True, exist_ok=True)

        image_exts = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
        neg_images = [p for p in NEG_DIR.rglob("*") if p.suffix.lower() in image_exts]
        print("Negative images found:", len(neg_images))

        for i, img_path in enumerate(neg_images):
            new_name = f"negative_{i:04d}{img_path.suffix.lower()}"
            dst_img = train_img_dir / new_name
            dst_lbl = train_lbl_dir / f"negative_{i:04d}.txt"

            shutil.copy2(img_path, dst_img)
            dst_lbl.write_text("")  # empty label = no elephant

        print("Added hard negative images to training set.")
    else:
        print("No negatives.zip uploaded. Continuing without hard negatives.")

# ============================================================
# 6. Train YOLO model
# ============================================================

"""
Model choice:
- yolov8n.pt = fastest and best for Raspberry Pi 4 demo.
- yolov8s.pt = better accuracy but slower on Pi 4.

Start with yolov8n.pt.
If accuracy is poor and Pi speed is acceptable, train yolov8s.pt separately.
"""

MODEL_NAME = "yolov8n.pt"
EPOCHS = 70
IMG_SIZE = 640
BATCH = 16

model = YOLO(MODEL_NAME)

results = model.train(
    data=str(DATA_YAML),
    epochs=EPOCHS,
    imgsz=IMG_SIZE,
    batch=BATCH,
    patience=20,
    device=0,
    workers=2,
    project="/content/elephantwatch_runs",
    name="elephant_yolov8n",
    pretrained=True,
    optimizer="auto",
    cos_lr=True,
    close_mosaic=10,
    augment=True,
    hsv_h=0.015,
    hsv_s=0.5,
    hsv_v=0.4,
    degrees=5.0,
    translate=0.08,
    scale=0.4,
    fliplr=0.5,
    mosaic=0.7,
    mixup=0.05,
    cache=True
)

# ============================================================
# 7. Validate model
# ============================================================

best_model_path = "/content/elephantwatch_runs/elephant_yolov8n/weights/best.pt"
best_model = YOLO(best_model_path)

metrics = best_model.val(
    data=str(DATA_YAML),
    imgsz=IMG_SIZE,
    conf=0.25,
    iou=0.6,
    device=0
)

print(metrics)

# ============================================================
# 8. Run prediction on validation/test images
# ============================================================

test_images_dir = DATASET_DIR / "test" / "images"
if not test_images_dir.exists():
    test_images_dir = DATASET_DIR / "valid" / "images"

sample_images = list(test_images_dir.glob("*"))[:10]
print("Sample images:", sample_images[:3])

pred_results = best_model.predict(
    source=[str(p) for p in sample_images],
    imgsz=IMG_SIZE,
    conf=0.50,
    save=True,
    project="/content/elephantwatch_predictions",
    name="sample_predictions"
)

print("Predictions saved in /content/elephantwatch_predictions/sample_predictions")

# ============================================================
# 9. Download best.pt
# ============================================================

if files is not None:
    print("Downloading best.pt...")
    files.download(best_model_path)
else:
    print("Model saved at:", best_model_path)

# ============================================================
# 10. Optional: export to NCNN for Raspberry Pi performance
# ============================================================

EXPORT_NCNN = False

if EXPORT_NCNN:
    exported_path = best_model.export(format="ncnn", imgsz=IMG_SIZE)
    print("Exported NCNN model:", exported_path)

    shutil.make_archive("/content/best_ncnn_model", "zip", exported_path)
    if files is not None:
        files.download("/content/best_ncnn_model.zip")
