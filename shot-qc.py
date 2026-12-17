"""CPU-only geometry observer: no recognition, generated prompts or media upload."""
import json
import sys

import cv2
import numpy as np


def observe(anchor_name, clip_name, wanted, fractions):
    cv2.setNumThreads(2)
    cascade = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
    if cascade.empty():
        raise ValueError("OpenCV frontal detector is unavailable")

    def face(frame):
        if frame is None:
            return None
        h, w = frame.shape[:2]
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        rows = sorted(cascade.detectMultiScale(gray[:int(.90 * h)], 1.10, 6,
                      minSize=(max(25, round(.055 * w)),) * 2), key=lambda q: int(q[2]), reverse=True)
        if not len(rows) or (len(rows) > 1 and rows[1][2] > .78 * rows[0][2]):
            return None
        x, y, fw, fh = map(int, rows[0])
        return [fw / w, (x + fw / 2) / w, (y + fh / 2) / h]

    anchor = cv2.imdecode(np.fromfile(anchor_name, dtype=np.uint8), cv2.IMREAD_COLOR) if anchor_name != '-' else None
    anchor = cv2.resize(anchor, (1024, 768), interpolation=cv2.INTER_AREA) if anchor is not None else None
    cap = cv2.VideoCapture(clip_name)
    rows = []
    for at in fractions:
        index = min(wanted - 1, round(at * (wanted - 1)))
        cap.set(cv2.CAP_PROP_POS_FRAMES, index)
        ok, frame = cap.read()
        rows.append({"frame": index, "face": face(frame) if ok else None})
    cap.release()
    return {"anchor": face(anchor), "samples": rows}


if __name__ == "__main__":
    print(json.dumps(observe(sys.argv[1], sys.argv[2], int(sys.argv[3]), json.loads(sys.argv[4]))))
