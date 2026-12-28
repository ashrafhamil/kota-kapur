# Small building kit for the landmarks: every shape is written straight into arrays, with a colour, a surface type and baked shade per corner.
# Local axes: x to the right as you face the front, y up, z out of the front.
import json, math, os, struct, sys
import numpy as np
from contextlib import contextmanager
pi, sin, cos = math.pi, math.sin, math.cos
# surface types, matched by src/landmarks.js
STUCCO, GLASS, LOUVRE, TILE, GOLD, STONE, TERRA, RUSTIC, LEAF, LAMP, RAILING, METAL, MOSAIC, GRASS = range(14)
WHITE = (0.80, 0.775, 0.715)


class M:
    def __init__(s, lod):
        s.lod, s.hi = lod, lod == 0
        s.P, s.N, s.C, s.K, s.I = [], [], [], [], []
        s.tint, s.type, s.glow = WHITE, STUCCO, 0.0
        s.X = [(0, 0, 0, 0)]
        s.solids, s.signs, s.walls = [], [], 0  # walls: height of a collider along the map footprint

    # ----- where and how to draw -----
    @contextmanager
    def at(s, x=0, y=0, z=0, yaw=0):
        s.X.append((x, y, z, yaw))
        yield
        s.X.pop()

    @contextmanager
    def use(s, type=None, tint=None, glow=None):
        o = (s.type, s.tint, s.glow)
        if type is not None: s.type = type
        if tint is not None: s.tint = tint
        if glow is not None: s.glow = glow
        yield
        s.type, s.tint, s.glow = o

    def tf(s, p, vec=False):
        x, y, z = p
        for ox, oy, oz, a in reversed(s.X):
            c, n = cos(a), sin(a)
            x, z = c * x + n * z, -n * x + c * z
            if not vec: x, y, z = x + ox, y + oy, z + oz
        return (x, y, z)

    def solid(s, x0, x1, y0, y1, z0, z1):
        if not s.hi: return
        p, a = s.tf(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)), sum(q[3] for q in s.X)
        s.solids.append([round(v, 3) for v in (*p, abs(x1 - x0) / 2, abs(y1 - y0) / 2, abs(z1 - z0) / 2, a)])

    def sign(s, n, x, y, z, w, h):
        # line n of the lettering sheet drawn by src/landmarks.js, centred here
        if s.hi: s.signs.append([n, *(round(v, 3) for v in s.tf((x, y, z))), w, h, sum(q[3] for q in s.X)])

    # ----- faces -----
    def poly(s, pts, hint=None, normals=None, uv=None):
        # a convex face; `hint` is roughly the way it looks
        pts = [tuple(p) for p in pts]
        a = np.array(pts, float)
        n = np.zeros(3)
        for i in range(len(a)):
            n += np.cross(a[i] - a[0], a[(i + 1) % len(a)] - a[0])
        L = np.linalg.norm(n)
        if L < 1e-7: return
        n /= L
        if hint is not None and np.dot(n, hint) < 0:
            pts, n = pts[::-1], -n
            normals = normals[::-1] if normals else None
            uv = uv[::-1] if uv else None
        k = len(s.P)
        for i, p in enumerate(pts):
            s.P.append(s.tf(p))
            s.N.append(s.tf(normals[i] if normals else n, True))
            s.C.append(s.tint)
            u = uv[i] if uv else (0, 0)
            s.K.append((s.type, s.glow, u[0], u[1]))
        for i in range(1, len(pts) - 1): s.I.append((k, k + i, k + i + 1))

    def quad(s, a, b, c, d, hint=None, cut=3.0, uv=None):
        # big flat quads are cut up so baked shade has somewhere to live
        A, B, C, D = (np.array(q, float) for q in (a, b, c, d))
        if not s.hi: cut = 12
        nu = max(1, min(40, math.ceil(max(np.linalg.norm(B - A), np.linalg.norm(C - D)) / cut)))
        nv = max(1, min(40, math.ceil(max(np.linalg.norm(D - A), np.linalg.norm(C - B)) / cut)))
        if uv: nu = nv = 1
        g = lambda u, v: (A * (1 - u) + B * u) * (1 - v) + (D * (1 - u) + C * u) * v
        for i in range(nu):
            for j in range(nv):
                s.poly([g(i / nu, j / nv), g((i + 1) / nu, j / nv), g((i + 1) / nu, (j + 1) / nv), g(i / nu, (j + 1) / nv)], hint, uv=uv)

    def box(s, x0, x1, y0, y1, z0, z1, bev=0, skip='', cut=3.0):
        # skip: any of l r (x) b t (y) k f (z)
        if x0 > x1: x0, x1 = x1, x0
        if z0 > z1: z0, z1 = z1, z0
        e = bev if s.hi else 0
        F = {'l': (0, -1), 'r': (0, 1), 'b': (1, -1), 't': (1, 1), 'k': (2, -1), 'f': (2, 1)}
        lo, hi = (x0, y0, z0), (x1, y1, z1)
        for k, (ax, sg) in F.items():
            if k in skip: continue
            o = [i for i in range(3) if i != ax]
            q = []
            for su, sv in ((0, 0), (1, 0), (1, 1), (0, 1)):
                p = [0, 0, 0]
                p[ax] = hi[ax] if sg > 0 else lo[ax]
                p[o[0]] = hi[o[0]] - e if su else lo[o[0]] + e
                p[o[1]] = hi[o[1]] - e if sv else lo[o[1]] + e
                q.append(p)
            h = [0, 0, 0]; h[ax] = sg
            s.quad(*q, hint=h, cut=cut)
        if not e: return
        # rounded edges: each side of the bevel keeps the normal of the face beside it
        for ax in range(3):
            o = [i for i in range(3) if i != ax]
            for sa in (-1, 1):
                for sb in (-1, 1):
                    q, nn = [], []
                    for end, side in ((0, 0), (1, 0), (1, 1), (0, 1)):
                        p = [0, 0, 0]
                        p[ax] = hi[ax] - e if end else lo[ax] + e
                        A = hi[o[0]] if sa > 0 else lo[o[0]]
                        B = hi[o[1]] if sb > 0 else lo[o[1]]
                        n = [0, 0, 0]
                        if side == 0: p[o[0]], p[o[1]] = A, B - sb * e; n[o[0]] = sa
                        else: p[o[0]], p[o[1]] = A - sa * e, B; n[o[1]] = sb
                        q.append(p); nn.append(n)
                    h = [0, 0, 0]; h[o[0]], h[o[1]] = sa, sb
                    s.poly(q, h, nn)

    # ----- mouldings -----
    def sweep(s, prof, path, closed=False, y=0):
        # prof: [(out, up)] from the bottom; path: [(x, z)] with the outside on the +z side when running towards +x
        n = len(path)
        O = []
        for i in range(n):
            d = []
            for a, b in ((i - 1, i), (i, i + 1)):
                if closed or (a >= 0 and b < n):
                    q = np.subtract(path[b % n], path[a % n]); q = q / (np.linalg.norm(q) or 1)
                    d.append(np.array([-q[1], q[0]]))
            if len(d) == 1: O.append(d[0])
            else:
                m = d[0] + d[1]; m /= np.linalg.norm(m) or 1
                O.append(m / max(0.35, float(np.dot(m, d[0]))))
        at = lambda i, q: (path[i % n][0] + O[i % n][0] * q[0], y + q[1], path[i % n][1] + O[i % n][1] * q[0])
        for i in range(n if closed else n - 1):
            q = np.subtract(path[(i + 1) % n], path[i]); L = np.linalg.norm(q)
            if L < 1e-6: continue
            out = (-q[1] / L, q[0] / L)
            for a, b in zip(prof, prof[1:]):
                dy, do = b[1] - a[1], b[0] - a[0]
                h = (out[0] * dy, -do, out[1] * dy)
                s.quad(at(i, a), at(i + 1, a), at(i + 1, b), at(i, b), h, cut=3.2)
        if not closed:
            for i, sg in ((0, -1), (n - 1, 1)):
                q = np.subtract(path[1], path[0]) if i == 0 else np.subtract(path[-1], path[-2])
                c = at(i, (0, (prof[0][1] + prof[-1][1]) / 2))
                for a, b in zip(prof, prof[1:]): s.poly([c, at(i, a), at(i, b)], (sg * q[0], 0, sg * q[1]))

    def cornice(s, path, y, h=0.7, out=0.55, closed=False):
        p = [(0, 0), (.12, 0), (.12, .16), (.3, .30), (.34, .42), (.62, .46), (.95, .5), (1, .58), (1, .86), (.9, 1), (0, 1.04)] if s.hi else [(0, 0), (.3, .4), (1, .5), (1, .95), (0, 1.04)]
        s.sweep([(a * out, b * h) for a, b in p], path, closed, y)
        # dentils under the overhang
        if s.hi and h > .5:
            n = len(path)
            for i in range(n if closed else n - 1):
                a, b = np.array(path[i], float), np.array(path[(i + 1) % n], float)
                L = np.linalg.norm(b - a)
                if L < 1: continue
                d = (b - a) / L
                k = int(L / .62)
                for j in range(k):
                    c = a + d * (j + .5) * L / k
                    with s.at(c[0], y, c[1], math.atan2(-d[1], d[0])): s.box(-.14, .14, h * .28, h * .46, out * .3, out * .58, skip='kt')

    def band(s, path, y, h=0.25, out=0.12, closed=False):
        s.sweep([(0, 0), (out * .7, 0), (out, h * .3), (out, h * .8), (out * .8, h), (0, h)] if s.hi else [(0, 0), (out, h * .3), (out, h), (0, h)], path, closed, y)

    # ----- turned shapes -----
    def lathe(s, prof, x=0, z=0, y=0, n=16, a0=0.0, a1=2 * pi, crease=0.75, facet=False, lobes=0, deep=0.0):
        if not s.hi: n = max(5 if a1 - a0 > 6 else 3, n * 2 // 5 if not facet else min(n, 12))
        if facet: a0, a1 = a0 - pi / n, a1 - pi / n
        seg = []
        for a, b in zip(prof, prof[1:]):
            L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
            seg.append(((b[1] - a[1]) / L, -(b[0] - a[0]) / L))
        def nrm(i, k):
            j = i + k
            o = seg[i]
            if 0 <= j < len(seg):
                q = seg[j]
                if o[0] * q[0] + o[1] * q[1] > crease:
                    m = (o[0] + q[0], o[1] + q[1]); L = math.hypot(*m) or 1
                    return (m[0] / L, m[1] / L)
            return o
        R = lambda r, a: r * (1 - deep * abs(sin(a * lobes / 2)) ** .7) if lobes else r
        for i in range(len(seg)):
            (r0, y0), (r1, y1) = prof[i], prof[i + 1]
            n0, n1 = nrm(i, -1), nrm(i, 1)
            for j in range(n):
                a, b = a0 + (a1 - a0) * j / n, a0 + (a1 - a0) * (j + 1) / n
                m = (a + b) / 2
                p = lambda r, yy, t: (x + sin(t) * R(r, t), y + yy, z + cos(t) * R(r, t))
                v = lambda q, t: (sin(t) * q[0], q[1], cos(t) * q[0])
                t0, t1 = (m, m) if facet else (a, b)
                P = [p(r0, y0, a), p(r0, y0, b), p(r1, y1, b), p(r1, y1, a)]
                Q = [v(n0, t0), v(n0, t1), v(n1, t1), v(n1, t0)]
                if r1 < 1e-6: P, Q = P[:3], Q[:3]
                elif r0 < 1e-6: P, Q = [P[0], P[2], P[3]], [Q[0], Q[2], Q[3]]
                s.poly(P, v(seg[i], m), Q)

    def column(s, x, z, y, h, r, style='doric', n=14):
        n = min(n, 12) if r > .3 else min(n, 9)
        if not s.hi and style == 'thin': return
        if not s.hi: return s.lathe([(r * 1.15, 0), (r * .95, h)], x, z, y, 4, facet=True)
        cap = r * 1.9 if style != 'thin' else r * 1.5
        s.box(x - r * 1.45, x + r * 1.45, y, y + r * .5, z - r * 1.45, z + r * 1.45, bev=.02, skip='b')
        if s.hi:
            pr = [(r * 1.38, r * .5), (r * 1.38, r * .75), (r * 1.08, r * .95), (r, r * 1.25), (r * .97, h * .45), (r * .86, h - cap), (r * .99, h - cap + .06), (r * .87, h - cap + .12), (r * .87, h - r * .95), (r * 1.25, h - r * .5)] if r > .2 else [(r * 1.38, r * .5), (r, r * 1.2), (r * .87, h - r), (r * 1.25, h - r * .5)]
        s.lathe(pr, x, z, y, n)
        s.box(x - r * 1.35, x + r * 1.35, y + h - r * .5, y + h, z - r * 1.35, z + r * 1.35, bev=.02)
        if style == 'ionic' and s.hi:
            # scrolls at the four corners of the capital
            for sx in (-1, 1):
                for i in range(7):
                    a, b = i * 2 * pi / 7, (i + 1) * 2 * pi / 7
                    q, cy = r * .5, y + h - r * .85
                    f = lambda t, zz: (x + sx * r * 1.1 + cos(t) * q, cy + sin(t) * q, z + zz)
                    w = r * 1.25
                    s.poly([f(a, -w), f(b, -w), f(b, w), f(a, w)], (cos(a), sin(a), 0), [(cos(a), sin(a), 0), (cos(b), sin(b), 0), (cos(b), sin(b), 0), (cos(a), sin(a), 0)])
                    for sz in (-1, 1): s.poly([(x + sx * r * 1.1, cy, z + sz * (w + .03)), f(a, sz * w), f(b, sz * w)], (0, 0, sz))

    # ----- walls with openings -----
    def curve(s, w, spring, kind, n=None):
        n = n or ((12 if w > 1.2 else 10) if s.hi else 5 if w > .9 else 4)
        if kind == 'flat': return [(-w, spring), (w, spring)]
        if kind == 'seg':
            r = w * 1.25; c = spring - math.sqrt(r * r - w * w); t = math.asin(w / r)
            return [(r * sin(-t + 2 * t * i / n), c + r * cos(-t + 2 * t * i / n)) for i in range(n + 1)]
        if kind == 'point':
            # two arcs meeting in a point
            r, o = w * 1.5, []
            t = math.acos((r - w) / r); m = n // 2
            for i in range(m + 1): o.append((-w + r - r * cos(t * i / m), spring + r * sin(t * i / m)))
            return o + [(-a, b) for a, b in o[-2::-1]]
        return [(-w * cos(pi * i / n), spring + w * sin(pi * i / n)) for i in range(n + 1)]

    def rise(s, w, spring, kind): return max(b for _, b in s.curve(w, spring, kind))

    def wall(s, x0, x1, y0, y1, z, ops=(), thick=.4, back=False):
        # ops: (centre, half width, sill, spring, kind). Faces +z; `back` also draws the far side.
        for zz, sg in ((z, 1), (z - thick, -1)) if back else ((z, 1),):
            x = x0
            for cx, w, sill, spring, kind in sorted(ops):
                s.quad((x, y0, zz), (cx - w, y0, zz), (cx - w, y1, zz), (x, y1, zz), (0, 0, sg))
                if sill > y0 + .01: s.quad((cx - w, y0, zz), (cx + w, y0, zz), (cx + w, sill, zz), (cx - w, sill, zz), (0, 0, sg))
                c = s.curve(w, spring, kind)
                top = max(b for _, b in c)
                for (a, b), (d, e) in zip(c, c[1:]):
                    s.poly([(cx + a, b, zz), (cx + d, e, zz), (cx + d, top + .02, zz), (cx + a, top + .02, zz)], (0, 0, sg))
                if y1 > top + .03: s.quad((cx - w, top + .02, zz), (cx + w, top + .02, zz), (cx + w, y1, zz), (cx - w, y1, zz), (0, 0, sg))
                x = cx + w
            s.quad((x, y0, zz), (x1, y0, zz), (x1, y1, zz), (x, y1, zz), (0, 0, sg))
        for cx, w, sill, spring, kind in ops:
            for sx in (-1, 1): s.quad((cx + sx * w, sill, z), (cx + sx * w, sill, z - thick), (cx + sx * w, spring, z - thick), (cx + sx * w, spring, z), (-sx, 0, 0))
            c = s.curve(w, spring, kind)
            for (a, b), (d, e) in zip(c, c[1:]):
                n = (e - b, -(d - a)); s.poly([(cx + a, b, z), (cx + d, e, z), (cx + d, e, z - thick), (cx + a, b, z - thick)], (n[0], n[1], 0))
            if sill > y0 + .01: s.quad((cx - w, sill, z), (cx + w, sill, z), (cx + w, sill, z - thick), (cx - w, sill, z - thick), (0, 1, 0))

    def archi(s, cx, w, sill, spring, kind, z, t=.22, out=.09, key=True, impost=True):
        # raised moulding around an opening
        if not s.hi: return
        c = [(cx + a, b) for a, b in s.curve(w, spring, kind)]
        path = ([(cx - w, sill)] if sill < spring - .05 and not impost else []) + c + ([(cx + w, sill)] if sill < spring - .05 and not impost else [])
        off = []
        for i, p in enumerate(path):
            a, b = path[max(0, i - 1)], path[min(len(path) - 1, i + 1)]
            d = (b[0] - a[0], b[1] - a[1]); L = math.hypot(*d) or 1
            k = 1.35 if kind == 'flat' and 0 < i < len(path) - 1 else 1
            off.append((-d[1] / L * k, d[0] / L * k))
        for i in range(len(path) - 1):
            p, q, a, b = path[i], path[i + 1], off[i], off[i + 1]
            f = lambda v, o, k, zz: (v[0] + o[0] * k, v[1] + o[1] * k, zz)
            s.poly([f(p, a, 0, z + out), f(q, b, 0, z + out), f(q, b, t, z + out), f(p, a, t, z + out)], (0, 0, 1))
            s.poly([f(p, a, t, z + out), f(q, b, t, z + out), f(q, b, t, z), f(p, a, t, z)], (a[0], a[1], 0))
            s.poly([f(p, a, 0, z + out), f(q, b, 0, z + out), f(q, b, 0, z), f(p, a, 0, z)], (-a[0], -a[1], 0))
        if impost and kind != 'flat':
            for sx in (-1, 1): s.box(cx + sx * w - .03, cx + sx * (w + t + .1), spring - .16, spring + .04, z - .02, z + out + .05, bev=.015, skip='k')
        if key and s.hi:
            top = s.rise(w, spring, kind)
            s.poly([(cx - .11, top - .04, z + out + .06), (cx + .11, top - .04, z + out + .06), (cx + .17, top + t + .1, z + out + .1), (cx - .17, top + t + .1, z + out + .1)], (0, 0, 1))
            for sx in (-1, 1): s.poly([(cx + sx * .11, top - .04, z), (cx + sx * .11, top - .04, z + out + .06), (cx + sx * .17, top + t + .1, z + out + .1), (cx + sx * .17, top + t + .1, z)], (sx, 0, 0))
            s.poly([(cx - .17, top + t + .1, z), (cx + .17, top + t + .1, z), (cx + .17, top + t + .1, z + out + .1), (cx - .17, top + t + .1, z + out + .1)], (0, 1, 0))
            s.poly([(cx - .11, top - .04, z), (cx + .11, top - .04, z), (cx + .11, top - .04, z + out + .06), (cx - .11, top - .04, z + out + .06)], (0, -1, 0))

    def panel(s, cx, w, sill, spring, kind, z, type, tint, glow=0):
        # a flat sheet in the shape of the opening; carries its own 0..1 coordinates for the shader
        top = s.rise(w, spring, kind)
        c = s.curve(w, spring, kind)
        uv = lambda x, y: (min(1, max(0, (x + w) / (2 * w))), min(1, max(0, (y - sill) / (top - sill))))
        with s.use(type, tint, glow):
            if kind == 'flat': s.poly([(cx - w, sill, z), (cx + w, sill, z), (cx + w, spring, z), (cx - w, spring, z)], (0, 0, 1), uv=[(0, 0), (1, 0), (1, 1), (0, 1)])
            else:
                pts = [(-w, sill), (w, sill)] + [(a, b) for a, b in c[::-1]]
                s.poly([(cx + a, b, z) for a, b in pts], (0, 0, 1), uv=[uv(*q) for q in pts])

    def window(s, cx, w, sill, spring, kind, z, timber=(.10, .075, .05), shutters=False, glow=.6, rnd=.5, frame=(.62, .60, .55)):
        # glazed opening with a real frame, or louvred leaves
        top = s.rise(w, spring, kind)
        if shutters:
            s.panel(cx, w, sill, spring, kind, z, LOUVRE, timber)
            if s.hi:
                with s.use(METAL, tuple(v * .8 for v in timber)):
                    for x in (-w, 0, w): s.box(cx + max(-w, min(w - .07, x - .035)), cx + max(-w + .07, min(w, x + .035)), sill, spring if x else top, z, z + .06, skip='kb')
                    s.box(cx - w, cx + w, spring - .05, spring + .05, z, z + .07, skip='klr')
            return
        s.panel(cx, w, sill, spring, kind, z, GLASS, (rnd, .5, .5), glow)
        if s.hi:
            with s.use(METAL, frame):
                k = 2 if w < 1.0 else 4
                for i in range(1, k):
                    x = cx - w + 2 * w * i / k
                    s.box(x - .03, x + .03, sill, spring, z, z + .06, skip='kb')
                for y in ([sill + .04, spring - .03] + ([(sill + spring) / 2] if spring - sill > 1.6 else [])): s.box(cx - w, cx + w, y - .035, y + .035, z, z + .05, skip='klr')
                for sx in (-1, 1): s.box(cx + sx * w, cx + sx * (w - .07), sill, spring, z, z + .07, skip='kb')

    # ----- balusters, roofs, domes -----
    def balustrade(s, x0, x1, y, z, h=.95, posts=True, depth=.22, step=.34):
        s.box(x0, x1, y, y + .14, z - depth / 2, z + depth / 2, skip='b')
        s.box(x0, x1, y + h - .15, y + h, z - depth / 2 - .04, z + depth / 2 + .04, bev=.025)
        L = x1 - x0
        n = max(1, int(L / step))
        if not s.hi:
            with s.use(RAILING):
                for zz, sg in ((z + .05, 1), (z - .05, -1)): s.poly([(x0, y + .14, zz), (x1, y + .14, zz), (x1, y + h - .15, zz), (x0, y + h - .15, zz)], (0, 0, sg))
        else:
            H = h - .29
            for i in range(n): s.lathe([(.08, 0), (.05, .1 * H), (.09, .34 * H), (.042, .74 * H), (.08, H)], x0 + (i + .5) * L / n, z, y + .14, 5, crease=.3)
        if posts:
            for x in (x0, x1): s.box(x - .2, x + .2, y, y + h + .1, z - .2, z + .2, bev=.03, skip='b')

    def balus(s, path, y, h=.95, closed=False, bay=4.5, step=.46):
        n = len(path)
        for i in range(n if closed else n - 1):
            a, b = np.array(path[i], float), np.array(path[(i + 1) % n], float)
            L = np.linalg.norm(b - a)
            if L < .5: continue
            d = (b - a) / L
            k = max(1, round(L / bay))
            with s.at(a[0], 0, a[1], math.atan2(-d[1], d[0])):
                for j in range(k): s.balustrade(j * L / k, (j + 1) * L / k, y, 0, h, step=step)

    def urn(s, x, z, y, k=1.0):
        if not s.hi: return
        s.lathe([(.16 * k, 0), (.2 * k, .05 * k), (.07 * k, .16 * k), (.24 * k, .4 * k), (.26 * k, .55 * k), (.16 * k, .66 * k), (.2 * k, .7 * k), (.05 * k, .9 * k), (0, 1.1 * k)], x, z, y, 8)

    def finial(s, x, z, y, k=1.0, tint=(.75, .52, .16)):
        with s.use(GOLD, tint):
            s.lathe([(.16 * k, 0), (.05 * k, .3 * k), (.21 * k, .48 * k), (.05 * k, .72 * k), (.12 * k, .92 * k), (.03 * k, 1.08 * k), (0, 1.9 * k)] if s.hi else [(.14 * k, 0), (.12 * k, .9 * k), (0, 1.9 * k)], x, z, y, 7)

    def dome(s, x, z, y, R, kind='hemi', n=32, lobes=0, deep=.03, fin=True, type=None, tint=None):
        if kind == 'onion': pr = [(.93, 0), (1.0, .1), (1.05, .28), (1.03, .46), (.92, .66), (.72, .87), (.46, 1.05), (.22, 1.2), (.08, 1.34), (.03, 1.45)]
        elif kind == 'point': pr = [(1.0, 0), (1.01, .18), (.97, .38), (.87, .60), (.70, .81), (.48, .98), (.26, 1.10), (.10, 1.19), (.04, 1.25)]
        else: pr = [(cos(t), sin(t)) for t in (np.linspace(0, 1.52, 11 if s.hi else 6))]
        with s.use(type, tint): s.lathe([(a * R, b * R) for a, b in pr], x, z, y, n, lobes=lobes, deep=deep, crease=.6)
        if fin: s.finial(x, z, y + pr[-1][1] * R - .04 * R, max(.45, R * .28))

    def chhatri(s, x, z, y, r=1.1, h=2.2, n=8, kind='onion', tint=None, type=None):
        # small domed kiosk on slim columns
        if not s.hi: n = min(n, 6)
        s.lathe([(r * 1.25, 0), (r * 1.25, .22), (r * 1.12, .3), (0, .3)], x, z, y, n, facet=True)
        for i in range(n):
            a = (i + .5) * 2 * pi / n
            px, pz = x + sin(a) * r, z + cos(a) * r
            s.lathe([(r * .13, 0), (r * .085, h * .14), (r * .08, h * .78), (r * .15, h * .86)] if s.hi else [(r * .1, 0), (r * .1, h * .8)], px, pz, y + .3, 5)
        # little pointed arches between them
        w = r * sin(pi / n) * .98
        for i in range(n):
            with s.at(x, y + .3, z, i * 2 * pi / n): s.wall(-w * 1.02, w * 1.02, h * .62, h, r * cos(pi / n) + .06, [(0, w * .78, h * .62, h * .66, 'point')] if s.hi else [], .12, back=s.hi)
        s.lathe([(r * 1.02, h - .02), (r * 1.42, h - .1), (r * 1.42, h), (r * 1.06, h + .16), (r * 1.02, h + .3), (r * .9, h + .36)], x, z, y + .3, n if s.hi else 8, facet=True)
        s.dome(x, z, y + .3 + h + .32, r * .92, kind, 14, fin=s.hi, tint=tint, type=type)

    def hip(s, x0, x1, z0, z1, y, h, over=.6, tint=(.36, .13, .075)):
        x0, x1, z0, z1 = x0 - over, x1 + over, z0 - over, z1 + over
        lx, lz = x1 - x0, z1 - z0
        k = min(lx, lz) / 2
        with s.use(TILE, tint):
            if lx > lz: r0, r1 = (x0 + k, y + h, z0 + k), (x1 - k, y + h, z0 + k)
            else: r0, r1 = (x0 + k, y + h, z0 + k), (x0 + k, y + h, z1 - k)
            c = [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)]
            if lx > lz:
                s.quad(c[3], c[2], r1, r0, (0, 1, 0), 3); s.quad(c[1], c[0], r0, r1, (0, 1, 0), 3)
                s.poly([c[0], c[3], r0], (0, 1, 0)); s.poly([c[2], c[1], r1], (0, 1, 0))
            else:
                s.quad(c[0], c[3], r1, r0, (0, 1, 0), 3); s.quad(c[2], c[1], r0, r1, (0, 1, 0), 3)
                s.poly([c[1], c[0], r0], (0, 1, 0)); s.poly([c[3], c[2], r1], (0, 1, 0))
        s.box(x0, x1, y - .18, y, z0, z1, skip='t')
        if s.hi:
            with s.use(TILE, tuple(v * .8 for v in tint)): s.box(r0[0] - .1, r1[0] + .1, r0[1] - .12, r0[1] + .12, r0[2] - .1, r1[2] + .1)

    def pediment(s, x0, x1, y, z, h, depth=.5, out=.45, open_=False, disc=True):
        m = (x0 + x1) / 2
        s.poly([(x0, y, z), (x1, y, z), (m, y + h, z)], (0, 0, 1))
        if not open_: s.cornice([(x0, z), (x1, z)], y - .05, .42, out * .8)
        L = math.hypot(m - x0, h); d = ((m - x0) / L, h / L)
        for sx in (-1, 1):
            e = x0 if sx < 0 else x1
            pr = [(0, 0), (out * .4, 0), (out * .5, .18), (out, .26), (out, .46), (0, .5)]
            for (o0, u0), (o1, u1) in zip(pr, pr[1:]):
                t0 = -out; t1 = L + .0
                A = lambda t, u, o: (e - sx * (d[0] * t - d[1] * u), y + d[1] * t + d[0] * u, z + o)
                end = lambda u: t1 + u * d[1] / d[0]
                s.quad(A(t0, u0, o0), A(end(u0), u0, o0), A(end(u1), u1, o1), A(t0, u1, o1), (0, (o0 - o1) + .001 + (1 if u1 > .47 else 0), u1 - u0 + .001))
            # roof slab behind
            A = lambda t, u, zz: (e - sx * (d[0] * t - d[1] * u), y + d[1] * t + d[0] * u, zz)
            s.quad(A(-out, .5, z), A(L + .5 * d[1] / d[0], .5, z), A(L + .5 * d[1] / d[0], .5, z - depth), A(-out, .5, z - depth), (sx * d[1], d[0], 0))
        s.poly([(x0, y, z - depth), (x1, y, z - depth), (m, y + h + .5, z - depth)], (0, 0, -1))
        if disc and s.hi:
            for i in range(20):
                a, b = i * pi / 10, (i + 1) * pi / 10
                r0, r1, c = h * .17, h * .24, y + h * .4
                g = lambda r, t, zz: (m + sin(t) * r, c + cos(t) * r, zz)
                s.poly([g(r0, a, z + .08), g(r0, b, z + .08), g(r1, b, z + .08), g(r1, a, z + .08)], (0, 0, 1))
                s.poly([g(r1, a, z + .08), g(r1, b, z + .08), g(r1, b, z), g(r1, a, z)], (sin(a), cos(a), 0))

    def swanneck(s, x0, x1, y, z, h, out=.4, seg=10):
        # broken round pediment with a ball between the two halves
        w = (x1 - x0) / 2; m = (x0 + x1) / 2
        for sx in (-1, 1):
            pt = [(m + sx * w * (1 - i / seg * .72), y + h * .8 * sin(i / seg * .72 * pi / 2)) for i in range(seg + 1)]
            for a, b in zip(pt, pt[1:]):
                for (o0, u0), (o1, u1) in zip([(0, 0), (out * .5, .05), (out, .2), (out, .38), (0, .44)], [(out * .5, .05), (out, .2), (out, .38), (0, .44)]):
                    s.poly([(a[0], a[1] + u0, z + o0), (b[0], b[1] + u0, z + o0), (b[0], b[1] + u1, z + o1), (a[0], a[1] + u1, z + o1)], (0, 1 if u1 > .4 else (o0 - o1), u1 - u0))
                s.poly([(a[0], y, z), (b[0], y, z), (b[0], b[1] + .05, z), (a[0], a[1] + .05, z)], (0, 0, 1))
                s.poly([(a[0], y, z - .3), (b[0], y, z - .3), (b[0], b[1] + .44, z - .3), (a[0], a[1] + .44, z - .3)], (0, 0, -1))
                s.poly([(a[0], a[1] + .44, z), (b[0], b[1] + .44, z), (b[0], b[1] + .44, z - .3), (a[0], a[1] + .44, z - .3)], (0, 1, 0))
            e = pt[-1]
            s.poly([(e[0], y, z), (e[0], e[1] + .44, z), (e[0], e[1] + .44, z - .3), (e[0], y, z - .3)], (-sx, 0, 0))
        s.box(m - .3, m + .3, y, y + h * .7, z - .3, z + .05, bev=.03, skip='b'); s.urn(m, z - .12, y + h * .7, 1.1)

    # ----- finishing -----
    def arrays(s):
        return np.array(s.P, np.float64), np.array(s.N, np.float64), np.array(s.C, np.float64), np.array(s.K, np.float64), np.array(s.I, np.int64)


def shade(P, N, I, rays=20, D=5.0, ground=0.0):
    """How open each corner is to the sky, 0..1."""
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    g = [(-900, ground, -900), (900, ground, -900), (900, ground, 900), (-900, ground, 900)]
    n = len(P)
    t = BVHTree.FromPolygons([tuple(p) for p in P] + g, [tuple(f) for f in I] + [(n, n + 1, n + 2), (n, n + 2, n + 3)], epsilon=0)
    # measure a little way in from the corner, or a sunk panel turns black because all its corners touch the frame
    cen, cnt = np.zeros_like(P, dtype=float), np.zeros(n)
    mid = P[I].mean(1)
    for j in range(3): np.add.at(cen, I[:, j], mid); np.add.at(cnt, I[:, j], 1)
    d = cen / np.maximum(1, cnt)[:, None] - P
    P = P + d * np.minimum(.45, .8 / np.maximum(1e-6, np.linalg.norm(d, axis=1)))[:, None]
    key = np.round(np.hstack([P * 50, N * 6])).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = np.asarray(inv).reshape(-1)
    out = np.empty(len(first))
    ga = pi * (3 - math.sqrt(5))
    H = [(math.sqrt((i + .5) / rays) * cos(i * ga), math.sqrt((i + .5) / rays) * sin(i * ga), math.sqrt(1 - (i + .5) / rays)) for i in range(rays)]
    ray = t.ray_cast
    for k, i in enumerate(first):
        nn = Vector(N[i]).normalized()
        a = Vector((0, 1, 0)) if abs(nn.y) < .9 else Vector((1, 0, 0))
        tx = nn.cross(a).normalized(); ty = nn.cross(tx)
        o = Vector(P[i]) + nn * .035
        s = 0.0
        for h in H:
            q = ray(o, tx * h[0] + ty * h[1] + nn * h[2], D)
            if q[3] is not None: s += 1 - q[3] / D * .8
        out[k] = 1 - s / rays
    return out[inv]


def write_glb(path, nodes):
    """nodes: [(name, P, N, C, K, I, ao)]. Positions are 16-bit in a uniformly scaled node, which src/assets.js can read."""
    blob, views, accs, meshes, N_ = bytearray(), [], [], [], []

    def add(a, comp, typ, target, norm=False, mm=False):
        while len(blob) % 4: blob.append(0)
        o = len(blob); blob.extend(a.tobytes())
        v = {'buffer': 0, 'byteOffset': o, 'byteLength': a.nbytes, 'target': target}
        if target == 34962: v['byteStride'] = a.shape[1] * a.itemsize
        views.append(v)
        c = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(a), 'type': typ}
        if norm: c['normalized'] = True
        if mm: c['min'], c['max'] = a[:, :3].min(0).tolist(), a[:, :3].max(0).tolist()
        accs.append(c)
        return len(accs) - 1
    for name, P, N, C, K, I, ao in nodes:
        c = (P.min(0) + P.max(0)) / 2; k = float(np.abs(P - c).max()) / 32000
        p = np.round((P - c) / k).astype(np.int16)
        n = np.round(np.clip(N / np.maximum(1e-9, np.linalg.norm(N, axis=1, keepdims=True)), -1, 1) * 127).astype(np.int8)
        col = np.round(np.clip(np.hstack([np.sqrt(np.clip(C, 0, 1)), ao[:, None]]), 0, 1) * 255).astype(np.uint8)
        mk = np.round(np.stack([K[:, 0], K[:, 1] * 255, K[:, 2] * 255, K[:, 3] * 255], 1)).astype(np.uint8)
        row = np.hstack([p.astype(np.int32), n, col, mk])
        _, first, inv = np.unique(row, axis=0, return_index=True, return_inverse=True)
        ix = np.asarray(inv).reshape(-1)[I]
        ix = ix[(ix[:, 0] != ix[:, 1]) & (ix[:, 1] != ix[:, 2]) & (ix[:, 0] != ix[:, 2])]
        pad = lambda a: np.hstack([a, np.zeros((len(a), 1), a.dtype)])
        prim = {'attributes': {}}
        for nm, a, comp, typ, nz in (('POSITION', pad(p[first]), 5122, 'VEC3', False), ('NORMAL', pad(n[first]), 5120, 'VEC3', True), ('COLOR_0', col[first], 5121, 'VEC4', True), ('_MK', mk[first], 5121, 'VEC4', False)):
            prim['attributes'][nm] = add(a, comp, typ, 34962, nz, nm == 'POSITION')
        prim['indices'] = add(ix.astype(np.uint32).reshape(-1, 1), 5125, 'SCALAR', 34963)
        views[-1].pop('byteStride', None)
        meshes.append({'name': name, 'primitives': [prim]})
        N_.append({'name': name, 'mesh': len(meshes) - 1, 'translation': c.tolist(), 'scale': [k] * 3})
        print(f'{name}: {len(ix)} tris, {len(first)} verts')
    while len(blob) % 4: blob.append(0)
    j = {'asset': {'version': '2.0', 'generator': 'marks.py'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': list(range(len(N_)))}], 'nodes': N_, 'meshes': meshes, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    b = json.dumps(j, separators=(',', ':')).encode(); b += b' ' * (-len(b) % 4)
    with open(path, 'wb') as f: f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(b) + 8 + len(blob)) + struct.pack('<II', len(b), 0x4E4F534A) + b + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))
