"""Geometry for seated portraits. Finish the silhouette before placing props."""
import json
import os
from pathlib import Path
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageOps
from portrait_edges import blend
from desk_face import detect


# Position within the *available crop*, not a pixel translation. Keep one
# shelf/light in phones, the newsroom header in wide shots, and the actual
# desk surface (including its attached occluders) in either orientation.
SCENE_FOCUS = {
    "study":   (.15, .34),
    "tech":    (.10, .65),
    "news":    (.50, .00),
    "desk":    (.26, 1.0),
    "reading": (.84, 1.0),
    "creator": (.75, .26),
}


def fit_scene(scene, size, scene_id=None):
    w, h = size
    if w*3 == h*4:
        return ImageOps.fit(scene, size, method=Image.Resampling.LANCZOS).convert("RGBA"), None
    cx, cy = SCENE_FOCUS.get(scene_id, (.5, .5))
    # Return the camera window in original normalized plate coordinates.
    scale = min(scene.width/w, scene.height/h)
    dx, dy = w*scale/scene.width, h*scale/scene.height
    left, top = (1-dx)*cx, (1-dy)*cy
    return (ImageOps.fit(scene, size, method=Image.Resampling.LANCZOS, centering=(cx, cy)).convert("RGBA"),
            (left, top, dx, dy))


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


def _source_framing(bounds, mouth_y, span, method):
    """Estimate available torso from the *source*, not its rendered scale.

    These are composition hints, not claims about the pose or anatomy.
    A bare bounding box, ambiguous proportions or tiny details are inconclusive.
    """
    l, t, r, b = bounds
    if method not in ("face", "silhouette") or span < 28:
        return "unknown"
    fraction = span / (b-t)
    below = (b-mouth_y) / span
    if fraction >= .55 or below < .74:
        return "head"
    if fraction >= .345 or below < 1.65:
        return "bust"
    if fraction <= .30 and below >= 1.95 and r-l >= 1.65*span:
        return "waist"
    return "unknown"


def _desk_mask(size, desk, rear, view=None):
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
    # The polygons are traced on the original 4:3 plates. Moving the
    # camera must move the table, laptop and books by exactly the same amount.
    left, top, dx, dy = view or (0, 0, 1, 1)
    ImageDraw.Draw(mask).polygon([
        (round(2*w*(x-left)/dx), round(2*h*(y-top)/dy))
        for x,y in edge+[(1,1),(0,1)]
    ], fill=255)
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


def composite(base, fg, bounds, desk, rig, shot, position, source=None, origin=(0, 0), qc_python=None,
              delivery=None, blend_edges=True, view=None):
    w, h = base.size
    l, t, r, b = bounds
    alpha = fg.getchannel("A")
    gray = fg.convert("L")
    gray.thumbnail((840, 1000))
    faces, detector = _detector(gray, qc_python)
    cx, cy, span, method = _face(fg, bounds, gray, faces) or _silhouette(alpha, bounds)
    framing = _source_framing(bounds, cy, span, method)
    zoom = delivery["zoom"] / 100 if delivery else 1.
    half = shot == "half" and delivery
    aspect = (delivery or {}).get("aspect")
    native = aspect in ("16:9", "9:16")
    # Never enlarge low-resolution faces. Fill to the bottom edge when
    # possible, even if the supplied portrait is cut short at the waist.
    if half and native:
        # These plates already have the intended framing. In particular,
        # don't add extra headroom to anticipate a second 4:3 -> 16:9 crop.
        room, max_room = delivery["headroom"], delivery["maxHeadroom"]
        desired = delivery["nativeHeadWidth"][aspect] * w * zoom / max(1, span)
    elif half:
        # A wide lecture crops the 4:3 image vertically. Reserve background
        # above the hair so this removes less of the speaker's torso.
        target, top = delivery["target"], delivery.get("wideCropTop")
        room = delivery["lectureRoom"] if target == "lecture" else delivery["headroom"]
        if top is not None:
            room = top / 768 + .75 * delivery["headroom"]
        max_room = delivery["maxLectureRoom"] if target == "lecture" else delivery["maxHeadroom"]
        max_room = max(max_room, room)
        ideal = delivery["headWidth"]["lecture" if top is not None else target]
        desired = ideal * w * zoom / max(1, span)
    else:
        zoom *= rig["zoom"][shot]
        room = max(rig["minHeadroom"], rig["headroom"] + (1 - zoom) * .36)
        max_room = rig["maxHeadroom"]
        # Rig presets describe face width on the legacy 4:3 sensor.
        ref_width = h * 4/3 if native else w
        desired = rig["headWidth"] * ref_width * zoom / max(1,span)
    floor = h
    if desk == "desk":
        _, top, _, dy = view or (0, 0, 1, 1)
        floor = h * min(1, max(0, (rig["edge"]-top)/dy))
    cover = (floor - h * max_room + 2) / (b - t)
    scale = min(1., max(cover, desired))
    if method == "bounds":
        scale = min(1., (w-32)/(r-l), max(cover, .78*h*zoom/(b-t)))
    # For close crops preserve the whole source, even at maximum zoom. The
    # bottom edge, not a guessed waistline, remains the attachment point.
    uncertain_close = method == "bounds" and ((b-t) < .35*h or .58 <= (r-l)/(b-t) <= 1.28)
    close = framing == "head" or uncertain_close
    if (half or native) and close:
        scale = min(scale, (floor - room*h + 2)/(b-t))
    fit_width = (not desk and aspect != "9:16") or ((half or native) and close)
    if fit_width:
        scale = min(scale, (w - 32) / fg.width)
    center = position * w
    if native and not fit_width:
        # Cropping the outer shoulders can be necessary on a phone. Keep
        # the face and its hairline inside the frame for off-center shots.
        scale = min(scale, (w-32)/(1.44*span))
        margin = .72*span*scale
        center = min(w-margin, max(margin, center))
    x = round(center - cx * scale)
    if fit_width:
        x = max(16, min(w - 16 - round(fg.width * scale), x))
    # Tiny sources must not be pushed below the canvas by the normal overlap.
    overlap = min(3, int((b-t)*scale*.02))
    y = round(max(room*h - t*scale, floor - b*scale + overlap))
    omit = None
    if desk in ("desk", "reading"):
        mask = _desk_mask(base.size, desk, rig["edge"], view)
        # Test the actual desk/books/laptop silhouette against an expanded
        # face region. If unsafe, put the portrait in front of the entire desk.
        mx, my = x + cx*scale, y + cy*scale
        pad = max(8, span * scale * .66)
        region = (round(mx-pad), round(my-pad), round(mx+pad), round(my+pad*.75))
        if close or mask.crop(region).getextrema()[1] >= 128:
            omit = "desk"
            floor = h
            y = round(max(room*h - t*scale, floor - b*scale + overlap))
    elif desk == "creator":
        # A microphone clamped to a canvas edge may no longer clear lips.
        if close or span*scale < 70 or y+cy*scale > .78*h or x+cx*scale-.16*w < .54*span*scale:
            omit = "microphone"
    # Bound memory even if a high-res crop includes a long body below frame.
    x0, y0 = max(0,int(-x/scale)-4), max(0,int(-y/scale)-4)
    visible = fg.crop((x0, y0,
                       min(fg.width,int((w-x)/scale)+5), min(fg.height,int((h-y)/scale)+5)))
    size = (max(1,round(visible.width*scale)),max(1,round(visible.height*scale)))
    extent = visible.size
    visible = visible.resize(size, Image.Resampling.LANCZOS)
    original = base.copy() if desk in ("desk", "reading") else None
    mouth = (round(x+cx*scale),round(y+cy*scale))
    dest = (x+round(x0*scale), y+round(y0*scale))
    if blend_edges:
        base = blend(base, visible, dest, face=(*mouth, span*scale), source=source,
                     origin=(origin[0]+x0, origin[1]+y0), extent=extent)
    else:
        base.alpha_composite(visible, dest)
    stats = {"desk":desk, "sourceFraming":framing, "landmarkMethod":method, "faceDetector":detector, "mouthEstimate":list(mouth),
             "edgeBlend":"natural-v1" if blend_edges else "off",
             "centerXPct":round(100*mouth[0]/w,1), "scale":round(scale,4)}
    if half:
        stats["limited"] = bool(method != "bounds" and scale > desired * delivery["scaleTolerance"])
        stats["headTop"] = round((y+t*scale)/h, 4)
        stats["faceWidth"] = round(span*scale/w, 4)
        stats["sourceLimited"] = bool(scale >= .9999 and floor - (b - t) * scale > h * max_room)
    if omit:
        stats["propOmitted"] = omit
    elif desk == "creator":
        stats.update(_microphone(base, mouth, span*scale, rig))
    elif desk:
        line = round(h*rig["edge"])
        if view:
            # For an angled table the actual contact point depends on both
            # the camera window and the presenter's final horizontal position.
            col = max(0, min(w-1, mouth[0]))
            edge = mask.crop((col, 0, col+1, h)).point(lambda v: 255 if v >= 128 else 0).getbbox()
            line = edge[1] if edge else h
        stats["deskLine"] = line
        # Soft contact shade on the desk only; source skin and clothing stay untouched.
        yy, xx = np.ogrid[:h, :w]
        radius = ((xx-mouth[0])/(w*.31))**2 + ((yy-line)/(h*.12))**2
        shade = Image.fromarray(np.uint8(80*np.maximum(0,1-np.sqrt(radius))))
        original.paste((60,31,14,255), mask=shade)
        base.paste(original, mask=mask)
    end = min(floor, y + b*scale)
    if desk == "reading" and not omit:
        end = min(end, line if view else line + (.5-position)*.22*h)
    stats["personHeightPct"] = round(100*(end-y-t*scale)/h,1)
    return base.convert("RGB"), stats
