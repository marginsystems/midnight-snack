# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy", "opencv-python-headless"]
# ///
"""Packs the baked light, one picture per source, for a computer and for a phone. Run after blender/bake.py, with names to pack only those.
Light close to a flame is a thousand times brighter than across the table, so its square root is stored: the shader squares it."""
import json, os, sys, numpy as np, cv2
SPAN = {'night': .55, 'candles': 4.5, 'fairy': 1.1, 'tall': .9}
SMOOTH = {'night': (7, .05, 2.4), 'candles': (7, .035, 2.2), 'fairy': (13, .13, 4.5), 'tall': (7, .03, 2.2)}
os.makedirs('public/data/phone', exist_ok=True)
for name in [a for a in sys.argv[1:] if a in SPAN] or SPAN:
    span = SPAN[name]
    light = np.load(f'assets-src/raw/{name}.npy').astype('f'); light = light if light.ndim == 3 else light[..., None]; print(name, light.shape, 'p50 p90 p99 p99.9 max', *np.round(np.percentile(light.max(axis=2), [50, 90, 99, 99.9, 100]), 4))
    r = np.sqrt(np.clip(light / span, 0, 1)); hole = light.max(axis=2) <= 0
    # Fine noise goes, edges stay. The string of lights is soft and was the noisiest to bake, so it is smoothed the most.
    size, tone, wide = SMOOTH[name]; calm = cv2.bilateralFilter(cv2.medianBlur(r, 5 if name == 'fairy' else 3), size, tone, wide); calm = calm if calm.ndim == 3 else calm[..., None]; calm = cv2.bilateralFilter(calm, size, tone * .6, wide) if name == 'fairy' else calm
    r = np.where(hole[..., None], r, calm)
    # The tall candles are one grey picture, so the graphics card does not unfold it: its fourth root is stored, and the shader squares it twice.
    s = (np.sqrt(r) if name == 'tall' else np.where(r <= .0031308, r * 12.92, 1.055 * r ** (1 / 2.4) - .055))[::-1, :, ::-1]
    for folder, size in (('', light.shape[0]), ('phone/', min(2048, light.shape[0]))):
        out = s if size == light.shape[0] else cv2.resize(s, (size, size), interpolation=cv2.INTER_AREA)
        cv2.imwrite(f'public/data/{folder}{name}.webp', np.rint(out * 255).astype('uint8'), [cv2.IMWRITE_WEBP_QUALITY, 92])
    print(name, round(os.path.getsize(f'public/data/{name}.webp') / 1048576, 2), 'MB')
level = json.load(open('public/data/level.json')); level['light'] = SPAN
# blender/tall.py bakes its light at the probes by itself. It goes behind the nine numbers of the others.
if os.path.exists('assets-src/raw/tall-probes.npy'):
    level['tall'] = json.load(open('assets-src/raw/tall.json')); own = np.load('assets-src/raw/tall-probes.npy').reshape(-1, 1); had = np.fromfile('public/data/probes.bin', '<u2'); had = had.reshape(len(own), -1)[:, :9]
    level['probes']['spread'] = level['probes']['spread'][:3] + [float(own.max())]; np.concatenate([had, np.rint(np.sqrt(own / own.max()) * 65535).astype('<u2')], axis=1).tofile('public/data/probes.bin')
json.dump(level, open('public/data/level.json', 'w'))
