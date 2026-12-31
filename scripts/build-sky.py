"""Builds the pictures of the sky (public/sky and src/features/sky/plates.ts).

Run by hand, only when a picture is added or graded anew; the results are committed:
    python scripts/build-sky.py <folder with the raw files> [moon] [sun] [stars] [plates] [manifest] [preview] [only=<plate>,...]

The raw files are real photographs, downloaded by hand and never committed:
  pano/<name>.jpg   Poly Haven "pure sky" panoramas, 8192 px wide (CC0)
  hdr/<name>.hdr    the same at 16384 px, the half above the horizon (CC0)
  nasa/*            NASA's Scientific Visualization Studio: the CGI Moon Kit and Deep Star Maps 2020 (public domain)
Needs Pillow with AVIF, numpy, OpenCV and scipy.
"""
import concurrent.futures as cf
import hashlib
import json
import math
import os
import re
import struct
import sys
import zlib

import cv2
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'sky')
MANIFEST = os.path.join(ROOT, 'src', 'features', 'sky', 'plates.ts')
RAW = sys.argv[1] if len(sys.argv) > 1 else '.'
WISHES = sys.argv[2:]


def to_linear(v):
    return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)


def to_srgb(v):
    v = np.clip(v, 0, 1)
    return np.where(v <= 0.0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - 0.055)


def luminance(v):
    return v[..., 0] * 0.2126 + v[..., 1] * 0.7152 + v[..., 2] * 0.0722


# ---------------------------------------------------------------- the moon

MOON = 448  # pixels across: more than three for each point on the sharpest phone


def build_moon():
    """The near side as seen from Earth, beside it how steep its ground is from west to east and from south to north."""
    colour = np.asarray(Image.open(f'{RAW}/nasa/lroc_color_poles_4k.tif').convert('RGB')).astype(np.float32) / 255
    height = cv2.imread(f'{RAW}/nasa/ldem_16_uint.tif', cv2.IMREAD_UNCHANGED).astype(np.float32) * 0.5  # metres
    fine = MOON * 3
    r = fine / 2 * 0.996
    y, x = np.mgrid[0:fine, 0:fine].astype(np.float32)
    x, y = (x - fine / 2 + 0.5) / r, (fine / 2 - 0.5 - y) / r
    inside = np.hypot(x, y)
    rim = np.maximum(1, inside / 0.9995)
    x, y = x / rim, y / rim
    z = np.sqrt(np.maximum(0, 1 - x * x - y * y))
    lon, lat = np.arctan2(x, z), np.arcsin(np.clip(y, -1, 1))

    def look(picture, lo, la):
        h, w = picture.shape[:2]
        return cv2.remap(picture, ((lo / math.pi + 1) / 2 * w - 0.5).astype(np.float32), ((0.5 - la / math.pi) * h - 0.5).astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_WRAP)

    shrink = lambda p: cv2.resize(p, (MOON, MOON), interpolation=cv2.INTER_AREA)
    face = shrink(look(colour, lon, lat))
    step = 0.0052  # about nine kilometres: what one pixel covers
    metres = 1_737_400 * step * 2
    ground = cv2.GaussianBlur(height, (0, 0), 1.2)
    east = (look(ground, lon + step / np.maximum(0.2, np.cos(lat)), lat) - look(ground, lon - step / np.maximum(0.2, np.cos(lat)), lat)) / metres
    north = (look(ground, lon, lat + step) - look(ground, lon, lat - step)) / metres
    beyond = shrink((inside > 1.012).astype(np.float32))[..., None]
    face = face * (1 - beyond) + 0.5 * beyond
    tiles = [face] + [np.repeat(np.clip(0.5 + shrink(s)[..., None] * 1.6 * (1 - beyond), 0, 1), 3, axis=2) for s in (east, north)]
    picture = Image.fromarray((np.clip(np.concatenate(tiles, axis=1), 0, 1) * 255 + 0.5).astype(np.uint8))
    picture.save(f'{OUT}/moon.webp', quality=84, method=6)
    print('moon', picture.size, os.path.getsize(f'{OUT}/moon.webp') // 1024, 'KB')


# --------------------------------------------------------------- the stars


def read_exr(path):
    """Just enough of OpenEXR for NASA's maps: one part, half floats, lines packed sixteen by sixteen with zip."""
    data = open(path, 'rb').read()
    at, head = 8, {}
    while data[at]:
        end = data.index(0, at)
        name = data[at:end].decode()
        end2 = data.index(0, end + 1)
        size = struct.unpack_from('<i', data, end2 + 1)[0]
        head[name] = data[end2 + 5 : end2 + 5 + size]
        at = end2 + 5 + size
    assert head['compression'][0] == 3
    x0, y0, x1, y1 = struct.unpack('<4i', head['dataWindow'])
    w, h = x1 - x0 + 1, y1 - y0 + 1
    names = re.findall(rb'([A-Z])\0\x01\0\0\0', head['channels'])
    offsets = struct.unpack_from(f'<{(h + 15) // 16}Q', data, at + 1)
    out = np.zeros((h, w, len(names)), np.float32)
    for offset in offsets:
        y, size = struct.unpack_from('<ii', data, offset)
        rows = min(16, h - (y - y0))
        raw = data[offset + 8 : offset + 8 + size]
        if size < rows * w * 2 * len(names):
            b = np.frombuffer(zlib.decompress(raw), np.uint8).astype(np.int64)
            b[1:] -= 128
            b = (np.cumsum(b) & 255).astype(np.uint8)
            half = (len(b) + 1) // 2
            mixed = np.empty_like(b)
            mixed[0::2], mixed[1::2] = b[:half], b[half:]
            raw = mixed.tobytes()
        out[y - y0 : y - y0 + rows] = np.frombuffer(raw, np.float16).reshape(rows, len(names), w).transpose(0, 2, 1)
    order = [names.index(c) for c in (b'R', b'G', b'B')]
    return np.nan_to_num(out[..., order], posinf=0)


STARS = 4200


def build_stars():
    """The brightest stars of NASA's map as points: place, brightness and colour, six bytes each."""
    from scipy import ndimage

    sky = read_exr(f'{RAW}/nasa/hiptyc_2020_4k.exr')
    h, w = sky.shape[:2]
    light = sky.sum(2)
    found = []
    for band in range(0, h, h // 36):
        dec = 90 - (band + h / 72) / h * 180
        reach = min(40, math.ceil(2 / max(0.05, math.cos(math.radians(dec)))))
        lo, hi = max(0, band - 4), min(h, band + h // 36 + 4)
        part = np.concatenate([light[lo:hi, -reach:], light[lo:hi], light[lo:hi, :reach]], axis=1)
        peak = (part == ndimage.maximum_filter(part, size=(5, 2 * reach + 1))) & (part > 0.02)
        for y, x in zip(*np.nonzero(peak)):
            if not band <= y + lo < band + h // 36 or not reach <= x < w + reach:
                continue
            ys, xs = slice(max(0, y - 2), y + 3), slice(x - reach, x + reach + 1)
            box = part[ys, xs]
            weight = box / box.sum()
            cy = (weight.sum(1) * np.arange(ys.start, ys.start + box.shape[0])).sum() + lo
            cx = (weight.sum(0) * np.arange(xs.start, xs.start + box.shape[1])).sum() - reach
            row, col = y + lo, (np.arange(x - reach * 2, x + 1)) % w
            flux = float(box.sum())
            if part[y, x] > 0.5:
                far = part[max(0, y - 6) : y + 7, max(0, x - 3 * reach) : x + 3 * reach + 1]
                flux = float(far[far > 0.004].sum())
            tint = sky[max(0, row - 2) : row + 3][:, col].sum((0, 1))
            found.append(((0.5 - (cx + 0.5) / w) % 1 * 360, 90 - (cy + 0.5) / h * 180, flux * math.cos(math.radians(90 - (cy + 0.5) / h * 180)), float(tint[2] / max(1e-6, tint[0]))))
    found.sort(key=lambda s: -s[2])
    kept = []
    for s in found:
        # A bright star's halo is not a second star.
        if all(abs(s[1] - k[1]) > 0.25 or abs((s[0] - k[0] + 180) % 360 - 180) * math.cos(math.radians(s[1])) > 0.25 for k in kept[:400]):
            kept.append(s)
        if len(kept) >= STARS:
            break
    # How many stars the whole sky has down to each magnitude: a truer scale than the light the map could hold.
    count, scale = [1, 4, 15, 48, 171, 513, 1602, 4800], [-1.4, 0, 1, 2, 3, 4, 5, 6]
    print('brightest (right ascension, declination, magnitude, blue/red):')
    data = bytearray()
    for i, (ra, dec, _, tint) in enumerate(kept):
        mag = float(np.interp(math.log(i + 1), np.log(count), scale))
        if i < 8:
            print(f'  {ra / 15:.2f}h {dec:.1f} {mag:.2f} {tint:.2f}')
        data += struct.pack('<HHBB', round(ra / 360 * 65535), round((dec + 90) / 180 * 65535), min(255, max(0, round((mag + 1.5) * 28))), min(255, max(0, round(tint * 100))))
    print('stars', len(kept), 'down to magnitude', round(mag, 2), len(data) // 1024, 'KB')
    open(f'{OUT}/stars.bin', 'wb').write(data)
    way = Image.open(f'{RAW}/nasa/milkyway_2020_4k_print.jpg').convert('RGB')
    print('milky way source', way.size)
    way.resize((1024, 512), Image.LANCZOS).save(f'{OUT}/milky-way.webp', quality=62, method=6)
    print('milky way', os.path.getsize(f'{OUT}/milky-way.webp') // 1024, 'KB')


# -------------------------------------------------------------- the plates

TALL, WIDE = 19.5 / 9, 10 / 16
TALL_WIDTHS, WIDE_WIDTHS = (720, 1080, 1320), (1600, 2560, 3840)

# Each plate: the photograph, then for a phone and for a computer where the camera looks (degrees from the
# picture's left edge, degrees above the horizon, width of the view), then how it is graded.
#   mid: how bright its middle tone becomes, 0 to 1; sat: colour; con: contrast; wb: red, green, blue
#   night: moonlit by day-for-night grading; calm: only the light of the photo, without stars or noise
PLATES = {
    'clear-dawn': ('qwantani_dawn', (184, 0, 46), (165, 16, 84), dict(mid=0.47, sat=1.45, con=1.25, wb=(1.0, 0.97, 1.08))),
    'clear-rise': ('qwantani_sunrise', (184, 0, 46), (160, 16, 84), dict(mid=0.52, sat=1.4, con=1.2, wb=(1.02, 0.98, 1.02))),
    'clear-morning': ('syferfontein_18d_clear', (176, 20, 46), (160, 24, 84), dict(mid=0.58, sat=1.08, con=1.1, wb=(1.0, 1.01, 1.0))),
    'clear-noon': ('rustig_koppie', (160, 20, 46), (145, 24, 84), dict(mid=0.55, sat=1.0, con=1.1, wb=(1.0, 1.06, 0.97))),
    'clear-afternoon': ('autumn_field', (176, 20, 46), (150, 24, 84), dict(mid=0.58, sat=1.1, con=1.1)),
    'clear-gold': ('lonely_road_afternoon', (184, 4, 46), (160, 17, 84), dict(mid=0.55, sat=1.1, con=1.15, wb=(1.07, 0.97, 0.98))),
    'clear-set': ('syferfontein_0d_clear', (184, 0, 46), (160, 16, 84), dict(mid=0.50, sat=1.1, con=1.15, wb=(1.05, 0.98, 0.97))),
    'clear-dusk': ('qwantani_dusk_2', (190, 0, 46), (180, 15, 84), dict(mid=0.42, sat=1.35, con=1.25)),
    'clear-night': ('qwantani_moonrise', (120, 18, 46), (120, 20, 84), dict(mid=0.17, sat=0.9, con=1.0, calm=True, night=True)),
    'few-dawn': ('rocky_ridge', (180, 5, 46), (150, 18, 84), dict(mid=0.50, sat=1.2, con=1.25)),
    'few-morning': ('kloofendal_38d_partly_cloudy', (165, 20, 46), (110, 24, 84), dict(mid=0.57, sat=1.15, con=1.2)),
    'few-noon': ('kloofendal_48d_partly_cloudy', (132, 14, 46), (130, 24, 84), dict(mid=0.52, sat=0.95, con=1.05, wb=(0.96, 1.06, 0.97))),
    'few-afternoon': ('sunflowers', (125, 20, 46), (130, 24, 84), dict(mid=0.52, sat=1.2, con=1.15, wb=(1.0, 0.97, 1.08))),
    'few-gold': ('kloppenheim_06', (184, 15, 46), (175, 21, 84), dict(mid=0.50, sat=1.1, con=1.1)),
    'few-dusk': ('qwantani_dusk_1', (190, -1, 46), (180, 16, 84), dict(mid=0.42, sat=1.5, con=1.25, wb=(1.02, 0.98, 1.06))),
    'few-night': ('kloofendal_48d_partly_cloudy', (132, 14, 46), (130, 24, 84), dict(mid=0.18, sat=0.35, con=1.0, night=True)),
    'broken-dawn': ('citrus_orchard_road', (290, 18, 46), (290, 23, 84), dict(mid=0.48, sat=1.15, con=1.3, wb=(1.05, 0.98, 1.0))),
    'broken-day': ('table_mountain_1', (120, 20, 46), (110, 24, 84), dict(mid=0.60, sat=1.0, con=1.25, wb=(0.97, 1.0, 1.05))),
    'broken-late': ('farm_field', (330, 18, 46), (330, 24, 84), dict(mid=0.55, sat=1.05, con=1.2)),
    'broken-gold': ('citrus_orchard', (100, 17, 46), (100, 23, 84), dict(mid=0.50, sat=1.15, con=1.3, wb=(1.12, 0.98, 0.95))),
    'broken-dusk': ('belfast_sunset', (190, 3, 46), (170, 17, 84), dict(mid=0.40, sat=1.25, con=1.3, wb=(1.03, 0.98, 1.02))),
    'broken-night': ('kloppenheim_07', (170, 26, 46), (180, 27, 84), dict(mid=0.17, sat=0.5, con=1.5, night=True)),
    'overcast-day': ('mud_road', (200, 20, 46), (200, 24, 84), dict(mid=0.70, sat=1.0, con=1.4)),
    'overcast-low': ('kloppenheim_01', (188, 2, 46), (150, 17, 84), dict(mid=0.46, sat=1.25, con=1.35)),
    'overcast-night': ('mud_road', (200, 20, 46), (200, 24, 84), dict(mid=0.16, sat=0.5, con=1.8, night=True)),
    'rain-day': ('mud_road', (62, 14, 46), (80, 24, 84), dict(mid=0.44, sat=1.1, con=1.8, wb=(0.95, 1.0, 1.06))),
    'storm-day': ('overcast_soil', (275, 9, 46), (270, 22, 84), dict(mid=0.32, sat=0.9, con=1.6, wb=(0.93, 0.99, 1.09))),
    'storm-night': ('overcast_soil', (275, 9, 46), (270, 22, 84), dict(mid=0.14, sat=0.5, con=1.7, night=True)),
    'fog-day': ('kloofendal_misty_morning', (200, 14, 46), (200, 16, 84), dict(mid=0.76, sat=0.9, con=1.4)),
    'fog-low': ('kloofendal_28d_misty', (120, 15, 46), (110, 18, 84), dict(mid=0.72, sat=1.0, con=1.15)),
    'fog-night': ('kloofendal_misty_morning', (200, 14, 46), (200, 16, 84), dict(mid=0.19, sat=0.5, con=1.8, night=True)),
    'haze-day': ('qwantani_late_afternoon', (170, 13, 46), (160, 19, 84), dict(mid=0.74, sat=0.75, con=1.0, wb=(1.07, 1.0, 0.88))),
    'haze-low': ('kloofendal_28d_misty', (125, 13, 46), (115, 16, 84), dict(mid=0.58, sat=1.0, con=1.1, wb=(1.16, 0.98, 0.76))),
    'snow-day': ('snow_field_2', (300, 20, 46), (325, 24, 84), dict(mid=0.73, sat=0.7, con=1.5, wb=(0.98, 1.0, 1.03))),
    'snow-low': ('snow_field', (150, 18, 46), (150, 24, 84), dict(mid=0.52, sat=1.05, con=1.3, wb=(1.0, 0.98, 1.06))),
    'snow-night': ('snow_field_2', (300, 20, 46), (325, 24, 84), dict(mid=0.20, sat=0.5, con=1.8, night=True)),
}

loaded = {}


def read_hdr(data, at, rows, width):
    """Radiance pictures, line by line, as far as the file goes: only the half above the horizon was downloaded."""
    import numba

    @numba.njit(cache=False)
    def lines(data, at, rows, width):
        out = np.zeros((rows, width, 3), np.float32)
        line = np.zeros((4, width), np.uint8)
        for y in range(rows):
            at += 4
            for c in range(4):
                x = 0
                while x < width:
                    if at + 130 > len(data):
                        return out[:y]
                    n = data[at]
                    if n > 128:
                        line[c, x : x + n - 128] = data[at + 1]
                        x += n - 128
                        at += 2
                    else:
                        line[c, x : x + n] = data[at + 1 : at + 1 + n]
                        x += n
                        at += n + 1
            for x in range(width):
                if line[3, x]:
                    scale = 2.0 ** (int(line[3, x]) - 136)
                    out[y, x, 0], out[y, x, 1], out[y, x, 2] = line[0, x] * scale, line[1, x] * scale, line[2, x] * scale
        return out

    picture = lines(data, at, rows, width)
    print(f'  read {len(picture)} of {rows} lines above the horizon')
    return picture


def with_haze_below(picture):
    """Below the horizon the panoramas hold no photograph: the light just above it runs out into a soft haze."""
    width = picture.shape[1]
    last = min(picture.shape[0], round(width / 4 * (1 - 0.6 / 90)))
    picture = picture[:last]
    small = width // 1024
    band = cv2.resize(picture[-round(width / 360 * 3) :], (1024, 1), interpolation=cv2.INTER_AREA)
    rows = round(1024 / 360 * 48)
    haze = np.zeros((rows, 1024, 3), np.float32)
    for i in range(rows):
        reach = 6 + i * 1.6
        round_trip = np.concatenate([band] * 3, axis=1)
        run = cv2.GaussianBlur(round_trip, (0, 0), sigmaX=reach, sigmaY=0.01)[0, 1024:2048]
        # Far down the haze is greyer and a little darker than the light above it.
        down = min(1, i / rows * 1.6)
        haze[i] = (run + (luminance(run)[..., None] - run) * 0.75 * min(1, down * 1.6)) * (1 - 0.35 * down)
    haze = cv2.resize(haze, (width, rows * small), interpolation=cv2.INTER_LINEAR)
    # The last degrees of sky melt into it, so there is no line.
    melt = round(width / 360 * 4)
    t = np.linspace(0, 1, melt, dtype=np.float32)[:, None, None] ** 1.5
    picture = picture.copy()
    picture[-melt:] = picture[-melt:] * (1 - t) + haze[0] * t
    return np.concatenate([picture, haze])


def panorama(name, small=False):
    """The upper half of a panorama in linear light, and how many pixels it has all the way round."""
    if (name, small) in loaded:
        return loaded[name, small]
    loaded.clear()
    half = f'{RAW}/hdr/{name}.hdr'
    if os.path.exists(half) and not small:
        data = open(half, 'rb').read()
        size = re.search(rb'-Y (\d+) \+X (\d+)\n', data[:2000])
        picture = read_hdr(np.frombuffer(data, np.uint8), size.end(), int(size.group(1)) // 2, int(size.group(2)))
    else:
        pano = Image.open(f'{RAW}/pano/{name}.jpg') if os.path.exists(f'{RAW}/pano/{name}.jpg') else None
        if pano is None:
            full = panorama(name)
            picture = cv2.resize(full, (2048, round(2048 * full.shape[0] / full.shape[1])), interpolation=cv2.INTER_AREA)[:512]
        else:
            if small:
                pano.draft('RGB', (2048, 1024))
            picture = np.asarray(pano.convert('RGB'))
            picture = to_linear(picture[: picture.shape[0] // 2].astype(np.float32) / 255).astype(np.float32)
    loaded[name, small] = picture = with_haze_below(picture)
    return picture


def view(picture, look, width, aspect):
    """What a camera would see: a straight view out of the round picture, never sharper or softer than it is."""
    az, pitch, fov = look
    pano_w, height = picture.shape[1], round(width * aspect)
    focal = width / 2 / math.tan(math.radians(fov) / 2)
    dense = pano_w / (2 * math.pi) / focal
    finer = 2 if dense > 1.25 else 1
    w, h, f = width * finer, height * finer, focal * finer
    x, y = np.meshgrid(np.arange(w, dtype=np.float32) - w / 2 + 0.5, h / 2 - 0.5 - np.arange(h, dtype=np.float32))
    p = math.radians(pitch)
    forward, up = f * math.cos(p) - y * math.sin(p), f * math.sin(p) + y * math.cos(p)
    lon = np.arctan2(x, forward)
    lat = np.arctan2(up, np.hypot(x, forward))
    u = ((az / 360 + lon / (2 * math.pi)) % 1) * pano_w - 0.5
    v = (0.5 - lat / math.pi) * pano_w / 2 - 0.5
    v = np.minimum(v, picture.shape[0] - 1.01)
    out = cv2.remap(picture, u.astype(np.float32), v.astype(np.float32), cv2.INTER_LANCZOS4 if finer == 1 else cv2.INTER_CUBIC, borderMode=cv2.BORDER_WRAP)
    if finer > 1:
        out = cv2.resize(out, (width, height), interpolation=cv2.INTER_AREA)
    return np.maximum(out, 0)


def grade(light, how, middle):
    """One hand for all plates: the same middle tone for the same hour, soft highlights, a touch of navy in the depths."""
    gain = np.array(how.get('wb', (1, 1, 1)), np.float32)
    v = light * gain
    if how.get('calm'):
        # Stars and noise go, the light stays: the real stars are drawn over it.
        small = cv2.resize(v, (max(8, v.shape[1] // 24), max(8, v.shape[0] // 24)), interpolation=cv2.INTER_AREA)
        small = cv2.GaussianBlur(cv2.medianBlur(small.astype(np.float32), 5), (0, 0), 3)
        v = cv2.resize(small, (v.shape[1], v.shape[0]), interpolation=cv2.INTER_CUBIC)
    y = luminance(v)[..., None]
    target = float(to_linear(np.float64(how['mid'])))
    lift = target * np.maximum(1e-5, y / middle) ** how.get('con', 1) / np.maximum(1e-6, y)
    v = v * lift
    new = y * lift
    v = np.maximum(0, new + (v - new) * how.get('sat', 1))
    # Screens turn the deep gold of a low sun into a sour yellow: it keeps its orange.
    gold = np.clip((v[..., 0] - v[..., 2]) / np.maximum(1e-6, v[..., 0]), 0, 1)
    v[..., 1] *= 1 - 0.26 * gold ** 1.5
    # The shoulder of film: bright parts bend towards paper white, and their colour pales with them.
    white, knee = 0.98, 0.45
    bend = lambda c: np.where(c > knee, knee + (white - knee) * (1 - np.exp(-(c - knee) / (white - knee))), c)
    v = 0.7 * bend(v) + 0.3 * v / np.maximum(1e-6, new) * bend(new)
    if how.get('night'):
        v = v * np.array([0.60, 0.84, 1.55], np.float32) + np.array([0.0010, 0.0022, 0.0075], np.float32)
    else:
        v = v + np.exp(-new / 0.05) * np.array([0.0, 0.0008, 0.003], np.float32)
    return to_srgb(v).astype(np.float32)


def crisp(shot):
    """What every camera does last: the fine edges and the large shapes of the clouds stand out a little."""
    small = cv2.resize(shot, (180, round(180 * shot.shape[0] / shot.shape[1])), interpolation=cv2.INTER_AREA)
    broad = cv2.resize(cv2.GaussianBlur(small, (0, 0), 7), (shot.shape[1], shot.shape[0]), interpolation=cv2.INTER_CUBIC)
    fine = cv2.GaussianBlur(shot, (0, 0), 1.3)
    return np.clip(shot + 0.65 * (shot - fine) + 0.22 * (fine - broad), 0, 1)


def median_light(picture, plate):
    source, tall, wide, how = plate
    middle = []
    for look, aspect in ((tall, TALL), (wide, WIDE)):
        seen = view(picture, look, 200, aspect) * np.array(how.get('wb', (1, 1, 1)), np.float32)
        middle.append(float(np.median(luminance(seen))))
    return middle


def preview():
    from PIL import ImageDraw

    names = [n for n in PLATES if not only() or n in only()]
    tw, th, ww, wh = 150, 325, 520, 325
    columns = 3
    sheet = Image.new('RGB', (columns * (tw + ww + 8), math.ceil(len(names) / columns) * (th + 14)))
    draw = ImageDraw.Draw(sheet)
    for i, name in enumerate(names):
        plate = PLATES[name]
        picture = panorama(plate[0], small=True)
        middle = median_light(picture, plate)
        x, y = (i % columns) * (tw + ww + 8), (i // columns) * (th + 14)
        for look, aspect, width, m, dx in ((plate[1], TALL, tw, middle[0], 0), (plate[2], WIDE, ww, middle[1], tw + 2)):
            shot = Image.fromarray((grade(view(picture, look, width, aspect), plate[3], m) * 255).astype(np.uint8))
            sheet.paste(shot, (x + dx, y + 13))
        draw.text((x + 2, y), f'{name}  {plate[0]}', fill='white')
    sheet.save(f'{RAW}/preview.jpg', quality=88)
    print('preview', sheet.size)


CAPS = {720: 70, 1080: 120, 1320: 165, 1600: 130, 2560: 240, 3840: 390}  # KB
# Where the big words of Today stand, as shares of the plate (left, top, right, bottom): place and number, then the sentence.
WORDS = {'t': ((0.03, 0.02, 0.62, 0.27), (0.03, 0.26, 0.82, 0.41)), 'w': ((0.06, 0.02, 0.46, 0.27), (0.06, 0.22, 0.48, 0.42))}


def encode(picture, path, cap):
    """As good as the cap allows. Noise finer than one step of brightness keeps smooth skies free of bands."""
    rng = np.random.default_rng(1)
    noise = rng.random(picture.shape[:2], np.float32)[..., None] - rng.random(picture.shape[:2], np.float32)[..., None]
    image = Image.fromarray(np.clip(picture * 255 + 0.5 + noise * 0.7, 0, 255).astype(np.uint8))
    avif = path.endswith('.avif')
    for quality in range(86 if avif else 88, 20, -5):
        if avif:
            image.save(path, quality=quality, speed=4, subsampling='4:2:0', max_threads=6)
        else:
            image.save(path, quality=quality, method=5)
        if os.path.getsize(path) <= cap * 1024:
            break
    return os.path.getsize(path) / 1024, quality


def build_group(names):
    """All plates out of one panorama."""
    for name in names:
        plate = PLATES[name]
        picture = panorama(plate[0])
        middle = median_light(picture, plate)
        notes, temporary = [], []
        for letter, look, aspect, widths, m in (('t', plate[1], TALL, TALL_WIDTHS, middle[0]), ('w', plate[2], WIDE, WIDE_WIDTHS, middle[1])):
            for width in widths:
                # Eight thousand pixels all round give no more than this many in the view of a computer.
                if width == 3840 and picture.shape[1] < 16000:
                    continue
                shot = crisp(grade(view(picture, look, width, aspect), plate[3], m))
                for kind in ('avif', 'webp') if width in (1080, 1600) else ('avif',):
                    path = f'{OUT}/{name}.new.{letter}{width}.{kind}'
                    size, quality = encode(shot, path, CAPS[width] * (1.4 if kind == 'webp' else 1))
                    temporary.append(path)
                    notes.append(f'{letter}{width}{kind[0]} {size:.0f}K q{quality}')
        digest = hashlib.sha1(b''.join(open(p, 'rb').read() for p in temporary)).hexdigest()[:6]
        for old in os.listdir(OUT):
            if old.startswith(name + '.') and '.new.' not in old:
                os.remove(f'{OUT}/{old}')
        for path in temporary:
            os.replace(path, path.replace('.new.', f'.{digest}.'))
        print(name, digest, ' '.join(notes), flush=True)


def build_plates():
    names = [n for n in PLATES if not only() or n in only()]
    groups = {}
    for name in names:
        groups.setdefault(PLATES[name][0], []).append(name)
    large = [g for p, g in groups.items() if os.path.exists(f'{RAW}/hdr/{p}.hdr')]
    small = [g for p, g in groups.items() if not os.path.exists(f'{RAW}/hdr/{p}.hdr')]
    with cf.ProcessPoolExecutor(3) as pool:
        list(pool.map(build_group, small))
    for group in large:
        build_group(group)
    write_manifest()


def build_sun():
    """A photographed sun with its rays, cut free from the blue around it."""
    pano = Image.open(f'{RAW}/pano/qwantani_mid_morning.jpg').convert('RGB')
    light = to_linear(np.asarray(pano)[: pano.size[1] // 2].astype(np.float32) / 255).astype(np.float32)
    small = cv2.GaussianBlur(cv2.resize(luminance(light), (2048, 512), interpolation=cv2.INTER_AREA), (0, 0), 3)
    row, col = np.unravel_index(small.argmax(), small.shape)
    # Its middle is the middle of all that is burnt out white around the brightest point.
    y0, x0 = row * 4 - 120, col * 4 - 160
    burnt = np.argwhere(luminance(light[y0 : y0 + 240, x0 : x0 + 320]) > 0.97)
    row, col = (burnt[:, 0].min() + burnt[:, 0].max()) / 8 + y0 / 4, (np.percentile(burnt[:, 1], 2) + np.percentile(burnt[:, 1], 98)) / 8 + x0 / 4
    size = 640
    shot = view(light, ((col + 0.5) / 2048 * 360, 90 - (row + 0.5) / 1024 * 180, 25), size, 1)
    y = to_srgb(luminance(shot))
    d = np.hypot(*(np.mgrid[0:size, 0:size] - size / 2 + 0.5)) / (size / 2)
    # The sky around it, ring by ring: whatever is brighter than its ring is a ray or the sun.
    rings = np.array([np.percentile(y[(d >= r) & (d < r + 0.04)], 25) for r in np.arange(0, 1.36, 0.04)])
    around = np.interp(d, np.arange(0, 1.36, 0.04) + 0.02, rings)
    far = float(np.percentile(y[(d > 0.85) & (d < 1)], 40))
    halo = np.clip((around - far) / (1 - far), 0, 1) ** 1.5
    rays = np.clip((y - around - 0.02) / np.maximum(0.05, 0.98 - around), 0, 1) ** 1.25
    alpha = np.clip(halo**2 * 0.5 + rays, 0, 1) * np.clip((1 - d) / 0.35, 0, 1)
    alpha = np.maximum(alpha, np.clip((0.12 - d) / 0.05, 0, 1))
    alpha = cv2.GaussianBlur(alpha.astype(np.float32), (0, 0), 0.8)
    colour = np.ones((size, size, 3), np.float32) * np.array([1.0, 0.985, 0.95], np.float32)
    picture = np.dstack([colour, alpha])
    Image.fromarray((np.clip(picture, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(f'{OUT}/sun.webp', quality=80, alpha_quality=85, method=6)
    print('sun', (row, col), os.path.getsize(f'{OUT}/sun.webp') // 1024, 'KB')


def write_manifest():
    """Reads the finished plates: their colours for the first moment, and how bright they are behind the words."""
    names = {}
    for file in os.listdir(OUT):
        match = re.fullmatch(r'([a-z-]+)\.([0-9a-f]{6})\.([tw])(\d+)\.(avif|webp)', file)
        if match:
            names.setdefault(match[1], {'hash': match[2], 'w': 0})
            if match[3] == 'w':
                names[match[1]]['w'] = max(names[match[1]]['w'], int(match[4]))
    lines = []
    for name in PLATES:
        if name not in names:
            print('missing', name)
            continue
        plate, facts, tone = names[name], {}, []
        for letter, width in (('t', 1080), ('w', 1600)):
            picture = np.asarray(Image.open(f"{OUT}/{name}.{plate['hash']}.{letter}{width}.webp").convert('RGB')).astype(np.float32) / 255
            small = cv2.resize(picture, (180, round(180 * picture.shape[0] / picture.shape[1])), interpolation=cv2.INTER_AREA)
            light = luminance(to_linear(small.astype(np.float64)))
            h, w = light.shape
            zones = [light[int(y0 * h) : int(y1 * h), int(x0 * w) : int(x1 * w)] for x0, y0, x1, y1 in WORDS[letter]]
            facts[letter] = [round(float(min(np.percentile(z, 2) for z in zones)), 3)] + [round(float(np.percentile(z, 98)), 3) for z in zones]
            if letter == 't':
                for at in (0.04, 0.42, 0.7):
                    r, g, b = (small[int((at - 0.03) * h) : int((at + 0.03) * h)].mean((0, 1)) * 255).round().astype(int)
                    tone.append(f"'#{r:02x}{g:02x}{b:02x}'")
        lines.append(f"  '{name}': {{ hash: '{plate['hash']}', tall: {facts['t']}, wide: {facts['w']}, widest: {plate['w']}, tone: [{', '.join(tone)}] }},")
    with open(MANIFEST, 'w', encoding='utf8', newline='\n') as out:
        out.write('// Written by scripts/build-sky.py. Do not edit by hand.\n\n')
        out.write('/**\n * Each photograph of the sky: the darkest light behind the words of Today (0 to 1), the brightest behind the number and\n * behind the sentence below it, on phones and on computers; its largest wide size, and its colours at the top, in the middle and at the horizon.\n */\n')
        out.write('export const PLATES = {\n' + '\n'.join(lines) + '\n} as const;\n\nexport type PlateId = keyof typeof PLATES;\n')
    print('manifest', len(lines), 'plates')


def only():
    return next((w[5:].split(',') for w in WISHES if w.startswith('only=')), None)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    if 'moon' in WISHES:
        build_moon()
    if 'stars' in WISHES:
        build_stars()
    if 'sun' in WISHES:
        build_sun()
    if 'preview' in WISHES:
        preview()
    if 'manifest' in WISHES:
        write_manifest()
    if 'plates' in WISHES:
        build_plates()
