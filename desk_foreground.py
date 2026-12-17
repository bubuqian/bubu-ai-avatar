"""Geometry for seated portraits. Finish the silhouette before placing props."""
import json
import os
from pathlib import Path
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw
from portrait_edges import blend
from desk_face import detect


def _detector(gray, qc_python):
    """Prefer matting's OpenCV, then try the configured local QC environment.

    Pass a grayscale thumbnail via stdin, never a file or an untrusted command.
    No second run for a legitimate zero-face result.
    """
    try:
        return detect(np.asarray(gray)), "matte"
    except Exception:
        # Missing CascadeClassifier, missing XML, or an incompatible native DLL.
        pass
    try:
        exe = Path(qc_python or "")
        if (not exe.is_absolute() or exe == Path(sys.executable) or
                (os.name == "nt" and (len(exe.drive) != 2 or exe.suffix.lower() != ".exe")) or
                not exe.is_file()):
            return [], "unavailable"
        result = subprocess.run(
            [str(exe), "-I", "-B", str(Path(__file__).with_name("desk_face.py")),
             str(gray.width), str(gray.height)], check=True, capture_output=True,
            input=gray.tobytes(), timeout=12,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        rects = json.loads(result.stdout)
        if not isinstance(rects, list) or len(rects) > 2:
            return [], "unavailable"
        for rect in rects:
            x, y, w, h = rect
            if (not all(type(v) is int for v in rect) or min(x, y) < 0 or min(w, h) < 1 or
                    x+w > gray.width or y+h > gray.height):
                return [], "unavailable"
        return rects, "qc"
    except (OSError, ValueError, TypeError, subprocess.SubprocessError):
        return [], "unavailable"


def _face(fg, bounds, gray, faces):
    if not faces or (len(faces) > 1 and faces[1][2] > .78 * faces[0][2]):
        return None
    left, top, right, bottom = bounds
    x, y, side, height = (float(v) * fg.width / gray.width for v in faces[0])
    cx = x + side / 2
    if not (left < cx < right and top < y + height / 2 < top + .64 * (bottom-top)
            and y + height <= bottom and side >= .10*(right-left)):
        return None
    if fg.getpixel((int(cx), int(y + height / 2)))[3] < 128:
        return None
    return cx, y + .78 * height, side, "face"


def _silhouette(alpha, bounds):
    """Find the broad upper silhouette before the shoulders, not the torso midpoint."""
    l, t, r, b = bounds
    mask = alpha.crop(bounds)
    mask.thumbnail((440, 680))
    solid = np.asarray(mask) >= 128
    h, w = solid.shape
    start = np.argmax(solid, axis=1)
    stop = w - np.argmax(solid[:, ::-1], axis=1)
    widths = np.where(np.any(solid, axis=1), stop - start, 0)
    # Ignore hair tips and lone pixels. A front-facing head normally fills
    # a substantial part of the upper crop before the neck narrows.
    limit = max(1, min(h, round(min(h * .31, w * .41))))
    band = widths[:limit]
    head = max(1., float(np.percentile(band, 85)))
    unit = (r-l)/w
    rows = np.flatnonzero(band >= .80 * head)
    if not len(rows) or head >= .85*w or head*unit > .68*(b-t):
        return (l+r)/2, t+.34*(b-t), min((r-l)*.45,(b-t)*.35), "bounds"
    cx = l + float(np.median(start[rows] + stop[rows])) * unit / 2
    span = head * unit
    return cx, t + 1.09 * span, span, "silhouette"


def _desk_mask(size, desk, rear):
    # The rising rear edge and books are separate from the user's shoulder.
    # Plate coordinates are normalized; antialias at twice target resolution.
    w, h = size
    mask = Image.new("L", (2*w, 2*h))
    if desk == "desk":
        edge = [(0,.690),(.231,.702),(.242,.704),(.250,.710),
                (.255,.718),(.258,.73),(.277,rear),(1,rear)]
    else:
        edge = [(0,rear+.111),(.73,rear-.05),(.8025,.82),
                (.81,.817),(.8947,.775),(1,.791)]
    ImageDraw.Draw(mask).polygon([(round(2*w*x),round(2*h*y))
                                  for x,y in edge+[(1,1),(0,1)]], fill=255)
    return mask.resize(size, Image.Resampling.LANCZOS)


def _microphone(base, mouth, span, rig):
    # Keep the left end off-frame even for right-aligned hosts. The foam
    # cap's center is near (93%, 23%) in this transparent 3:1 asset.
    w, h = base.size
    cx, cy = mouth
    gap = max(span * rig["micGap"], .095*w)
    tip_x = max(round(.16*w), round(cx - gap))
    tip_y = round(cy + gap * rig["micDrop"] / rig["micGap"])
    width = round(max(.43*w, span * 2.32, tip_x + .035*w))
    width = min(width, round(.68*w))
    with Image.open(Path(__file__).parent / "dist" / "backdrops" / "creator-mic.webp") as layer:
        mic = layer.convert("RGBA").resize((width, round(width/3)), Image.Resampling.LANCZOS)
    x = min(-1, tip_x - width)
    y = max(0, min(h - mic.height, tip_y - round(.20*mic.height)))
    base.alpha_composite(mic, (x, y))
    return {"micTip": [x + width, y + round(.20*mic.height)], "micWidth": width}


def composite(base, fg, bounds, desk, rig, shot, position, source=None, origin=(0, 0), qc_python=None):
    w, h = base.size
    l, t, r, b = bounds
    alpha = fg.getchannel("A")
    gray = fg.convert("L")
    gray.thumbnail((840, 1000))
    faces, detector = _detector(gray, qc_python)
    cx, cy, span, method = _face(fg, bounds, gray, faces) or _silhouette(alpha, bounds)
    zoom = rig["zoom"][shot]
    # Never enlarge low-resolution faces. Fill to the bottom edge when
    # possible, even if the supplied portrait is cut short at the waist.
    room = max(rig["minHeadroom"], rig["headroom"] + (1 - zoom) * .36)
    desired = rig["headWidth"] * w * zoom / max(1,span)
    floor = h * (rig["edge"] if desk == "desk" else 1)
    cover = (floor - h * rig["maxHeadroom"] + 2) / (b - t)
    scale = min(1., max(cover, desired))
    if method == "bounds":
        scale = min(1., (w-32)/(r-l), max(cover, .78*h/(b-t)))
    x = round(position * w - cx * scale)
    y = round(max(room*h - t*scale, floor - b*scale + 3))
    # Bound memory even if a high-res crop includes a long body below frame.
    x0, y0 = max(0,int(-x/scale)-4), max(0,int(-y/scale)-4)
    visible = fg.crop((x0, y0,
                       min(fg.width,int((w-x)/scale)+5), min(fg.height,int((h-y)/scale)+5)))
    size = (max(1,round(visible.width*scale)),max(1,round(visible.height*scale)))
    extent = visible.size
    visible = visible.resize(size, Image.Resampling.LANCZOS)
    original = base.copy() if desk != "creator" else None
    mouth = (round(x+cx*scale),round(y+cy*scale))
    base = blend(base, visible, (x+round(x0*scale), y+round(y0*scale)),
                 face=(*mouth, span*scale), source=source,
                 origin=(origin[0]+x0, origin[1]+y0), extent=extent)
    stats = {"desk":desk, "landmarkMethod":method, "faceDetector":detector, "mouthEstimate":list(mouth),
             "edgeBlend":"natural-v1",
             "centerXPct":round(100*mouth[0]/w,1), "scale":round(scale,4)}
    if desk == "creator":
        stats.update(_microphone(base, mouth, span*scale, rig))
    else:
        mask = _desk_mask(base.size, desk, rig["edge"])
        line = round(h*rig["edge"])
        stats["deskLine"] = line
        # Soft contact shade on the desk only; source skin and clothing stay untouched.
        yy, xx = np.ogrid[:h, :w]
        radius = ((xx-mouth[0])/(w*.31))**2 + ((yy-line)/(h*.12))**2
        shade = Image.fromarray(np.uint8(80*np.maximum(0,1-np.sqrt(radius))))
        original.paste((60,31,14,255), mask=shade)
        base.paste(original, mask=mask)
    end = min(floor, y + b*scale)
    if desk == "reading":
        end = min(end, line + (.5-position)*.22*h)
    stats["personHeightPct"] = round(100*(end-y-t*scale)/h,1)
    return base.convert("RGB"), stats
