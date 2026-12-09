"""สร้างไอคอน PWA (รันครั้งเดียว): python3 scripts/make-icons.py"""
from PIL import Image, ImageDraw

BRAND = (24, 92, 71)
ACCENT = (217, 119, 6)
WHITE = (255, 255, 255)
SOFT = (222, 236, 230)


def draw(size, pad_ratio, rounded):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if rounded:
        d.rounded_rectangle([0, 0, size - 1, size - 1], radius=int(size * 0.22), fill=BRAND)
    else:
        d.rectangle([0, 0, size, size], fill=BRAND)
    pad = int(size * pad_ratio)
    inner = size - 2 * pad
    mid = size / 2
    top, bottom = pad + inner * 0.12, pad + inner * 0.88
    r = int(inner * 0.07)
    # หนังสือเปิด 2 หน้า
    d.rounded_rectangle([pad, top, mid - inner * 0.02, bottom], radius=r, fill=WHITE)
    d.rounded_rectangle([mid + inner * 0.02, top, pad + inner, bottom], radius=r, fill=SOFT)
    # เครื่องหมายถูกบนหน้าขวา
    w = max(3, int(inner * 0.07))
    x0 = mid + inner * 0.12
    d.line([(x0, pad + inner * 0.52), (x0 + inner * 0.11, pad + inner * 0.64), (x0 + inner * 0.28, pad + inner * 0.38)], fill=ACCENT, width=w, joint="curve")
    return img


draw(192, 0.22, True).save("public/pwa-192.png")
draw(512, 0.22, True).save("public/pwa-512.png")
draw(512, 0.30, False).save("public/pwa-maskable-512.png")
draw(180, 0.24, False).save("public/apple-touch-icon.png")
