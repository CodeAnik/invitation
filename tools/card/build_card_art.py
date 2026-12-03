#!/usr/bin/env python3
"""
build_card_art.py — draws the artwork of the 3D gatefold invitation card.

    python tools/card/build_card_art.py

Writes SVG files to assets/card/. Everything is generated from geometry
(nothing traced or copied): an Islamic ogee-arch silhouette, a laser-cut
floral lattice, gold-foil lines, white vellum lace, dried-flower sprigs and a
champagne-gold wax seal.

  door-l.svg / door-r.svg          outer faces of the two doors (paper, cut-outs, thread)
  door-l-foil.svg / door-r-foil.svg gold foil of the doors (a separate layer, revealed by the intro)
  door-l-in.svg / door-r-in.svg    inner faces (frosted vellum, lace, dried flowers)
  panel.svg                        the inner invitation card (text is HTML, laid on top)
  seal.svg                         wax seal (the monogram is HTML)
  pattern.svg                      faint lattice tile for the page background
  sprig.svg                        a small dried-flower bundle for the scene

The card is 500 x 700 units (5:7). The CSS positions HTML on top of it in
percentages, so keep SEAL_Y and the content area in step with assets/css/card.css.
"""
import math
import os
import random

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, 'assets', 'card')

W, H = 500.0, 700.0
HW = W / 2
SHOULDER = 236.0
# Left half of the ogee arch, from the shoulder to the apex on the centre line.
ARCH = [((0, SHOULDER), (0, 156), (92, 112), (158, 88)),
        ((158, 88), (210, 69), (238, 46), (250, 12))]
CORNER = 7.0
SEAL_Y = 395.0  # centre of the seal, the medallion and the thread (56.43 % of the height)

# palette
IVORY = '#FFF9EF'
PAPER_HI = '#FFFCF5'
PAPER_LO = '#F1E6D2'
GOLD_INK = '#8A6A2F'


# ----------------------------------------------------------------------------- numbers & paths
def f(v):
    s = ('%.1f' % v)
    if s.endswith('.0'):
        s = s[:-2]
    return '0' if s in ('-0', '') else s


def fp(p):
    return f(p[0]) + ' ' + f(p[1])


def poly_d(pts, close=False):
    return 'M' + fp(pts[0]) + ''.join('L' + fp(p) for p in pts[1:]) + ('Z' if close else '')


def cubic(p0, p1, p2, p3, t):
    mt = 1 - t
    a, b, c, d = mt ** 3, 3 * mt * mt * t, 3 * mt * t * t, t ** 3
    return (a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
            a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1])


def mirror(p):
    return (W - p[0], p[1])


def arch_left_cmds():
    s = 'L0 ' + f(SHOULDER)
    for (_, p1, p2, p3) in ARCH:
        s += 'C' + fp(p1) + ' ' + fp(p2) + ' ' + fp(p3)
    return s


def arch_right_cmds():
    s = ''
    for (p0, p1, p2, p3) in reversed(ARCH):
        s += 'C' + fp(mirror(p2)) + ' ' + fp(mirror(p1)) + ' ' + fp(mirror(p0))
    return s


def card_d():
    return ('M%s %sQ0 %s 0 %s' % (f(CORNER), f(H), f(H), f(H - CORNER)) + arch_left_cmds() + arch_right_cmds() +
            'L%s %sQ%s %s %s %sZ' % (f(W), f(H - CORNER), f(W), f(H), f(W - CORNER), f(H)))


def door_l_d():
    return ('M%s %sQ0 %s 0 %s' % (f(CORNER), f(H), f(H), f(H - CORNER)) + arch_left_cmds() +
            'L%s %sZ' % (f(HW), f(H)))


def door_r_d():
    return ('M%s %s' % (f(HW), f(ARCH[-1][3][1])) + arch_right_cmds() +
            'L%s %sQ%s %s %s %sL%s %sZ' % (f(W), f(H - CORNER), f(W), f(H), f(W - CORNER), f(H), f(HW), f(H)))


# ----------------------------------------------------------------------------- outline geometry
def left_outline(n=220):
    """Dense polyline of the left half of the silhouette: bottom-left corner up to the apex."""
    pts = [(0.0, H)]
    steps = 60
    for i in range(1, steps + 1):
        pts.append((0.0, H - (H - SHOULDER) * i / steps))
    for seg in ARCH:
        for i in range(1, n + 1):
            pts.append(cubic(*seg, i / n))
    return pts


_OUTLINE = left_outline()


def offset_left(d, bottom=True):
    """The left half of the silhouette moved inwards by d: from the bottom edge (y = H - d)
    up the side and over the arch to the centre line. Returns a polyline."""
    P = _OUTLINE
    raw = []
    for i, p in enumerate(P):
        a = P[max(i - 1, 0)]
        b = P[min(i + 1, len(P) - 1)]
        tx, ty = b[0] - a[0], b[1] - a[1]
        L = math.hypot(tx, ty) or 1.0
        nx, ny = -ty / L, tx / L
        raw.append((p[0] + nx * d, p[1] + ny * d))
    out = [(d, H - d)] if bottom else []
    for q in raw:
        if q[1] >= H - d:
            continue
        out.append(q)
    # clip at the centre line
    res = []
    for i, q in enumerate(out):
        if q[0] >= HW:
            prev = res[-1]
            t = (HW - prev[0]) / (q[0] - prev[0])
            res.append((HW, prev[1] + (q[1] - prev[1]) * t))
            break
        res.append(q)
    return res


def ring_d(d):
    """Closed loop at inset d (both halves + bottom edge)."""
    left = offset_left(d)
    right = [mirror(p) for p in reversed(left)]
    return poly_d(left + right[1:], close=True)


def half_ring(d, side):
    """Left (or mirrored right) half of the loop at inset d, starting on the centre line at the
    bottom, so the two halves meet exactly on the seam."""
    left = [(HW, H - d)] + offset_left(d)
    if side == 'l':
        return poly_d(left)
    return poly_d([mirror(p) for p in left])


def field_polygon(d, bottom_y):
    left = [p for p in offset_left(d) if p[1] < bottom_y]
    left = [(d, bottom_y)] + left
    right = [mirror(p) for p in reversed(left)]
    return left + right


def point_in_poly(poly, x, y):
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi:
            inside = not inside
        j = i
    return inside


def dist_poly(poly, x, y):
    best = 1e9
    n = len(poly)
    for i in range(n):
        ax, ay = poly[i]
        bx, by = poly[(i + 1) % n]
        dx, dy = bx - ax, by - ay
        L2 = dx * dx + dy * dy or 1e-9
        t = max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / L2))
        px, py = ax + t * dx, ay + t * dy
        best = min(best, math.hypot(x - px, y - py))
    return best


def fits(poly, x, y, r):
    return point_in_poly(poly, x, y) and dist_poly(poly, x, y) >= r


def resample(pts, step):
    """Points every `step` units of arc length along a polyline, with unit tangents."""
    out = []
    acc = 0.0
    nxt = 0.0
    for i in range(1, len(pts)):
        a, b = pts[i - 1], pts[i]
        seg = math.hypot(b[0] - a[0], b[1] - a[1])
        if seg == 0:
            continue
        while nxt <= acc + seg:
            t = (nxt - acc) / seg
            out.append(((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t),
                        ((b[0] - a[0]) / seg, (b[1] - a[1]) / seg)))
            nxt += step
        acc += seg
    return out


# ----------------------------------------------------------------------------- motif shapes
def petal(cx, cy, ang, r0, r1, wd):
    """Almond-shaped petal from radius r0 to r1 in direction ang (degrees, 0 = up)."""
    a = math.radians(ang)
    ux, uy = math.sin(a), -math.cos(a)
    vx, vy = -uy, ux

    def P(t, s):
        return (cx + ux * t + vx * s, cy + uy * t + vy * s)

    L = r1 - r0
    A, B = P(r0, 0), P(r1, 0)
    return ('M' + fp(A) + 'C' + fp(P(r0 + L * .12, wd * 1.3)) + ' ' + fp(P(r0 + L * .78, wd * .95)) + ' ' + fp(B) +
            'C' + fp(P(r0 + L * .78, -wd * .95)) + ' ' + fp(P(r0 + L * .12, -wd * 1.3)) + ' ' + fp(A) + 'Z')


def rosette(cx, cy, r, n=8, rot=0.0, inner=0.32, width=0.27):
    return ''.join(petal(cx, cy, rot + k * 360.0 / n, r * inner, r, r * width) for k in range(n))


def astroid(cx, cy, r, k=0.16):
    """Four-pointed star with curved sides (the small flower between rosettes)."""
    pts = [(cx, cy - r), (cx + r, cy), (cx, cy + r), (cx - r, cy)]
    d = 'M' + fp(pts[0])
    for i in range(4):
        b = pts[(i + 1) % 4]
        d += 'Q' + fp((cx + (pts[i][0] + b[0] - 2 * cx) * k, cy + (pts[i][1] + b[1] - 2 * cy) * k)) + ' ' + fp(b)
    return d + 'Z'


def circle_d(cx, cy, r):
    return 'M%s %sa%s %s 0 1 0 %s 0a%s %s 0 1 0 %s 0Z' % (f(cx - r), f(cy), f(r), f(r), f(2 * r), f(r), f(r), f(-2 * r))


def star8(cx, cy, r):
    """Eight-pointed star outline (two overlapping squares, as one path)."""
    pts = []
    for k in range(16):
        rr = r if k % 2 == 0 else r * 0.7654  # inner vertices of the {8/2} star
        a = math.radians(k * 22.5)
        pts.append((cx + rr * math.sin(a), cy - rr * math.cos(a)))
    return poly_d(pts, close=True)


def arch_window(cx, yb, w, h):
    """Small pointed-arch window (bottom arcade)."""
    x0, x1 = cx - w / 2, cx + w / 2
    return ('M%s %sL%s %sC%s %s %s %s %s %sC%s %s %s %s %s %sL%s %sZ' % (
        f(x0), f(yb), f(x0), f(yb - h * .56),
        f(x0), f(yb - h * .82), f(cx - w * .12), f(yb - h * .9), f(cx), f(yb - h),
        f(cx + w * .12), f(yb - h * .9), f(x1), f(yb - h * .82), f(x1), f(yb - h * .56),
        f(x1), f(yb)))


# ----------------------------------------------------------------------------- shared defs
def foil_grad(id_, x1=0, y1=0, x2=W, y2=H):
    return ('<linearGradient id="%s" gradientUnits="userSpaceOnUse" x1="%s" y1="%s" x2="%s" y2="%s">'
            '<stop offset="0" stop-color="#F4E6BE"/><stop offset=".22" stop-color="#D6B36A"/>'
            '<stop offset=".4" stop-color="#B08944"/><stop offset=".55" stop-color="#EBD49A"/>'
            '<stop offset=".72" stop-color="#C9A257"/><stop offset=".86" stop-color="#9F7A36"/>'
            '<stop offset="1" stop-color="#E3C887"/></linearGradient>') % (id_, f(x1), f(y1), f(x2), f(y2))


GRAIN = ('<filter id="grain" x="0" y="0" width="100%" height="100%">'
         '<feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="7" result="n"/>'
         '<feColorMatrix in="n" values="0 0 0 0 .42  0 0 0 0 .33  0 0 0 0 .2  0 0 0 .075 0"/>'
         # keep the grain inside the paper's shape (the noise itself fills the whole box)
         '<feComposite in2="SourceGraphic" operator="in"/></filter>')


def svg(body, defs='', w=W, h=H, vb=None):
    vb = vb or '0 0 %s %s' % (f(w), f(h))
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="%s" width="%s" height="%s">'
            '<defs>%s</defs>%s</svg>\n') % (vb, f(w), f(h), defs, body)


# ----------------------------------------------------------------------------- the laser-cut pattern
MED_R = 112.0  # medallion keep-out radius
CROWN_Y = 238.0  # centre of the fan in the dome
CROWN_R = 106.0


def door_holes():
    """All cut-outs of the LEFT door (x <= HW). Returns (holes_d, gold_dots, vine_d, leaf_d)."""
    holes = []
    # medallion (centred on the seam; 16 outer petals so the seam falls between petals)
    cx, cy = HW, SEAL_Y
    for k in range(16):
        ang = 11.25 + k * 22.5
        if math.sin(math.radians(ang)) < 0:  # left half: angles 180..360
            holes.append(petal(cx, cy, ang, 58, 93, 9.6))
    for k in range(16):
        ang = k * 22.5 + 11.25
        if math.sin(math.radians(ang)) < -0.05:
            a = math.radians(ang)
            holes.append(circle_d(cx + 50 * math.sin(a), cy - 50 * math.cos(a), 2.6))
    for k in range(24):
        ang = 7.5 + k * 15
        if math.sin(math.radians(ang)) < -0.08:
            holes.append(petal(cx, cy, ang, 101, 109, 3.4))

    # crown: a fan of petals filling the dome, centred on the seam
    fx, fy = HW, CROWN_Y
    for k in range(5):
        ang = -(9 + k * 18)
        holes.append(petal(fx, fy, ang, 30, 84 - abs(ang + 45) * 0.22, 9.5))
        a = math.radians(ang)
        holes.append(circle_d(fx + 22 * math.sin(a), fy - 22 * math.cos(a), 2.4))
        b = math.radians(ang - 9)
        if k < 4:
            holes.append(petal(fx, fy, ang - 9, 66, 80, 3.2))
    for k in range(9):
        ang = -(5 + k * 10)
        holes.append(petal(fx, fy, ang, 95, 104, 3))

    def clear(x, y, r):
        if math.hypot(x - cx, y - cy) < MED_R + r:
            return False
        if y < fy + 14 and math.hypot(x - fx, y - fy) < CROWN_R + r:
            return False
        return True

    # floral lattice in the field: rosettes, four-point flowers between them and
    # small round cut-outs on the bands, like a pierced jali screen
    field = field_polygon(40, H - 116)
    s = 46.0
    gold = []
    for j in range(-9, 6):
        y = SEAL_Y + j * s
        for k in range(1, 7):
            x = HW - s / 2 - (k - 1) * s
            if x + 21 > HW - 5 or not clear(x, y, 21):
                continue
            if fits(field, x, y, 21):
                holes.append(rosette(x, y, 20, 8, 0, 0.3, 0.33))
                gold.append((x, y))
    for j in range(-10, 6):
        y = SEAL_Y + j * s + s / 2
        for k in range(1, 7):
            x = HW - k * s
            if not clear(x, y, 9):
                continue
            if fits(field, x, y, 10):
                holes.append(astroid(x, y, 9))
    for j in range(-10, 6):
        for k in range(0, 7):
            for (x, y) in ((HW - k * s - s, SEAL_Y + j * s), (HW - s / 2 - k * s, SEAL_Y + j * s + s / 2)):
                if x > HW - 8 or not clear(x, y, 4):
                    continue
                if fits(field, x, y, 5):
                    holes.append(circle_d(x, y, 2.9))

    # vine of leaves around the edge (a gold stem with leaf-shaped cut-outs)
    path = [p for p in offset_left(23) if p[1] < H - 70]
    stem = []
    leaves = []
    samples = resample(path, 4.0)
    for i, (p, t) in enumerate(samples):
        nx, ny = -t[1], t[0]
        wave = 2.4 * math.sin(i * 4.0 / 19.0 * math.pi)
        stem.append((p[0] + nx * wave, p[1] + ny * wave))
    for i, (p, t) in enumerate(resample(path, 19.0)):
        if i == 0:
            continue
        side = 1 if i % 2 else -1
        nx, ny = -t[1] * side, t[0] * side
        base = (p[0] + nx * 2.0, p[1] + ny * 2.0)
        ang = math.degrees(math.atan2(t[0], -t[1]))  # tangent as 'up' angle
        leaf_ang = ang + side * 55
        if base[0] < HW - 10:
            leaves.append(petal(base[0], base[1], leaf_ang, 0.8, 10.5, 3.3))

    # bottom arcade
    yb = H - 46
    xs = [HW - 22 - k * 30 for k in range(8)]
    for x in xs:
        if x - 11 > 40:
            holes.append(arch_window(x, yb, 19, 38))
    return ''.join(holes), gold, poly_d(stem), ''.join(leaves)


HOLES_D, GOLD_DOTS, VINE_D, LEAVES_D = door_holes()


def door_vb(side):
    return '0 0 %s %s' % (f(HW), f(H)) if side == 'l' else '%s 0 %s %s' % (f(HW), f(HW), f(H))


def mirror_g(inner):
    return '<g transform="translate(%s 0) scale(-1 1)">%s</g>' % (f(W), inner)


def door_face(side):
    """Outer face of a door: champagne liner showing through laser-cut ivory paper."""
    sil = door_l_d() if side == 'l' else door_r_d()
    holes_use = '<path d="%s"/>' % HOLES_D + '<path d="%s"/>' % LEAVES_D
    if side == 'r':
        holes_use = mirror_g(holes_use)
    defs = (
        '<radialGradient id="liner" gradientUnits="userSpaceOnUse" cx="%s" cy="%s" r="420">'
        '<stop offset="0" stop-color="#F8EBC6"/><stop offset=".45" stop-color="#E3C88C"/>'
        '<stop offset="1" stop-color="#BE9A57"/></radialGradient>' % (f(HW), f(SEAL_Y - 40)) +
        '<linearGradient id="paper" x1="0" y1="0" x2="1" y2="1">'
        '<stop offset="0" stop-color="%s"/><stop offset=".55" stop-color="#FBF4E6"/><stop offset="1" stop-color="%s"/>'
        '</linearGradient>' % (PAPER_HI, PAPER_LO) +
        '<mask id="cut" maskUnits="userSpaceOnUse" x="0" y="0" width="%s" height="%s">'
        '<path d="%s" fill="#fff"/><g fill="#000">%s</g></mask>' % (f(W), f(H), sil, holes_use) +
        '<filter id="drop" x="-5%" y="-5%" width="110%" height="110%">'
        '<feOffset dx="1.6" dy="2.2"/><feGaussianBlur stdDeviation="1.6"/></filter>' + GRAIN
    )
    body = (
        '<path d="%s" fill="url(#liner)"/>' % sil +
        '<g filter="url(#drop)" opacity=".42"><path d="%s" fill="#4A3612" mask="url(#cut)"/></g>' % sil +
        '<path d="%s" fill="url(#paper)" mask="url(#cut)"/>' % sil +
        '<path d="%s" fill="#000" filter="url(#grain)" mask="url(#cut)"/>' % sil +
        # light from the top left, soft fall-off towards the hinge
        ('<path d="%s" fill="url(#sh)" mask="url(#cut)"/>' % sil) +
        thread(side)
    )
    defs += ('<linearGradient id="sh" x1="%s" y1="0" x2="%s" y2="0">'
             '<stop offset="0" stop-color="#6B5124" stop-opacity="%s"/>'
             '<stop offset=".35" stop-color="#6B5124" stop-opacity="0"/>'
             '<stop offset="1" stop-color="#fff" stop-opacity=".1"/></linearGradient>') % (
        ('0', '1', '.07') if side == 'l' else ('1', '0', '.07'))
    return svg(body, defs, w=HW, vb=door_vb(side))


def thread(side):
    """A fine twisted cord across the doors at seal height (under the seal)."""
    y = SEAL_Y
    x0, x1 = (0, HW) if side == 'l' else (HW, W)
    return ('<g fill="none" stroke-linecap="round">'
            '<path d="M%s %sL%s %s" stroke="#2E2310" stroke-opacity=".22" stroke-width="3.2" transform="translate(.8 2)"/>'
            '<path d="M%s %sL%s %s" stroke="#CDB98F" stroke-width="2.3"/>'
            '<path d="M%s %sL%s %s" stroke="#8E7647" stroke-width="2.3" stroke-dasharray="1.2 2.1" stroke-opacity=".75"/>'
            '<path d="M%s %sL%s %s" stroke="#F4EAD2" stroke-width=".55" stroke-opacity=".9" transform="translate(0 -.6)"/>'
            '</g>') % ((f(x0), f(y), f(x1), f(y)) * 4)


def door_foil(side):
    """Gold-foil layer of a door (transparent elsewhere)."""
    cx, cy = HW, SEAL_Y
    g = []
    # border: two lines, meeting their twins on the seam
    g.append('<path d="%s" stroke-width="1.5"/>' % half_ring(8, 'l'))
    g.append('<path d="%s" stroke-width=".7"/>' % half_ring(12.5, 'l'))
    g.append('<path d="%s" stroke-width="1"/>' % half_ring(33, 'l'))
    # vine stem
    g.append('<path d="%s" stroke-width=".8"/>' % VINE_D)
    # medallion rings (left halves)
    for r, sw in ((96, 1.3), (99.5, .6), (116, 1.1), (52.5, .7), (44, 1.2)):
        g.append('<path d="M%s %sA%s %s 0 0 1 %s %s" stroke-width="%s"/>' % (
            f(cx), f(cy + r), f(r), f(r), f(cx), f(cy - r), sw))
    # crown arcs (left quarter of each circle)
    for r, sw in ((88, .9), (110, 1.2), (113.5, .55)):
        g.append('<path d="M%s %sA%s %s 0 0 1 %s %s" stroke-width="%s"/>' % (
            f(HW - r), f(CROWN_Y), f(r), f(r), f(HW), f(CROWN_Y - r), sw))
    g.append('<path d="M%s %sH%s" stroke-width=".8"/>' % (f(HW - 113.5), f(CROWN_Y), f(HW)))
    # arcade base lines
    g.append('<path d="M%s %sH%s M%s %sH%s" stroke-width=".9"/>' % (
        f(40), f(H - 42), f(HW), f(40), f(H - 92), f(HW)))
    # gilded seam edge
    g.append('<path d="M%s %sV%s" stroke-width="1.6"/>' % (f(HW - .8), f(ARCH[-1][3][1] + 6), f(H - 1)))
    strokes = '<g fill="none" stroke="url(#foil)" stroke-linecap="round" stroke-linejoin="round">%s</g>' % ''.join(g)
    dots = ''.join(circle_d(x, y, 2.1) for (x, y) in GOLD_DOTS)
    dots += ''.join(circle_d(x, H - 92, 1.6) for x in [HW - 7 - k * 30 for k in range(7)])
    fills = '<path d="%s" fill="url(#foil)"/>' % dots
    # small star at the apex
    fills += '<path d="%s" fill="url(#foil)"/>' % star8(HW, 70, 9)
    body = strokes + fills
    clip = '<clipPath id="half"><path d="%s"/></clipPath>' % door_l_d()
    body = '<g clip-path="url(#half)">%s</g>' % body
    if side == 'r':
        body = mirror_g(body)
    return svg(body, foil_grad('foil') + clip, w=HW, vb=door_vb(side))


# ----------------------------------------------------------------------------- dried flowers
def sprig_bundle(seed=3, scale=1.0, tie=True):
    """A small bundle of dried flowers tied with thread. Drawn upright with the tie at (0,0)."""
    rnd = random.Random(seed)
    parts = []
    stems = []
    heads = []

    def stem_path(ang, length, bend):
        a = math.radians(ang)
        ux, uy = math.sin(a), -math.cos(a)
        vx, vy = -uy, ux
        p0 = (0 + ux * -18, 0 + uy * -18)  # stems continue below the tie
        p3 = (ux * length, uy * length)
        p1 = (ux * length * .35 + vx * bend * .5, uy * length * .35 + vy * bend * .5)
        p2 = (ux * length * .7 + vx * bend, uy * length * .7 + vy * bend)
        return (p0, p1, p2, p3)

    def along(seg, t):
        return cubic(*seg, t)

    # gypsophila (baby's breath)
    for ang, length, bend in ((-14, 112, -10), (8, 124, 8), (-30, 92, -14), (2, 100, 4), (-6, 138, -3)):
        seg = stem_path(ang, length, bend)
        stems.append(seg)
        for t in (0.45, 0.62, 0.78, 0.9, 1.0):
            bx, by = along(seg, t)
            side = rnd.choice((-1, 1))
            br = (bx + side * rnd.uniform(6, 14), by - rnd.uniform(6, 14))
            parts.append('<path d="M%s %sQ%s %s %s %s" stroke="#B5A27A" stroke-width=".7" fill="none"/>' % (
                f(bx), f(by), f((bx + br[0]) / 2), f(by - 4), f(br[0]), f(br[1])))
            for _ in range(rnd.randint(3, 5)):
                hx, hy = br[0] + rnd.uniform(-5, 5), br[1] + rnd.uniform(-5, 4)
                r = rnd.uniform(1.6, 2.5)
                heads.append('<circle cx="%s" cy="%s" r="%s" fill="#FFFCF5" stroke="#C9B48C" stroke-width=".6"/>' % (
                    f(hx), f(hy), f(r)))
    # bunny-tail grass
    for ang, length, bend in ((20, 106, 12), (-4, 132, -6)):
        seg = stem_path(ang, length, bend)
        stems.append(seg)
        hx, hy = along(seg, 1.0)
        a = ang + bend * .25
        heads.append('<ellipse cx="0" cy="0" rx="5.6" ry="12.5" fill="url(#bunny)" transform="translate(%s %s) rotate(%s)"/>' % (
            f(hx), f(hy - 8), f(a)))
        heads.append('<g stroke="#FFFDF6" stroke-width=".5" stroke-linecap="round" opacity=".9" transform="translate(%s %s) rotate(%s)">'
                     '<path d="M-5 -6l-2.5 -2M5 -4l2.6 -1.6M-5 3l-2.6 .6M5 5l2.4 1M0 -12l0 -3"/></g>' % (f(hx), f(hy - 8), f(a)))
    # dried fern / leaf spray
    for ang, length, bend in ((32, 86, 16), (-40, 74, -12)):
        seg = stem_path(ang, length, bend)
        stems.append(seg)
        for i in range(1, 9):
            t = 0.3 + i * 0.085
            if t > 1:
                break
            x, y = along(seg, t)
            x2, y2 = along(seg, min(1, t + 0.02))
            base = math.degrees(math.atan2(x2 - x, -(y2 - y)))
            for side in (-1, 1):
                parts.append('<path d="%s" fill="#CFC096" opacity=".92"/>' % petal(x, y, base + side * 52, 0.5, 11 - i * 0.6, 2.6))
    # wheat
    seg = stem_path(-22, 118, -4)
    stems.append(seg)
    for i in range(7):
        t = 0.74 + i * 0.04
        x, y = along(seg, t)
        for side in (-1, 1):
            parts.append('<ellipse cx="0" cy="0" rx="2.2" ry="4.6" fill="#DCC394" stroke="#B89B62" stroke-width=".4" '
                         'transform="translate(%s %s) rotate(%s)"/>' % (f(x + side * 2.4), f(y), f(-22 + side * 28)))

    stem_svg = ''.join('<path d="M%s C%s %s %s" stroke="#A8936A" stroke-width="1.1" fill="none"/>' % (
        fp(s[0]), fp(s[1]), fp(s[2]), fp(s[3])) for s in stems)
    tie_svg = ''
    if tie:
        tie_svg = ('<g fill="none" stroke-linecap="round">'
                   '<path d="M-9 -2c6 -3 12 -3 18 0M-9 2c6 -3 12 -3 18 0" stroke="#C4AE80" stroke-width="2"/>'
                   '<path d="M0 0c-10 -12 -26 -10 -22 -1 3 6 14 3 22 1zM0 0c10 -12 26 -10 22 -1 -3 6 -14 3 -22 1z" stroke="#C9B48A" stroke-width="1.5"/>'
                   '<path d="M0 0c-6 10 -14 20 -22 26M0 0c4 12 6 22 14 30" stroke="#C9B48A" stroke-width="1.4"/>'
                   '<circle r="2.6" fill="#C9B48A"/></g>')
    defs_needed = ('<radialGradient id="bunny" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#FFFDF6"/>'
                   '<stop offset=".6" stop-color="#EFE3C8"/><stop offset="1" stop-color="#D3BE92"/></radialGradient>')
    g = '<g transform="scale(%s)">%s%s%s%s</g>' % (f(scale) if scale != 1 else '1', stem_svg, ''.join(parts), ''.join(heads), tie_svg)
    return g, defs_needed


# ----------------------------------------------------------------------------- inner faces (vellum)
def door_inside(side):
    """Inner face of a door as seen when it is open. Its own x axis runs from the outer
    (far) edge to the hinge, so the arch apex sits at x = 0 for the left door."""
    sil_l = door_l_d()
    # mirror the left door so the apex is at the left (x = 0..250 after translate)
    flip = 'translate(%s 0) scale(-1 1)' % f(HW) if side == 'l' else 'translate(0 0)'
    lace = []
    path = [(HW, H - 12)] + offset_left(12)
    for (p, t) in resample(path, 13.0):
        nx, ny = t[1], -t[0]  # outward
        lace.append('M%s %sa5.2 5.2 0 0 1 %s %s' % (f(p[0] - t[0] * 6.5), f(p[1] - t[1] * 6.5), f(t[0] * 13), f(t[1] * 13)))
    lace_d = ''.join(lace)
    dots = ''.join(circle_d(p[0], p[1], 1.1) for (p, t) in resample([(HW, H - 20)] + offset_left(20), 13.0))
    body = (
        '<g transform="%s">' % flip +
        '<path d="%s" fill="url(#vel)"/>' % sil_l +
        '<path d="%s" fill="#000" filter="url(#grain)"/>' % sil_l +
        '<g clip-path="url(#c)"><path d="%s" fill="#FFFCF4" opacity=".75"/></g>' % (HOLES_D + LEAVES_D) +
        '<path d="%s" fill="none" stroke="#FFFFFF" stroke-width="1.1" opacity=".95"/>' % lace_d +
        '<path d="%s" fill="#FFFFFF" opacity=".9"/>' % dots +
        '<path d="%s" fill="none" stroke="url(#foil)" stroke-width="1.1"/>' % half_ring(5, 'l') +
        '<path d="M%s %sV%s" stroke="url(#foil)" stroke-width="1.4"/>' % (f(HW - .7), f(ARCH[-1][3][1] + 6), f(H - 1)) +
        '</g>'
    )
    bundle, bdefs = sprig_bundle(seed=5 if side == 'l' else 11, scale=0.95)
    if side == 'l':
        body += '<g transform="translate(118 520) rotate(-12)">%s</g>' % bundle
    else:
        # a lace rosette printed on the vellum, and a smaller sprig
        ros = ''.join(petal(125, 330, k * 22.5, 18, 54, 8) for k in range(16))
        ros2 = ''.join(petal(125, 330, k * 45 + 22.5, 6, 18, 4.4) for k in range(8))
        body += '<g fill="none" stroke="#FFFFFF" stroke-width="1.1" opacity=".95"><path d="%s"/><path d="%s"/>' % (ros, ros2)
        body += '<circle cx="125" cy="330" r="60" stroke-dasharray="1 4"/></g>'
        small, _ = sprig_bundle(seed=21, scale=0.7)
        body += '<g transform="translate(140 560) rotate(14)">%s</g>' % small
    defs = (
        '<linearGradient id="vel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F7F1E6"/>'
        '<stop offset="1" stop-color="#EDE3D1"/></linearGradient>' + foil_grad('foil') + GRAIN + bdefs +
        '<clipPath id="c"><path d="%s"/></clipPath>' % sil_l
    )
    return svg(body, defs, w=HW, h=H)


# ----------------------------------------------------------------------------- the inner card
def panel():
    sil = card_d()
    lace = []
    path = [(HW, H - 14)] + offset_left(14)
    for (p, t) in resample(path, 12.0):
        lace.append('M%s %sa5 5 0 0 1 %s %s' % (f(p[0] - t[0] * 6), f(p[1] - t[1] * 6), f(t[0] * 12), f(t[1] * 12)))
    lace_l = ''.join(lace)
    dots_l = ''.join(circle_d(p[0], p[1], 1.05) for (p, t) in resample([(HW, H - 21)] + offset_left(21), 12.0))
    lace_svg = ('<g fill="none" stroke="#FFFFFF" stroke-width="1.15"><path d="%s"/>%s</g>'
                '<g fill="#FFFFFF"><path d="%s"/>%s</g>') % (lace_l, mirror_g('<path d="%s"/>' % lace_l), dots_l,
                                                             mirror_g('<path d="%s"/>' % dots_l))
    frame = ('<g fill="none" stroke="url(#foil)" stroke-linejoin="round">'
             '<path d="%s" stroke-width="1.5"/><path d="%s" stroke-width=".7"/></g>') % (ring_d(28), ring_d(33))
    # corner fleurons + apex star + bottom fleuron
    orn = []
    for (x, y, rot) in ((52, H - 52, 225), (W - 52, H - 52, 135)):
        orn.append(''.join(petal(x, y, rot + a, 2, 15, 4) for a in (-40, 0, 40)))
        orn.append(circle_d(x, y, 2.2))
    orn.append(star8(HW, 58, 8.5))
    orn.append(''.join(petal(HW, H - 33, a, 3, 12, 3.4) for a in (-70, 0, 70)))
    ornaments = '<path d="%s" fill="url(#foil)"/>' % ''.join(orn)
    # faint geometric watermark behind the names
    mark = ''.join(petal(HW, SEAL_Y - 30, k * 22.5, 46, 150, 20) for k in range(16))
    watermark = '<path d="%s" fill="none" stroke="#C9A257" stroke-width="1" opacity=".09"/>' % mark
    watermark += '<path d="%s" fill="none" stroke="#C9A257" stroke-width="1" opacity=".08"/>' % star8(HW, SEAL_Y - 30, 40)
    # dried flowers tucked into the bottom corners
    b1, bdefs = sprig_bundle(seed=8, scale=.62)
    b2, _ = sprig_bundle(seed=14, scale=.62)
    sprigs = ('<g transform="translate(34 %s) rotate(38)">%s</g>' % (f(H - 20), b1) +
              '<g transform="translate(%s %s) rotate(-38) scale(-1 1)">%s</g>' % (f(W - 34), f(H - 20), b2))
    body = (
        '<path d="%s" fill="url(#iv)"/>' % sil +
        '<path d="%s" fill="#000" filter="url(#grain)" opacity=".8"/>' % sil +
        watermark + lace_svg + frame + ornaments +
        '<g clip-path="url(#card)">%s</g>' % sprigs +
        '<path d="%s" fill="none" stroke="#FFFFFF" stroke-opacity=".7" stroke-width="1.2"/>' % ring_d(1.4)
    )
    defs = (
        '<radialGradient id="iv" gradientUnits="userSpaceOnUse" cx="%s" cy="%s" r="470">'
        '<stop offset="0" stop-color="#FFFDF8"/><stop offset=".55" stop-color="%s"/><stop offset="1" stop-color="%s"/>'
        '</radialGradient>' % (f(HW), f(SEAL_Y - 90), IVORY, '#F0E5D0') +
        foil_grad('foil') + GRAIN + bdefs + '<clipPath id="card"><path d="%s"/></clipPath>' % sil
    )
    return svg(body, defs)


# ----------------------------------------------------------------------------- wax seal
SEAL_PATH = None


def seal():
    rnd = random.Random(42)
    pts = []
    n = 72
    for i in range(n):
        a = i / n * 2 * math.pi
        r = 88 + 4.5 * math.sin(a * 5 + 1.3) + 3.2 * math.sin(a * 11 + .4) + rnd.uniform(-1.6, 1.6)
        pts.append((r * math.sin(a), -r * math.cos(a)))
    # smooth closed curve through the points (Catmull-Rom → Bézier)
    d = 'M' + fp(pts[0])
    for i in range(n):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += 'C' + fp(c1) + ' ' + fp(c2) + ' ' + fp(p2)
    d += 'Z'
    ring = ''.join(petal(0, 0, k * 15, 62, 72, 3.2) for k in range(24))
    body = (
        '<path d="%s" fill="#3B2A0E" opacity=".35" transform="translate(2.5 5)" filter="url(#sb)"/>' % d +
        '<path d="%s" fill="url(#wax)"/>' % d +
        '<path d="%s" fill="none" stroke="#FFF4D6" stroke-opacity=".55" stroke-width="2" transform="translate(-1 -1.5) scale(.985)"/>' % d +
        '<circle r="70" fill="url(#well)"/>' +
        '<circle r="74" fill="none" stroke="#8A6A2F" stroke-opacity=".55" stroke-width="2.2"/>' +
        '<circle r="74" fill="none" stroke="#FFF2CF" stroke-opacity=".6" stroke-width="1" transform="translate(-.8 -1.2)"/>' +
        '<path d="%s" fill="#FFF0C8" opacity=".35" transform="translate(-.6 -.9)"/>' % ring +
        '<path d="%s" fill="#8A6A2F" opacity=".35"/>' % ring +
        '<circle r="58" fill="none" stroke="#8A6A2F" stroke-opacity=".45" stroke-width="1.2"/>'
    )
    defs = (
        '<radialGradient id="wax" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="#FBF0D2"/>'
        '<stop offset=".35" stop-color="#E6CC92"/><stop offset=".72" stop-color="#C8A35C"/>'
        '<stop offset="1" stop-color="#94712F"/></radialGradient>'
        '<radialGradient id="well" cx=".55" cy=".6" r=".7"><stop offset="0" stop-color="#E9D29C"/>'
        '<stop offset=".75" stop-color="#D4B472"/><stop offset="1" stop-color="#B38D47"/></radialGradient>'
        '<filter id="sb" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>'
    )
    return svg(body, defs, w=200, h=200, vb='-100 -100 200 200')


# ----------------------------------------------------------------------------- page background tile + scene sprig
def pattern():
    s = 120
    c = s / 2
    d = star8(c, c, 30) + star8(0, 0, 30) + star8(s, 0, 30) + star8(0, s, 30) + star8(s, s, 30)
    d += ''.join(petal(c, c, k * 45, 10, 22, 4) for k in range(8))
    d += astroid(c, 0, 9) + astroid(0, c, 9) + astroid(s, c, 9) + astroid(c, s, 9)
    body = '<path d="%s" fill="none" stroke="#D6B36A" stroke-width="1"/>' % d
    return svg(body, '', w=s, h=s)


def scene_sprig():
    b, bdefs = sprig_bundle(seed=31, scale=1.0)
    body = '<g transform="translate(120 210) rotate(-16)">%s</g>' % b
    return svg(body, bdefs, w=240, h=260)


# ----------------------------------------------------------------------------- write
def write(name, text):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name)
    with open(path, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(text)
    print('  %-18s %6.1f KB' % (name, len(text.encode('utf-8')) / 1024))


if __name__ == '__main__':
    print('Writing assets/card/')
    write('door-l.svg', door_face('l'))
    write('door-r.svg', door_face('r'))
    write('door-l-foil.svg', door_foil('l'))
    write('door-r-foil.svg', door_foil('r'))
    write('door-l-in.svg', door_inside('l'))
    write('door-r-in.svg', door_inside('r'))
    write('panel.svg', panel())
    write('seal.svg', seal())
    write('pattern.svg', pattern())
    write('sprig.svg', scene_sprig())
