"""Bake pane-sized irradiance maps. Requires Pillow; no graphics context needed at runtime."""
import math
from pathlib import Path
from PIL import Image

ASSETS = Path(__file__).resolve().parents[2] / 'src/renderer/assets'
WIDTH, HEIGHT = 576, 512


def smoothstep(low, high, value):
    t = max(0, min(1, (value - low) / (high - low)))
    return t*t*(3 - 2*t)


def field(name, x, y):
    if name == 'moonlit':
        # Broad, slightly skewed three-pane window; the sill ends above the text area.
        u = x - .055*y
        edge = min(u - .052, .775 - u, .58 - y)
        pane = smoothstep(-.032, .032, edge)
        bars = smoothstep(.003, .029, min(abs(u - .224), abs(u - .603)))
        bars *= smoothstep(.005, .036, abs(y - .407))
        return pane * (.26 + .74*bars)
    # An inclined lamp: upper arc of the soft cone, with long falloff toward the foot.
    d = ((x-.70)/.66)**2 + ((y-.32)/.82)**2
    top = smoothstep(-.05, .24, y - .37*(x-.62)**2)
    return math.exp(-.83*d) * (.18 + .82*top)


def bake(name):
    pixels = []
    for j in range(HEIGHT):
        for i in range(WIDTH):
            x, y = (i+.5)/WIDTH, (j+.5)/HEIGHT
            # Overscan the reference sheet. The projection fades exactly to ambient at
            # all four borders, so space outside it joins without a visible image edge.
            fade = smoothstep(0, .15, min(x, 1-x, y, 1-y))
            lit = fade * field('moonlit' if name == 'night-window' else name, 1.36*x - .18, 1.28*y - .16)
            if name in ('midnight', 'night-window'):
                # Screen light onto dark stock, which cannot reflect a multiply-only lamp.
                tint = (92, 67, 40) if name == 'midnight' else (58, 66, 92)
                rgb = [round(lit*c) for c in tint]
            else:
                # Sampled blank paper in the reference: window ambient ~110/105/99,
                # window opening ~164/160/161; warm pool ~203/168/126.
                shadow, light, stock = ((139,135,130), (195,193,194), (198,196,198)) if name == 'moonlit' else (
                    (132,121,105), (207,175,135), (207,199,189))
                # Invert CSS multiply at the default 75% strength, preserving the
                # existing ink and fibre detail through every part of the light field.
                rgb = []
                for dark, bright, base in zip(shadow, light, stock):
                    target = dark + (bright-dark)*lit
                    rgb.append(round(255 * max(0, min(1, (target/base - .25)/.75))))
            pixels.append(tuple(rgb))
    img = Image.new('RGB', (WIDTH, HEIGHT))
    img.putdata(pixels)
    img.save(ASSETS / f'paper-lamp-{name}.png', optimize=True)
    print(name, img.getpixel((0, 0)))


if __name__ == '__main__':
    for theme in ('warm', 'moonlit', 'midnight', 'night-window'):
        bake(theme)
