# The buildings an Ipoh local knows at once, modelled from their footprints and written descriptions.
#   node tests/lock.mjs "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --python tools/blender/marks.py -- [names|all] [--fast] [--view DIR]
#   then: node tools/compress.mjs public/assets/marks
# Writes public/assets/marks/<name>.glb (near), <name>_lo.glb (far) and src/marks.json (places and colliders).
import sys, os, json, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'))
CITY = json.load(open(os.path.join(ROOT, 'public/assets/city/ipoh.json'), encoding='utf8'))
CREAM, STONEC, DARK, GREEN, PALE = (.80, .745, .63), (.42, .39, .35), (.10, .07, .045), (.045, .12, .085), (.84, .83, .79)
rnd = np.random.RandomState(7)


def B(i): return CITY['buildings'][i]['p']


def local(pts, o, yaw):
    # map footprint -> local corners, turned so the outside is where `sweep` wants it
    c, n = cos(yaw), sin(yaw)
    q = [((x - o[0]) * c - (z - o[1]) * n, (x - o[0]) * n + (z - o[1]) * c) for x, z in pts][::-1]
    return q


def floor(m, x0, x1, z0, z1, y=.03, tint=(.40, .36, .30), h=.4):
    with m.use(STONE, tint): m.box(x0, x1, y - h, y, z0, z1, bev=.02, skip='b')


def lantern(m, x, y, z, s=1.0):
    if not m.hi: return
    with m.use(METAL, (.03, .03, .03)): m.lathe([(.015, .9 * s), (.02, .3 * s), (.16 * s, .24 * s), (.17 * s, .2 * s)], x, z, y, 6)
    with m.use(LAMP, (1, .8, .5)): m.lathe([(0, -.12 * s), (.11 * s, -.05 * s), (.13 * s, .1 * s), (.12 * s, .22 * s)], x, z, y, 8)


def post(m, x, z, y=0, h=3.6):
    # cast-iron lamp with a globe
    if not m.hi: return m.box(x - .06, x + .06, y, y + h, z - .06, z + .06, skip='bt')
    with m.use(METAL, (.025, .035, .03)):
        m.lathe([(.22, 0), (.22, .12), (.13, .3), (.16, .42), (.07, .6), (.055, h - .3), (.12, h - .2), (.05, h - .1)], x, z, y, 8)
    with m.use(LAMP, (1, .82, .55)): m.lathe([(.05, h - .12), (.19, h), (.2, h + .14), (.1, h + .3), (0, h + .33)], x, z, y, 10)


def loggia(m, x0, x1, z, y0, y1, bays, w, spring, kind='arch', depth=4.2, thick=.55, back=True, inner='louvre', rustic=False, glow=.55, archi=.22, sill=None, timber=DARK, split=1, ceil=True, cols=False):
    """An open arcade: arches in front, a lit gallery, doors behind. split: how many small arches share one bay."""
    b = (x1 - x0) / bays
    ops = []
    for i in range(bays):
        for k in range(split): ops.append((x0 + (i + (k + .5) / split) * b, w, y0 if sill is None else sill, spring, kind))
    with m.use(RUSTIC if rustic else None): m.wall(x0, x1, y0, y1, z, ops, thick, back=back and m.hi)
    for o in ops: m.archi(o[0], o[1], o[2], o[3], kind, z, archi, key=split == 1)
    if cols:
        for i in range(bays):
            for k in range(1, split): m.column(x0 + (i + k / split) * b, z - thick / 2, y0 + .95, spring - y0 - .95, .15, 'thin', 10)
    with m.use(glow=glow):
        wz = z - depth
        with m.use(tint=tuple(v * .93 for v in m.tint)): m.quad((x0, y0, wz), (x1, y0, wz), (x1, y1, wz), (x0, y1, wz), (0, 0, 1))
        if ceil: m.quad((x0, y1 - .02, z - thick), (x1, y1 - .02, z - thick), (x1, y1 - .02, wz), (x0, y1 - .02, wz), (0, -1, 0))
        for i in range(bays):
            c = x0 + (i + .5) * b
            if inner == 'louvre' or (inner == 'mix' and i % 2): m.window(c, .85, y0 + .02, y0 + 2.5, 'arch', wz + .03, timber, True)
            elif inner: m.window(c, .95, y0 + .02 if inner == 'shop' else y0 + .9, y0 + 2.4, 'arch', wz + .03, rnd=rnd.rand())
            m.archi(c, .9, y0, y0 + 2.45, 'arch', wz, .16, .06, key=False, impost=False)
            if ceil and i < bays - 1:
                m.box(x0 + (i + 1) * b - .16, x0 + (i + 1) * b + .16, y1 - .35, y1 - .02, wz, z - thick, skip='tkf')
    for i in range(bays):
        if i % 2 == 0: lantern(m, x0 + (i + .5) * b, y1 - .95, z - depth * .5)


# ---------------------------------------------------------------- the railway station
def station(m):
    W, U, C = 5.3, 10.6, 12.0       # upper floor, top of the wall, top of the cornice
    m.tint = (.82, .80, .745)
    floor(m, -48, 48, -4.4, 1.1); floor(m, -6.6, 6.6, 1.1, 8.0); floor(m, -60, 60, -21, -4.4)
    X = [(5.9, 31.2, 5), (41.2, 47.4, 1)]
    for sg in (-1, 1):
        for a, b, n in X:
            x0, x1 = (a, b) if sg > 0 else (-b, -a)
            loggia(m, x0, x1, 0, .03, W - .35, n, 1.72, 2.55, 'arch', rustic=True, inner='mix')
            k = (x1 - x0) / n
            for i in range(n + 1):
                x = x0 + i * k
                m.box(x - .42, x + .42, .03, W - .35, 0, .22, bev=.04, skip='kb'); m.box(x - .5, x + .5, .03, .75, 0, .32, bev=.04, skip='kb')
                m.solid(x - .5, x + .5, 0, 5, -.55, .3)
            m.band([(x0, 0), (x1, 0)], W - .45, .5, .34)
            with m.at(0, W, 0):
                loggia(m, x0, x1, 0, 0, U - W, n, .92, 2.95, 'arch', split=2, cols=True, glow=.7, archi=.16, sill=.0)
                for i in range(n):
                    m.balustrade(x0 + i * k + .3, x0 + (i + 1) * k - .3, 0, -.27, .95, posts=False)
                for i in range(n + 1):
                    x = x0 + i * k
                    m.column(x, .24, 0, U - W, .24, 'ionic', 12)
            m.cornice([(x0, .1), (x1, .1)], U, C - U, .75)
            m.box(x0, x1, C - .1, C + .1, -.6, .3, skip='b')
            m.balus([(x0, 0), (x1, 0)], C + .1, .95, bay=k)
            for i in range(n + 1): m.urn(x0 + i * k, 0, C + 1.15, 1.0)
    # pavilions that step forward, each with a broken pediment, corner kiosks and a small dome
    for sg in (-1, 1):
        with m.at(sg * 36.2, 0, 5.2):
            H = 5.0
            floor(m, -H, H, -9.4, .7)
            for yaw, ox, oz, L in ((0, 0, 0, H), (pi / 2, H, -2.6, 2.6), (-pi / 2, -H, -2.6, 2.6)):
                with m.at(ox, 0, oz, yaw):
                    big = yaw == 0
                    with m.use(RUSTIC): m.wall(-L, L, .03, W - .35, 0, [(0, 1.95 if big else 1.3, .03, 2.7 if big else 3.0, 'arch')], .7, back=m.hi)
                    m.archi(0, 1.95 if big else 1.3, .03, 2.7 if big else 3.0, 'arch', 0, .3, .12)
                    if big: ops = [(0, 1.45, W + .9, W + 3.0, 'arch'), (-3.5, .55, W + .9, W + 3.0, 'arch'), (3.5, .55, W + .9, W + 3.0, 'arch')]
                    else: ops = [(0, .8, W + .9, W + 3.0, 'arch')]
                    m.wall(-L, L, W, U, 0, ops, .35)
                    for o in ops:
                        m.archi(o[0], o[1], o[2], o[3], 'arch', 0, .2, .1)
                        m.window(o[0], o[1], o[2], o[3], 'arch', -.3, rnd=rnd.rand(), glow=.9)
                    if big:
                        m.balustrade(-1.7, 1.7, W + .05, .55, .9); m.box(-1.95, 1.95, W - .15, W + .05, 0, .85, bev=.03)
                        for x in (-2.35, 2.35, -4.55, 4.55):
                            m.column(x, .3, W + .05, U - W - .05, .33, 'ionic', 14)
                            m.box(x - .5, x + .5, .03, W - .35, 0, .5, bev=.05, skip='kb')
                        for x in (-3.4, 3.4): m.box(x - .8, x + .8, W + 4.0, W + 4.6, 0, .1, bev=.03, skip='k')
            pth = [(-H, -5.2), (-H, 0), (H, 0), (H, -5.2)]
            m.band(pth, W - .45, .5, .5); m.cornice(pth, U, C - U, .85)
            m.box(-H - .1, H + .1, C - .1, C + .15, -9.4, .1, skip='b')
            # sides where it cuts through the gallery
            for sx in (-1, 1): m.quad((sx * H, W, -5.2), (sx * H, W, -9.4), (sx * H, U, -9.4), (sx * H, U, -5.2), (sx, 0, 0))
            m.wall(-H, H, .03, W - .35, -9.4, [(0, 1.2, .03, 2.7, 'arch')], .3); m.window(0, 1.2, .03, 2.7, 'arch', -9.65, rnd=.9, glow=1); m.archi(0, 1.2, .03, 2.7, 'arch', -9.4, .2, .08)
            with m.use(glow=.7): m.quad((-H, W - .36, -9.4), (H, W - .36, -9.4), (H, W - .36, -.7), (-H, W - .36, -.7), (0, -1, 0))
            lantern(m, 0, 4.2, -4)
            m.swanneck(-3.1, 3.1, C + .1, .15, 2.3, .5)
            m.box(-H, H, C + .1, C + 1.0, -9.2, -.35, bev=.04, skip='b'); m.band([(-H, -9.2), (-H, -.35), (H, -.35), (H, -9.2)], C + .85, .25, .16)
            for x in (-4.1, 4.1):
                for z in (-1.2, -8.2): m.chhatri(x, z, C + 1.0, .82, 1.7)
            m.lathe([(2.9, 0), (2.9, .5), (2.7, .6), (2.7, 1.9), (3.0, 2.05), (3.0, 2.25), (2.7, 2.3)], 0, -4.8, C + 1.0, 16, facet=True)
            if m.hi:
                for i in range(8):
                    with m.at(0, C + 1.6, -4.8, i * pi / 4): m.window(0, .42, .1, .75, 'arch', 2.71, rnd=.8, glow=1)
            m.dome(0, -4.8, C + 3.3, 2.72, 'onion', 32, lobes=16)
            for x in (-4.3, 4.3): m.solid(x - .75, x + .75, 0, 5, -.7, .5); m.solid(x - .75, x + .75, 0, 5, -5.3, -4.4)
            m.solid(-H, H, 4.9, C + 1, -5.3, .4)
    # the carriage porch, two storeys high, with the great dome over it
    P, F = 5.75, 8.0
    for sx in (-1, 1): m.quad((sx * 5.9, W, .3), (sx * 5.9, W, -4.2), (sx * 5.9, U, -4.2), (sx * 5.9, U, .3), (sx, 0, 0))
    for yaw, ox, oz, L, ops in ((0, 0, F, P, [(0, 1.75, .03, 2.95, 'arch'), (-4.05, .85, .03, 3.2, 'arch'), (4.05, .85, .03, 3.2, 'arch')]), (pi / 2, P, F / 2, F / 2, [(0, 2.2, .03, 2.6, 'arch')]), (-pi / 2, -P, F / 2, F / 2, [(0, 2.2, .03, 2.6, 'arch')])):
        with m.at(ox, 0, oz, yaw):
            with m.use(RUSTIC): m.wall(-L, L, .03, W - .1, 0, ops, .8, back=m.hi)
            for o in ops: m.archi(*o, 0, .28, .12)
            up = [(0, 1.5, W + .7, W + 3.1, 'arch'), (-3.95, .62, W + .9, W + 3.0, 'arch'), (3.95, .62, W + .9, W + 3.0, 'arch')] if yaw == 0 else [(-2.0, .75, W + .9, W + 3.0, 'arch'), (2.0, .75, W + .9, W + 3.0, 'arch')]
            m.wall(-L, L, W - .1, U, 0, up, .4)
            for o in up: m.archi(*o, 0, .2, .1); m.window(o[0], o[1], o[2], o[3], 'arch', -.34, rnd=.9, glow=1)
            cs = (-5.3, -2.7, -2.15, 2.15, 2.7, 5.3) if yaw == 0 else (-3.55, 0, 3.55)
            for x in cs:
                m.column(x, .34, W + .05, U - W - .05, .27, 'ionic', 14); m.box(x - .4, x + .4, .03, W - .35, 0, .62, bev=.04, skip='kb')
            if yaw == 0: m.box(-1.85, 1.85, W - .15, W + .05, 0, 1.15, bev=.03); m.balustrade(-1.6, 1.6, W + .05, .9, .9)
    pth = [(-P, 0), (-P, F), (P, F), (P, 0)]
    m.band(pth, W - .4, .5, .62); m.cornice(pth, U, C - U, .95)
    with m.use(glow=.8): m.quad((-P, W - .3, 0), (P, W - .3, 0), (P, W - .3, F), (-P, W - .3, F), (0, -1, 0))
    for x in (-2.6, 2.6): lantern(m, x, 4.0, 4, 1.6)
    m.box(-P - .3, P + .3, C - .1, C + .2, -7, F + .3, skip='b')
    m.swanneck(-3.3, 3.3, C + .1, F + .2, 2.4, .6)
    m.box(-P, P, C + .2, C + 2.0, -5.5, F - .5, bev=.05, skip='b'); m.band([(-P, F - .5), (P, F - .5), (P, -5.5), (-P, -5.5)], C + 1.75, .32, .22, closed=True)
    for x in (-4.85, 4.85):
        for z in (F - 1.4, -4.6): m.chhatri(x, z, C + 2.05, .98, 2.2)
    cy = 1.25
    m.lathe([(5.0, 0), (5.0, .5), (4.75, .65), (4.75, 3.1), (4.95, 3.2), (5.35, 3.45), (5.35, 3.7), (4.8, 3.8), (4.7, 4.3)], 0, cy, C + 2.0, 16, facet=True)
    for i in range(16):
        with m.at(0, C + 2.7, cy, i * pi / 8):
            m.window(0, .5, .25, 1.35, 'arch', 4.70, rnd=.85, glow=1)
            m.archi(0, .5, .25, 1.35, 'arch', 4.68, .13, .08, key=False, impost=False)
        a = (i + .5) * pi / 8
        if m.hi: m.column(sin(a) * 4.95, cy + cos(a) * 4.95, C + 2.55, 2.55, .15, 'thin', 8)
    m.dome(0, cy, C + 6.3, 4.72, 'point', 48, lobes=24, deep=.022, fin=False)
    m.chhatri(0, cy, C + 6.3 + 5.55, .62, 1.0, 6)
    m.box(-3.9, 3.9, W - .38, W + .1, F + .4, F + 1.17, bev=.03)
    m.sign(0, 0, W - .14, F + 1.19, 7.4, .46)
    # hall doors behind the porch, and the roofs
    with m.use(glow=.9):
        m.wall(-5.9, 5.9, .03, W - .3, -4.2, [(-3.6, 1.2, .03, 2.7, 'arch'), (0, 1.35, .03, 2.7, 'arch'), (3.6, 1.2, .03, 2.7, 'arch')], .3)
        for x, w in ((-3.6, 1.2), (0, 1.35), (3.6, 1.2)): m.window(x, w, .05, 2.7, 'arch', -4.45, rnd=.9, glow=1); m.archi(x, w, .05, 2.7, 'arch', -4.2, .2, .08)
        m.quad((-5.9, W - .3, 0), (5.9, W - .3, 0), (5.9, W - .3, -4.2), (-5.9, W - .3, -4.2), (0, -1, 0))
    for x in (-5.1, 5.1): m.solid(x - .75, x + .75, 0, 5, F - .8, F + .6); m.solid(x - .75, x + .75, 0, 5, -.4, .4)
    for x in (-2.45, 2.45): m.solid(x - .4, x + .4, 0, 5, F - .8, F + .6)
    m.solid(-P, P, 4.9, C + 2, 0, F + .5); m.solid(-5, 5, C + 2, C + 11, -3.7, 6.2)
    for sg in (-1, 1): m.hip(*sorted((sg * 6.5, sg * 47)), -20.5, -1.8, C + .1, 3.4, .1)
    # back wall to the platforms, and the low end wings
    with m.at(0, 0, -21.2, pi):
        n = 18; b = 95 / n
        ops = [(-47.5 + (i + .5) * b, .95, .03, 2.6, 'arch') for i in range(n)]
        m.wall(-47.5, 47.5, .03, W, 0, ops, .3)
        for o in ops: m.window(o[0], o[1], o[2], o[3], 'arch', -.25, GREEN, shutters=rnd.rand() < .6, rnd=rnd.rand())
        ops = [(o[0], .75, W + 1.1, W + 3.0, 'arch') for o in ops]
        m.wall(-47.5, 47.5, W, C, 0, ops, .3)
        for o in ops: m.window(o[0], o[1], o[2], o[3], 'arch', -.25, GREEN, shutters=True)
        m.band([(-47.5, 0), (47.5, 0)], W - .3, .35, .2); m.cornice([(-47.5, 0), (47.5, 0)], C - .7, .8, .5)
    for sg in (-1, 1):
        with m.at(sg * 47.5, 0, -10.6, sg * pi / 2):
            m.wall(-10.6, 10.6, .03, C, 0, [(x, .8, W + 1.1, W + 3, 'arch') for x in (-7, -2.4, 2.4, 7)], .3)
            for x in (-7, -2.4, 2.4, 7): m.window(x, .8, W + 1.1, W + 3, 'arch', -.25, GREEN, True)
            m.cornice([(-10.6, 0), (10.6, 0)], U, C - U, .7)
        with m.at(sg * 53.8, 0, -12.8):
            loggia(m, -6.2, 6.2, 0, .03, 4.4, 3, 1.4, 2.2, 'arch', depth=2.4, rustic=True, inner='mix')
            m.cornice([(-6.2, -8), (-6.2, 0), (6.2, 0), (6.2, -8)], 4.4, .8, .5); m.balus([(-6.2, -8), (-6.2, 0), (6.2, 0), (6.2, -8)], 5.2, .8, bay=4.1)
            for s2 in (-1, 1):
                with m.at(s2 * 6.2, 0, -4.2, s2 * pi / 2): m.wall(-4.2, 4.2, .03, 4.4, 0, [(0, .9, 1, 2.4, 'arch')], .3); m.window(0, .9, 1, 2.4, 'arch', -.25, GREEN, True)
            m.box(-6.2, 6.2, 5.1, 5.3, -8.4, 0, skip='b')
            m.solid(-6.2, 6.2, 0, 6, -8.4, .1)
        m.solid(*sorted((sg * 5.9, sg * 47.5)), 4.9, C + 1, -4.2, .4)
        for z in (-.2,): m.solid(*sorted((sg * 5.0, sg * 6.4)), 0, 5, z - .4, z + .4)
    m.solid(-47.5, 47.5, 0, C + 1, -21.2, -4.2)
    # platform with a long steel canopy
    with m.use(STONE, (.36, .35, .33)): m.box(-58, 58, -.3, .55, -30, -21.4, bev=.04, skip='b')
    with m.use(STONE, (.7, .55, .08)): m.box(-58, 58, .55, .565, -29.6, -29.3, skip='b')
    m.solid(-58, 58, -.3, .55, -30, -21.4)
    for i in range(14):
        x = -52 + i * 8
        with m.use(METAL, (.10, .17, .15)):
            m.lathe([(.2, 0), (.2, .3), (.1, .4), (.09, 3.6), (.14, 3.7)], x, -26.5, .55, 8)
            m.box(x - .07, x + .07, 4.15, 4.4, -30.2, -22.2)
            if m.hi:
                for sz in (-1, 1): m.poly([(x, 3.2, -26.5), (x, 4.2, -26.5 + sz * 1.5), (x, 4.2, -26.5 + sz * 1.3), (x, 3.4, -26.5)], (1, 0, 0)); m.poly([(x - .01, 3.2, -26.5), (x - .01, 4.2, -26.5 + sz * 1.5), (x - .01, 4.2, -26.5 + sz * 1.3), (x - .01, 3.4, -26.5)], (-1, 0, 0))
        m.solid(x - .15, x + .15, 0, 4, -26.65, -26.35)
        if i % 2: lantern(m, x + 2, 3.6, -26.5)
    with m.use(TILE, (.30, .12, .08)):
        for sz in (-1, 1): m.quad((-56, 4.4, -26.3 + sz * 4.2), (56, 4.4, -26.3 + sz * 4.2), (56, 5.7, -26.3), (-56, 5.7, -26.3), (0, 1, sz * .3), 8)
    with m.use(METAL, (.55, .56, .52), .4):
        for sz in (-1, 1): m.quad((-56, 4.36, -26.3 + sz * 4.2), (56, 4.36, -26.3 + sz * 4.2), (56, 5.66, -26.3), (-56, 5.66, -26.3), (0, -1, 0), 8)


# ---------------------------------------------------------------- a two or three storey classical block on any footprint
def classic(m, poly, ground=5.2, uppers=(4.8,), bay=4.6, gkind='arch', ukind='arch', order=True, skip=(), depth=0, deep=(), timber=GREEN, shutters=True, par=.95, corn=1.1, gw=1.35, uw=.85, solid=True, gtype=RUSTIC, shop=False, glow=.55):
    n = len(poly)
    H = ground + sum(uppers)
    if solid: m.walls = H + corn + par
    for i in range(n):
        a, b = np.array(poly[i]), np.array(poly[(i + 1) % n])
        L = float(np.linalg.norm(b - a))
        if L < .4 or i in skip: continue
        d = (b - a) / L
        with m.at(a[0], 0, a[1], math.atan2(-d[1], d[0])):
            k = max(1, round(L / bay)) if L > 2.6 else 0
            w = L / max(1, k)
            q = min(1, w / bay) if k else 1
            g, u = gw * q, uw * q
            ops = [((j + .5) * w, g, .03 if gkind == 'arch' else 1.0, ground - .75 - m.rise(g, 0, gkind), gkind) for j in range(k)]
            if i in deep:
                loggia(m, 0, L, 0, .03, ground - .3, k, g, ground - .75 - g, 'arch', depth=depth, rustic=gtype == RUSTIC, inner='mix', back=False, glow=glow)
                m.quad((0, ground - .3, 0), (L, ground - .3, 0), (L, ground, 0), (0, ground, 0), (0, 0, 1))
            else:
                with m.use(gtype): m.wall(0, L, .03, ground, 0, ops, .38)
                for o in ops:
                    m.archi(*o, 0, .2, .09)
                    m.window(o[0], o[1], o[2], o[3], o[4], -.33, timber, shutters=not shop and rnd.rand() < .5, rnd=rnd.rand(), glow=.9 if shop else .6)
            y = ground
            for f, h in enumerate(uppers):
                if i in deep and f == 0:
                    with m.at(0, y, 0):
                        loggia(m, 0, L, 0, 0, h, k, u * 1.75, h - .6 - u * 1.75, 'arch', depth=depth, back=False, glow=glow, archi=.14, timber=timber)
                        for j in range(k): m.balustrade(j * w + .25, (j + 1) * w - .25, 0, -.25, .92, posts=False)
                else:
                    flat = ukind if f == 0 else 'flat'
                    ops = [((j + .5) * w, u, y + (.05 if shutters and f == 0 else .9), y + h - .8 - m.rise(u, 0, flat), flat) for j in range(k)]
                    m.wall(0, L, y, y + h, 0, ops, .32)
                    for o in ops:
                        m.archi(*o, 0, .17, .08, impost=flat != 'flat', key=flat != 'flat')
                        m.window(o[0], o[1], o[2], o[3], o[4], -.27, timber, shutters=shutters and rnd.rand() < .8, rnd=rnd.rand(), glow=.6)
                        if flat == 'flat' and f == 0 and m.hi: m.cornice([(o[0] - u - .25, 0), (o[0] + u + .25, 0)], o[3] + .22, .3, .3)
                        if shutters and f == 0: m.balustrade(o[0] - u, o[0] + u, y + .05, .02, .85, posts=False, depth=.14)
                        elif m.hi: m.box(o[0] - u - .15, o[0] + u + .15, o[2] - .14, o[2], 0, .16, bev=.02, skip='k')
                y += h
            if k and order:
                hh = uppers[0] if order is True else sum(uppers)
                for j in range(k + 1):
                    x = j * w
                    if order is True or order == 'giant':
                        x = min(L - .45, max(.45, x))
                        m.box(x - .34, x + .34, ground + .02, ground + .5, 0, .34, bev=.03, skip='k')
                        m.column(x, .16, ground + .5, hh - .5, .27, 'ionic', 12)
                    else:
                        m.box(max(0, x - .38), min(L, x + .38), ground, ground + hh, 0, .16, bev=.03, skip='kbt')
    m.band(poly, ground - .22, .42, .3, closed=True)
    y = ground
    for h in uppers[:-1]:
        y += h; m.band(poly, y - .15, .28, .16, closed=True)
    m.cornice(poly, H, corn, .75, closed=True)
    T = H + corn
    # flat roof behind the parapet
    deck(m, poly, T - .02)
    if par: m.balus(poly, T, par, closed=True, bay=bay)
    return T


def deck(m, poly, y, type=STONE, tint=(.33, .31, .28), up=1):
    # ear-cut any outline
    from mathutils.geometry import tessellate_polygon
    from mathutils import Vector
    with m.use(type, tint):
        for t in tessellate_polygon([[Vector((x, z, 0)) for x, z in poly]]):
            m.poly([(poly[i][0], y, poly[i][1]) for i in t], (0, up, 0))


def rect(x0, x1, z0, z1): return [(x0, z1), (x1, z1), (x1, z0), (x0, z0)]


# ---------------------------------------------------------------- the Town Hall, with the old post office behind
def townhall(m):
    m.tint = CREAM = (.83, .80, .73)
    G, Up = 5.4, 5.8
    body = rect(-17.2, 17.2, -62.7, 0)
    # the wide block at the back sits against the hall, so shared walls are left out
    T = classic(m, body, G, (Up,), 4.8, depth=2.8, deep=(1, 3), skip=(0, 2), order='pilaster', solid=False)
    m.hip(-14.6, 14.6, -61, -3, T + .1, 5.0, .2)
    back = rect(-21.8, 21.8, -87.4, -62.7)
    T = classic(m, back, G, (Up,), 4.8, depth=2.8, deep=(2,), order='pilaster', solid=False)
    m.hip(-18.5, 18.5, -84.5, -66, T + .1, 4.0, .2)
    with m.at(0, 0, -87.4, pi): m.pediment(-7.2, 7.2, T + .1, .3, 2.6, 1.0)
    # corner pavilions with a stepped attic and a cupola
    for sg in (-1, 1):
        x0, x1 = sorted((sg * 13.2, sg * 21.2))
        floor(m, x0 - .4, x1 + .4, -4, 4.6)
        t = classic(m, rect(x0, x1, -4, 4.0), G, (Up,), 4.0, order='giant', gw=1.3, solid=False)
        c = (x0 + x1) / 2
        m.box(c - 2.7, c + 2.7, t, t + 1.7, -2.7, 2.7, bev=.05, skip='b'); m.band(rect(c - 2.7, c + 2.7, -2.7, 2.7), t + 1.45, .3, .2, closed=True)
        m.chhatri(c, 0, t + 1.75, 1.7, 2.6, 8, 'point')
        m.solid(x0, x1, 0, t + 3, -4, 4.1)
    # portico: three rusticated arches, four giant columns, a deep entablature and the pointed pediment
    Z, P = 8.8, 6.85
    floor(m, -13.2, 13.2, 0, 4.4); floor(m, -P - .6, P + .6, 0, Z + .9)
    ops = [(x, 1.45, .03, 2.9, 'arch') for x in (-4.35, 0, 4.35)]
    with m.use(RUSTIC): m.wall(-P, P, .03, G - .2, Z, ops, .9, back=m.hi)
    for o in ops: m.archi(*o, Z, .26, .12)
    for sg in (-1, 1):
        with m.at(sg * P, 0, Z / 2, sg * pi / 2):
            with m.use(RUSTIC): m.wall(-Z / 2, Z / 2, .03, G - .2, 0, [(0, 2.0, .03, 2.4, 'arch')], .8, back=m.hi)
            m.archi(0, 2.0, .03, 2.4, 'arch', 0, .26, .12)
        m.solid(*sorted((sg * P, sg * 5.8)), 0, 5, Z - 1.6, Z); m.solid(*sorted((sg * P, sg * 5.8)), 0, 5, 0, 2.2)
        m.solid(*sorted((sg * 2.9, sg * 1.45)), 0, 5, Z - .9, Z)
    m.box(-P, P, G - .2, G + .1, 0, Z, skip='')
    with m.use(glow=.9): m.quad((-P, G - .22, 0), (P, G - .22, 0), (P, G - .22, Z), (-P, G - .22, Z), (0, -1, 0))
    for x in (-3, 3): lantern(m, x, 3.9, Z / 2, 1.6)
    pth = [(-P, 0), (-P, Z), (P, Z), (P, 0)]
    m.band(pth, G - .25, .5, .4)
    # the terrace wall is the hall's own first floor
    with m.use(glow=1):
        ops = [(x, 1.15, G + .1, G + 3.0, 'arch') for x in (-4.35, 0, 4.35)]
        m.wall(-13.2, 13.2, G + .1, G + Up, .02, ops, .3)
        for o in ops: m.window(o[0], o[1], o[2], o[3], 'arch', -.2, rnd=.9, glow=1); m.archi(*o, .02, .2, .1)
        m.wall(-13.2, 13.2, .03, G, .02, [(x, 1.2, .05, 2.6, 'arch') for x in (-9.8, -4.35, 0, 4.35, 9.8)], .3)
        for x in (-9.8, -4.35, 0, 4.35, 9.8): m.window(x, 1.2, .05, 2.6, 'arch', -.2, DARK, abs(x) > 5, glow=1, rnd=.9); m.archi(x, 1.2, .05, 2.6, 'arch', .02, .2, .1)
        m.quad((-P, G + Up - .02, 0), (P, G + Up - .02, 0), (P, G + Up - .02, Z), (-P, G + Up - .02, Z), (0, -1, 0))
    for x in (-6.1, -5.0, -2.17, 2.17, 5.0, 6.1): m.column(x, Z - .75, G + .1, Up - .1, .40, 'ionic', 16)
    for sg in (-1, 1): m.column(sg * 6.1, 1.0, G + .1, Up - .1, .40, 'ionic', 16); m.column(sg * 6.1, Z / 2, G + .1, Up - .1, .40, 'ionic', 16)
    for a, b in ((-5, -2.17), (-2.17, 2.17), (2.17, 5)): m.balustrade(a + .4, b - .4, G + .1, Z - .75, .95, posts=False)
    m.box(-P, P, G + Up, G + Up + .9, 0, Z, skip='k'); m.cornice(pth, G + Up + .5, 1.1, .85)
    m.box(-P, P, G + Up + 1.5, G + Up + 1.7, -1, Z, skip='b')
    m.sign(1, 0, G + Up + .26, Z + .03, 9.6, .5)
    m.pediment(-P - .1, P + .1, G + Up + 1.6, Z, 2.9, Z + 1, .6)
    m.urn(0, Z - .4, G + Up + 1.6 + 3.4, 1.3)
    m.solid(-17.2, 17.2, 0, 13, -62.7, -.0); m.solid(-21.8, 21.8, 0, 13, -87.4, -62.7); m.solid(-P, P, 5, 13, 0, Z)


# ---------------------------------------------------------------- the clock tower
def figure(m, x, z, y, h, yaw=0, tint=(.56, .25, .13), kind=0):
    # a robed figure, nobody in particular
    with m.at(x, y, z, yaw):
        with m.use(TERRA, tint):
            k = h / 1.75
            m.lathe([(.34 * k, 0), (.31 * k, .1 * k), (.22 * k, .7 * k), (.17 * k, 1.0 * k), (.22 * k, 1.28 * k), (.2 * k, 1.38 * k), (.07 * k, 1.47 * k)], 0, 0, 0, 12, lobes=14, deep=.10)
            m.lathe([(.05 * k, 1.44 * k), (.1 * k, 1.52 * k), (.115 * k, 1.62 * k), (.09 * k, 1.72 * k), (0, 1.76 * k)], 0, .01, 0, 8)
            if m.hi:
                for sx in (-1, 1):
                    m.box(sx * .16 * k, sx * .27 * k, .95 * k, 1.36 * k, -.07 * k, .09 * k, bev=.03 * k); m.box(sx * .04 * k, sx * .26 * k, .92 * k, 1.04 * k, .06 * k, .24 * k, bev=.03 * k)
                if kind == 1: m.box(.24 * k, .28 * k, 0, 2.0 * k, .16 * k, .2 * k)
                if kind == 2: m.box(-.12 * k, .12 * k, .92 * k, 1.2 * k, .2 * k, .26 * k, bev=.02)
                if kind == 3: m.box(-.02 * k, .03 * k, .1 * k, 1.1 * k, .22 * k, .27 * k); m.box(-.12 * k, .13 * k, .85 * k, .9 * k, .22 * k, .27 * k)


def clock(m):
    m.tint = (.83, .80, .735)
    with m.use(STONE, STONEC):
        for i, (w, h) in enumerate(((4.6, .18), (4.15, .36), (3.7, .54))): m.box(-w, w, h - .18 if i else -.2, h, -w, w, bev=.03, skip='b')
    b = 2.45
    m.box(-b - .35, b + .35, .54, 1.5, -b - .35, b + .35, bev=.05, skip='b'); m.band(rect(-b - .35, b + .35, -b - .35, b + .35), 1.35, .22, .12, closed=True)
    Y1, Y2, Y3 = 6.7, 11.3, 15.6
    F = [(0, 0, b), (pi / 2, b, 0), (pi, 0, -b), (-pi / 2, -b, 0)]
    for i in range(4):
        with m.at(0, 0, 0, i * pi / 2):
            # base stage: a niche or door, and the band of terracotta people walking round the tower
            op = [(0, .75, 1.5, 3.0, 'arch')]
            m.wall(-b, b, 1.5, Y1, b, op, .45); m.archi(*op[0], b, .2, .1)
            m.panel(0, .75, 1.5, 3.0, 'arch', b - .4, LOUVRE if i == 0 else TERRA, DARK if i == 0 else (.50, .25, .15))
            for sx in (-1, 1): m.box(sx * (b - .55), sx * (b + .12), 1.5, Y1, b - .1, b + .12, bev=.05, skip='kbt')
            m.box(-1.85, 1.85, 4.25, 6.15, b, b + .1, bev=.03, skip='k')
            with m.use(TERRA, (.42, .19, .105)): m.quad((-1.7, 4.38, b + .105), (1.7, 4.38, b + .105), (1.7, 6.02, b + .105), (-1.7, 6.02, b + .105), (0, 0, 1))
            if m.hi:
                for k in range(9): figure(m, -1.5 + k * .375, b + .12, 4.4, 1.36 + .12 * ((k * 7) % 3), .5 * ((k * 5) % 3 - 1), [(.60, .30, .17), (.53, .24, .13), (.66, .37, .22)][k % 3], k % 4)
            # clock stage
            c = 2.05
            m.wall(-c, c, Y1 + .5, Y2, c, [], .3)
            for sx in (-1, 1): m.box(sx * (c - .42), sx * (c + .1), Y1 + .5, Y2, c - .1, c + .1, bev=.04, skip='kbt')
            n = 40 if m.hi else 14
            for k in range(n):
                p, q = k * 2 * pi / n, (k + 1) * 2 * pi / n
                f = lambda r, t, z: (sin(t) * r, 9.25 + cos(t) * r, z)
                for (r0, z0), (r1, z1) in (((1.56, c), (1.56, c + .12)), ((1.56, c + .12), (1.36, c + .16)), ((1.36, c + .16), (1.3, c + .07))):
                    m.poly([f(r0, p, z0), f(r0, q, z0), f(r1, q, z1), f(r1, p, z1)], (sin(p) * (z1 - z0 if r0 != r1 else 1) if r0 >= r1 and z1 <= z0 else sin(p) * .4, cos(p) * .4, 1))
            # belfry
            d = 1.75
            ops = [(-.72, .5, Y2 + .55, Y2 + 2.65, 'arch'), (.72, .5, Y2 + .55, Y2 + 2.65, 'arch')]
            m.wall(-d, d, Y2 + .5, Y3, d, ops, .35, back=True)
            for o in ops: m.archi(*o, d, .14, .07)
            m.balustrade(-1.25, 1.25, Y2 + .55, d - .17, .7, posts=False, depth=.14)
            for x in (-1.55, 0, 1.55): m.column(x, d + .1, Y2 + .5, Y3 - Y2 - .5, .15, 'ionic', 10)
    for y, w, h, o in ((Y1, b, .55, .5), (Y2, 2.05, .5, .42), (Y3, 1.75, .6, .55)): m.cornice(rect(-w, w, -w, w), y, h, o, closed=True); m.box(-w, w, y, y + h, -w, w, skip='b')
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.box(sx * 1.98 - .3, sx * 1.98 + .3, Y2 + .5, Y2 + 1.0, sz * 1.98 - .3, sz * 1.98 + .3, bev=.03, skip='b')
            figure(m, sx * 1.98, sz * 1.98, Y2 + 1.0, 1.95, math.atan2(sx, sz), (.60, .29, .16), (sx + 1) + (sz + 1) // 2)
            m.urn(sx * 1.6, sz * 1.6, Y3 + .6, 1.3)
    # open crown: balustrade and a stepped cap, no dome
    m.balus(rect(-1.6, 1.6, -1.6, 1.6), Y3 + .6, .8, closed=True, bay=3.2)
    m.box(-.95, .95, Y3 + .6, Y3 + 1.5, -.95, .95, bev=.05, skip='b'); m.band(rect(-.95, .95, -.95, .95), Y3 + 1.35, .2, .14, closed=True)
    m.box(-.55, .55, Y3 + 1.5, Y3 + 2.1, -.55, .55, bev=.04, skip='b')
    with m.use(METAL, (.05, .05, .05)): m.lathe([(.06, 0), (.03, .4), (.025, 2.4), (0, 2.5)], 0, 0, Y3 + 2.1, 6)
    # bells
    with m.use(GOLD, (.30, .2, .1)): m.lathe([(.62, 0), (.55, .12), (.42, .45), (.36, .8), (.2, .95), (0, 1.0)], 0, 0, Y2 + 1.6, 14)
    m.solid(-4.6, 4.6, 0, .18, -4.6, 4.6); m.solid(-3.7, 3.7, 0, .54, -3.7, 3.7); m.solid(-2.9, 2.9, 0, 17, -2.9, 2.9)
    for x, z in ((-6.2, -6.2), (6.2, -6.2), (6.2, 6.2), (-6.2, 6.2)): post(m, x, z, 0, 3.4); m.solid(x - .15, x + .15, 0, 3, z - .15, z + .15)


# ---------------------------------------------------------------- the state mosque: white concrete, 44 domes, one tall square minaret
def mosque(m):
    m.tint = (.86, .855, .83)
    BL = (.30, .50, .56)
    y, H = .9, 9.4
    with m.use(STONE, (.62, .60, .56)):
        for k in range(4): m.box(-46.6 + k * .4, 46.6 - k * .4, -.3, (k + 1) * y / 4, -40 + k * .4, 2 - k * .4, bev=.02, skip='b')
    X, Z = 44.0, 38.0
    nx, nz = 16, 6
    for yaw, ox, oz, L, n in ((0, 0, 0, X, nx), (pi / 2, X, -Z / 2, Z / 2, nz), (pi, 0, -Z, X, nx), (-pi / 2, -X, -Z / 2, Z / 2, nz)):
        b = 2 * L / n
        with m.at(ox, 0, oz, yaw):
            ops = [(-L + (i + .5) * b, b / 2 - .30, y, y + 5.0, 'point') for i in range(n)]
            m.wall(-L, L, y, H, 0, ops, .55, back=m.hi)
            # slim paired ribs run up past the roof, with a thin raised line round each arch
            for i in range(n + 1):
                x = -L + i * b
                m.box(x - .17, x + .17, y, H + .9, 0, .30, bev=.04, skip='kb'); m.box(x - .3, x + .3, y, y + .5, 0, .42, bev=.03, skip='kb')
            for o in ops: m.archi(o[0], o[1], o[2], o[3], 'point', 0, .13, .1, key=False, impost=False)
            # pierced screen in each arch head
            for o in ops:
                yy = y + 5.0
                if m.hi:
                    with m.use(tint=BL):
                        w = o[1]
                        for k in range(-3, 4):
                            xx = o[0] + k * w / 3.6; t = max(.1, (1 - (abs(k) / 3.7) ** 1.6) * w * 1.36)
                            m.box(xx - .035, xx + .035, yy, yy + t, -.35, -.25, skip='bk')
                        for k in range(1, 5):
                            t = yy + k * w * .27; ww = w * (1 - (k / 5.2) ** 1.9); m.box(o[0] - ww, o[0] + ww, t - .035, t + .035, -.34, -.26, skip='lrk')
                    m.box(o[0] - w, o[0] + w, yy - .14, yy + .06, -.42, -.18, skip='lr')
            m.wall(-L, L, H, H + 1.35, 0, [], .3)
            with m.use(MOSAIC, BL): m.box(-L, L, H + .25, H + .75, 0, .05, skip='klr')
            # gallery behind: floor, glazed doors and lit ceiling
            with m.use(glow=.75):
                m.wall(-L + 5, L - 5, y, H - .4, -5.2, [(o[0], 1.25, y + .02, y + 3.4, 'point') for o in ops[1:-1]], .3)
                for o in ops[1:-1]: m.window(o[0], 1.25, y + .02, y + 3.4, 'point', -5.45, rnd=rnd.rand(), glow=1, frame=(.05, .12, .13))
                m.quad((-L, H - .4, -.5), (L, H - .4, -.5), (L, H - .4, -5.2), (-L, H - .4, -5.2), (0, -1, 0))
            for i in range(0, n, 2): lantern(m, -L + (i + 1) * b, H - 1.9, -2.7, 1.4)
            # a small dome over every bay
            for i in range(n if n == nx else nz):
                cx = -L + (i + .5) * b
                r = 1.62
                m.lathe([(r * 1.12, 0), (r * 1.12, .5), (r, .6)], cx, -2.75, H + 1.0, 16)
                m.dome(cx, -2.75, H + 1.55, r, 'point', 20, fin=m.hi)
    with m.use(STONE, (.55, .53, .49)): m.box(-X, X, y - .1, y + .02, -Z, 0, skip='b')
    m.box(-X + .2, X - .2, H + .9, H + 1.05, -Z + .2, -.2, skip='b')
    # hall rising through the roof, drum and the great dome
    c = -Z / 2
    m.box(-14, 14, H + 1, H + 3.6, c - 12.5, c + 12.5, bev=.06, skip='b'); m.band(rect(-14, 14, c - 12.5, c + 12.5), H + 3.3, .5, .35, closed=True)
    m.lathe([(11.4, 0), (11.4, .5), (11, .6), (11, 3.4), (11.5, 3.6), (11.5, 4.2), (10.8, 4.3)], 0, c, H + 3.6, 24, facet=True)
    for i in range(24):
        with m.at(0, H + 4.2, c, i * pi / 12): m.window(0, .95, .35, 1.6, 'point', 10.93, rnd=.9, glow=1, frame=(.05, .12, .13)); m.archi(0, .95, .35, 1.6, 'point', 10.9, .14, .1, key=False, impost=False)
        a = (i + .5) * pi / 12
        if m.hi:
            with m.at(sin(a) * 11.1, H + 3.6, c + cos(a) * 11.1, a): m.box(-.2, .2, 0, 4.3, -.1, .35, bev=.04, skip='kb')
    with m.use(MOSAIC, BL): m.lathe([(10.82, 0), (10.82, .8)], 0, c, H + 7.9, 48)
    m.dome(0, c, H + 8.6, 10.7, 'point', 56, lobes=24, deep=.012, type=MOSAIC, tint=(.82, .83, .81))
    # minaret on the east side
    with m.at(-50.5, 0, -7.5):
        s = 2.3
        with m.use(STONE, (.62, .60, .56)): m.box(-3.4, 3.4, -.3, .5, -3.4, 3.4, bev=.03, skip='b')
        for i in range(4):
            with m.at(0, 0, 0, i * pi / 2):
                m.wall(-s, s, .5, 27, s, [(0, .8, 1, 3.2, 'point')] + [], .3)
                m.panel(0, .8, 1, 3.2, 'point', s - .25, LOUVRE, DARK)
                for sx in (-1, 1): m.box(sx * (s - .55), sx * (s + .16), .5, 28.2, s - .1, s + .16, bev=.05, skip='kbt', cut=5)
                m.box(-.16, .16, 6, 27, s, s + .14, bev=.03, skip='k', cut=5)
                for k in range(7):
                    yy = 7 + k * 2.8
                    for sx in (-1, 1):
                        with m.use(tint=BL): m.box(sx * .4, sx * 1.5, yy, yy + 1.9, s + .0, s + .03, skip='k')
                        m.archi(sx * .95, .5, yy, yy + 1.35, 'point', s, .08, .09, key=False, impost=False)
                # balcony and open lantern
                m.wall(-1.8, 1.8, 29.4, 33, 1.8, [(0, 1.15, 29.4, 31.2, 'point')], .3, back=True); m.archi(0, 1.15, 29.4, 31.2, 'point', 1.8, .12, .08, key=False, impost=False)
                m.balustrade(-3.0, 3.0, 28.9, 2.9, 1.05)
        m.box(-3.2, 3.2, 28.4, 28.9, -3.2, 3.2, bev=.05); m.box(-2.75, 2.75, 28.0, 28.4, -2.75, 2.75, bev=.04)
        m.cornice(rect(-1.8, 1.8, -1.8, 1.8), 33, .6, .5, closed=True); m.box(-1.8, 1.8, 33, 33.6, -1.8, 1.8, skip='b')
        m.lathe([(1.7, 0), (1.7, .9), (1.8, 1.0)], 0, 0, 33.6, 16); m.dome(0, 0, 34.6, 1.75, 'onion', 28, type=MOSAIC, tint=(.82, .83, .81))
        m.solid(-2.6, 2.6, 0, 34, -2.6, 2.6)
    m.solid(-X, X, 0, H + 1, -Z, .1); m.solid(-46.6, 46.6, 0, .12, -40, 2); m.solid(-14, 14, H, H + 14, c - 12, c + 12)


# ---------------------------------------------------------------- smaller mosques
def small_mosque(m, poly, tint, trim, domes, mins, h=5.4, up=0, gate=None, kind='onion', dt=None):
    m.tint = tint
    T = classic(m, poly, h, (up,) if up else (), 3.7, gkind='point', gw=1.15, uw=.7, ukind='point', order='pilaster' if up else False, shutters=False, par=0, corn=.7, gtype=STUCCO, timber=trim)
    # stepped battlements instead of balusters
    n = len(poly)
    for i in range(n):
        a, b = np.array(poly[i]), np.array(poly[(i + 1) % n]); L = float(np.linalg.norm(b - a))
        if L < 1: continue
        d = (b - a) / L; k = max(1, int(L / 1.1))
        with m.at(a[0], T, a[1], math.atan2(-d[1], d[0])):
            m.box(0, L, -.05, .55, -.25, 0, skip='b')
            for j in range(k):
                x = (j + .5) * L / k; m.box(x - .32, x + .32, .55, .85, -.22, -.03, skip='b')
                if m.hi: m.box(x - .16, x + .16, .85, 1.12, -.2, -.05, skip='b')
            with m.use(tint=trim): m.box(0, L, .2, .34, 0, .03, skip='klr')
    for x, z, r in domes:
        m.lathe([(r * 1.15, 0), (r * 1.15, .3), (r, .45), (r, r * .55), (r * 1.1, r * .62), (r * 1.1, r * .7)], x, z, T, 16, facet=True)
        m.dome(x, z, T + r * .7, r, kind, 32, lobes=16, deep=.02, tint=dt or tint, type=MOSAIC)
    for x, z, H in mins:
        s = .95
        m.box(x - 1.15, x + 1.15, 0, 1.2, z - 1.15, z + 1.15, bev=.04, skip='b')
        m.lathe([(s, 1.2), (s, H * .55), (s * 1.35, H * .57), (s * 1.35, H * .59), (s * .85, H * .6), (s * .8, H * .84), (s * 1.25, H * .86), (s * 1.25, H * .885), (0, H * .885)], x, z, 0, 8, facet=True)
        if m.hi:
            with m.use(tint=trim):
                for i in range(8):
                    with m.at(x, 0, z, i * pi / 4):
                        for yy in (2.0, H * .33): m.panel(0, .2, yy, yy + 1.5, 'point', s * cos(pi / 8) + .02, STUCCO, trim)
        m.chhatri(x, z, H * .885, .62, 1.3, 8, kind, tint=None)
        m.solid(x - 1.1, x + 1.1, 0, H, z - 1.1, z + 1.1)
    return T


def footprint(m, i, o, yaw):
    return local(B(i), o, yaw)


def onedge(m, p, i, n, y, z, w, h):
    # lettering centred on one side of a footprint
    a, b = np.array(p[i]), np.array(p[(i + 1) % len(p)]); c = (a + b) / 2; d = (b - a) / np.linalg.norm(b - a)
    with m.at(c[0], 0, c[1], math.atan2(-d[1], d[0])): m.sign(n, 0, y, z, w, h)


def longest(p, k): return sorted(range(len(p)), key=lambda i: -math.dist(p[i], p[(i + 1) % len(p)]))[:k]


def bounds(p): return min(q[0] for q in p), max(q[0] for q in p), min(q[1] for q in p), max(q[1] for q in p)


def mosque_pakistani(m, o, yaw):
    p = footprint(m, 72, o, yaw); x0, x1, z0, z1 = bounds(p); c = (z0 + z1) / 2
    small_mosque(m, p, (.82, .82, .77), (.07, .27, .17), [(0, c, 3.3), (-5, z1 - 3.4, 1.5), (5, z1 - 3.4, 1.5)], [(-8.3, -.1, 17), (8.3, -.1, 17)], 5.2, 4.0, dt=(.10, .33, .20))


def mosque_panglima(m, o, yaw):
    p = footprint(m, 45, o, yaw); x0, x1, z0, z1 = bounds(p); c = (z0 + z1) / 2
    small_mosque(m, p, (.83, .84, .82), (.22, .45, .60), [(0, c, 3.6), (-6, c + 6, 1.4), (6, c + 6, 1.4), (-6, c - 6, 1.4), (6, c - 6, 1.4)], [(-9.6, -.1, 15), (9.6, -.1, 15)], 6.0)


def mosque_indian(m, o, yaw):
    p = footprint(m, 43, o, yaw); x0, x1, z0, z1 = bounds(p); c = (z0 + z1) / 2
    small_mosque(m, p, (.84, .81, .72), (.09, .30, .20), [(-1, c, 3.0), (-8, c + 2, 2.1), (6, c + 2, 2.1)], [(-15.4, -.1, 16), (15.4, -.1, 16)] + [(x, -.35, 9.5) for x in (-3.87, 3.87)], 5.6)


# ---------------------------------------------------------------- courts, banks and the club
def court(m, o, yaw):
    m.tint = (.82, .79, .72)
    p = footprint(m, 105, o, yaw)
    T = classic(m, p, 5.0, (4.8,), 4.4, order='pilaster', timber=(.09, .13, .12))
    x0, x1, z0, z1 = bounds(p)
    m.hip(-8, 8, z0 + 6, z1 - 6, T + .1, 3.6, .2)


def bank_a(m, o, yaw):
    # grand and grey: giant columns over a rusticated base, and a domed turret on the corner
    m.tint = (.60, .575, .52)
    p = footprint(m, 584, o, yaw)
    T = classic(m, p, 5.4, (4.4, 4.0, 3.2), 4.6, order='giant', ukind='flat', shutters=False, timber=DARK, corn=1.3)
    for i in longest(p, 4): onedge(m, p, i, 2, 5.4 + 11.6 + .52, .5, 8, .62)
    k = min(range(len(p)), key=lambda i: (p[i][0] - 0) ** 2 + (p[i][1] - 0) ** 2); c = np.mean(p, 0); q = np.array(p[k]); d = (c - q) / np.linalg.norm(c - q); q = q + d * 3.9
    m.lathe([(3.4, 0), (3.4, .6), (3.1, .8), (3.1, 3.6), (3.5, 3.8), (3.5, 4.2), (3.0, 4.3)], q[0], q[1], T, 8, facet=True)
    for i in range(8):
        with m.at(q[0], T + .9, q[1], i * pi / 4): m.window(0, .62, .3, 1.7, 'arch', 2.88, rnd=.9, glow=1); m.archi(0, .62, .3, 1.7, 'arch', 2.86, .16, .1)
        a = (i + .5) * pi / 4; m.column(q[0] + sin(a) * 3.25, q[1] + cos(a) * 3.25, T + .8, 2.9, .2, 'thin', 10)
    m.dome(q[0], q[1], T + 4.3, 3.0, 'hemi', 32, lobes=8, deep=.03, tint=(.17, .33, .27), type=METAL)


def bank_b(m, o, yaw):
    # 1930s: plain cream piers, stepped parapet and flagpoles
    m.tint = (.82, .74, .57)
    p = footprint(m, 575, o, yaw)
    T = classic(m, p, 5.0, (4.0, 3.8), 3.9, gkind='flat', ukind='flat', order='piers', shutters=False, timber=DARK, corn=.6, gw=1.3, uw=1.0, shop=True, gtype=STUCCO, par=0)
    n = len(p)
    for i in range(n): onedge(m, p, i, 3, T + .55, .36, 7, .6)
    for i in range(n):
        a, b = np.array(p[i]), np.array(p[(i + 1) % n]); L = float(np.linalg.norm(b - a)); d = (b - a) / L; k = max(1, round(L / 3.9))
        with m.at(a[0], T, a[1], math.atan2(-d[1], d[0])):
            m.box(0, L, -.05, 1.1, -.35, 0, bev=.03, skip='b')
            for j, (w, h) in enumerate(((L * .22, 2.0), (L * .14, 2.8), (L * .06, 3.5))): m.box(L / 2 - w, L / 2 + w, 1.0, h, -.35 - .02 * j, .05 + .04 * j, bev=.04, skip='b')
            for j in range(k + 1):
                x = min(L - .4, max(.4, j * L / k)); m.box(x - .28, x + .28, -9, 1.5, 0, .3, bev=.05, skip='k')
            with m.use(METAL, (.7, .7, .7)):
                for x in (L * .2, L * .8): m.lathe([(.05, 0), (.03, 5), (.07, 5.05), (0, 5.2)], x, -.2, 1.4, 6)


def club(m, o, yaw):
    # black and white planters' club: verandah below, half-timbered gables above
    m.tint = (.84, .82, .76)
    BK = (.035, .028, .022)
    p = footprint(m, 108, o, yaw); x0, x1, z0, z1 = bounds(p)
    L, D = x1 - x0, z1 - z0
    floor(m, x0 - .4, x1 + .4, z0, z1 + .4, .2, (.45, .22, .14))
    n = 7; b = L / n
    with m.use(glow=.7):
        m.wall(x0, x1, .2, 3.4, z1 - 3.0, [(x0 + (i + .5) * b, .8, .2, 2.5, 'flat') for i in range(n)], .2)
        for i in range(n): m.window(x0 + (i + .5) * b, .8, .2, 2.5, 'flat', z1 - 3.15, BK, i % 2 == 0, rnd=.8)
        m.quad((x0, 3.35, z1), (x1, 3.35, z1), (x1, 3.35, z1 - 3), (x0, 3.35, z1 - 3), (0, -1, 0))
    with m.use(METAL, BK):
        for i in range(n + 1): m.box(x0 + i * b - .13, x0 + i * b + .13, .2, 3.4, z1 - .26, z1, bev=.02)
        m.box(x0, x1, 3.15, 3.45, z1 - .28, z1 + .03, bev=.02)
        for i in range(n):
            if i != n // 2: m.box(x0 + i * b, x0 + (i + 1) * b, .95, 1.05, z1 - .18, z1 - .08)
    for yaw2, ox, oz, W in ((0, 0, z1, L / 2), (pi, 0, z0, L / 2), (pi / 2, x1, (z0 + z1) / 2, D / 2), (-pi / 2, x0, (z0 + z1) / 2, D / 2)):
        with m.at(ox, 0, oz, yaw2):
            k = round(2 * W / b)
            ops = [(-W + (i + .5) * 2 * W / k, .75, 4.5, 5.7, 'flat') for i in range(k)]
            if yaw2: m.wall(-W, W, .2, 3.4, 0, [], .2)
            m.wall(-W, W, 3.4, 6.6, 0, ops, .2)
            for o_ in ops: m.window(o_[0], .75, 4.5, 5.7, 'flat', -.15, rnd=rnd.rand(), glow=.8, frame=BK)
            with m.use(METAL, BK):
                for y in (3.45, 4.35, 5.8, 6.5): m.box(-W, W, y - .08, y + .08, 0, .05, skip='klr')
                for i in range(2 * k + 1):
                    x = -W + i * W / k; m.box(x - .07, x + .07, 3.45, 4.35, 0, .05, skip='kbt')
                    if i % 2 == 0: m.box(x - .08, x + .08, 4.35, 6.5, 0, .05, skip='kbt')
    m.hip(x0, x1, z0, z1, 6.7, 4.0, .9, (.33, .11, .06))
    # three gables on the field side
    for gx in (-L * .33, 0, L * .33):
        w = 2.6
        m.poly([(gx - w, 6.6, z1 + .35), (gx + w, 6.6, z1 + .35), (gx, 9.4, z1 + .35)], (0, 0, 1))
        m.box(gx - w, gx + w, 6.4, 6.62, z1, z1 + .4)
        with m.use(METAL, BK):
            for x in (-1.6, -.8, 0, .8, 1.6): m.box(gx + x - .06, gx + x + .06, 6.6, 9.4 - abs(x) * 2.8 / w, z1 + .35, z1 + .4, skip='k')
        with m.use(TILE, (.33, .11, .06)):
            for sg in (-1, 1): m.quad((gx + sg * (w + .5), 6.35, z1 + .75), (gx + sg * (w + .5), 6.35, z1 - 3), (gx, 9.55, z1 - 3.5), (gx, 9.55, z1 + .75), (sg, 1, 0))
        with m.use(METAL, BK):
            for sg in (-1, 1): m.poly([(gx + sg * (w + .5), 6.1, z1 + .76), (gx + sg * (w + .5), 6.4, z1 + .76), (gx, 9.6, z1 + .76), (gx, 9.25, z1 + .76)], (0, 0, 1))
    with m.at(0, 0, 0): m.lathe([(.09, 0), (.05, 9), (.09, 9.05), (0, 9.2)], x0 - 3, z1 + 3, 0, 8)
    m.solid(x0, x1, 0, 9, z0, z1 - 3); m.solid(x0, x1, 3.4, 9, z1 - 3, z1); m.solid(x0, x1, 0, .2, z1 - 3, z1 + .4)


# ---------------------------------------------------------------- a Kinta river bridge, one side at a time
def bridge(m, sides):
    m.tint = (.70, .68, .62)
    for a, b in sides:
        a, b = np.array(a), np.array(b); L = float(np.linalg.norm(b - a)); d = (b - a) / L; n = 3; s = L / n
        with m.at(a[0], 0, a[1], math.atan2(-d[1], d[0])):
            # y = 0 is the pavement; the water lies 3.55 below
            ops = [((i + .5) * s, s / 2 - .8, -6.1, -3.1, 'seg') for i in range(n)]
            m.wall(0, L, -6.1, .02, .35, ops, 1.2)
            for o in ops: m.archi(*o, .35, .3, .1, key=True, impost=False)
            with m.use(tint=(.05, .05, .05)): m.quad((0, -6.1, -.84), (L, -6.1, -.84), (L, -.6, -.84), (0, -.6, -.84), (0, 0, 1))
            for i in range(n + 1):
                x = min(L - .8, max(.8, i * s))
                m.box(x - .8, x + .8, -6.1, -.5, .3, 1.1, bev=.08, skip='k'); m.lathe([(.8, 0), (.8, 1.9), (.55, 2.4), (0, 2.6)], x, 1.1, -4.6, 8, -pi / 2, pi / 2)
                m.box(x - .42, x + .42, 0, 1.5, -.42, .42, bev=.05, skip='b'); m.box(x - .52, x + .52, 1.5, 1.66, -.52, .52, bev=.04)
                post(m, x, 0, 1.66, 2.9)
            m.band([(0, .35), (L, .35)], -.45, .5, .25)
            with m.use(STONE, (.45, .42, .37)): m.quad((0, .025, .5), (L, .025, .5), (L, .025, -1.5), (0, .025, -1.5), (0, 1, 0))
            for i in range(n):
                x0, x1 = i * s + (.8 if i == 0 else 0) + .42, (i + 1) * s - (.8 if i == n - 1 else 0) - .42
                m.balustrade(x0, x1, .02, 0, 1.12, posts=False, depth=.3, step=.36)


# ---------------------------------------------------------------- station square
def square(m, o, yaw):
    """Forecourt: paths, clipped hedges, flower beds, benches and a plain white memorial."""
    PV = (.55, .47, .37)
    def ring(r0, r1, y, n=48):
        with m.use(STONE, PV):
            m.lathe([(r1, 0), (r1, y), (r0, y)], 0, 0, 0, n)
    ring(0, 9.5, .06)
    with m.use(STONE, (.36, .16, .11)): m.lathe([(8.9, .067), (8.4, .067)], 0, 0, 0, 48); m.lathe([(5.2, .067), (4.9, .067)], 0, 0, 0, 48)
    for x0, x1, z0, z1 in ((-2.2, 2.2, 9.2, 25), (-2.2, 2.2, -25, -9.2), (9.2, 48, -1.6, 1.6), (-48, -9.2, -1.6, 1.6)):
        with m.use(STONE, PV): m.box(x0, x1, -.1, .045, z0, z1, skip='b')
    # memorial: stepped plinth and tapering shaft
    m.tint = (.80, .79, .75)
    with m.use(STONE, (.62, .60, .56)):
        for w, h in ((3.4, .2), (2.8, .4), (2.2, .6)): m.box(-w, w, h - .2, h, -w, w, bev=.02, skip='b')
    m.box(-1.05, 1.05, .6, 2.5, -1.05, 1.05, bev=.05, skip='b'); m.cornice(rect(-1.05, 1.05, -1.05, 1.05), 2.5, .32, .24, closed=True)
    m.lathe([(1.0, 0), (.95, .35), (.76, .5), (.6, 3.9), (.72, 4.05), (.72, 4.2), (0, 4.7)], 0, 0, 2.82, 4, facet=True)
    with m.use(METAL, (.12, .10, .07)): m.box(-.62, .62, 1.05, 2.0, 1.05, 1.09, bev=.01, skip='k')
    m.solid(-1.2, 1.2, 0, 7.5, -1.2, 1.2); m.solid(-3.4, 3.4, 0, .2, -3.4, 3.4); m.solid(-2.2, 2.2, 0, .6, -2.2, 2.2)
    def hedge(x0, x1, z0, z1, h=.7):
        with m.use(LEAF, (.05, .115, .025)): m.box(x0, x1, 0, h, z0, z1, bev=.1, skip='b', cut=.8)
        m.solid(x0, x1, 0, h, z0, z1)
    def bed(x, z, r, col):
        m.lathe([(r, 0), (r, .28), (r - .18, .3), (r - .2, .2)], x, z, 0, 20)
        with m.use(LEAF, (.05, .10, .03)): m.lathe([(r - .2, .2), (r * .6, .45), (0, .6)], x, z, 0, 14)
        if m.hi:
            with m.use(LEAF, col):
                for i in range(110):
                    a, q = i * 2.399, math.sqrt((i + .5) / 110) * (r - .35); m.lathe([(.085, 0), (.07, .07), (0, .1)], x + sin(a) * q, z + cos(a) * q, .32 + .25 * (1 - q / r), 5)
        m.solid(x - r * .8, x + r * .8, 0, .4, z - r * .8, z + r * .8)
    for sx in (-1, 1):
        hedge(*sorted((sx * 3.0, sx * 3.8)), 11, 23); hedge(*sorted((sx * 3.0, sx * 3.8)), -22.5, -11)
        for sz in (-1, 1):
            hedge(*sorted((sx * 12, sx * 44)), *sorted((sz * 2.3, sz * 3.1)))
            bed(sx * 7.6, sz * 7.6, 1.5, [(.62, .05, .06), (.75, .42, .04)][(sx * sz + 1) // 2])
            bed(sx * 24, sz * 7.5, 1.8, (.55, .05, .22)); post(m, sx * 5.8, sz * 11.4); post(m, sx * 27, sz * 4.2)
            for px, pz in ((sx * 5.8, sz * 11.4), (sx * 27, sz * 4.2)): m.solid(px - .15, px + .15, 0, 3.5, pz - .15, pz + .15)


def letters(m, o, yaw):
    # knee-high town name facing the main road
    m.tint = (.86, .86, .84)
    H, w, t, d = 2.3, 1.5, .42, .5
    def bar(x0, x1, y0, y1): m.box(x0, x1, .35 + y0, .35 + y1, -d / 2, d / 2, bev=.03)
    with m.use(STONE, (.30, .28, .26)): m.box(-5, 5, -.2, .35, -.8, .8, bev=.04, skip='b')
    x = -4.1
    bar(x, x + t, 0, H); x += t + .7
    def bowl(x, y0, y1, full):
        n = 14 if m.hi else 8; r1, r0 = (y1 - y0) / 2, (y1 - y0) / 2 - t; cy = .35 + (y0 + y1) / 2
        for i in range(n):
            a, b = (i / n) * (2 * pi if full else pi), ((i + 1) / n) * (2 * pi if full else pi)
            f = lambda r, u, z: (x + sin(u) * r, cy + cos(u) * r, z)
            for z, sg in ((d / 2, 1), (-d / 2, -1)): m.poly([f(r0, a, z), f(r0, b, z), f(r1, b, z), f(r1, a, z)], (0, 0, sg))
            m.poly([f(r1, a, d / 2), f(r1, b, d / 2), f(r1, b, -d / 2), f(r1, a, -d / 2)], (sin((a + b) / 2), cos((a + b) / 2), 0)); m.poly([f(r0, a, d / 2), f(r0, b, d / 2), f(r0, b, -d / 2), f(r0, a, -d / 2)], (-sin((a + b) / 2), -cos((a + b) / 2), 0))
    bar(x, x + t, 0, H); bowl(x + t + .1, H * .42, H, False); bar(x + t, x + t + .12, H - t, H); bar(x + t, x + t + .12, H * .42, H * .42 + t); x += t + .1 + H * .29 + .55
    bowl(x + H / 2, 0, H, True); x += H + .5
    bar(x, x + t, 0, H); bar(x + w - t, x + w, 0, H); bar(x + t, x + w - t, H / 2 - t / 2, H / 2 + t / 2)
    m.solid(-5, 5, 0, 2.6, -.8, .8)


def frame(i, a, b, t=.5):
    # origin on edge a-b of a footprint, facing out of it
    P = B(i); A, C = np.array(P[a]), np.array(P[b]); u = (C - A) / np.linalg.norm(C - A); n = (u[1], -u[0])
    o = A + (C - A) * t
    return [float(o[0]), float(o[1])], math.atan2(n[0], n[1])


def places():
    out = {}
    u = np.array([-.4407, .8977]); n = np.array([.8977, .4407]); p19 = np.array(B(46)[19])
    o = p19 + u * 61.3 + n * 21.2
    S = (o.tolist(), math.atan2(n[0], n[1]))
    out['station'] = (station, *S, [46])
    q = o + n * 42 - u * 2
    out['square'] = (lambda m: square(m, None, 0), q.tolist(), S[1], [])
    out['letters'] = (lambda m: letters(m, None, 0), [-463, -52], 1.84, [])
    u = np.array(B(645)[1]) - np.array(B(645)[0]); u /= np.linalg.norm(u); v = np.array([-u[1], u[0]])
    o = np.array(B(645)[8]) + u * 4.8 - v * 22
    out['townhall'] = (townhall, o.tolist(), math.atan2(-u[0], -u[1]), [645])
    out['clock'] = (clock, [-256.1, -3.2], -.262, [])
    A, C = np.array(B(21)[0]), np.array(B(21)[1]); u = (C - A) / np.linalg.norm(C - A)
    out['mosque'] = (mosque, ((A + C) / 2).tolist(), math.atan2(u[1], -u[0]), [21, 22, 23, 24, 25, 26, 28])
    def gen(name, f, i, a, b, t=.5):
        o, y = frame(i, a, b, t)
        out[name] = (lambda m: f(m, o, y), o, y, [i])
    gen('pakistani', mosque_pakistani, 72, 1, 2); gen('panglima', mosque_panglima, 45, 7, 0); gen('indian', mosque_indian, 43, 3, 4)
    gen('court', court, 105, 11, 12); gen('bank_a', bank_a, 584, 0, 1); gen('bank_b', bank_b, 575, 1, 2); gen('club', club, 108, 3, 0)
    br = {'bridge_a': [((88.06, -159.04), (53.44, -171.01)), ((61.22, -143.78), (93.35, -140.51))], 'bridge_b': [((208.76, 262.11), (179.89, 253.99)), ((174.26, 273.17), (203.13, 281.29))], 'bridge_c': [((116.79, -525.12), (90.49, -539.54)), ((79.2, -518.81), (105.47, -504.34))]}
    for k, s in br.items():
        c = np.mean([p for q in s for p in q], 0)
        out[k] = (lambda m, s=[[np.subtract(p, c) for p in q] for q in s]: bridge(m, s), c.tolist(), 0, [])
    return out


def preview(name, arr, lo, d):
    import bpy
    from mathutils import Vector
    bpy.ops.wm.read_factory_settings(use_empty=True)
    P, N, C, K, I, ao = arr
    me = bpy.data.meshes.new(name); me.from_pydata([(p[0], -p[2], p[1]) for p in P], [], I.tolist())
    ca = me.color_attributes.new('c', 'BYTE_COLOR', 'POINT')
    col = np.hstack([np.where((K[:, 0] == GLASS)[:, None], .08, C) * (.25 + .75 * ao[:, None]), np.ones((len(P), 1))])
    ca.data.foreach_set('color', col.astype(np.float32).ravel())
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    s = bpy.context.scene; s.render.engine = 'BLENDER_WORKBENCH'; sh = s.display.shading
    sh.light, sh.color_type, sh.show_shadows, sh.show_cavity = 'STUDIO', 'VERTEX', True, True
    s.render.resolution_x, s.render.resolution_y = 1500, 850; s.view_settings.view_transform = 'Standard'
    s.world = bpy.data.worlds.new('w'); s.world.color = (.35, .5, .7); sh.background_type = 'WORLD'
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera = cam; cam.data.clip_end = 2000
    lo_, hi_ = P.min(0), P.max(0); size = float(max(hi_[0] - lo_[0], (hi_[1] - lo_[1]) * 1.7)); c = (lo_ + hi_) / 2
    F = hi_[2]
    shots = {'front': ((c[0] + size * .15, 1.8 + size * .06, F + size * .75), (c[0], hi_[1] * .42, F - 5)), 'near': ((c[0] - size * .12, 1.8, F + min(24, size * .5)), (c[0] + size * .03, min(8, hi_[1] * .45), F - 4)), 'above': ((c[0] + size * .7, hi_[1] * 1.6 + 8, F + size * .55), (c[0], hi_[1] * .3, c[2]))}
    for k, (a, b) in shots.items():
        a, b = Vector((a[0], -a[2], a[1])), Vector((b[0], -b[2], b[1]))
        cam.location = a; cam.rotation_euler = (b - a).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = 30
        s.render.filepath = os.path.join(d, f'{name}_{k}.png'); bpy.ops.render.render(write_still=True)


def main():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['all']
    view = a[a.index('--view') + 1] if '--view' in a else None
    fast = '--fast' in a
    L = places(); names = [n for n in a if n in L] or list(L)
    out = os.path.join(ROOT, 'public/assets/marks'); jf = os.path.join(ROOT, 'src/marks.json')
    J = json.load(open(jf)) if os.path.exists(jf) else {}
    for n in names:
        f, o, yaw, ids = L[n]; t = time.time(); arr = {}
        for lod in (0, 1):
            global rnd
            rnd = np.random.RandomState(sum(map(ord, n)))
            m = M(lod); f(m); P, N, C, K, I = m.arrays()
            ao = np.ones(len(P)) if fast else shade(P, N, I, 16, 5.0, -8 if n.startswith('bridge') else 0)
            arr[lod] = (P, N, C, K, I, ao)
            write_glb(os.path.join(out, n + ('_lo' if lod else '') + '.glb'), [(n + ('_lo' if lod else ''), P, N, C, K, I, ao)])
            if lod == 0:
                sol, sg, wl = m.solids, m.signs, m.walls; b = [P.min(0).tolist(), P.max(0).tolist()]
        J[n] = {'at': [round(v, 3) for v in o], 'yaw': round(yaw, 5), 'ids': ids, 'box': [[round(v, 2) for v in q] for q in b], 'solids': sol, 'signs': sg, 'walls': round(wl, 2)}
        print(n, f'{time.time() - t:.1f}s', 'solids', len(sol))
        if view: os.makedirs(view, exist_ok=True); preview(n, arr[0], arr[1], view)
    json.dump(J, open(jf, 'w'), separators=(',', ':'))


main()
