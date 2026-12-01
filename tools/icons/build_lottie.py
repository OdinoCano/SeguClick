#!/usr/bin/env python3
"""
Genera los iconos Lottie que faltaban con la misma estructura que los existentes:
lienzo 48x48, trazo fino, azul #536DFE + negro, animación corta en bucle.

Uso: python3 tools/icons/build_lottie.py
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "json")

BLUE = [0.325, 0.427, 0.996, 1]
BLACK = [0, 0, 0, 1]
WHITE = [1, 1, 1, 1]
FR = 60
OP = 60
W = H = 48
CENTER = 24


def k(value):
    return {"a": 0, "k": value}


def keyframes(frames):
    """Lottie necesita easing (i/o) en cada keyframe o no dibuja la capa."""
    items = []
    last = len(frames) - 1
    for index, (t, value) in enumerate(frames):
        item = {"t": t, "s": value}
        if index < last:
            item["e"] = frames[index + 1][1]
            item["i"] = {"x": [0.6], "y": [1]}
            item["o"] = {"x": [0.4], "y": [0]}
        items.append(item)
    return {"a": 1, "k": items}


def rc(w, h, x=0, y=0, r=0):
    return {"ty": "rc", "d": 1, "s": k([w, h]), "p": k([x, y]), "r": k(r)}


def el(w, h, x=0, y=0):
    return {"ty": "el", "d": 1, "s": k([w, h]), "p": k([x, y])}


def path(points, closed=False, tangents=None):
    """points: [(x, y), ...]; tangents: [(in_x, in_y, out_x, out_y), ...] o None."""
    verts = [[p[0], p[1]] for p in points]
    ins, outs = [], []
    for i in range(len(points)):
        if tangents:
            t = tangents[i]
            ins.append([t[0], t[1]])
            outs.append([t[2], t[3]])
        else:
            ins.append([0, 0])
            outs.append([0, 0])
    return {"ty": "sh", "ks": k({"i": ins, "o": outs, "v": verts, "c": closed})}


def stroke(width=1, color=BLUE):
    return {
        "ty": "st",
        "c": k(color),
        "o": k(100),
        "w": k(width),
        "lc": 2,
        "lj": 2,
        "ml": 4,
        "bm": 0,
        "d": [],
    }


def fill(color=BLUE):
    return {"ty": "fl", "c": k(color), "o": k(100), "r": 1, "bm": 0}


def tr(x=0, y=0, rotate=0, scale=(100, 100), anchor=(0, 0), opacity=100):
    return {
        "ty": "tr",
        "p": k([x, y]) if not isinstance(x, dict) else x,
        "a": k([anchor[0], anchor[1]]),
        "s": k([scale[0], scale[1]]) if not isinstance(scale, dict) else scale,
        "r": k(rotate) if not isinstance(rotate, dict) else rotate,
        "o": k(opacity),
        "sk": k(0),
        "sa": k(0),
    }


def layer(name, shapes, index=1, rotate=None, scale=None, position=None, anchor=(0, 0)):
    ks = {
        "o": k(100),
        "r": k(0) if rotate is None else rotate,
        "p": k([CENTER, CENTER, 0]) if position is None else position,
        "a": k([anchor[0], anchor[1], 0]),
        "s": k([100, 100, 100]) if scale is None else scale,
    }
    return {
        "ddd": 0,
        "ind": index,
        "ty": 4,
        "nm": name,
        "sr": 1,
        "ks": ks,
        "ao": 0,
        "shapes": shapes,
        "ip": 0,
        "op": OP,
        "st": 0,
        "bm": 0,
    }


def doc(name, layers):
    return {
        "v": "5.7.4",
        "fr": FR,
        "ip": 0,
        "op": OP,
        "w": W,
        "h": H,
        "nm": name,
        "ddd": 0,
        "assets": [],
        "layers": layers,
    }


def g(items, **kwargs):
    return {"ty": "gr", "it": items + [tr(**kwargs)]}


def build_card():
    groups = [
        g([rc(30, 20, r=4), stroke(1.3, BLACK)]),
        g([el(6.5, 6.5, -7.5, -2), rc(9, 4.5, -7.5, 4.5, r=2.2), stroke(1.2, BLUE)]),
        g([rc(8.5, 1.5, 6, -3, r=0.75), rc(8.5, 1.5, 6, 0.6, r=0.75), fill(BLUE)]),
    ]
    return doc(
        "Contact card",
        [layer("card", groups, scale=keyframes([(0, [100, 100, 100]), (30, [104, 104, 100]), (60, [100, 100, 100])]))],
    )


def build_scan():
    corners = [
        path([(-12.5, -7), (-12.5, -13), (-6.5, -13)]),
        path([(12.5, -7), (12.5, -13), (6.5, -13)]),
        path([(-12.5, 7), (-12.5, 13), (-6.5, 13)]),
        path([(12.5, 7), (12.5, 13), (6.5, 13)]),
    ]
    groups = [
        g(corners + [stroke(1.3, BLACK)]),
        g([rc(8.5, 8.5, r=1.6), stroke(1.2, BLUE)]),
        g([rc(1.4, 8.5), fill(BLACK)]),
    ]
    return doc(
        "Scan QR",
        [layer("scan", groups, scale=keyframes([(0, [100, 100, 100]), (30, [104, 104, 100]), (60, [100, 100, 100])]))],
    )


def build_files():
    folder = path(
        [(-15, 10), (-15, -7), (-4, -7), (-2, -9), (15, -9), (15, 10)],
        closed=True,
    )
    groups = [
        g([folder, stroke(1.3, BLACK)]),
        g([rc(9, 11, 5, 1, r=1.4), stroke(1.2, BLUE)]),
        g([rc(4.5, 1.3, 5, -1, r=0.65), rc(4.5, 1.3, 5, 2, r=0.65), fill(BLUE)]),
    ]
    return doc(
        "Case file",
        [layer("files", groups, position=keyframes([(0, [24, 24, 0]), (30, [24, 22.6, 0]), (60, [24, 24, 0])]))],
    )


def build_reminders():
    bell = path(
        [(-10.8, 9.45), (-8.8, 5.4), (-8.8, -4.05), (-4.05, -9.45), (4.05, -9.45), (8.8, -4.05), (8.8, 5.4), (10.8, 9.45)],
        closed=True,
    )
    groups = [
        g([bell, stroke(1.3, BLACK)]),
        g([el(5.4, 5.4, 0, 12.8), fill(BLUE)]),
    ]
    return doc(
        "Reminders",
        [
            layer(
                "bell",
                groups,
                anchor=(0, -9.45),
                position=k([CENTER, CENTER - 9.45, 0]),
                rotate=keyframes([(0, [0]), (12, [-12]), (28, [9]), (44, [-5]), (60, [0])]),
            )
        ],
    )


def build_about():
    groups = [
        g([el(29, 29), stroke(1.3, BLACK)]),
        g([rc(2, 8, 0, 3, r=1), stroke(1.3, BLUE)]),
        g([el(3.6, 3.6, 0, -5.5), fill(BLUE)]),
    ]
    return doc(
        "About",
        [layer("about", groups, scale=keyframes([(0, [100, 100, 100]), (25, [106, 106, 100]), (60, [100, 100, 100])]))],
    )


def main():
    icons = {
        "card": build_card(),
        "scan": build_scan(),
        "files": build_files(),
        "reminders": build_reminders(),
        "about": build_about(),
    }
    for name, data in icons.items():
        target = os.path.join(OUT, f"{name}.json")
        with open(target, "w", encoding="utf-8") as handle:
            json.dump(data, handle, ensure_ascii=False, separators=(",", ":"))
        print(f"{name}.json -> {os.path.getsize(target)} bytes")


if __name__ == "__main__":
    main()
