"""Single-pass portrait edge finishing, before desk/microphone occlusion.

Uses only the existing Pillow/NumPy runtime. Do not edit the reusable mask or
tint an already-composited portrait. Coordinates are relative to the canvas.
"""
import numpy as np
from PIL import Image


def _nearest(seed):
    """Two-pass chamfer transform with nearest source coordinates.

    Pack distance and source index in one integer so that the horizontal
    scan can be done with a vectorized cumulative minimum, not pixel loops.
    Reverse both axes for the return pass, without wrapping at row edges.
    """
    h, w = seed.shape
    stride = h * w
    far = (w + h + 1) * 1000 * stride
    field = np.where(seed, np.arange(stride, dtype=np.int64).reshape(h, w), far)
    straight, diagonal = 1000 * stride, 1414 * stride
    ramp = np.arange(w, dtype=np.int64) * straight
    for grid in (field, field[::-1, ::-1]):
        prev = None
        for row in grid:
            if prev is not None:
                np.minimum(row, prev + straight, out=row)
                np.minimum(row[1:], prev[:-1] + diagonal, out=row[1:])
                np.minimum(row[:-1], prev[1:] + diagonal, out=row[:-1])
            row[:] = np.minimum.accumulate(row - ramp) + ramp
            prev = row
    return field


def _ramp(t):
    u = np.clip(t, 0., 1.)
    return u * u * (3 - 2 * u)


def _luma(rgb):
    return .2126 * rgb[:, 0] + .7152 * rgb[:, 1] + .0722 * rgb[:, 2]


def _local_color(rgb, mask, y, x):
    """Mean of reliable samples in a 9x9 neighbourhood of each nearest seed."""
    h, w = mask.shape
    acc = np.zeros((len(y), 3), dtype=np.float32)
    count = np.zeros(len(y), dtype=np.float32)
    for dy in range(-4, 5):
        sy = y + dy
        for dx in range(-4, 5):
            sx = x + dx
            i = np.flatnonzero((sy >= 0) & (sy < h) & (sx >= 0) & (sx < w))
            good = i[mask[sy[i], sx[i]]]
            count[good] += 1
            acc[good] += rgb[sy[good], sx[good]]
    return acc / np.maximum(1., count[:, None]), count > 0


def _room(back, alpha, y, x, by, bx):
    """Directional, brightness-weighted bounce from unoccupied parts of the plate."""
    h, w = alpha.shape
    length = np.maximum(1., np.hypot(bx - x, by - y))
    vx, vy = (bx - x) / length, (by - y) / length
    acc = np.zeros((len(y), 3), dtype=np.float32)
    weights = np.zeros(len(y), dtype=np.float32)
    for d, step, weight in ((12, 8, 1.), (85, 34, .68), (170, 41, .48)):
        cx = np.floor(bx + d * vx + .5).astype(np.int32)
        cy = np.floor(by + d * vy + .5).astype(np.int32)
        for row in range(-2, 3):
            sy = cy + row * step
            for col in range(-2, 3):
                sx = cx + col * step
                ids = np.flatnonzero((sy >= 0) & (sy < h) & (sx >= 0) & (sx < w))
                i = ids[alpha[sy[ids], sx[ids]] <= .25]
                sample = back[sy[i], sx[i]].astype(np.float32)
                gain = (.15 + (_luma(sample) / 150) ** 2) * weight
                acc[i] += sample * gain[:, None]
                weights[i] += gain
    return np.where(weights[:, None] > 0, acc / np.maximum(weights[:, None], 1e-6), back[y, x])

def _clean(rgb, alpha, valid, inner, outer, y, x, step):
    raw = rgb[y, x].astype(np.float32)
    a = alpha[y, x]
    iy, ix = np.divmod(inner[y, x] % alpha.size, alpha.shape[1])
    oy, ox = np.divmod(outer[y, x] % alpha.size, alpha.shape[1])
    fg, has_fg = _local_color(rgb, alpha >= .97, iy, ix)
    bg, has_bg = _local_color(rgb, valid & (alpha <= .02), oy, ox)
    # Pre-cut PNGs often discard the original background RGB. Black padding
    # is not evidence of contamination; keep those strands and just feather.
    difference = _luma(bg) - _luma(fg)
    dark = _ramp((difference - 48) / 84)
    mixed = np.divide(_luma(bg) - _luma(raw), difference,
                      out=a.copy(), where=np.abs(difference) > .01)
    effective = np.maximum.reduce([a, .45 * a + .55 * mixed.clip(0, 1), np.full_like(a, .16)])
    unmixed = np.clip((raw - (1 - effective[:, None]) * bg) / effective[:, None],
                      fg - 45, fg + 55)
    target = fg + (unmixed - fg) * _ramp((a - .08) / .67)[:, None]
    strength = (.42 + .53 * dark) * _ramp((1 - a) / .12)
    strength *= has_fg & has_bg & (bg.max(axis=1) > 1) & (inner[y, x] < 46 * step)
    around = np.pad(alpha, 1, mode="edge")
    avg = (around[y, x + 1] + around[y + 2, x + 1] +
           around[y + 1, x] + around[y + 1, x + 2]) * .25
    aa = a + (.32 - .23 * dark) * (avg - a) - a * (1 - a) * (.10 + .13 * dark)
    return raw + (target - raw) * strength[:, None], aa.clip(0, 1)


def _light(adjusted, alpha, depth, irradiance):
    light_y = _luma(irradiance)
    scale = ((light_y - 24) / 152).clip(.10, 1)
    skin = (adjusted[:, 0] > adjusted[:, 2] + 16) & (adjusted[:, 0] > 110)
    spill = .24 * np.exp(-depth / 6.7) * (1 - _ramp((depth - 14) / 6)) * alpha
    spill *= np.where(skin, 1 - _ramp((depth - 2) / 4), 1)
    residual = (irradiance - adjusted).clip(-75, 135)
    bounce = np.where(residual > 0, scale[:, None], (.62 - .32 * scale)[:, None])
    return spill[:, None] * (bounce * residual + .68 * (irradiance - light_y[:, None]))

def blend(base, foreground, pos, *, face=None, source=None, origin=(0, 0), extent=None):
    """Return the composited plate. Keep RGB in the interior byte-exact."""
    back = np.asarray(base.convert("RGB"))
    h, w = back.shape[:2]
    layer = Image.new("RGBA", base.size)
    layer.paste(foreground, pos)
    rgba = np.asarray(layer)
    alpha = rgba[:, :, 3].astype(np.float32) / 255
    rgb = rgba[:, :, :3].copy()
    # A Lanczos resize of RGBA uses premultiplication and zeros discarded
    # colours. Only recover the source's colour in fully transparent pixels.
    left, top = pos
    right, bottom = left + foreground.width, top + foreground.height
    if source is not None:
        # Sample beyond the tightly cropped alpha bounds without moving
        # the subject or resizing the visible matte a second time.
        x, y = origin
        w0, h0 = extent
        sx, sy = foreground.width / w0, foreground.height / h0
        l = min(5, int(x * sx))
        t = min(5, int(y * sy))
        r = min(5, int((source.width - x - w0) * sx))
        b = min(5, int((source.height - y - h0) * sy))
        left, top, right, bottom = left - l, top - t, right + r, bottom + b
        region = (x - round(l/sx), y - round(t/sy), x+w0+round(r/sx), y+h0+round(b/sy))
        colors = source.crop(region).convert("RGB").resize((right-left, bottom-top), Image.Resampling.LANCZOS)
        plane = Image.new("RGB", base.size)
        plane.paste(colors, (left, top))
        np.copyto(rgb, np.asarray(plane), where=(alpha == 0)[:, :, None])
    base.alpha_composite(foreground, pos)
    if not np.any(alpha <= .002) or not np.any(alpha >= .991):
        return base
    depth = _nearest(alpha < .52)
    step = alpha.size * 1000
    y, x = np.nonzero((alpha > 0) & (depth < 20 * step))
    if not len(y):
        return base
    depths = (depth[y, x] / step).astype(np.float32)
    del depth
    outer = _nearest(alpha <= .002)
    inner = _nearest(alpha >= .991)
    valid = np.zeros_like(alpha, dtype=bool)
    valid[max(top, 0):max(0, bottom), max(left, 0):max(0, right)] = True
    output = np.array(base)
    # Chunk large, unusually porous mattes so the working set stays bounded.
    for start in range(0, len(y), 65536):
        sl = slice(start, start + 65536)
        yy, xx, d = y[sl], x[sl], depths[sl]
        a = alpha[yy, xx]
        raw = rgb[yy, xx].astype(np.float32)
        adjusted, aa = raw.copy(), a.copy()
        edge = (a < 1) | (d <= 2.1)
        if edge.any():
            adjusted[edge], aa[edge] = _clean(rgb, alpha, valid, inner, outer,
                                              yy[edge], xx[edge], step)
        oy, ox = np.divmod(outer[yy, xx] % alpha.size, w)
        light = _light(adjusted, aa, d, _room(back, alpha, yy, xx, oy, ox))
        change = aa[:, None] * (adjusted - back[yy, xx]) - a[:, None] * (raw - back[yy, xx])
        weight = _ramp((46 - outer[yy, xx] / step) / 6)
        if face:
            cx, my, span = face
            gap = np.maximum(np.abs(xx - cx) - .29 * span, np.abs(yy - my + .14 * span) - .4 * span)
            weight *= _ramp(gap / 6)
        value = output[yy, xx, :3] + weight[:, None] * (change + light)
        output[yy, xx, :3] = np.rint(value.clip(0, 255)).astype(np.uint8)
    return Image.fromarray(output)
