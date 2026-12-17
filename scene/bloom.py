import cv2, numpy as np, sys
im = cv2.imread(sys.argv[1]).astype(np.float32) / 255
h, w = im.shape[:2]
lum = im.max(axis=2, keepdims=True)
bright = im * np.clip((lum - 0.62) / 0.38, 0, 1)
small = cv2.resize(bright, (w // 4, h // 4), interpolation=cv2.INTER_AREA)
glow = sum(cv2.GaussianBlur(small, (0, 0), s) * a for s, a in ((3, .6), (9, .5), (24, .45)))
glow = cv2.resize(glow, (w, h), interpolation=cv2.INTER_LINEAR)
out = 1 - (1 - im) * (1 - np.clip(glow * 1.1, 0, 1))
# vignetă + grain fin
yy, xx = np.mgrid[0:h, 0:w]
v = 1 - 0.45 * (((xx - w / 2) / (w / 1.4)) ** 2 + ((yy - h / 2) / (h / 1.3)) ** 2)
out = out * v[..., None]
out += np.random.default_rng(1).normal(0, 0.012, out.shape).astype(np.float32)
cv2.imwrite(sys.argv[2], np.clip(out * 255, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 88] if sys.argv[2].endswith('.jpg') else [])
