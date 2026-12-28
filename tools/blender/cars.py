"""Builds the everyday cars and the small motorbike as trimmed analytic surfaces: every panel, window and lamp is a
region cut out of a smooth body function, so edges stay crisp and shading stays clean.
Usage: blender -b --python cars.py -- OUTDIR [type...]
Nose points to -Y in Blender (= +Z in glTF), +X is the car's left. Units are metres. Seating is right-hand drive."""
import bpy, sys, math, os, faulthandler
faulthandler.enable()
import numpy as np
from mathutils import Vector, Euler, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.geometry import delaunay_2d_cdt
argv = sys.argv[sys.argv.index('--')+1:]
OUT, KINDS = argv[0], argv[1:]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
pi = math.pi

# ---------- numbers ----------
def curve(pts):
    """Monotone cubic through (x, y) points, vectorised; flat outside."""
    p = sorted(pts); X = np.array([a[0] for a in p], float); Y = np.array([a[1] for a in p], float); h = np.diff(X); d = np.diff(Y)/h; m = np.zeros(len(X))
    for i in range(1, len(X)-1): m[i] = 0 if d[i-1]*d[i] <= 0 else 2*d[i-1]*d[i]/(d[i-1]+d[i])
    m[0], m[-1] = d[0], d[-1]
    def f(x):
        x = np.clip(np.asarray(x, float), X[0], X[-1]); i = np.clip(np.searchsorted(X, x, 'right')-1, 0, len(h)-1); H = h[i]; t = (x-X[i])/H
        return (1+2*t)*(1-t)**2*Y[i]+t*(1-t)**2*H*m[i]+t*t*(3-2*t)*Y[i+1]+t*t*(t-1)*H*m[i+1]
    return f
def creased(pts, r):
    """Straight lines between points with a small radius at each corner."""
    X = np.array([a[0] for a in pts], float); Y = np.array([a[1] for a in pts], float)
    return lambda x: sum(np.interp(np.asarray(x)+k*r, X, Y) for k in (-1, -.5, 0, .5, 1))/5
def ss(a, b, x): t = np.clip((np.asarray(x, float)-a)/(b-a), 0, 1); return t*t*(3-2*t)

# ---------- output ----------
class Out:
    def __init__(s): s.v, s.n, s.t, s.r = [], [], [], []; s.k = 0
    def add(s, role, v, n, t, mirror=False):
        v, n, t = np.asarray(v, float).reshape(-1, 3), np.asarray(n, float).reshape(-1, 3), np.asarray(t, int).reshape(-1, 3)
        if not len(t): return
        s.v.append(v); s.n.append(n); s.t.append(t+s.k); s.r += [role]*len(t); s.k += len(v)
        if mirror: s.add(role, v*(-1, 1, 1), n*(-1, 1, 1), t[:, ::-1])
    def geo(s, role, v, f, angle=40, mirror=False, to=None):
        """Any mesh: smooth normals, split where faces meet at more than `angle`."""
        v = np.asarray(v, float); T = [(p[0], p[i], p[i+1]) for p in f for i in range(1, len(p)-1)]; T = np.array(T)
        if to is not None: g = np.cross(v[T[:, 1]]-v[T[:, 0]], v[T[:, 2]]-v[T[:, 0]]); T = T if (g*(np.array(to)-v[T].mean(1))).sum() > 0 else T[:, ::-1]
        N = np.cross(v[T[:, 1]]-v[T[:, 0]], v[T[:, 2]]-v[T[:, 0]]); a = np.linalg.norm(N, axis=1); ok = a > 1e-10; T, N, a = T[ok], N[ok], a[ok]; U = N/a[:, None]
        by = {}
        key = [tuple(np.round(p, 5)) for p in v]
        for i, t in enumerate(T):
            for c in t: by.setdefault(key[c], []).append(i)
        c = math.cos(math.radians(angle)); V, NN, TT, seen = [], [], [], {}
        for i, t in enumerate(T):
            q = []
            for x in t:
                l = [j for j in by[key[x]] if U[j]@U[i] > c]; m = sum(N[j] for j in l); m = m/(np.linalg.norm(m) or 1); k = (key[x], tuple(np.round(m, 2)))
                if k not in seen: seen[k] = len(V); V.append(v[x]); NN.append(m)
                q.append(seen[k])
            TT.append(q)
        s.add(role, V, NN, TT, mirror)
B = Out(); LOW = False

# ---------- trimmed surfaces ----------
def dens(p, step=.04, closed=True):
    r = []; p = [tuple(q) for q in p]
    for a, b in zip(p, p[1:]+(p[:1] if closed else [])):
        if math.dist(a, b) < 1e-6: continue
        k = max(1, int(math.ceil(math.dist(a, b)/step)))
        r += [(a[0]+(b[0]-a[0])*i/k, a[1]+(b[1]-a[1])*i/k) for i in range(k)]
    return r if closed else r+[p[-1]]
def rounded(p, r, n=3):
    """Round the corners of a polygon; r is one radius or one for each corner."""
    o = []; m = len(p)
    for i in range(m):
        a, b, c = np.array(p[i-1], float), np.array(p[i], float), np.array(p[(i+1) % m], float); q = r[i] if isinstance(r, (list, tuple)) else r
        u, w = a-b, c-b; lu, lw = np.linalg.norm(u), np.linalg.norm(w); q = min(q, lu*.45, lw*.45)
        if q < 1e-4: o.append(tuple(b)); continue
        s, e = b+u/lu*q, b+w/lw*q
        for k in range(n+1): t = k/n; o.append(tuple((1-t)**2*s+2*t*(1-t)*b+t*t*e))
    return o
def chaikin(p, n=3):
    for _ in range(n): p = [p[0]]+[tuple(a_*k+b_*(1-k) for a_, b_ in zip(a, b)) for a, b in zip(p, p[1:]) for k in (.75, .25)]+[p[-1]]
    return p
def area(p): return sum(a[0]*b[1]-b[0]*a[1] for a, b in zip(p, p[1:]+p[:1]))/2
def inset(p, d):
    """Move a polygon's edges inwards. d is a number or f(midpoint, normal)."""
    p = [tuple(q) for q in p]; p = [q for i, q in enumerate(p) if math.dist(q, p[i-1]) > 1e-5]; sg = 1 if area(p) > 0 else -1; o = []; m = len(p)
    for i in range(m):
        a, b, c = [np.array(p[j % m], float) for j in (i-1, i, i+1)]; u, w = (b-a)/np.linalg.norm(b-a), (c-b)/np.linalg.norm(c-b)
        n1, n2 = np.array((-u[1], u[0]))*sg, np.array((-w[1], w[0]))*sg; k = n1+n2; L = max(.35, k@k/2); o.append(tuple(b+k/L*d))
    return o
def inside(poly, P):
    x, y = P[:, 0], P[:, 1]; r = np.zeros(len(P), bool); q = np.array(poly); x1, y1 = q[:, 0], q[:, 1]; x2, y2 = np.roll(x1, -1), np.roll(y1, -1)
    for a, b, c, d in zip(x1, y1, x2, y2):
        m = (b > y) != (d > y)
        if m.any(): r[m] ^= x[m] < (c-a)*(y[m]-b)/(d-b)+a
    return r
def near(poly, P, d):
    q = np.array(poly); a = q; b = np.roll(q, -1, 0); r = np.zeros(len(P), bool)
    for u, w in zip(a, b):
        e = w-u; L = e@e or 1; t = np.clip(((P-u)@e)/L, 0, 1); r |= np.linalg.norm(P-u-t[:, None]*e, axis=1) < d
    return r
class Surf:
    """f(a, b) -> x, L, z. probe = (a, b, axis): there the outside is along +axis."""
    def __init__(s, f, probe): s.f, s.sgn = f, 1; a, b, k = probe; s.sgn = 1 if s.at([(a, b)])[1][0][k] > 0 else -1
    def at(s, P, off=0):
        P = np.asarray(P, float).reshape(-1, 2); a, b = P[:, 0], P[:, 1]; e = .002
        p = np.stack(s.f(a, b), 1); u = np.stack(s.f(a+e, b), 1)-np.stack(s.f(a-e, b), 1); w = np.stack(s.f(a, b+e), 1)-np.stack(s.f(a, b-e), 1)
        n = np.cross(u, w)*s.sgn; l = np.linalg.norm(n, axis=1); n = n/np.maximum(l, 1e-12)[:, None]
        q = np.stack([p[:, 0], -p[:, 1], p[:, 2]], 1); n = np.stack([n[:, 0], -n[:, 1], n[:, 2]], 1)
        return q+n*np.asarray(off).reshape(-1, 1), n
    def one(s, a, b, off=0): p, n = s.at([(a, b)], off); return p[0], n[0]
    def trim(s, outline, role, regions=(), grid=(), holes=(), step=.05, liner=None, edge=0, mirror=True):
        """Cut `outline` out of the surface. regions: (polygon, role, depth, wall role, depth of what is around it)."""
        if LOW: step *= 2.6
        polys = [outline]+[list(h) for h in holes]+[r[0] for r in regions]; V, E = [], []
        for p in polys:
            p = dens(p, step); k = len(V); V += p; E += [(k+i, k+(i+1) % len(p)) for i in range(len(p))]
        G = np.array(grid, float).reshape(-1, 2)
        if len(G):
            G = G[inside(outline, G)]; d = .022 if LOW else .009
            for p in polys: G = G[~near(p, G, d)] if len(G) else G
            V += [tuple(g) for g in G]
        v, _, f, *_ = delaunay_2d_cdt([Vector(p) for p in V], E, [], 0, 1e-5); v = np.array([tuple(q) for q in v]); f = np.array([t for t in f if len(t) == 3])
        c = v[f].mean(1); lab = np.full(len(f), -1); lab[inside(outline, c)] = 0
        for i, r in enumerate(regions): lab[(lab >= 0) & inside(r[0], c)] = i+1
        for h in holes: lab[inside(h, c)] = -1
        # drop slivers with no area
        A = v[f]; ar = np.cross(np.c_[A[:, 1]-A[:, 0], np.zeros(len(A))], np.c_[A[:, 2]-A[:, 0], np.zeros(len(A))])[:, 2]; lab[np.abs(ar) < 1e-9] = -1
        lo, hi = min(p[0] for p in outline), max(p[0] for p in outline)
        for i in range(len(regions)+1):
            t = f[lab == i]
            if not len(t): continue
            rl, dep, wall, d0 = (role, 0, None, 0) if i == 0 else tuple(regions[i-1][1:])+(None, None, 0)[len(regions[i-1])-2:]
            if LOW: dep = d0 = 0
            if rl is None: continue
            u, inv = np.unique(t, return_inverse=True); T = inv.reshape(-1, 3); p, n = s.at(v[u], -dep)
            g = np.cross(p[T[:, 1]]-p[T[:, 0]], p[T[:, 2]]-p[T[:, 0]]); T = np.where(((g*n[T[:, 0]]).sum(1) < 0)[:, None], T[:, ::-1], T)
            for r_ in (rl if isinstance(rl, list) else [rl]):
                q = p if r_ != 'cover' else s.at(v[u], -.001)[0]
                B.add(r_, q, n, T, mirror)
            if liner and not LOW and r_ in ('paint', 'gloss', 'black', 'frit'): q, _ = s.at(v[u], -liner[1]); B.add(liner[0], q, -n, T[:, ::-1], mirror)
            if wall and not LOW and abs(dep-d0) > 1e-4:
                cnt = {}
                for tr in t:
                    for a, b in ((tr[0], tr[1]), (tr[1], tr[2]), (tr[2], tr[0])): cnt.setdefault((min(a, b), max(a, b)), []).append(1)
                e = [k for k, c_ in cnt.items() if len(c_) == 1 and not (abs(v[k[0]][0]-lo) < 1e-4 and abs(v[k[1]][0]-lo) < 1e-4) and not (abs(v[k[0]][0]-hi) < 1e-4 and abs(v[k[1]][0]-hi) < 1e-4)]
                if e:
                    e = np.array(e); m = v[u].mean(0); a, _ = s.at(v[e[:, 0]], -d0); b, _ = s.at(v[e[:, 1]], -d0); a2, _ = s.at(v[e[:, 0]], -dep); b2, _ = s.at(v[e[:, 1]], -dep)
                    # each wall faces the middle of its own region
                    cen = s.at(v[f[lab == i]].mean(1), 0)[0]; P, N, TT = [], [], []
                    for x, y, z, w in zip(a, b, a2, b2):
                        nn = np.cross(y-x, z-x); nn /= np.linalg.norm(nn) or 1; o = cen[np.argmin(((cen-(x+y)/2)**2).sum(1))]-(x+y)/2; k = len(P)
                        if nn@o < 0: nn = -nn
                        P += [x, y, w, z]; N += [nn]*4; tt = [(k, k+1, k+2), (k, k+2, k+3)]
                        if np.cross(y-x, w-x)@nn < 0: tt = [q[::-1] for q in tt]
                        TT += tt
                    B.add(wall, P, N, TT, mirror)
    def strip(s, pts, w, role, off=.0035, step=.045, mirror=True, taper=False):
        """A ribbon that follows the surface: panel gaps, trims, light guides, wiper blades."""
        P = np.array(dens(pts, step*(2 if LOW else 1), False)); d = np.gradient(P, axis=0); d /= np.maximum(np.linalg.norm(d, axis=1), 1e-9)[:, None]; k = np.stack([-d[:, 1], d[:, 0]], 1)*w/2
        if taper: k = k*np.minimum(1, np.minimum(np.arange(len(P)), np.arange(len(P))[::-1])*.5+.15)[:, None]
        a, n = s.at(P-k, off); b, m = s.at(P+k, off); v = np.concatenate([a, b]); L = len(P); T = []
        for i in range(L-1): T += [(i, i+1, L+i+1), (i, L+i+1, L+i)]
        T = np.array(T); nn = np.concatenate([n, m]); g = np.cross(v[T[:, 1]]-v[T[:, 0]], v[T[:, 2]]-v[T[:, 0]]); T = np.where(((g*nn[T[:, 0]]).sum(1) < 0)[:, None], T[:, ::-1], T)
        B.add(role, v, nn, T, mirror)

# ---------- solids ----------
def P3(x, L, z): return np.array((x, -L, z), float)
def rot(e): return np.array(Euler(e).to_matrix()) if e is not None else np.eye(3)
def blob(c, r, role, e=.5, f=None, nu=16, nv=9, ang=None, mirror=False):
    """Superellipsoid: e near .2 is a rounded box, 1 is an egg."""
    f = f or e; sp = lambda a, k: np.sign(a)*np.abs(a)**k; v = []
    if LOW: nu, nv = max(6, nu//2), max(4, nv//2)
    for j in range(nv+1):
        b = -pi/2+pi*j/nv
        for i in range(nu): a = 2*pi*i/nu+pi/nu; v.append((r[0]*sp(math.cos(b), f)*sp(math.cos(a), e), r[1]*sp(math.cos(b), f)*sp(math.sin(a), e), r[2]*sp(math.sin(b), f)))
    F = [(j*nu+i, j*nu+(i+1) % nu, (j+1)*nu+(i+1) % nu, (j+1)*nu+i) for j in range(nv) for i in range(nu)]
    B.geo(role, np.array(v)@rot(ang).T+P3(*c), F, 50, mirror)
def box(c, r, role, ang=None, bev=.006, mirror=False):
    x, y, z = r; b = min(bev, x*.4, y*.4, z*.4); v, F = [], []
    ring = lambda X, Y, Z: [(X-b, -Y, Z), (X, -Y+b, Z), (X, Y-b, Z), (X-b, Y, Z), (-X+b, Y, Z), (-X, Y-b, Z), (-X, -Y+b, Z), (-X+b, -Y, Z)]
    R = [ring(x-b, y-b, -z), ring(x, y, -z+b), ring(x, y, z-b), ring(x-b, y-b, z)]
    for q in R: v += q
    F = [tuple(range(7, -1, -1)), tuple(range(24, 32))]+[(j*8+i, j*8+(i+1) % 8, (j+1)*8+(i+1) % 8, (j+1)*8+i) for j in range(3) for i in range(8)]
    B.geo(role, np.array(v)@rot(ang).T+P3(*c), F, 50, mirror)
def tube(pts, r, role, n=8, mirror=False, caps=True, flat=1):
    """Round bar through points (x, L, z); r is a number or one for each point."""
    P = np.array([P3(*p) for p in pts]); r = r if isinstance(r, (list, tuple)) else [r]*len(P); d = np.gradient(P, axis=0); v = []; up = None
    if LOW: n = max(4, n//2)
    for p, t, q in zip(P, d, r):
        t = t/np.linalg.norm(t); a = np.cross(t, (0, 0, 1) if abs(t[2]) < .9 else (1, 0, 0)) if up is None else up-t*(up@t); a /= np.linalg.norm(a); up = a; b = np.cross(t, a)
        v += [p+(a*math.cos(k)+b*math.sin(k)*flat)*q for k in [2*pi*i/n for i in range(n)]]
    L = len(P); F = [(j*n+i, j*n+(i+1) % n, (j+1)*n+(i+1) % n, (j+1)*n+i) for j in range(L-1) for i in range(n)]
    if caps: F += [tuple(range(n-1, -1, -1)), tuple(range((L-1)*n, L*n))]
    B.geo(role, v, F, 50, mirror)
def lathe(prof, role, n, c=(0, 0, 0), angle=35, mirror=False):
    """Turned about the X axis; profile points are (x, radius), listed from outside in."""
    v = [(x, q*math.cos(a), q*math.sin(a)) for a in [2*pi*i/n for i in range(n)] for x, q in prof]; k = len(prof)
    F = [(i*k+j, i*k+j+1, ((i+1) % n)*k+j+1, ((i+1) % n)*k+j) for i in range(n) for j in range(k-1)]
    B.geo(role, np.array(v)+P3(*c), F, angle, mirror)
def torus(c, R, r, role, ang=None, n=24, m=7, mirror=False):
    if LOW: n, m = 12, 4
    v = [((R+r*math.cos(q))*math.cos(a), r*math.sin(q), (R+r*math.cos(q))*math.sin(a)) for a in [2*pi*i/n for i in range(n)] for q in [2*pi*j/m for j in range(m)]]
    F = [(i*m+j, i*m+(j+1) % m, ((i+1) % n)*m+(j+1) % m, ((i+1) % n)*m+j) for i in range(n) for j in range(m)]; B.geo(role, np.array(v)@rot(ang).T+P3(*c), F, 60, mirror)

# ---------- the car ----------
class Car:
    def __init__(s, c): s.c = c; s.shell(); s.cabin()
    def shell(s):
        c = s.c; H, w = c['H'], c['w']; zf, nf, mf = c.get('nose', (.75, 2.6, 2.2)); zr, nr, mr = c.get('tail', (.5, 3.0, 2.6)); n = 500
        a = np.linspace(0, 1, n); pts = []
        t = np.sin(a*pi/2); x = lambda t, n_, m_: np.maximum(0, 1-t**n_)**(1/m_)
        T = np.concatenate([1-(1-a)**3*0-(a**1.5)*1.0, []]); T = np.clip(T, 0, 1)
        fr = np.stack([w*x(T, nf, mf), H-zf+zf*T], 1); re = np.stack([w*x(T[::-1], nr, mr), -(H-zr)-zr*T[::-1]], 1); mid = np.linspace(H-zf, -(H-zr), 300)[1:-1]
        p = np.concatenate([fr, np.stack([np.full(len(mid), w), mid], 1), re]); p[:, 0] *= 1-.018*np.abs(p[:, 1]/1.6)**2.5
        d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; keep = np.r_[True, np.diff(d) > 1e-6]; p, d = p[keep], d[keep]; s.S = d[-1]
        # even spacing keeps the normals smooth
        s.tb = np.linspace(0, s.S, 900); s.px, s.pl = np.interp(s.tb, d, p[:, 0]), np.interp(s.tb, d, p[:, 1]); g = np.stack([np.gradient(s.px), np.gradient(s.pl)], 1); k = np.ones(13)/13
        N = np.stack([-g[:, 1], g[:, 0]], 1); N /= np.linalg.norm(N, axis=1)[:, None]; pad = np.concatenate([(N*(-1, 1))[12:0:-1], N, (N*(-1, 1))[-2:-14:-1]]); N = np.stack([np.convolve(pad[:, i], k, 'same')[12:-12] for i in (0, 1)], 1); s.pn = N/np.linalg.norm(N, axis=1)[:, None]
        s.zE = curve(c['edge']); s.z0 = c['z0']; s.R = c['r']+c.get('gap', .05)
        s.sf = curve(c['front']); s.sr = curve(c['rear']); s.sd = creased(c['side'], .018); rr = c.get('round', (.075, .045, .05)); s.fl = c.get('flare', .016)
        def ends(q):
            a_ = np.abs(q); sg = np.sign(q); return a_, sg
        def F(q, y):
            q = np.asarray(q, float); y = np.asarray(y, float); m = np.where(q < 0, -1, 1.); m = np.where(q > s.S, -1, m); q2 = np.where(q < 0, -q, np.where(q > s.S, 2*s.S-q, q))
            X, L = np.interp(q2, s.tb, s.px), np.interp(q2, s.tb, s.pl); nx, nl = np.interp(q2, s.tb, s.pn[:, 0]), np.interp(q2, s.tb, s.pn[:, 1]); wf, wr, wd = np.maximum(0, nl)**2, np.maximum(0, -nl)**2, nx**2
            E = s.zE(L); r = wf*rr[0]+wd*rr[1]+wr*rr[2]; yl = E-r; th = np.clip((y-yl)/r, 0, pi/2); z = np.where(y < yl, y, yl+r*np.sin(th)); f = (np.minimum(z, E)-s.z0)/(E-s.z0)
            o = wf*s.sf(f)+wd*s.sd(f)+wr*s.sr(f)-r*(1-np.cos(th))
            for a_ in c['wb']:
                D = np.hypot(L-a_, z-c['r']); o = o+wd*s.fl*np.exp(-(np.maximum(0, D-s.R-.012)/.05)**2)*ss(c['r']-.12, c['r']+.05, z)
            return (X+nx*o)*m, L+nl*o, z
        s.F = Surf(F, (s.S/2, .5, 0)); s.rr = rr
        q = np.linspace(0, s.S, 700); yt = s.ytop(q); ex, el, ez = F(q, yt); s.eq, s.ex, s.el = q, ex, el
        o = np.argsort(el); eL, eX, eZ = el[o], ex[o], ez[o]; s.xe = lambda L: np.interp(L, eL, eX); s.ze = lambda L: np.interp(L, eL, eZ)
        cf, cr = c.get('crown', (.06, .035)); rg = c.get('ridge', (.50, .010)); Lm, LM = eL[0], eL[-1]
        def T_(x, L):
            x = np.abs(np.asarray(x, float)); L = np.asarray(L, float); xe = np.maximum(s.xe(L), 1e-3); cw = cf*(1-np.exp(-np.maximum(0, LM-L)/.16)); cw = np.where(L < 0, cr*(1-np.exp(-np.maximum(0, L-Lm)/.12)), cw)
            z = s.ze(L)+cw*(1-np.minimum(1.2, x/xe)**2.6); k = 1-ss(rg[0]-.05, rg[0]+.012, x+.10*ss(.9, 2.2, L)); return x*0+z+rg[1]*k*ss(LM-.05, LM-.35, L)*(L > 0)
        def Tm(x, L): return x, L, T_(x, L)
        s.Tz = T_; s.T = Surf(Tm, (.1, 1.2, 2))
    def ytop(s, q):
        q = np.clip(q, 0, s.S); L = np.interp(q, s.tb, s.pl); nx, nl = np.interp(q, s.tb, s.pn[:, 0]), np.interp(q, s.tb, s.pn[:, 1]); r = np.maximum(0, nl)**2*s.rr[0]+nx**2*s.rr[1]+np.maximum(0, -nl)**2*s.rr[2]; return s.zE(L)-r+r*pi/2
    def sL(s, L): return float(np.interp(-L, -s.pl, s.tb))                     # place on the side at length L
    def sX(s, x, rear=False):                                                  # place on the nose or tail at width x
        i = len(s.tb)//2; return float(s.S-np.interp(x, s.px[::-1][:i], s.tb[:i])) if rear else float(np.interp(x, s.px[:i], s.tb[:i]))
    def E(s, q): return float(s.zE(np.interp(q, s.tb, s.pl)))
    def cabin(s):
        c = s.c; g = c['cab']; hb, tum = g['hw'], g['tumble']; Lf0, Lf1, Lr0, Lr1 = g['L']; z0, z1 = g['z']; n1, n2, m = g.get('sq', (8, 8, 2.6)); rc = g.get('round', .075); df, dr = g.get('drop', (.02, .03)); bow = g.get('bow', .10)
        a = np.linspace(0, pi, 1200); Q = np.sign(np.cos(a))*np.abs(np.cos(a))**(2/np.where(a < pi/2, n1, n2)); X = np.sin(a)**(2/m); mh = (Lf0+Lf1-Lr0-Lr1)/4
        d = np.r_[0, np.cumsum(np.hypot(np.diff(X)*(hb-tum/2), np.diff(Q)*mh))]; s.Sc = d[-1]; s.cd, s.cQ, s.cX = d, Q, X
        def prof(z):
            v = (z-z0)/(z1-z0); u = np.maximum(v, 0); b = lambda a_, e: a_+(e-a_)*(v-bow*v*(1-v)); return hb-tum*np.sign(v)*np.abs(v)**1.25, b(Lf0, Lf1), b(Lr0, Lr1)
        s.prof = prof; zr = lambda Q_: z1-df*np.maximum(0, Q_)**2-dr*np.maximum(0, -Q_)**2; am = pi/2*.86
        def K(q, y):
            q = np.asarray(q, float); y = np.asarray(y, float); mm = np.where((q < 0) | (q > s.Sc), -1., 1.); q = np.where(q < 0, -q, np.where(q > s.Sc, 2*s.Sc-q, q)); Q_, X_ = np.interp(q, d, Q), np.interp(q, d, X)
            yl = zr(Q_)-rc; th = np.clip((y-yl)/rc, 0, am); z = np.where(y < yl, y, yl+rc*np.sin(th)); I = rc*(1-np.cos(th)); hw, lf, lr = prof(z); return mm*(hw-I)*X_, (lf+lr)/2+((lf-lr)/2-I)*Q_, z
        s.K = Surf(K, (s.kL(0, z0+.1)[0], z0+.1, 0)); s.kt = lambda q: float(zr(np.interp(q, d, Q))-rc+rc*am)
        hw, lf, lr = prof(z1-rc*(1-math.sin(am))); I = rc*(1-math.cos(am)); hT, mT, lT = hw-I, (lf+lr)/2, (lf-lr)/2-I; cr = g.get('crown', .055); hz = -rc*(1-math.sin(am))
        def R(x, L):
            Q_ = np.clip((np.asarray(L, float)-mT)/lT, -1.02, 1.02); a_, b_ = np.abs(np.asarray(x, float)/hT)**m, np.abs(Q_)**np.where(Q_ > 0, n1, n2); r = np.minimum(1.05, a_+b_); return x, L, zr(Q_)+hz+cr*(1-r**(2.2*(a_/m+b_/np.where(Q_ > 0, n1, n2))/np.maximum(a_+b_, 1e-9)))
        s.Rf = Surf(R, (.1, mT, 2)); s.top = (hT, mT, lT)
        q = np.linspace(0, s.Sc, 160 if not LOW else 44); z = np.full(len(q), z0)
        for _ in range(25): x, L, _z = K(q, z); z = z*.4+.6*np.clip(s.Tz(x, L), z0-.3, z1-.2)
        s.bq, s.bz = q, z; x, L, _ = K(q, z); s.base = list(zip(x, L))
    # side of the cabin: length and height -> chart; front and rear glass: width and height -> chart
    def kL(s, L, z): hw, f, r = s.prof(z); return (float(np.interp(-(L-(f+r)/2)/((f-r)/2), -s.cQ, s.cd)), z)
    def kX(s, x, z, rear=False): hw, f, r = s.prof(z); i = len(s.cd)//2; X = min(1, x/hw); return (float(np.interp(X, s.cX[:i], s.cd[:i])) if not rear else float(s.Sc-np.interp(X, s.cX[::-1][:i], s.Sc-s.cd[::-1][:i])), z)
    def kb(s, q): return float(np.interp(q, s.bq, s.bz))

    # ---- painted shell ----
    def build(s):
        c = s.c; F = s.F; H = c['H']; r = c['r']; R = s.R; z0 = s.z0; bot = lambda q: float(z0+c.get('chin', (.03, .07))[0]*ss(H-.8, H-.1, np.interp(q, s.tb, s.pl))+c.get('chin', (.03, .07))[1]*ss(-H+.8, -H+.1, np.interp(q, s.tb, s.pl)))
        # outline with the wheel arches cut out
        o = []; q0 = 0; k = 8 if LOW else 22
        for a in c['wb']:
            q1, q2 = s.sL(a+R), s.sL(a-R); o += [(q, bot(q)) for q in np.linspace(q0, q1-.002, 7 if LOW else 14)]
            o += [(s.sL(a+R*math.cos(t)), r+R*math.sin(t)*c.get('arch', 1)) for t in np.linspace(0, pi, k)]; q0 = q2+.002
        o += [(q, bot(q)) for q in np.linspace(q0, s.S, 7 if LOW else 14)]
        top = [(q, float(s.ytop(q))) for q in np.r_[np.linspace(0, 1.3, 9 if LOW else 26), np.linspace(1.3, s.S-1.0, 12 if LOW else 36)[1:-1], np.linspace(s.S-1.0, s.S, 6 if LOW else 18)]]; o += top[::-1]
        fs = c.get('rowsL', (.12, .45, .80, .92)) if LOW else c.get('rows', (.04, .10, .17, .27, .38, .5, .62, .71, .77, .805, .83, .855, .90, .95))
        if not LOW:
            fs = sorted(fs); kn = sorted({round(k+d, 4) for t_ in ('front', 'rear', 'side') for (k, u), (k1, u1) in zip(c[t_], c[t_][1:]) if abs(u1-u) > .012 for k, d in ((k, 0), (k1, 0)) if .02 < k < .97})
            for k in kn:
                if min(abs(k-f_) for f_ in fs) > .012: fs.append(k)
        grid = []
        for q in np.r_[np.linspace(0, 1.5, 9 if LOW else 24), np.linspace(1.5, s.S-1.2, 14 if LOW else 34)[1:-1], np.linspace(s.S-1.2, s.S, 7 if LOW else 18)]:
            e, yt = s.E(q), float(s.ytop(q)); rd = (yt-e)/(pi/2-1); grid += [(q, z0+f*(e-z0)) for f in fs if z0+f*(e-z0) < e-rd-.004]+[(q, e-rd+(yt-e+rd)*t) for t in ((.0, .55) if LOW else (0, .25, .5, .75))]
        if not LOW: grid += [(s.sL(a+(R+d)*math.cos(t)), r+(R+d)*math.sin(t)*c.get('arch', 1)) for a in c['wb'] for d in (.022, .05, .085, .13) for t in np.linspace(0, pi, 22) if r+(R+d)*math.sin(t) < s.E(s.sL(a+(R+d)*math.cos(t)))-.10]
        s.reg = []; s.lamps(); s.F.trim(o, 'paint', s.reg, grid)
        # wheel arch: flange, then a dark well
        for a in c['wb']:
            t = np.linspace(0, pi, 9 if LOW else 23); e = [(s.sL(a+R*math.cos(x)), r+R*math.sin(x)*c.get('arch', 1)) for x in t]; p, n = F.at([(e[0][0], z0)]+e+[(e[-1][0], z0)]); xi = c['w']-.36; V, f = [], []
            for q in p:
                d = np.array((0, q[1]+a, q[2]-r)); d /= np.linalg.norm(d) or 1
                V += [q, q+(-.012, 0, 0)-d*.004, q+(-.035, 0, 0)-d*.004, q+(-.04, 0, 0)+d*.03, np.array((xi, q[1], q[2]))+d*.03]
            m = len(p); lo = [(0, 1), (1, 2), (2, 3), (3, 4)]
            for i, j in lo: B.geo('paint' if i < 1 else 'well', V, [(b*5+i, b*5+j, (b+1)*5+j, (b+1)*5+i) for b in range(m-1)], 50, True, to=(xi, -a, r))
            if not LOW: B.geo('well', [(xi, -a+math.cos(x)*(R+.03), r+math.sin(x)*(R+.03)) for x in np.linspace(-.25, pi+.25, 16)], [tuple(range(16))], 30, True)
        # floor pan, narrower between the wheel wells
        k = np.linspace(-H+.10, H-.10, 14 if LOW else 40); wx = [min(float(np.interp(-l, -s.pl, s.px))-.07, c['w']-.36 if any(abs(l-a) < R+.05 for a in c['wb']) else 9) for l in k]
        B.geo('well', [P3(sg*max(x_, .05), l, z0+.045) for x_, l in zip(wx, k) for sg in (-1, 1)], [(2*i, 2*i+1, 2*i+3, 2*i+2) for i in range(len(k)-1)], 30, to=(0, 0, -9))
        # top: bonnet, scuttle and boot around the cabin
        x, L, _ = F.f(np.array([q for q, _ in top]), np.array([y for _, y in top])); oT = [(max(0, a), b) for a, b in zip(x, L)]; oT[0], oT[-1] = (0, oT[0][1]), (0, oT[-1][1]); hole = [(max(0, a), b) for a, b in s.base]; hole[0], hole[-1] = (0, hole[0][1]), (0, hole[-1][1])
        # one outline: round the edge, back along the middle, round the cabin
        ring = oT+[(0, hole[-1][1])]+hole[::-1]; Lc = s.base[0][1]; g = []; xs = (0, .2, .42, .62, .76) if LOW else (0, .1, .2, .3, .38, .43, .46, .49, .52, .56, .63, .70, .76, .81, .85)
        for l in np.arange(-H+.03, H, .22 if LOW else .075): g += [(q, l) for q in xs]
        reg = []; bc = c.get('bonnet', .07)
        cw = [(x_, l+bc) for x_, l in hole if l > Lc-.55]; ed = cw[-1]; reg = [(cw+[(ed[0], ed[1]-bc)]+[p for p in hole if p[1] > Lc-.55][::-1], 'black', 0)] if bc else []
        reg += [([(0, -H+.09), (s.c['w']-.16, -H+.09), (s.c['w']-.15, Lr0-.06), (0, Lr0-.06)], 'cloth', .004, 'black', 0) for Lr0 in [s.base[-1][1]] if c.get('bed')]; s.T.trim(ring, 'paint', reg, g, step=.05); s.seams(); s.greenhouse()
    def seams(s):
        """Shut lines on the body and bonnet."""
        c = s.c; F = s.F; d = c['doors']; z0 = s.z0; H = c['H']; w = .0085 if not LOW else .016; yb = z0+c.get('sill', .10); f = lambda L, z: (s.sL(L), z); et = lambda L: float(s.ytop(s.sL(L)))
        a, b, e = d['a'], d['b'], d.get('c'); G = 'gap'
        F.strip([f(a, et(a)), f(a-.015, .72), f(a-.02, yb+.09), f(a-.05, yb+.02), f(a-.11, yb), f(b, yb)], w, G); F.strip([f(b, et(b)), f(b, yb)], w, G)
        if e is not None:
            R = s.R+.045; wr = c['wb'][1]; F.strip([f(b, yb), f(max(e, wr+R)+.03, yb)]+[f(wr+math.cos(t)*R, c['r']+math.sin(t)*R) for t in np.linspace(.35, max(.4, math.acos(max(-1, min(1, (e-wr)/R)))), 6)]+[f(e-.01, et(e)-.10), f(e, et(e))], w, G)
        if d.get('slide'): L0, L1 = d['slide']; F.strip([f(L0, z0+.62), f(L1, z0+.62)], .022, 'black')
        if c.get('clad'):  # grey plastic along the sills and round the arches
            F.strip([f(c['wb'][0]-s.R-.03, z0+.055), f(c['wb'][1]+s.R+.03, z0+.055)], .10, 'black', .005)
            for k in c['wb']: F.strip([(s.sL(k+(s.R+.022)*math.cos(t)), c['r']+(s.R+.022)*math.sin(t)) for t in np.linspace(-.15, pi+.15, 18)], .045, 'black', .005)
        if LOW: return
        for hL in d['handles']:
            q = s.sL(hL); y = s.E(q)-c.get('hz', .135); F.strip([(q-.075, y), (q+.075, y)], .055, 'gap', .003, .03); p, n = F.one(q, y, .020); t = F.one(q+.02, y)[0]-F.one(q-.02, y)[0]
            blob((p[0], -p[1], p[2]), (.010, .105, .014), c.get('handle', 'paint'), .5, .6, 10, 6, (0, 0, math.atan2(-t[0], t[1])), True)
        if c.get('cap', 1): q = s.sL(-H+.85); y = s.E(q)-.17; F.strip([(q+.07*math.cos(t), y+.07*math.sin(t)) for t in np.linspace(0, 2*pi, 17)], .005, G, mirror=False)
        if c.get('rub'): F.strip([f(c['wb'][0]-s.R-.05, z0+c['rub']), f(c['wb'][1]+s.R+.05, z0+c['rub'])], .035, 'black', .006)
        # bonnet shut lines just inside the wing tops, then the boot
        Lc = s.base[0][1]; T = s.T; x = lambda L, k: float(s.xe(L))-k; hl = c.get('hood', (H-.13, .055))
        T.strip(chaikin([(x(Lc-.25, hl[1]), Lc-.25), (x(Lc+.2, hl[1]), Lc+.2), (x(H-.65, hl[1]), H-.65), (x(H-.45, hl[1]+.01), H-.45), (x(H-.3, .10), H-.32)]+[(q*x(H-.3, .10), hl[0]-(hl[0]-(H-.32))*q**3.2) for q in (.9, .75, .5, .25, 0)]), w, G)
        if c.get('boot'):
            Lr = s.base[-1][1]; k = c['boot']; T.strip([(x(Lr+.05, k), Lr+.10), (x(Lr-.1, k), Lr-.1), (x(-H+.16, k+.02), -H+.17)], w, G)
    # ---- lamps, grille, plates: per type tables in the chart of the shell ----
    def lamps(s):
        c = s.c; F = s.F; reg = s.reg; H = c['H']; T = lambda q, d: (q, s.E(q)-d); hd = not LOW
        h = c['head']; P = rounded([T(q, d) for q, d in h['p']], h.get('r', .02)); reg.append((P, ['bezel', 'cover'] if hd else 'bezel', .045, 'bezel', 0)); mid = np.mean([p for p in h['p']], 0)
        if hd:
            for q, d in h['proj']:
                R = h.get('R', .036); p, n = F.one(*T(q, d), -.030); a = math.atan2(-n[1], n[0]); z = (0, 0, -a); u = lambda k: p+n*k
                for prof, role in ((((.018, R*1.18), (.022, R*1.08), (.004, R*.92), (-.012, R*.6), (-.014, .001)), 'chrome'),):
                    v = [(x, y*math.cos(t), y*math.sin(t)) for t in [2*pi*i/18 for i in range(18)] for x, y in prof]; k = len(prof); B.geo(role, np.array(v)@rot((0, 0, math.atan2(n[1], n[0]))).T+p, [(i*k+j, i*k+j+1, ((i+1) % 18)*k+j+1, ((i+1) % 18)*k+j) for i in range(18) for j in range(k-1)], 35, True, to=p+n)
                e = u(.006); blob((e[0], -e[1], e[2]), (.018, R*.72, R*.72), 'lamp', 1, 1, 12, 6, (0, 0, math.atan2(n[1], n[0])), True)
            for l in h['drl']: F.strip([T(q, d) for q, d in l], h.get('dw', .012), 'drl', -.010, .03)
            if h.get('amb'): F.strip([T(q, d) for q, d in h['amb']], .016, 'amber', -.012, .03)
        else:
            for l in h['drl'][:1]: F.strip([T(q, d) for q, d in l], .022, 'drl', .003)
            for q, d in h['proj']: F.strip([T(q-.035, d), T(q+.035, d)], .06, 'lamp', .003)
        t = c['tlamp']; S = s.S; Tr = lambda q, d: T(S-q, d); reg.append((rounded([Tr(*p) for p in t['p']], [0 if p[0] == 0 else t.get('r', .015) for p in t['p']]), 'tailb', .002, 'black', 0))
        for role, p in t['in']: reg.append((rounded([Tr(*q) for q in p], [0 if q[0] == 0 else .008 for q in p]), role, .000, None, 0))
        for g in c.get('open', []):
            role, dep, P = g[0], g[1], g[2]; Q = [((q, z) if z > 0 else T(q, -z)) if q >= 0 else ((S+q+(1e-9 if q > -1e-6 else 0)), z if z > 0 else s.E(S+q)+z) for q, z in P]; Q = [(S if abs(q-S) < 1e-6 else q, z) for q, z in Q]; Q = rounded(Q, [0 if q < 1e-6 or q > S-1e-6 else g[3] for q, z in Q]) if len(g) > 3 else Q; reg.append((Q, role, dep, 'black', 0))
            if len(g) > 4 and hd: F.strip(Q if min(q for q, z in Q) < 1e-6 or max(q for q, z in Q) > S-1e-6 else Q+[Q[0]], g[5] if len(g) > 5 else .012, g[4], .005)
        for role, wd, off, P in c.get('bars', []): F.strip([(q, z) if z > 0 else T(q, -z) for q, z in P] if P[0][0] >= 0 else [((S+q), z if z > 0 else s.E(S+q)+z) for q, z in P], wd, role, off)
        pf, pr = c['plates']
        for q, z, sg in ((0, pf, 1), (S, pr, -1)):
            p, n = F.one(q, z); L = -p[1]+sg*(.012+(c.get('platef', 0) if sg > 0 else 0)); W, h_ = (.26, .056); y = [-L+sg*0]*4; 
            if hd: box((0, L, z), (W+.008, .012, h_+.008), 'black', None, .003)
            V = np.array([(-W, -L-sg*.0155, z-h_), (W, -L-sg*.0155, z-h_), (W, -L-sg*.0155, z+h_), (-W, -L-sg*.0155, z+h_)]); B.add('plate', V, [(0, -sg, 0)]*4, [(0, 1, 2), (0, 2, 3)] if sg > 0 else [(0, 2, 1), (0, 3, 2)])
        if hd:
            for x in c.get('exhaust', []): tube([(x, -H+.2, s.z0+.05), (x, -H+.035, s.z0+.05)], .032, 'chrome', 12, True, False); tube([(x, -H+.10, s.z0+.05), (x, -H+.036, s.z0+.05)], .028, 'black', 10, True)
    # ---- windows, pillars, roof ----
    def greenhouse(s):
        c = s.c; g = c['cab']; K = s.K; z0, z1 = g['z']; rc = g.get('round', .075); Sc = s.Sc; zt = g.get('head', z1-.075); belt = g.get('sill', .022); lim = (g.get('ws', .90), g.get('ap', .085))
        q = np.r_[np.linspace(0, 1.05, 7 if LOW else 17), np.linspace(1.05, Sc-1.0, 9 if LOW else 26)[1:-1], np.linspace(Sc-1.0, Sc, 6 if LOW else 14)]
        o = [(a, s.kb(a)) for a in q]+[(a, s.kt(a)) for a in q[::-1]]; grid = []
        for a in q:
            b, t = s.kb(a), s.kt(a); grid += [(a, b+(t-rc*1.35-b)*f) for f in ((.33, .7) if LOW else (.12, .25, .4, .55, .7, .85))]+[(a, t-rc*1.35*f) for f in ((1, .5) if LOW else (1, .75, .5, .25))]
        reg = []; hd = not LOW
        # windscreen: black border, then clear glass
        zs = np.linspace(0, 1, 7); w0 = lambda z: s.kX(s.prof(z)[0]*lim[0], z)[0]; top = lambda a, z=zt: z-.02*(np.interp(a, s.cd, s.cQ))**2
        def screen(e, side):
            lo = [(a, s.kb(a)+.008+e*(1.6 if side == 'f' else 1)) for a in np.linspace(0, w0(z0+.02)-e, 8)]; hi = [(a, float(top(a))-e*1.1+.012) for a in np.linspace(w0(zt)-e, 0, 8)]; return lo+hi
        reg += [(rounded(screen(0, 'f'), [0]+[0]*6+[.03, .03]+[0]*7), 'frit', .001), (rounded(screen(.032, 'f'), [0]+[0]*6+[.04, .04]+[0]*7), 'glass', .004, 'black', .001)]
        # rear window
        if g.get('back'):
            bx, b0, b1 = g['back']; f = lambda e: [s.kX(x, max(b0+e, 0), True) for x in np.linspace(0, bx[0]-e, 6)]+[s.kX(x, b1-e, True) for x in np.linspace(bx[1]-e, 0, 6)]; f2 = lambda e: [(Sc if i in (0, 11) else a, max(z, s.kb(a)+.012+e)) for i, (a, z) in enumerate(f(e))]
            reg += [(rounded(f2(0), [0]*5+[.04, .04]+[0]*5), 'frit', .001), (rounded(f2(.03), [0]*5+[.04, .04]+[0]*5), 'glass', .004, 'black', .001)]
        # side windows share one dark surround
        A = lambda z: w0(z)+lim[1]; D = g['dlo']; sill = lambda L: s.kb(s.kL(L, z0+.03)[0])+belt+D.get('rise', 0)*float(ss(.6, -1.6, L)); t0 = D.get('top', zt-.012); tz = lambda a: float(top(a, t0))
        zA = s.kb(A(z0+.03))+belt; front = [(A(z), z) for z in np.linspace(zA, t0-.01, 7)]; e1, e0 = D['end']; mid = lambda n: [s.kL(l, z0) for l in np.linspace(.3, e1, n)]
        roof = [(a, tz(a)) for a in np.linspace(front[-1][0]+.05, s.kL(e1, t0)[0], 9)]; low = [s.kL(l, sill(l)) for l in np.linspace(e0, 1.2, 12)]; low = [p for p in low if p[0] > front[0][0]+.05]
        dlo = front+roof+low; dlo = rounded(dlo, [.01]+[0]*5+[.03]+[0]*(len(roof)-1)+[D.get('r', .03)]*2+[0]*(len(low)-1)); dl2 = inset(dlo, .013)
        reg.append((dlo, 'gloss', .0)); cuts = D['posts']
        def band(l0, l1): return [s.kL(l0, z0-.05), s.kL(l0, z1), s.kL(l1, z1), s.kL(l1, z0-.05)]
        reg.append((dl2, 'glass', .005, 'black', 0))
        for l0, l1, role in cuts: s_ = band(l0, l1); reg.append((clip(dl2, s_), role, 0))
        reg = [r for r in reg if len(r[0]) > 2]; K.trim(o, 'paint', reg, grid, liner=('liner', .03)); s.dlo = dlo
        # roof
        hT, mT, lT = s.top; e = [K.f(np.array([a]), np.array([s.kt(a)])) for a in q]; e = [(max(0, float(x[0])), float(l[0])) for x, l, _ in e]; e[0], e[-1] = (0, e[0][1]), (0, e[-1][1]); G = [(x, l) for l in np.arange(mT-lT, mT+lT, .25 if LOW else .11) for x in ((0, .3) if LOW else (0, .12, .24, .36, .46, .54, .60))]
        s.Rf.trim(e, 'paint', [], G, liner=('liner', .03))
        if LOW: return
        if g.get('chrome'): K.strip([p for p in low], .012, 'chrome', .003)
        if g.get('gutter'): K.strip([(a, s.kt(a)-.055) for a in np.linspace(A(zt), s.kL(e1-.2, t0)[0], 12)], .012, 'gap', .001)
        for l0, l1, y0, y1 in g.get('shut', []): K.strip([s.kL(l0, y0), s.kL(l1, y1)], .0085, 'gap')
        # wipers rest at the bottom of the screen
        for x0, x1, z, lift in ((.62, .02, .05, .075), (-.02, -.60, .05, .075)):
            pts = [s.kX(abs(x), s.kb(s.kX(abs(x), z0)[0])+z+lift*k) for x, k in ((x0, 1), ((x0+x1)/2, .55), (x1, .1))]; pts = [(a if x > 0 else -a, y) for (a, y), x in zip(pts, (x0, (x0+x1)/2+1e-6, x1))]; K.strip(pts, .013, 'black', .014, mirror=False); K.strip(pts, .005, 'gap', .019, mirror=False)
        if g.get('fin'): p = s.Rf.one(0, mT-lT+.14)[0]; blob((0, -p[1], p[2]+.02), (.02, .075, .04), 'paint', .9, 1, 10, 6, (.35, 0, 0))
        if g.get('rails'):
            pts = [K.one(a, s.kt(a)-.03, .035)[0] for a in np.linspace(A(zt)+.12, s.kL(e1, t0)[0], 9)]; pts[0] = K.one(A(zt)+.06, s.kt(A(zt)+.1)-.03, .0)[0]; pts[-1] = K.one(s.kL(e1-.08, t0)[0], s.kt(s.kL(e1-.08, t0)[0])-.03, 0)[0]; tube([(p[0], -p[1], p[2]) for p in pts], .014, 'chrome' if g['rails'] == 1 else 'black', 7, True)
        # door mirrors
        a = A(z0+.03)+.13; p, n = K.one(a, s.kb(a)+.05); x, L, z = p[0], -p[1], p[2]; m = c.get('mir', (1, .10)); k = m[0]
        blob((x+.155*k, L+.02, z+m[1]-.03), (.105*k, .062, .070*k), c.get('mirrole', 'paint'), .55, .6, 16, 9, (0, 0, -.12), True); tube([(x-.02, L, z-.01), (x+.09, L+.01, z+m[1]-.075)], .017, 'black', 7, True); box((x+.155*k, L-.044, z+m[1]-.03), (.082*k, .003, .050*k), 'mirror', (0, 0, -.12), .001, True)
        if c.get('mir2', 1): blob((x+.185*k, L+.074, z+m[1]-.035), (.055*k, .014, .007), 'amber', .6, .8, 8, 4, (0, 0, -.35), True)
        s.inside()
    def inside(s):
        """Cabin tub, seats, dashboard, wheel on the right, and a driver who only shows while an AI is driving."""
        c = s.c; g = c['cab']; I = g['in']; fl = s.z0+.10; ix = [int(i) for i in np.linspace(0, len(s.base)-1, 40)]; n = 40; up = [(max(0, s.base[i][0]-.05), s.base[i][1]*.985, s.bz[i]) for i in ix]
        V = [P3(*p) for p in up]+[P3(x*.93, L, fl) for x, L, z in up]; F_ = [(i, i+1, n+i+1, n+i) for i in range(n-1)]; B.geo('interior', V, F_, 50, True, to=(0, 0, fl+.3))
        B.geo('interior', V[n:], [tuple(range(n))], 30, True, to=(0, 0, 3)); hw = g['hw']; f, r = I['front'], I.get('rear'); zs = I['z']; dL = I['dash']; dz = g['z'][0]
        blob((0, dL, dz-.09), (hw-.07, .22, .13), 'interior', .25, .5, 20, 8); blob((-.37, dL-.10, dz+.045), (.20, .13, .045), 'interior', .6, .7, 14, 6); box((0, dL-.215, dz-.03), (.13, .012, .075), 'gloss', (.2, 0, 0)); blob((0, dL-.42, zs-.02), (.10, .42, .10), 'interior', .3, .5, 10, 6)
        w = (-.37, dL-.40, dz-.015); a = (.42, 0, 0); torus(w, .180, .0145, 'interior', a, 24, 6); blob(w, (.065, .025, .055), 'interior', .7, .8, 10, 6, a); [box((w[0]+k*.10, w[1], w[2]), (.07, .008, .014), 'interior', a, .004) for k in (-1, 1)]
        def seat(x, L, hw_, m):
            blob((x, L+.02, zs), (hw_, .26, .085), 'seat', .35, .55, 14, 7, (-.08, 0, 0), m); blob((x, L-.27, zs+.32), (hw_*.96, .075, .33), 'seat', .4, .5, 14, 9, (-.22 if L > -.6 else -.3, 0, 0), m)
            hz = zs+.715
            while hz > zs+.55 and s.prof(hz+.10)[2] > L-.49: hz -= .02
            if g['z'][1]-zs > .55 and hz > zs+.63: blob((x*1.0, L-.375, hz), (.125, .05, .085), 'seat', .5, .6, 12, 7, (-.12, 0, 0), m); [tube([(x+k, L-.36, zs+.55), (x+k, L-.37, zs+.68)], .007, 'chrome', 5, m) for k in (-.05, .05)]
        seat(.37, f, .245, True)
        if r is not None: seat(.33, r, .33, True)
        if I.get('shelf'): B.geo('interior', [P3(x, L, z+.012) for x, L, z in ((0, I['shelf'], dz), (hw-.06, I['shelf'], dz), (hw-.10, s.base[-1][1]+.12, dz+.03), (0, s.base[-1][1]+.02, dz+.03))], [(0, 1, 2, 3)], 30, True, to=(0, 0, 3))
        p = s.K.one(0, g['z'][1]-.09, -.05)[0]; blob((0, -p[1]-.04, p[2]-.03), (.115, .014, .034), 'black', .6, .7, 12, 6)
        # driver
        x, L, z = -.37, f-.14, zs+.07; h = z+.62; blob((x, L-.03, z+.26), (.19, .115, .27), 'shirt', .7, .8, 12, 8, (-.12, 0, 0)); blob((x, L-.02, h), (.078, .098, .118), 'skin', 1, 1, 12, 8); blob((x, L-.035, h+.028), (.085, .102, .112), 'hair', 1, 1, 12, 8); tube([(x, L-.03, h-.15), (x, L-.02, h-.05)], .05, 'skin', 8)
        for k in (-1, 1): tube([(x+k*.19, L-.02, z+.42), (x+k*.24, L+.08, z+.20), (x+k*.15, w[1]-.02, w[2]+.09)], [.052, .045, .035], 'shirt' if k else 0, 7); blob((x+k*.145, w[1], w[2]+.10), (.035, .035, .04), 'skin', 1, 1, 8, 5); tube([(x+k*.09, L+.05, z-.02), (x+k*.12, L+.42, z+.05)], [.08, .06], 'hair', 7)
def clip(poly, c):
    """Part of polygon inside a convex one."""
    if area(c) < 0: c = c[::-1]
    p = list(poly)
    for a, b in zip(c, c[1:]+c[:1]):
        sd = lambda q: (b[0]-a[0])*(q[1]-a[1])-(b[1]-a[1])*(q[0]-a[0]); o = []
        for u, w in zip(p, p[1:]+p[:1]):
            su, sw = sd(u), sd(w)
            if su >= 0: o.append(u)
            if su*sw < 0: t = su/(su-sw); o.append((u[0]+(w[0]-u[0])*t, u[1]+(w[1]-u[1])*t))
        p = o
        if len(p) < 3: return []
    return p

# ---------- wheels ----------
def wheel(c):
    """One wheel centred on the origin, outer face towards +X. Tyre, rim, spokes, brake disc."""
    r = c['r']; hw = c.get('tw', .105); rr = r-c.get('wall', .105); n = 14 if LOW else 40; st = c['rim']; spin = lambda v, a: [(x, y*math.cos(a)-z*math.sin(a), y*math.sin(a)+z*math.cos(a)) for x, y, z in v]
    if LOW:
        lathe([(hw*.80, rr-.004), (hw, r*.88), (hw*.80, r), (-hw*.80, r), (-hw*.95, r*.85)], 'rubber', n); role = 'rim' if st[0] != 'dark' else 'rimd'; lathe([(hw*.55, .0005), (hw*.55, rr*.96), (hw*.84, rr)], 'black', n)
        k = st[1] if st[1] < 11 else 8
        for i in range(k): B.geo(role, spin([(hw*.62, -.025, .02), (hw*.62, .025, .02), (hw*.72, .03 if st[0] != 'steel' else .07, rr), (hw*.72, -.03 if st[0] != 'steel' else -.07, rr)], 2*pi*i/k), [(0, 1, 2, 3)], 30)
        return
    lathe([(hw*.84, rr-.004), (hw*.93, rr+.012), (hw*1.0, rr+(r-rr)*.30), (hw*1.02, rr+(r-rr)*.42), (hw*1.0, rr+(r-rr)*.62), (hw*.95, r*.955), (hw*.86, r*.987), (hw*.72, r)], 'rubber', n, angle=50)
    x = [.72, .46, .43, .37, .34, .06, .03, -.03, -.06, -.34, -.37, -.43, -.46, -.72]; lathe([(hw*q, r-(.009 if i % 4 in (2, 3) else 0)) for i, q in enumerate(x)]+[(-hw*.95, r*.955), (-hw*.9, rr)], 'rubber', n, angle=30)
    role = {'dark': 'rimd', 'steel': 'rim', 'alloy': 'rim'}[st[0]]
    lathe([(hw*.60, rr-.020), (hw*.86, rr-.012), (hw*.90, rr-.004), (hw*.86, rr+.002)], role, n); lathe([(-hw*.7, rr-.028), (hw*.60, rr-.020)], 'black', n); lathe([(-hw*.25, 0.0005), (-hw*.25, rr-.02)], 'black', 20)
    lathe([(hw*.10, .04), (hw*.10, rr*.80), (hw*.02, rr*.80)], 'disc', 28)
    if st[0] == 'steel':
        lathe([(hw*.76, .0005), (hw*.76, .035), (hw*.66, .05), (hw*.60, rr*.42), (hw*.74, rr*.62), (hw*.70, rr*.72), (hw*.52, rr-.018)], role, n)
        for i in range(st[1]): a = 2*pi*i/st[1]; B.geo('black', spin([(hw*(.735 if abs(t) < 9 else 0)+.002, .024*math.cos(t), rr*.70+.017*math.sin(t)) for t in [2*pi*j/8 for j in range(8)]], a), [tuple(range(8))], 30)
        return
    lathe([(hw*.70, .0005), (hw*.70, .026), (hw*.62, .034), (hw*.62, .060), (hw*.35, .070)], role, 20)
    for i in range(5): B.geo('black', spin([(hw*.622, .007*math.cos(t), .047+.007*math.sin(t)) for t in [2*pi*j/6 for j in range(6)]], 2*pi*i/5), [tuple(range(6))], 30)
    N, tw, wd, twin = st[1], st[2], st[3], st[4] if len(st) > 4 else 0
    for i in range(N):
        for t in ((-twin, twin) if twin else (0,)):
            v = []; sec = ((.045, .62, .9), (rr*.45, .56, .85), (rr*.78, .62, .9), (rr-.010, .80, 1.35))
            for j, (q, x, k) in enumerate(sec):
                m = tw*(q/rr)**1.5+t*(q/rr); W = wd*k/2; w_ = [(hw*x-.030, m*q-W*1.05, q), (hw*x-.004, m*q-W, q), (hw*x, m*q-W*.55, q), (hw*x, m*q+W*.55, q), (hw*x-.004, m*q+W, q), (hw*x-.030, m*q+W*1.05, q)]; v += w_
            B.geo(role, spin(v, 2*pi*i/N), [(j*6+k, j*6+k+1, (j+1)*6+k+1, (j+1)*6+k) for j in range(3) for k in range(5)], 32)

exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cartypes.py')).read())

# ---------- export ----------
COL = dict(paint=(.6, .6, .62), glass=(.03, .04, .05), cover=(.5, .5, .5), black=(.02, .02, .02), gloss=(.01, .01, .01), frit=(.01, .01, .01), gap=(.005, .005, .005), chrome=(.8, .8, .8), rubber=(.03, .03, .03), rim=(.55, .56, .58), rimd=(.06, .06, .065), lamp=(.9, .92, .95), drl=(1, 1, 1), bezel=(.05, .05, .055), tailb=(.2, .005, .005), tail=(.6, .01, .01), brake=(.5, .01, .01), amber=(.8, .3, .02), rev=(.8, .8, .8), interior=(.12, .115, .11), seat=(.2, .19, .18), liner=(.4, .39, .37), plate=(.8, .8, .8), mesh=(.02, .02, .02), well=(.012, .012, .012), disc=(.35, .35, .36), mirror=(.8, .8, .8), cloth=(.03, .03, .03), sign=(.9, .8, .3), sirenr=(.5, .01, .01), sirenb=(.01, .05, .5), shirt=(.3, .35, .4), skin=(.35, .2, .12), hair=(.02, .015, .012), red=(.5, .01, .01), seatb=(.02, .02, .02))
def obj(name, o, occl, dist):
    v, n, t = np.concatenate(o.v), np.concatenate(o.n), np.concatenate(o.t); R = list(o.r); keep, seen, nv = [], {}, len(v); ev = []
    # Blender crashes on triangles with a repeated corner and on two with the same corners:
    # drop those, but give a back-to-back pair its own corners
    for k, q in enumerate(t.tolist()):
        if len(set(q)) < 3: continue
        i = q.index(min(q)); q = q[i:]+q[:i]; s = tuple(sorted(q))
        if s in seen:
            if seen[s] == q: continue
            ev += q; q = [nv+len(ev)-3, nv+len(ev)-2, nv+len(ev)-1]
        else: seen[s] = q
        keep.append((q, R[k]))
    v, n, t = np.concatenate([v, v[ev]]) if ev else v, np.concatenate([n, n[ev]]) if ev else n, np.array([q for q, _ in keep]); o.r = [r for _, r in keep]
    if len(R) != len(t) or ev: print('@@', name, 'dropped', len(R)-len(t), 'split', len(ev)//3)
    roles = sorted(set(o.r)); me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in v], [], [tuple(int(i) for i in q) for q in t], shade_flat=False)
    for r in roles:
        m = bpy.data.materials.get(r) or bpy.data.materials.new(r); m.use_nodes = True; b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*COL[r], 1); b.inputs['Roughness'].default_value = {'paint': .25, 'glass': .03, 'cover': .02, 'gloss': .08, 'frit': .08, 'chrome': .1, 'rim': .3, 'bezel': .2, 'tail': .1, 'tailb': .1}.get(r, .6); b.inputs['Metallic'].default_value = {'chrome': 1, 'rim': .9, 'disc': 1, 'mirror': 1, 'paint': .3}.get(r, 0)
        if r in ('glass', 'cover'): b.inputs['Alpha'].default_value = .35 if r == 'glass' else .15
        me.materials.append(m)
    ix = {r: i for i, r in enumerate(roles)}; me.polygons.foreach_set('material_index', [ix[r] for r in o.r]); n = n/np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]; me.attributes.new('custom_normal', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', n.astype('f').ravel()); me.update()
    # how much sky each vertex can see, so creases, wells and cabins are darker
    clear = {k for k in range(len(t)) if o.r[k] in ('glass', 'cover', 'shirt', 'skin', 'hair')}; V = [Vector(p) for p in v]+([Vector(p) for p in ((-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0))] if occl else []); T = [tuple(int(i) for i in q) for k, q in enumerate(t) if k not in clear]+([(len(v), len(v)+1, len(v)+2, len(v)+3)] if occl else []); tr = BVHTree.FromPolygons(V, T)
    rng = np.random.RandomState(3); N = 20; dirs = []
    for i in range(N): a, b = 2*pi*i*.618, math.sqrt((i+.5)/N); dirs.append((b*math.cos(a), b*math.sin(a), math.sqrt(1-b*b)))
    free = set(int(i) for k in range(len(t)) if o.r[k] in ('glass', 'cover', 'plate') for i in t[k]); ao = np.ones(len(v)); assert np.isfinite(v).all() and np.isfinite(n).all(), name
    for i in range(len(v)):
        if i in free: continue
        q = Vector(n[i]); M = q.to_track_quat('Z', 'Y').to_matrix(); p = Vector(v[i])+q*.014; ao[i] = 1-sum((1-(h[3]/dist)*.6) for h in (tr.ray_cast(p, M@Vector(d), dist) for d in dirs) if h[0] is not None)/N
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); w = np.maximum(np.bincount(e[:, 0], minlength=len(v)), 1)
    for _ in range(3): ao = ao*.4+.6*np.where(w > 1, np.bincount(e[:, 0], ao[e[:, 1]], len(v))/w, ao)
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.stack([ao, ao, ao, np.ones(len(ao))], 1).ravel().astype('f')); me.color_attributes.active_color = ca
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); print('@@', name, len(t), 'tris', len(v), 'verts', flush=True); return ob
def make(kind):
    global B, LOW
    bpy.ops.wm.read_factory_settings(use_empty=True); c = TYPES[kind]; bike = kind == 'bike'; made = {}
    for LOW, nb, nw in ((False, 'Body', 'Wheel_FL'), (True, 'BodyLow', 'WheelLow')):
        B = Out(); (motorbike if bike else lambda c: Car(c).build())(c); made[nb] = obj(nb, B, True, .45); B = Out(); (bikewheel if bike else wheel)(c); made[nw] = obj(nw, B, False, .12)
    W = made['Wheel_FL']; wb = c['wb']; hx = c.get('hx', c.get('w', 0)-.115)
    if bike: W.location = P3(0, wb[0], c['r'])
    else:
        W.location = P3(hx, wb[0], c['r'])
        for n, L, s in (('FR', wb[0], -1), ('RL', wb[1], 1), ('RR', wb[1], -1)): o = W.copy(); o.name = 'Wheel_'+n; bpy.context.collection.objects.link(o); o.location = P3(s*hx, L, c['r']); o.rotation_euler = (0, 0, 0 if s > 0 else pi)
    if 'nodes' in c:
        LOW = False
        for n, f in c['nodes'].items(): B = Out(); f(); made[n] = obj(n, B, False, .1)
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{kind}.glb', export_format='GLB', export_texcoords=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_cameras=False, export_lights=False)
    print('@@', kind, 'done', flush=True)
bad = []
for kind in KINDS or TYPES:
    # one broken type should not waste the turn for the others
    try: make(kind)
    except Exception: import traceback; traceback.print_exc(); bad.append(kind)
if bad: sys.exit('failed: '+' '.join(bad))
