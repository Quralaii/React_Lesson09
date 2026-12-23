"""Рисует картинки товаров в images/<id>.svg. Запуск: python scripts/make-images.py

Рисунки свои, без чужих брендов и без текста. id совпадают с worker/seed.ts.
"""
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'images'


def svg(background, body):
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">'
        f'<rect width="96" height="96" rx="16" fill="{background}"/>{body}</svg>\n'
    )


# --- рисунки на этикетках, центр в точке (0, 0) ---
def at(x, y, shape, scale=1):
    return f'<g transform="translate({x} {y}) scale({scale})">{shape}</g>'


DROP = '<path d="M0-10C5-3 8 1 8 5a8 8 0 0 1-16 0C-8 1-5-3 0-10Z" fill="#38bdf8"/>'
APPLE = ('<circle cx="-4" cy="2" r="7" fill="#ef4444"/><circle cx="4" cy="2" r="7" fill="#ef4444"/>'
         '<path d="M0-4v-6" stroke="#78350f" stroke-width="2"/><ellipse cx="4" cy="-8" rx="4" ry="2" fill="#22c55e"/>')
BUBBLES = ('<circle cx="-4" cy="4" r="4" fill="#fde68a"/><circle cx="5" cy="-2" r="3" fill="#fde68a"/>'
           '<circle cx="-2" cy="-7" r="2" fill="#fde68a"/>')
LEAF = ('<path d="M-9 7C-9-5 0-10 10-9 9 3 2 10-9 7Z" fill="#16a34a"/>'
        '<path d="M-9 7 5-5" stroke="#bbf7d0" stroke-width="1.5"/>')


def grains(color):
    points = [(-7, -4, 20), (0, -7, -30), (7, -3, 45), (-4, 3, -15), (4, 4, 30), (-8, 8, 60), (8, 8, -50), (0, 10, 10)]
    return ''.join(
        f'<ellipse cx="{x}" cy="{y}" rx="3.2" ry="1.8" fill="{color}" transform="rotate({a} {x} {y})"/>'
        for x, y, a in points
    )


PASTA = ''.join(
    f'<path d="M{x}-10C{x + 4}-4 {x - 4} 4 {x} 10" stroke="#facc15" stroke-width="2" fill="none"/>'
    for x in (-8, -4, 0, 4, 8)
)
CUBES = ''.join(
    f'<rect x="{x}" y="{y}" width="9" height="9" rx="1.5" fill="#fff" stroke="#94a3b8"/>'
    for x, y in ((-10, 0), (1, 0), (-4.5, -9))
)
WHEAT = ('<path d="M0 11V-6" stroke="#b45309" stroke-width="1.8"/>'
         + ''.join(
             f'<ellipse cx="{sx * 3.5}" cy="{y}" rx="2.4" ry="4" fill="#f59e0b" transform="rotate({sx * 35} {sx * 3.5} {y})"/>'
             for y in (-5, 1) for sx in (-1, 1))
         + '<ellipse cx="0" cy="-10" rx="2.4" ry="4" fill="#f59e0b"/>')
SUNFLOWER = (''.join(f'<ellipse cx="0" cy="-8" rx="3" ry="5" fill="#f59e0b" transform="rotate({a})"/>'
                     for a in range(0, 360, 45))
             + '<circle r="5" fill="#78350f"/>')
MILK = ('<ellipse cx="-9" cy="-5" rx="5" ry="2.8" fill="#1f2937" transform="rotate(25 -9 -5)"/>'
        '<ellipse cx="9" cy="-5" rx="5" ry="2.8" fill="#1f2937" transform="rotate(-25 9 -5)"/>'
        '<path d="M-7-7Q0-12 7-7L6 6H-6Z" fill="#fff" stroke="#1f2937" stroke-width="1.5"/>'
        '<path d="M2-9q5 1 4.5 7-4 0-4.5-7Z" fill="#1f2937"/>'
        '<circle cx="-3" cy="-1" r="1.3" fill="#1f2937"/><circle cx="3.5" cy="-1" r="1.3" fill="#1f2937"/>'
        '<ellipse cy="7" rx="7.5" ry="4.5" fill="#fda4af"/>'
        '<circle cx="-2.5" cy="7" r="1" fill="#9f1239"/><circle cx="2.5" cy="7" r="1" fill="#9f1239"/>')
GLASS = ('<path d="M-7-9h14l-2 19h-10Z" fill="#e0f2fe" stroke="#0e7490" stroke-width="1.5"/>'
         '<path d="M-5.8-2h11.6L4.2 8.5h-8.4Z" fill="#fff"/>')
COW = ('<ellipse cx="-5" cy="-3" rx="6" ry="5" fill="#1f2937"/><ellipse cx="6" cy="5" rx="5" ry="4" fill="#1f2937"/>'
       '<ellipse cx="6" cy="-7" rx="3" ry="2.5" fill="#1f2937"/>')


# --- упаковки ---
def bottle(liquid, cap, label, motif, shine='#fff'):
    return (
        f'<rect x="40" y="9" width="16" height="9" rx="2" fill="{cap}"/>'
        f'<path d="M41 18h14v6c0 4 11 9 11 18v38a7 7 0 0 1-7 7H37a7 7 0 0 1-7-7V42c0-9 11-14 11-18Z" fill="{liquid}"/>'
        f'<rect x="30" y="45" width="36" height="28" fill="{label}"/>'
        f'<path d="M36 36v7M36 76v7" stroke="{shine}" stroke-width="3" stroke-linecap="round" opacity=".6"/>'
        + at(48, 59, motif)
    )


def carton(main, top, motif):
    return (
        f'<path d="M28 30 38 14h20l10 16Z" fill="{top}"/><rect x="38" y="10" width="20" height="5" fill="{main}"/>'
        f'<rect x="28" y="30" width="40" height="56" rx="3" fill="{main}"/>'
        f'<rect x="33" y="42" width="30" height="32" rx="6" fill="#fff"/>' + at(48, 58, motif)
    )


def pouch(main, seal, motif):
    return (
        f'<path d="M27 18h42l-3 10 5 52a6 6 0 0 1-6 7H31a6 6 0 0 1-6-7l5-52Z" fill="{main}"/>'
        f'<path d="M27 18h42l-3 10H30Z" fill="{seal}"/>'
        f'<circle cx="48" cy="56" r="17" fill="#fff7ed"/>' + at(48, 56, motif)
    )


def tub(main, lid, motif):
    return (
        f'<path d="M23 36h50l-6 46a5 5 0 0 1-5 4H34a5 5 0 0 1-5-4Z" fill="{main}"/>'
        f'<rect x="20" y="28" width="56" height="10" rx="4" fill="{lid}"/>'
        f'<circle cx="48" cy="60" r="15" fill="#fff"/>' + at(48, 60, motif, .9)
    )


def chocolate():
    squares = ''.join(
        f'<rect x="{34 + c * 15}" y="{16 + r * 13}" width="13" height="11" rx="2" fill="#92400e"/>'
        for r in range(2) for c in range(2))
    return (
        '<rect x="30" y="12" width="36" height="72" rx="4" fill="#78350f"/>' + squares +
        '<path d="M28 44 68 40v40a4 4 0 0 1-4 4H32a4 4 0 0 1-4-4Z" fill="#7c3aed"/>'
        '<circle cx="48" cy="63" r="12" fill="#ede9fe"/><path d="M42 63c4-8 8 8 12 0" stroke="#78350f" stroke-width="4" fill="none" stroke-linecap="round"/>'
    )


def cheese():
    holes = ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#f59e0b"/>'
                    for x, y, r in ((28, 60, 5), (46, 66, 7), (68, 58, 4), (62, 74, 3), (52, 45, 3)))
    return ('<path d="M14 52 62 28c12 4 20 12 20 24Z" fill="#fde047"/>'
            '<rect x="14" y="52" width="68" height="28" rx="3" fill="#facc15"/>' + holes)


def butter():
    return (
        '<path d="M16 46 30 34h52L68 46Z" fill="#fef9c3"/><path d="m68 46 14-12v28L68 76Z" fill="#eab308"/>'
        '<rect x="16" y="46" width="52" height="30" fill="#fde68a"/>'
        '<rect x="28" y="46" width="28" height="30" fill="#2563eb"/>'
        '<path d="M28 46 42 34h28L56 46Z" fill="#3b82f6"/>' + at(42, 61, COW, .9).replace('#1f2937', '#fff')
    )


def chips():
    chip = '<ellipse rx="11" ry="7" fill="#facc15" stroke="#ca8a04" stroke-width="1.5"/>'
    return (
        '<path d="M26 14h44l-3 8 6 58-5 6H28l-5-6 6-58Z" fill="#dc2626"/>'
        '<path d="M26 14h44l-3 8H29Z" fill="#991b1b"/>'
        + at(42, 48, f'<g transform="rotate(-25)">{chip}</g>')
        + at(55, 58, f'<g transform="rotate(20)">{chip}</g>')
        + at(42, 68, f'<g transform="rotate(-5)">{chip}</g>')
    )


def cookies():
    def cookie(x, y, r):
        dots = ''.join(f'<circle cx="{x + dx}" cy="{y + dy}" r="2.6" fill="#713f12"/>'
                       for dx, dy in ((-7, -4), (5, -7), (2, 4), (-4, 8), (9, 4)))
        return f'<circle cx="{x}" cy="{y}" r="{r}" fill="#d97706"/><circle cx="{x}" cy="{y}" r="{r - 3}" fill="#f59e0b"/>' + dots
    return cookie(38, 40, 22) + cookie(58, 60, 24)


def almonds():
    nut = ('<path d="M0-17C9-9 11 1 8 9a8 8 0 0 1-16 0c-3-8-1-18 8-26Z" fill="#b45309"/>'
           '<path d="M0-11C3-4 3 4 1 11" stroke="#78350f" stroke-width="1.5" fill="none"/>')
    return (at(34, 52, f'<g transform="rotate(-35)">{nut}</g>', 1.2)
            + at(62, 46, f'<g transform="rotate(30)">{nut}</g>', 1.2)
            + at(50, 68, f'<g transform="rotate(80)">{nut}</g>', 1.1))


def detergent():
    return (
        '<rect x="22" y="22" width="52" height="64" rx="5" fill="#1d4ed8"/>'
        '<path d="M34 22v-6a5 5 0 0 1 5-5h18a5 5 0 0 1 5 5v6h-7v-4H41v4Z" fill="#f97316"/>'
        '<circle cx="48" cy="56" r="20" fill="#fff"/><circle cx="48" cy="56" r="13" fill="#38bdf8"/>'
        '<circle cx="43" cy="51" r="4" fill="#fff"/><circle cx="70" cy="34" r="3" fill="#bfdbfe"/>'
        '<circle cx="29" cy="76" r="4" fill="#bfdbfe"/>'
    )


def paper():
    def roll(x, y):
        return (f'<rect x="{x}" y="{y + 7}" width="30" height="22" fill="#e2e8f0"/>'
                f'<ellipse cx="{x + 15}" cy="{y + 29}" rx="15" ry="7" fill="#e2e8f0"/>'
                f'<ellipse cx="{x + 15}" cy="{y + 7}" rx="15" ry="7" fill="#fff" stroke="#cbd5e1"/>'
                f'<ellipse cx="{x + 15}" cy="{y + 7}" rx="5" ry="2.5" fill="#a16207"/>')
    return roll(33, 14) + roll(17, 46) + roll(49, 46)


def pump(main, cap, motif):
    return (
        f'<path d="M30 12h22v6H42v6h-6v-6h-6Z" fill="{cap}"/><rect x="34" y="24" width="14" height="10" fill="{cap}"/>'
        f'<path d="M30 34h22c10 2 16 10 16 20v27a6 6 0 0 1-6 6H32a6 6 0 0 1-6-6V38a4 4 0 0 1 4-4Z" fill="{main}"/>'
        f'<ellipse cx="47" cy="61" rx="16" ry="17" fill="#fff"/>' + at(47, 61, motif)
    )


BLUE, GREEN, AMBER, ROSE, VIOLET, SLATE = '#e0f2fe', '#dcfce7', '#fef3c7', '#ffe4e6', '#ede9fe', '#e2e8f0'

IMAGES = {
    'p1': svg(BLUE, bottle('#7dd3fc', '#0284c7', '#fff', DROP)),
    'p2': svg(AMBER, carton('#f59e0b', '#d97706', APPLE)),
    'p3': svg(ROSE, bottle('#5b2c16', '#dc2626', '#dc2626', BUBBLES)),
    'p4': svg(GREEN, carton('#166534', '#14532d', LEAF)),
    'p5': svg(SLATE, pouch('#2563eb', '#1e40af', grains('#94a3b8'))),
    'p6': svg(AMBER, pouch('#92400e', '#78350f', grains('#b45309'))),
    'p7': svg(AMBER, pouch('#dc2626', '#991b1b', PASTA)),
    'p8': svg(BLUE, pouch('#0ea5e9', '#0369a1', CUBES)),
    'p9': svg(AMBER, pouch('#d6b98c', '#a16207', WHEAT)),
    'p10': svg(AMBER, bottle('#fbbf24', '#15803d', '#fef9c3', SUNFLOWER)),
    'p11': svg(BLUE, carton('#3b82f6', '#1d4ed8', MILK)),
    'p12': svg(GREEN, carton('#0e7490', '#155e75', GLASS)),
    'p13': svg(AMBER, cheese()),
    'p14': svg(GREEN, tub('#4ade80', '#15803d', COW)),
    'p15': svg(BLUE, butter()),
    'p16': svg(ROSE, chips()),
    'p17': svg(AMBER, cookies()),
    'p18': svg(VIOLET, chocolate()),
    'p19': svg(AMBER, almonds()),
    'p20': svg(SLATE, detergent()),
    'p21': svg(GREEN, bottle('#a3e635', '#65a30d', '#fff', LEAF)),
    'p22': svg(VIOLET, paper()),
    'p23': svg(ROSE, pump('#f472b6', '#be185d', DROP)),
}

OUT.mkdir(exist_ok=True)
for key, markup in IMAGES.items():
    (OUT / f'{key}.svg').write_text(markup, encoding='utf-8', newline='\n')
print(f'{len(IMAGES)} картинок в {OUT}')
