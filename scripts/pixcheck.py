#!/usr/bin/env python3
"""对 CDP 截图做客观的像素级校验：分区域亮度、色彩丰富度、边缘/文字密度。"""
import sys
from PIL import Image


def analyze(path):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    print(f'\n=== {path}  ({w}x{h}) ===')

    cols = im.getcolors(maxcolors=10_000_000)
    print('  色彩数:', len(cols) if cols else '>10M')
    if cols:
        top = sorted(cols, reverse=True)[:4]
        print('  占比最高:', [(f'{c * 100 / (w * h):.1f}%', rgb) for c, rgb in top])

    gw, gh = w // 4, h // 4
    print('  4x4 网格亮度均值/标准差:')
    for gy in range(4):
        row = []
        for gx in range(4):
            box = im.crop((gx * gw, gy * gh, (gx + 1) * gw, (gy + 1) * gh))
            px = list(box.getdata())
            n = len(px)
            mean = sum((r + g + b) / 3 for r, g, b in px) / n
            var = sum(((r + g + b) / 3 - mean) ** 2 for r, g, b in px) / n
            row.append(f'{mean:5.1f}/{var ** 0.5:5.1f}')
        print('    ' + '  '.join(row))

    small = im.resize((w // 2, h // 2))
    sw, sh = small.size
    px = small.load()
    edges = 0
    total = 0
    for y in range(0, sh - 2, 2):
        for x in range(0, sw - 2, 2):
            r1, g1, b1 = px[x, y]
            r2, g2, b2 = px[x + 2, y]
            r3, g3, b3 = px[x, y + 2]
            total += 1
            if abs(r1 - r2) + abs(g1 - g2) + abs(b1 - b2) > 54:
                edges += 1
            elif abs(r1 - r3) + abs(g1 - g3) + abs(b1 - b3) > 54:
                edges += 1
    print(f'  边缘密度: {edges * 100 / total:.2f}%')

    print('  采样:', f'左上(24,24)={im.getpixel((24, 24))}',
          f'顶栏(600,60)={im.getpixel((600, 60))}',
          f'中心={im.getpixel((w // 2, h // 2))}',
          f'底栏={im.getpixel((w // 2, h - 60))}')

    blank_rows = 0
    for y in range(0, h, 8):
        rowpx = [im.getpixel((x, y)) for x in range(0, w, 24)]
        if len(set(rowpx)) <= 2:
            blank_rows += 1
    print(f'  近似纯色行比例: {blank_rows * 100 / (h // 8):.1f}%')


for p in sys.argv[1:]:
    try:
        analyze(p)
    except Exception as e:
        print(f'{p}: 失败 {e}')