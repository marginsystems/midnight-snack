# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy", "opencv-python-headless"]
# ///
"""The garden outside the window, turned into a night: blue, darker, and the bright parts keep some of their light."""
import os, numpy as np
import cv2
h = cv2.imread('assets-src/sky/garden_nook_4k.hdr', cv2.IMREAD_ANYDEPTH | cv2.IMREAD_COLOR); assert h.shape[:2] == (2048, 4096), h.shape
h = cv2.resize(h, (2048, 1024), interpolation=cv2.INTER_AREA); l = (h @ np.array([.0722, .7152, .2126], 'f'))[..., None]
grey = l * .72 + h * .28                                    # moonlight has little colour
n = grey * np.array([1.0, .60, .36], 'f') * .2 * (l / (l + .35)) ** .8
yy = np.linspace(0, 1, 1024)[:, None, None]; n += np.array([.095, .05, .026], 'f') * np.clip(1 - yy / .5, 0, 1) ** .7 * .5   # a clear night sky glows a little
print('median', np.median(n), 'p99', np.percentile(n, 99), 'max', n.max())
c = np.clip(n / 1.5, 0, 1); s = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
os.makedirs('public/data/phone', exist_ok=True)
cv2.imwrite('public/data/sky.webp', np.rint(s * 255).astype('uint8'), [cv2.IMWRITE_WEBP_QUALITY, 88])
cv2.imwrite('public/data/phone/sky.webp', cv2.resize(np.rint(s * 255).astype('uint8'), (1024, 512), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 86])
