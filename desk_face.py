"""Small local-only detector shared by matting and quality-check Pythons."""
import json
import sys


def detect(pixels):
    import cv2

    classifier = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
    if classifier.empty():
        raise RuntimeError("Missing frontal face cascade")
    rects = classifier.detectMultiScale(pixels, 1.10, 6, minSize=(40, 40))
    return sorted(([int(x) for x in rect] for rect in rects), key=lambda r: r[2], reverse=True)[:2]


if __name__ == "__main__":
    import numpy as np

    w, h = map(int, sys.argv[1:])
    if not (0 < w <= 840 and 0 < h <= 1000):
        raise ValueError("Invalid preview size")
    pixels = np.frombuffer(sys.stdin.buffer.read(w*h + 1), dtype=np.uint8).reshape(h, w)
    print(json.dumps(detect(pixels)))
