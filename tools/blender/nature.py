"""Tropical planting. Leaf scans are hung on sprays and photographed into one atlas; trees grow towards light and carry those cards.
blender -b --python nature.py -- RAW OUTDIR   (RAW holds the ambientCG LeafSet022/024/014/023/Foliage001 and Poly Haven leaf sheets named in CREDITS.md)
Writes OUTDIR/leaves.png (cards on top, far-away impostors in the last row) and OUTDIR/nature.glb"""
import bpy, sys, math, random, os
import numpy as np
from mathutils import Vector, Euler, Matrix
RAW, OUT = sys.argv[sys.argv.index('--')+1:][:2]
AW, AH, CARD = 2048, 2560, 512
SRC = {  # sheet: colour, alpha, tint, leaf rectangles (x0, y0, x1, y1 from the top left, edge the stalk is on)
 'ell': ('LeafSet022/LeafSet022_1K-PNG_Color.png', 'LeafSet022/LeafSet022_1K-PNG_Opacity.png', (.40,.52,.40), [(.39,.02,.61,.47,'b'),(.72,.03,.94,.46,'b'),(.38,.52,.61,.97,'b'),(.70,.52,.94,.97,'b'),(.06,.02,.29,.45,'b')]),
 'oval': ('LeafSet024/LeafSet024_1K-PNG_Color.png', 'LeafSet024/LeafSet024_1K-PNG_Opacity.png', (.46,.56,.42), [(.02,0,.32,.34,'b'),(.35,0,.65,.33,'b'),(.68,0,.98,.33,'b'),(.02,.33,.32,.66,'b'),(.35,.34,.65,.66,'b'),(.68,.33,.98,.66,'b')]),
 'saw': ('LeafSet014/LeafSet014_1K-PNG_Color.png', 'LeafSet014/LeafSet014_1K-PNG_Opacity.png', (.34,.47,.34), [(.05,.03,.29,.51,'b'),(.37,.01,.63,.49,'b'),(.72,.02,.97,.49,'b'),(.05,.51,.33,.98,'b'),(.39,.5,.67,.98,'b')]),
 'heart': ('LeafSet023/LeafSet023_1K-PNG_Color.png', 'LeafSet023/LeafSet023_1K-PNG_Opacity.png', (.36,.50,.40), [(.02,.01,.5,.3,'l'),(.51,.01,1,.31,'l'),(.02,.34,.5,.65,'l'),(.51,.35,1,.64,'l')]),
 'bip': ('ph/jacaranda_tree/leaves_diff.png', 'ph/jacaranda_tree/leaves_alpha.png', (.62,.80,.50), [(.15,0,1,.5,'l'),(.23,.55,1,1,'r')]),
 'fern': ('ph/fern_02/Diffuse.png', 'ph/fern_02/Alpha.png', (.95,1.1,.8), [(.1,.08,.27,.95,'b'),(.31,0,.48,.78,'b'),(.5,0,.68,.52,'b'),(.71,.1,.88,.78,'b')]),
 'weed': ('ph/weed_plant_02/Diffuse.png', 'ph/weed_plant_02/Alpha.png', (.95,1.05,.8), [(.24,0,.72,.29,'r'),(.02,.48,.68,.76,'r')]),
 'cal': ('ph/calathea_orbifolia_01/Diffuse.png', 'ph/calathea_orbifolia_01/Alpha.png', (1.3,1.4,1.1), [(.02,0,.44,.46,'b'),(.46,0,.9,.46,'b'),(.02,.5,.44,.97,'b'),(.46,.5,.9,.97,'b')]),
 'grass': ('Foliage001/Foliage001_1K-PNG_Color.png', 'Foliage001/Foliage001_1K-PNG_Opacity.png', (.95,1.05,.55), [(.02,.06,.12,.93,'b'),(.14,.03,.2,.93,'b'),(.21,.06,.32,.93,'b'),(.35,.06,.42,.93,'b'),(.42,.06,.53,.93,'b'),(.53,.08,.6,.93,'b'),(.62,.1,.73,.93,'b'),(.75,.08,.84,.93,'b')]),
}
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    try: sc.render.engine = 'BLENDER_EEVEE'
    except TypeError: sc.render.engine = 'BLENDER_EEVEE_NEXT'
    try: sc.eevee.taa_render_samples = 48
    except Exception: pass
    return sc
MC = {}
def leafmat(src, col=None, k=1):
    """col paints the scan's light and shade another colour, for petals and bracts"""
    key = (src, col, k)
    if key in MC: return MC[key]
    c, a, tint, _ = SRC[src]; m = bpy.data.materials.new('m'); m.use_nodes = True; T = m.node_tree; T.nodes.clear(); N, L = T.nodes, T.links
    def img(p, data=False): n = N.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(os.path.join(RAW, p), check_existing=True); n.extension = 'EXTEND'; n.image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; return n
    ci, ai = img(c), img(a, True); ci.image.alpha_mode = 'NONE' if hasattr(ci.image, 'alpha_mode') else ci.image.alpha_mode
    mul = N.new('ShaderNodeVectorMath'); mul.operation = 'MULTIPLY'
    if col: bw = N.new('ShaderNodeRGBToBW'); L.new(ci.outputs[0], bw.inputs[0]); L.new(bw.outputs[0], mul.inputs[0]); mul.inputs[1].default_value = tuple(q*k for q in col)
    else: L.new(ci.outputs[0], mul.inputs[0]); mul.inputs[1].default_value = tuple(q*k for q in tint)
    b = N.new('ShaderNodeBsdfDiffuse'); L.new(mul.outputs[0], b.inputs[0]); t = N.new('ShaderNodeBsdfTransparent'); g = N.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = .5; L.new(ai.outputs[0], g.inputs[0])
    mx = N.new('ShaderNodeMixShader'); L.new(g.outputs[0], mx.inputs[0]); L.new(t.outputs[0], mx.inputs[1]); L.new(b.outputs[0], mx.inputs[2]); o = N.new('ShaderNodeOutputMaterial'); L.new(mx.outputs[0], o.inputs[0]); MC[key] = m; return m
def flat(col):
    key = ('flat', col)
    if key not in MC: m = bpy.data.materials.new('f'); m.use_nodes = True; T = m.node_tree; T.nodes.clear(); b = T.nodes.new('ShaderNodeBsdfDiffuse'); b.inputs[0].default_value = (*col, 1); o = T.nodes.new('ShaderNodeOutputMaterial'); T.links.new(b.outputs[0], o.inputs[0]); MC[key] = m
    return MC[key]
class Sheet:
    """collects leaves for the whole atlas; coordinates are atlas cells, y up"""
    def __init__(s): s.d = {}
    def add(s, m, v, f, uv):
        V, F, U = s.d.setdefault(m, ([], [], [])); i = len(V); V += v; F += [tuple(i+k for k in q) for q in f]; U += [uv[k] for q in f for k in q]
    def leaf(s, src, p, ang, L, w=None, tilt=(0, 0), z=0, i=None, col=None, k=1, bend=.12):
        """a leaf with its stalk at p, pointing along ang"""
        r = SRC[src][3]; x0, y0, x1, y1, e = r[i if i is not None else R.randrange(len(r))]; asp = (x1-x0)/(y1-y0) if e == 'b' else (y1-y0)/(x1-x0); w = w or L*asp; M = Matrix.Translation((p[0], p[1], z))@Euler((tilt[0], tilt[1], ang-math.pi/2), 'XYZ').to_matrix().to_4x4(); nx, ny = 2, 4; v, uv, f = [], [], []
        for j in range(ny+1):
            for a in range(nx+1):
                s_, t = a/nx, j/ny; v.append(M@Vector(((s_-.5)*w, t*L, bend*L*(math.sin(t*2.2)-t*.9)+abs(s_-.5)*w*.35)))
                u = {'b': (x0+(x1-x0)*s_, y1+(y0-y1)*t), 'l': (x0+(x1-x0)*t, y0+(y1-y0)*s_), 'r': (x1+(x0-x1)*t, y1+(y0-y1)*s_)}[e]; uv.append((u[0], 1-u[1]))
        for j in range(ny):
            for a in range(nx): q = j*(nx+1)+a; f.append((q, q+1, q+nx+2, q+nx+1))
        s.add(leafmat(src, col, k), v, f, uv)
    def stick(s, a, b, r0, r1, col, z=-.02):
        a, b = Vector((a[0], a[1], z)), Vector((b[0], b[1], z)); d = (b-a).normalized(); n = Vector((-d.y, d.x, 0)); s.add(flat(col), [a+n*r0, a-n*r0, b-n*r1, b+n*r1], [(0, 1, 2, 3)], [(0, 0)]*4)
    def build(s):
        for m, (V, F, U) in s.d.items():
            me = bpy.data.meshes.new('c'); me.from_pydata([tuple(x) for x in V], [], F); me.materials.append(m); me.uv_layers.new(name='UVMap').data.foreach_set('uv', [c for t in U for c in t]); me.polygons.foreach_set('use_smooth', [True]*len(F)); bpy.context.scene.collection.objects.link(bpy.data.objects.new('c', me))
R = random.Random(5); TW = (.10, .075, .045); GS = (.13, .17, .05)
def cards(S):
    C = lambda i, j: (i+.5, 3.5-j)  # centre of a cell
    def spray(cx, cy, n, fill, rad=.47, tw=TW):
        """twigs from the middle out; fill(p, direction, how far along) hangs the leaves"""
        for t in range(n):
            a = t/n*6.283+R.uniform(-.25, .25); L = rad*R.uniform(.62, .84); q = (cx, cy); st = 6
            for j in range(st): a2 = a+R.uniform(-.16, .16); p = (q[0]+math.cos(a2)*L/st, q[1]+math.sin(a2)*L/st); S.stick(q, p, .006*(1-j/st)+.002, .006*(1-(j+1)/st)+.0015, tw); fill(p, a2, (j+1)/st); q = p
    rz = lambda: R.uniform(0, .16)
    tl = lambda k=.55: (R.uniform(-k, k), R.uniform(-k, k))
    # 0 rain tree: feathery bipinnate leaves
    x, y = C(0, 0); spray(x, y, 9, lambda p, a, t: [S.leaf('bip', p, a+sd*R.uniform(.35, 1.1), R.uniform(.13, .19), tilt=tl(), z=rz(), k=R.uniform(.62, .95).__round__(1), bend=.05) for sd in ((-1, 1) if R.random() < .75 else (1,))], .45)
    # 1 broad glossy leaves
    x, y = C(1, 0); spray(x, y, 10, lambda p, a, t: [S.leaf('ell', p, a+R.uniform(-1.3, 1.3), R.uniform(.13, .2), tilt=tl(), z=rz(), k=round(R.uniform(.7, 1.15), 1)) for _ in range(2 if t < .9 else 4)], .44)
    # 2 yellow flame: feathery leaves under upright yellow spikes
    x, y = C(2, 0); spray(x, y, 9, lambda p, a, t: S.leaf('bip', p, a+R.choice((-1, 1))*R.uniform(.3, 1), R.uniform(.14, .19), tilt=tl(), z=rz(), k=.8, bend=.05), .45)
    for _ in range(20):
        a, d = R.uniform(0, 6.28), R.uniform(.05, .34); px, py = x+math.cos(a)*d, y+math.sin(a)*d; b = a+R.uniform(-.5, .5)
        for j in range(16): q = (px+math.cos(b)*j*.007+R.uniform(-.014, .014), py+math.sin(b)*j*.007+R.uniform(-.014, .014)); S.leaf('oval', q, R.uniform(0, 6.28), .026, tilt=tl(.7), z=.2+R.uniform(0, .05), col=(1.9, 1.15, .06), k=round(R.uniform(.7, 1.1), 1))
    # 3 mixed dark shrub
    x, y = C(3, 0); spray(x, y, 9, lambda p, a, t: [S.leaf(R.choice(('saw', 'oval', 'heart')), p, a+R.uniform(-1.2, 1.2), R.uniform(.09, .16), tilt=tl(), z=rz(), k=round(R.uniform(.6, 1), 1)) for _ in range(3)], .45)
    # 4+8 coconut frond and 5+9 royal palm frond: 1 wide, 2 long, stalk at the bottom
    def frond(cx, n, wid, up, droop, seed, plume):
        r = random.Random(seed); b0, b1 = 1.02, 2.97
        for j in range(12): S.stick((cx, b0+(b1-b0)*j/12), (cx, b0+(b1-b0)*(j+1)/12), .016*(1-j/12)+.003, .016*(1-(j+1)/12)+.003, (.20, .22, .07), z=.05)
        for i in range(n):
            t = i/n; yb = b0+.1+(b1-b0-.12)*t; L = wid*(math.sin(min(1, t*3.2+.35)*1.57))*(1-.62*max(0, t-.35)**1.4/.55)
            for sd in (-1, 1):
                if r.random() < .05: continue
                a = 1.57-sd*(1.25-.75*t+r.uniform(-.07, .07)-up); l = L*r.uniform(.86, 1.04); m = 5; pts = []; w = .0125*(1+plume*.2); q = Vector((cx, yb)); aa = a
                for j in range(m+1): pts.append((q.copy(), aa)); aa += (-(sd)*droop/m*(j/m))+r.uniform(-.015, .015); q = q+Vector((math.cos(aa), math.sin(aa)))*l/m
                v, uv = [], []; rc = SRC['grass'][3][r.choice((1, 3, 5))]; z = r.uniform(-.03, .03); k = round(r.uniform(.55, 1.05), 1)
                for j, (p, an) in enumerate(pts): ww = w*(1-(j/m)**2.2*.93)*(1 if j else .6); nn = Vector((-math.sin(an), math.cos(an))); zz = z-(j/m)**2*.05; v += [Vector((*(p+nn*ww), zz)), Vector((*(p-nn*ww), zz-.006))]; tt = .12+.6*j/m; ux = (rc[0]+rc[2])/2; uv += [(ux-.006, tt), (ux+.006, tt)]
                S.add(leafmat('grass', None, k) if r.random() > .05 else leafmat('grass', (1.6, 1.0, .5), .8), v, [(2*j, 2*j+1, 2*j+3, 2*j+2) for j in range(m)], uv)
    frond(.5, 92, .50, .05, .35, 5, 0); frond(1.5, 128, .43, .15, .15, 9, 1)
    # 6+10 banana leaf, torn along the veins
    r = random.Random(12); cx = 2.5; b0 = 1.02; Lb = 1.94
    S.stick((cx, b0), (cx, b0+Lb), .020, .004, (.36, .42, .14), z=.05); e = 0; tear = {(1, 0): 1, (-1, 0): 1}
    for sd in (-1, 1):
        t = .10
        while t < .995:
            dt = r.uniform(.022, .09); t2 = min(1, t+dt); wd = lambda q: .40*math.sin(min(1, (q-.06)*3.0)*1.45)*(1-max(0, q-.62)**2*6.6); sl = .10; g = .004+(r.random() < .35)*.014; v, uv = [], []; k = round(r.uniform(.8, 1.05), 1)
            for j in range(6):
                f_ = j/5
                for q, o in ((t, g*f_), (t2, -g*f_)): W = max(.004, wd(q)); v.append(Vector((cx+sd*W*f_, b0+Lb*(q+o)+sl*f_*(.4+.6*(1-q)), .02-f_*f_*.06*r.uniform(.6, 1.4)))); uv.append((.47+(q-t)*.4, .14+.24*f_))
            S.add(leafmat('ell', (.30, .52, .085), k), v, [(2*j, 2*j+1, 2*j+3, 2*j+2) for j in range(5)], uv)
            if r.random() < .3: S.stick((cx+sd*wd(t2)*.93, b0+Lb*(t2-.01)+sl*(.4+.6*(1-t2))), (cx+sd*wd(t2)*1.0, b0+Lb*(t2-.02)+sl), .008, .004, (.23, .15, .06), z=.03)
            t = t2
    # 7 bougainvillea, 11 hibiscus
    x, y = C(3, 1); spray(x, y, 9, lambda p, a, t: [S.leaf('oval', p, a+R.uniform(-1.4, 1.4), R.uniform(.05, .08), tilt=tl(), z=rz(), k=.8) for _ in range(3)], .46)
    for _ in range(78):
        a, d = R.uniform(0, 6.28), .42*math.sqrt(R.random()); px, py = x+math.cos(a)*d, y+math.sin(a)*d; b = R.uniform(0, 6.28); z = .2+R.uniform(0, .08); c = R.choice(((1.5, .07, .55), (1.25, .04, .42), (1.7, .16, .75)))
        for j in range(3): S.leaf('oval', (px, py), b+j*2.09, R.uniform(.04, .055), w=.042, tilt=tl(.5), z=z, col=c)
        S.leaf('oval', (px-.006, py-.006), 0, .012, z=z+.03, col=(2, 1.9, 1.3))
    x, y = C(3, 2); spray(x, y, 9, lambda p, a, t: [S.leaf('saw', p, a+R.uniform(-1.4, 1.4), R.uniform(.09, .13), tilt=tl(), z=rz(), k=round(R.uniform(.7, 1), 1)) for _ in range(3)], .46)
    for _ in range(5):
        a, d = R.uniform(0, 6.28), R.uniform(.08, .33); px, py = x+math.cos(a)*d, y+math.sin(a)*d; b = R.uniform(0, 6.28)
        for j in range(5): S.leaf('heart', (px, py), b+j*1.257, .062, w=.062, tilt=(.35, 0), z=.24+j*.004, col=(1.25, .035, .03))
        S.stick((px, py), (px+math.cos(b+.6)*.05, py+math.sin(b+.6)*.05), .004, .003, (.85, .35, .08), z=.33)
    # 12 frangipani: long leaves in a rosette, white and yellow flowers
    x, y = C(0, 3)
    for j in range(30): a = j*2.4; S.leaf('ell', (x+math.cos(a)*.03, y+math.sin(a)*.03), a, R.uniform(.34, .45), w=R.uniform(.09, .12), tilt=(R.uniform(-.1, .5), R.uniform(-.3, .3)), z=.02+j*.004, k=round(R.uniform(.75, 1.15), 1))
    for _ in range(9):
        a, d = R.uniform(0, 6.28), R.uniform(0, .11); px, py = x+math.cos(a)*d, y+math.sin(a)*d; b = R.uniform(0, 6.28); z = .24+R.uniform(0, .05)
        for j in range(5): S.leaf('oval', (px, py), b+j*1.257, .05, w=.036, tilt=(.25, .2), z=z+j*.002, col=(2.7, 2.6, 2.2))
        S.leaf('oval', (px-.011, py-.011), .78, .024, z=z+.03, col=(2.4, 1.5, .1))
    # 13 fern tuft and 14 lawn tuft, 15 weeds: these grow from the bottom edge
    x, y = 1.5, .02
    for j in range(24): a = 1.57+R.uniform(-1.3, 1.3); S.leaf('fern', (x+R.uniform(-.05, .05), y), a, R.uniform(.45, .92)*(1-.35*abs(a-1.57)), tilt=(R.uniform(-.5, .1), R.uniform(-.4, .4)), z=R.uniform(0, .3), k=round(R.uniform(.7, 1.1), 1), bend=.2)
    x = 2.5
    for j in range(150): o = R.gauss(0, .17); a = 1.57-o*1.5+R.uniform(-.35, .35); S.leaf('grass', (x+max(-.42, min(.42, o)), y), a, R.uniform(.25, .8), w=R.uniform(.02, .036), z=R.uniform(0, .3), i=R.randrange(7), k=round(R.uniform(.6, 1.2), 1), bend=.1)
    x = 3.5
    for j in range(60): o = R.gauss(0, .15); a = 1.57-o*1.6+R.uniform(-.4, .4); S.leaf('grass', (x+o, y), a, R.uniform(.4, .9), w=R.uniform(.02, .035), z=R.uniform(0, .2), i=R.randrange(7), k=round(R.uniform(.5, .9), 1))
    for j in range(16): a = 1.57+R.uniform(-1.2, 1.2); S.leaf(R.choice(('weed', 'cal')), (x+R.uniform(-.12, .12), y+R.uniform(0, .25)), a, R.uniform(.28, .5), tilt=tl(.5), z=.1+R.uniform(0, .2), k=round(R.uniform(.7, 1.1), 1))
def light(sc, e=2.0, amb=.75):
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (amb, amb, amb, 1)
    l = bpy.data.lights.new('s', 'SUN'); l.energy = e; l.angle = .15; o = bpy.data.objects.new('s', l); o.rotation_euler = (.45, .35, 0); sc.collection.objects.link(o); return o
def shoot(sc, w, h, path, loc, rot, scale):
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = scale; c.clip_end = 500; o = bpy.data.objects.new('c', c); o.location = loc; o.rotation_euler = rot; sc.collection.objects.link(o); sc.camera = o
    sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'; sc.render.resolution_x, sc.render.resolution_y = w, h; sc.render.filepath = path; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; bpy.ops.render.render(write_still=True)
def pixels(p): i = bpy.data.images.load(p, check_existing=False); i.colorspace_settings.name = 'Non-Color'; i.alpha_mode = 'CHANNEL_PACKED'; a = np.empty(i.size[0]*i.size[1]*4, np.float32); i.pixels.foreach_get(a); return a.reshape(i.size[1], i.size[0], 4)
def save(a, p): i = bpy.data.images.new('o', a.shape[1], a.shape[0], alpha=True); i.alpha_mode = 'CHANNEL_PACKED'; i.colorspace_settings.name = 'Non-Color'; i.pixels.foreach_set(a.astype(np.float32).ravel()); i.filepath_raw = p; i.file_format = 'PNG'; i.save()
def bleed(a, cell):
    """push leaf colour out under the transparent part, inside each cell, so small mip levels have no dark rims"""
    H, W, _ = a.shape
    for y in range(0, H, cell):
        for x in range(0, W, cell):
            t = a[y:y+cell, x:x+cell]; lv = []; c = t[..., :3]*t[..., 3:]; w = t[..., 3:].copy()
            while c.shape[0] > 1: lv.append((c, w)); n = c.shape[0]//2; f = lambda q: q.reshape(n, 2, n, 2, -1).sum((1, 3)); c, w = f(c), f(w)
            o = c/np.maximum(w, 1e-6)
            for c, w in reversed(lv): o = o.repeat(2, 0).repeat(2, 1); q = c/np.maximum(w, 1e-6); m = np.clip(w*4, 0, 1); o = o*(1-m)+q*m
            t[..., :3] = o
    return a
sc = reset(); S = Sheet(); cards(S); S.build(); light(sc); shoot(sc, 2048, 2048, OUT+'/_cards.png', (2, 2, 9), (0, 0, 0), 4)
top = bleed(pixels(OUT+'/_cards.png'), 512); at = np.zeros((AH, AW, 4), np.float32); at[512:] = top; save(at, OUT+'/leaves.png')

# ---------- growing ----------
def uvc(i, j, h=1):
    """uv box of a card cell (blender v runs up)"""
    return i/4, 1-(j+h)*512/AH, (i+1)/4, 1-j*512/AH
CELL = {'rain': uvc(0, 0), 'broad': uvc(1, 0), 'flame': uvc(2, 0), 'shrub': uvc(3, 0), 'coco': uvc(0, 1, 2), 'royal': uvc(1, 1, 2), 'banana': uvc(2, 1, 2), 'boug': uvc(3, 1), 'hib': uvc(3, 2), 'frang': uvc(0, 3), 'fern': uvc(1, 3), 'grass': uvc(2, 3), 'weed': uvc(3, 3)}
SOLID = ((CELL['banana'][0]+.125-.005), CELL['banana'][1]+.2)  # plain green, for crownshafts and coconuts
class Tree:
    def __init__(s): s.v, s.n, s.c, s.u, s.f, s.m = [], [], [], [], [], []
    def tube(s, pts, rad, sides, col, tile=1.0, mat=0, caps=False, solid=None):
        n0 = len(s.v); up = Vector((.31, .95, 0)); L = 0
        for i, p in enumerate(pts):
            d = (pts[min(i+1, len(pts)-1)]-pts[max(0, i-1)]).normalized(); a = d.cross(up); a = (a if a.length > .05 else d.orthogonal()).normalized(); b = d.cross(a)
            if i: L += (p-pts[i-1]).length
            for k in range(sides+1): q = 2*math.pi*k/sides; o = a*math.cos(q)+b*math.sin(q); s.v.append(p+o*rad[i]); s.n.append(o); s.c.append(col(p, rad[i]) if callable(col) else col); s.u.append(solid or (k/sides*max(1, round(rad[0]*4))*tile, L*.55*tile))
        for i in range(len(pts)-1):
            for k in range(sides): a = n0+i*(sides+1)+k; s.f.append((a, a+1, a+sides+2, a+sides+1)); s.m.append(mat)
    def card(s, p, M, w, h, cell, c, nor, foot=False, bend=0):
        """M turns the card; nor(point) gives soft normals so a crown is lit as one mass"""
        x0, y0, x1, y1 = CELL[cell]; i = len(s.v); e = .004; rows = 2 if bend else 1
        for j in range(rows+1):
            t = j/rows
            for sx in (0, 1): y = (t if foot else t-.5)*h; q = p+M@Vector(((sx-.5)*w, y, -bend*t*t*h)); s.v.append(q); s.n.append(nor(q)); s.c.append(c); s.u.append((x0+e+(x1-x0-2*e)*sx, y0+e+(y1-y0-2*e)*t))
        for j in range(rows): k = i+j*2; s.f.append((k, k+1, k+3, k+2)); s.m.append(1)
    def make(s, name):
        me = bpy.data.meshes.new(name); me.from_pydata([tuple(x) for x in s.v], [], s.f); mats = [bark, leaf]; used = sorted(set(s.m))
        for k in used: me.materials.append(mats[k])
        me.polygons.foreach_set('material_index', [used.index(k) for k in s.m]); me.polygons.foreach_set('use_smooth', [True]*len(s.f)); me.uv_layers.new(name='UVMap').data.foreach_set('uv', [c for q in s.f for k in q for c in s.u[k]])
        ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', [c for q in s.c for c in ((*q, 1) if len(q) == 3 else q)]); me.color_attributes.active_color = ca; me.normals_split_custom_set_from_vertices([tuple(Vector(x).normalized()) for x in s.n])
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); print('@@', name, sum(len(q)-2 for q in s.f), [round(x, 1) for x in o.dimensions]); return o
def grow(seed, trunk, A, step, near, kill, bias=.12, lean=(0, 0)):
    """space colonisation: branches reach for points of light"""
    r = np.random.default_rng(seed); P = [np.array((0., 0., 0.))]; par = [-1]; n = max(2, int(trunk/step))
    for i in range(n): P.append(P[-1]+np.array((lean[0]+r.normal(0, .07), lean[1]+r.normal(0, .07), 1.))*trunk/n); par.append(len(P)-2)
    A = A.copy()
    for _ in range(140):
        if not len(A): break
        Q = np.array(P); d = np.linalg.norm(A[:, None]-Q[None], axis=2); j = d.argmin(1); m = d.min(1); reach = m < near
        if not reach.any(): reach = m <= m.min()+.01
        new = 0
        for k in np.unique(j[reach]):
            v = A[reach & (j == k)]-Q[k]; v = (v/np.linalg.norm(v, axis=1)[:, None]).sum(0); v = v/(np.linalg.norm(v)+1e-6)+np.array((0, 0, bias))+r.normal(0, .12, 3); q = Q[k]+v/np.linalg.norm(v)*step
            if any(par[c] == k and np.linalg.norm(P[c]-q) < step*.35 for c in range(len(P)) if par[c] == k): continue
            P.append(q); par.append(int(k)); new += 1
        Q = np.array(P); A = A[np.linalg.norm(A[:, None]-Q[None], axis=2).min(1) > kill]
        if not new: A = A[r.random(len(A)) > .3]
    return np.array(P), par
def thick(P, par, r0, e=2.1):
    w = np.zeros(len(P)); ch = [[] for _ in P]
    for i, p in enumerate(par):
        if p >= 0: ch[p].append(i)
    for i in range(len(P)-1, -1, -1): w[i] = sum(w[c]**e for c in ch[i])**(1/e) if ch[i] else 1
    return w/w[0]*r0, ch
def limbs(T, P, r, ch, lo, col, flare):
    cut = .075 if lo else .022; st = [0]
    while st:
        i = st.pop(); pts, rad = [Vector(P[i])], [r[i]]; k = i; n = 0
        while ch[k]:
            c = sorted(ch[k], key=lambda q: -r[q]); st += [(k, q) for q in c[1:] if r[q] > cut] and [q for q in c[1:] if r[q] > cut]; k = c[0]; n += 1
            if r[k] < cut and len(pts) > 1: break
            if n % (3 if lo else 2) == 0 or not ch[k]: pts.append(Vector(P[k])); rad.append(r[k])
        if len(pts) < 2: continue
        if i == 0: rad = [q*(1+flare*max(0, 1-p.z/1.6)**2) for p, q in zip(pts, rad)]
        else: q = par_[i]; pts.insert(0, Vector(P[q])); rad.insert(0, rad[0])
        big = rad[0]; T.tube(pts, rad, (5 if big > .2 else 3) if lo else (10 if big > .25 else 6 if big > .08 else 4), col)
par_ = None
def broadleaf(name, seed, trunk, env, r0, sp, step=.55, near=3.2, kill=1.0, bark_c=(.5, .45, .4), flare=.9, size=1.9, k_hi=3, n_lo=70, flat_=.5, hang=0, flower=0, ferns=0, lean=(0, 0), n_att=420):
    """env(rng, n) gives points inside the crown"""
    global par_
    rg = np.random.default_rng(seed); A = env(rg, n_att); P, par = grow(seed, trunk, A, step, near, kill, lean=lean); par_ = par; r, ch = thick(P, par, r0)
    far = np.zeros(len(P), int)  # steps from the end of the longest twig: leaves sit on the last few
    for i in range(len(P)-1, 0, -1): far[par[i]] = max(far[par[i]], far[i]+1)
    tips = [i for i in range(len(P)) if far[i] <= 3 and P[i][2] > trunk*.8]; c0 = Vector(P[tips].mean(0)); ext = np.abs(P[tips]-np.array(c0)).max(0)+.5; zlo, zhi = P[tips][:, 2].min(), P[tips][:, 2].max()
    for lo in (False, True):
        T = Tree(); rr = random.Random(seed+lo); limbs(T, P, r, ch, lo, bark_c, flare); use = tips if not lo else rr.sample(tips, min(len(tips), n_lo))
        for i in use:
            for _ in range(k_hi if not lo else 1):
                p = Vector(P[i])+Vector((rr.gauss(0, .42), rr.gauss(0, .42), rr.gauss(0, .25))); s = size*rr.uniform(.75, 1.2)*(1.9 if lo else 1); rel = Vector(((p.x-c0.x)/ext[0], (p.y-c0.y)/ext[1], (p.z-c0.z)/ext[2])); dep = min(1, rel.length); h = (p.z-zlo)/max(.1, zhi-zlo)
                ao = .34+.66*min(1, max(dep**2*.75, h*.95)); tone = rr.uniform(.82, 1.12); c = (ao*tone, ao*tone*rr.uniform(.94, 1.03), ao*tone*rr.uniform(.8, 1)); e = Euler((rr.gauss(0, flat_)+hang*rr.choice((-1, 1)), rr.gauss(0, flat_), rr.uniform(0, 6.28))).to_matrix()
                nor = lambda q, c1=c0: Vector(((q.x-c1.x)/ext[0], (q.y-c1.y)/ext[1], (q.z-c1.z)/ext[2]+.75)).normalized()
                fl = flower and h > .45 and dep > .5 and rr.random() < flower; T.card(p, e, s, s, 'flame' if fl else sp, (min(1.3, c[0]*1.25),)*3 if fl else c, nor)
        if ferns and not lo:
            for i in [k for k in range(len(P)) if r[k] > .13 and P[k][2] > 2.4][::max(1, len(P)//(ferns*18))][:ferns]:
                for k in range(3): a = rr.uniform(0, 6.28); T.card(Vector(P[i])+Vector((0, 0, r[i]*.6)), Euler((1.15, 0, a+k*2.1)).to_matrix(), .9, .75, 'fern', (.8, .85, .75), lambda q: Vector((0, 0, 1)), True)
        T.make(name+('_lo' if lo else '_hi'))
def dome(R, zb, zt, th, pw=2.0, rag=.16):
    """umbrella: a shell th thick under a dome that spans zb at the rim to zt in the middle"""
    def f(g, n):
        a, q = g.uniform(0, 6.283, n), np.sqrt(g.uniform(0, 1, n)); ph = g.uniform(0, 6.28, 3); q2 = q*(1+rag*np.sin(a*3+ph[0])+rag*.7*np.sin(a*5+ph[1])); z = zb+(zt-zb)*(1-q**pw)-g.uniform(0, 1, n)**1.6*th; return np.stack((np.cos(a)*q2*R, np.sin(a)*q2*R, z), 1)
    return f
def ball(Rx, zb, zt, rag=.18, low=1.0):
    def f(g, n):
        u = g.normal(0, 1, (n, 3)); u /= np.linalg.norm(u, axis=1)[:, None]; q = g.uniform(.25, 1, n)**.5; ph = g.uniform(0, 6.28, 2); a = np.arctan2(u[:, 1], u[:, 0]); k = 1+rag*np.sin(a*3+ph[0]+u[:, 2]*3)+rag*.6*np.sin(a*5+ph[1]); z = u[:, 2]*np.where(u[:, 2] < 0, low, 1); return np.stack((u[:, 0]*q*Rx*k, u[:, 1]*q*Rx*k, (zb+zt)/2+z*q*(zt-zb)/2), 1)
    return f
def palm(name, seed, H, r0, lean, n, L, w, cell, el0, el1, droop, bark_c, shaft=0, nuts=0):
    for lo in (False, True):
        T = Tree(); rr = random.Random(seed); p = Vector((0, 0, -.1)); d = Vector((lean, lean*.3, 1)).normalized(); m = 5 if lo else 11; pts, rad = [p.copy()], [r0*(1.75 if not shaft else 1.35)]
        for k in range(m): p = p+d*H/m; pts.append(p.copy()); t = (k+1)/m; rad.append(r0*((1-.32*t) if not shaft else (1+.16*math.sin(t*3.1)-.22*t))); d = (d+Vector((0, 0, .06*11/m))).normalized()
        T.tube(pts, rad, 6 if lo else 11, bark_c, 1.6)
        if shaft:
            q = p+d*shaft; T.tube([p, p+d*shaft*.25, p+d*shaft*.8, q], [r0*.86, r0*1.1, r0*.72, r0*.45], 6 if lo else 10, (.75, .95, .7), mat=1, solid=SOLID); p = q
        for k in range(nuts):
            a = k*2.4; q = p+Vector((math.cos(a)*.27, math.sin(a)*.27, -.22-.1*(k % 3)))
            if not lo or k % 3 == 0: T.tube([q+Vector((0, 0, z)) for z in (-.15, -.10, 0, .09, .13)], [.01, .10, .135, .09, .01], 5 if lo else 7, (.85, .8, .3) if k % 4 else (1.0, .62, .25), mat=1, solid=SOLID)
        N = n if not lo else int(n*.72); sg = 5 if not lo else 3
        for k in range(N):
            a = 2.4*k+rr.uniform(-.2, .2); t = k/N; el = el0+(el1-el0)*t+rr.uniform(-.1, .1); l = L*rr.uniform(.86, 1.06)*(1-.12*t); hd = Vector((math.cos(a), math.sin(a), 0)); sd = Vector((-hd.y, hd.x, 0)); q = p+hd*.08; x0, y0, x1, y1 = CELL[cell]; tw = rr.uniform(-.35, .35); W = w*(1.15 if lo else 1); ao = 1.05-.35*t; old = t > .86 and rr.random() < .6; c = (ao*1.5, ao*.95, ao*.6) if old else (ao, ao, ao*.95)
            rows = []
            for j in range(sg+1):
                s = j/sg; e = el-droop*s**1.25; ax = hd*math.cos(e)+Vector((0, 0, 1))*math.sin(e); up = ax.cross(sd); tt = tw*s; lat = sd*math.cos(tt)+up*math.sin(tt); rows.append((q.copy(), lat, up, s)); q = q+ax*l/sg
            i0 = len(T.v); fold = .30 if cell == 'coco' else -.12
            for (o, lat, up, s) in rows:
                dn = Vector((0, 0, -1)); h = W/2*(1 if cell == 'coco' else 1)
                for x in (-1, 0, 1): T.v.append(o+lat*h*x*math.cos(fold)+(dn*abs(x)*h*fold*(.5+s))); T.n.append((up*.7+Vector((0, 0, .5))+lat*x*.35).normalized()); T.c.append(c); T.u.append((x0+.004+(x1-x0-.008)*(x+1)/2, y0+.003+(y1-y0-.006)*s))
            for j in range(sg):
                for x in (0, 1): q0 = i0+j*3+x; T.f.append((q0, q0+1, q0+4, q0+3)); T.m.append(1)
        T.make(name+('_lo' if lo else '_hi'))
def frangipani(name, seed):
    for lo in (False, True):
        T = Tree(); rr = random.Random(seed); ends = []
        def go(p, d, l, r, n):
            m = p+d*l*.5+Vector((rr.gauss(0, .05), rr.gauss(0, .05), .03)); q = p+d*l; T.tube([p, m, q], [r, r*.86, r*.82], 4 if lo else 7, (.72, .70, .64))
            if n == 0: ends.append((q, d)); return
            b = rr.uniform(0, 6.28); k = 3 if rr.random() < .55 else 2
            for i in range(k): a = b+i*6.283/k+rr.uniform(-.3, .3); e = (d*.75+Vector((math.cos(a), math.sin(a), .25))*.72).normalized(); go(q, e, l*rr.uniform(.72, .9), r*.74, n-1)
        go(Vector((0, 0, 0)), Vector((.12, .05, 1)).normalized(), 1.25, .15, 4)
        for (q, d) in ends:
            for k in range(2 if not lo else 1): M = d.to_track_quat('Z', 'Y').to_matrix()@Euler((rr.uniform(-.35, .35), rr.uniform(-.35, .35), rr.uniform(0, 6.28))).to_matrix(); t = rr.uniform(.85, 1.1); T.card(q+d*(.04+.08*k), M, 1.0+.25*lo, 1.0+.25*lo, 'frang', (t, t, t), lambda x, c=q: ((x-c)*.6+Vector((0, 0, .6))+Vector((x.x, x.y, 0))*.15).normalized())
        T.make(name+('_lo' if lo else '_hi'))
def banana(name, seed):
    for lo in (False, True):
        T = Tree(); rr = random.Random(seed)
        for (x, y, h) in ((0, 0, 2.5), (.55, .3, 1.9), (-.4, .5, 1.5), (.1, -.55, 1.1)):
            b = Vector((x, y, -.05)); e = b+Vector((rr.uniform(-.2, .2), rr.uniform(-.2, .2), h)); T.tube([b, (b+e)/2, e], [.14*h/2.5+.03, .11*h/2.5+.02, .05], 5 if lo else 8, (.95, .9, .6), mat=1, solid=SOLID); n = 5 if lo else 8
            for k in range(n):
                a = k*2.4+rr.uniform(-.3, .3); el = 1.25-1.1*k/n; l = h*.98*rr.uniform(.85, 1.1); hd = Vector((math.cos(a), math.sin(a), 0)); sd = Vector((-hd.y, hd.x, 0)); q = e.copy(); x0, y0, x1, y1 = CELL['banana']; i0 = len(T.v); sg = 2 if lo else 4; c = (1.35, 1.0, .5) if k == n-1 and rr.random() < .6 else (rr.uniform(.8, 1.1),)*3
                for j in range(sg+1):
                    s = j/sg; an = el-1.5*s**1.4; ax = hd*math.cos(an)+Vector((0, 0, math.sin(an)))
                    for u in (-1, 0, 1): T.v.append(q+sd*u*l*.25+Vector((0, 0, .05*abs(u)*l*(1-2*s)))); T.n.append((Vector((0, 0, 1))+sd*u*.4-hd*math.sin(an)*.4).normalized()); T.c.append(c); T.u.append((x0+.004+(x1-x0-.008)*(u+1)/2, y0+.003+(y1-y0-.006)*s))
                    q = q+ax*l/sg
                for j in range(sg):
                    for u in (0, 1): z = i0+j*3+u; T.f.append((z, z+1, z+4, z+3)); T.m.append(1)
        T.make(name+('_lo' if lo else '_hi'))
def clump(name, seed, dims, cells, n, s, box=False, lo=True):
    X, Y, Z = dims
    for l in ((False, True) if lo else (False,)):
        T = Tree(); rr = random.Random(seed); m = n if not l else max(5, n//4)
        for k in range(m):
            if box: f = rr.randrange(5); u, v = rr.uniform(-1, 1), rr.uniform(-1, 1); p = [Vector((X, v*Y, (u+1)/2*Z)), Vector((-X, v*Y, (u+1)/2*Z)), Vector((u*X, Y, (v+1)/2*Z)), Vector((u*X, -Y, (v+1)/2*Z)), Vector((u*X, v*Y, Z))][f if f < 4 or rr.random() < .9 else 4]; p = p*rr.uniform(.8, 1)
            else: a, b, q = rr.uniform(0, 6.28), rr.uniform(.05, 1.5), rr.uniform(.45, 1)**.6; p = Vector((math.cos(a)*math.cos(b)*X, math.sin(a)*math.cos(b)*Y, math.sin(b)*Z))*q
            sz = s*rr.uniform(.8, 1.25)*(1.8 if l else 1); p.z = max(sz*.28, p.z); h = p.z/Z; t = (.45+.6*min(1, h))*rr.uniform(.85, 1.1); T.card(p, Euler((rr.uniform(-1.1, 1.1), rr.uniform(-1.1, 1.1), rr.uniform(0, 6.28))).to_matrix(), sz, sz, cells[k % len(cells)], (t, t, t), lambda q: Vector((q.x/X, q.y/Y, q.z/Z+.35)).normalized())
        T.make(name+('_lo' if l else '_hi'))
def tuft(name, cell, n, w, h, lo=False):
    T = Tree()
    for k in range(n): T.card(Vector((0, 0, -.02)), Euler((1.45, 0, k*math.pi/n+.3)).to_matrix(), w, h, cell, (1, 1, 1), lambda q: Vector((q.x*.3, q.y*.3, 1)).normalized(), True)
    T.make(name+'_hi')

sc = reset(); MC.clear(); bark, leaf = bpy.data.materials.new('bark'), bpy.data.materials.new('leaf')
broadleaf('rain0', 21, 3.0, dome(10.5, 6.2, 12.6, 2.4), .52, 'rain', step=.6, near=4.2, bark_c=(.40, .36, .31), size=2.3, k_hi=2, n_lo=95, flat_=.42, ferns=7, n_att=900, kill=0.85)
broadleaf('rain1', 35, 2.4, dome(8.2, 5.2, 10.4, 2.2, 1.7, .24), .42, 'rain', step=.55, near=3.8, bark_c=(.42, .37, .31), size=2.1, k_hi=2, n_lo=80, flat_=.42, ferns=4, lean=(.12, .05), n_att=760, kill=0.8)
broadleaf('angsana0', 44, 2.6, ball(4.3, 3.0, 11.2, .36, 1.1), .30, 'broad', bark_c=(.55, .47, .37), size=1.6, k_hi=3, n_lo=70, flat_=.8, hang=.5, n_att=640, kill=0.62)
broadleaf('angsana1', 52, 2.3, ball(3.4, 2.8, 8.6, .36, 1.0), .22, 'broad', bark_c=(.52, .46, .38), size=1.4, k_hi=3, n_lo=60, flat_=.8, hang=.4, n_att=520, kill=0.6)
broadleaf('flame0', 61, 2.8, dome(4.6, 6.0, 9.6, 2.2, 1.8, .22), .24, 'rain', bark_c=(.58, .53, .46), size=1.7, k_hi=3, n_lo=62, flat_=.5, flower=.55, n_att=560, kill=0.62)
frangipani('frang0', 7)
palm('coco0', 3, 9.5, .165, .24, 25, 4.3, 1.45, 'coco', 1.25, -.75, 1.35, (.62, .56, .47), nuts=9)
palm('coco1', 9, 7.2, .16, -.12, 23, 4.0, 1.4, 'coco', 1.3, -.7, 1.3, (.60, .55, .47), nuts=7)
palm('royal0', 5, 9.0, .21, 0, 17, 3.7, 1.25, 'royal', 1.3, -.1, 1.55, (.86, .84, .78), shaft=1.5)
banana('banana0', 4)
clump('bush0', 4, (.75, .75, .95), ['shrub', 'shrub', 'broad'], 34, .75); clump('boug0', 8, (1.0, .95, 1.35), ['boug', 'boug', 'shrub'], 44, .8); clump('hedge0', 6, (1.05, .38, .95), ['hib', 'shrub', 'hib'], 40, .62, True); clump('pot0', 3, (.34, .34, .6), ['broad', 'shrub'], 12, .5); clump('pot1', 5, (.42, .42, .55), ['fern', 'fern'], 8, .62)
tuft('grass0', 'grass', 3, .62, .34); tuft('weed0', 'weed', 3, .8, .62)
# ---------- far-away stand-ins: photograph every tree ----------
objs = {o.name: o for o in sc.collection.objects}; m = leaf; m.use_nodes = True
def dress(m, tex):
    T = m.node_tree; T.nodes.clear(); vc = T.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Color'; mul = T.nodes.new('ShaderNodeVectorMath'); mul.operation = 'MULTIPLY'; T.links.new(vc.outputs[0], mul.inputs[0]); b = T.nodes.new('ShaderNodeBsdfDiffuse'); T.links.new(mul.outputs[0], b.inputs[0]); o = T.nodes.new('ShaderNodeOutputMaterial')
    if tex:
        n = T.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(tex); T.links.new(n.outputs[0], mul.inputs[1]); t = T.nodes.new('ShaderNodeBsdfTransparent'); x = T.nodes.new('ShaderNodeMixShader'); g = T.nodes.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = .45; T.links.new(n.outputs[1], g.inputs[0]); T.links.new(g.outputs[0], x.inputs[0]); T.links.new(t.outputs[0], x.inputs[1]); T.links.new(b.outputs[0], x.inputs[2]); T.links.new(x.outputs[0], o.inputs[0])
    else: mul.inputs[1].default_value = (.28, .24, .19); T.links.new(b.outputs[0], o.inputs[0])
bark.use_nodes = True; dress(bark, None); dress(leaf, OUT+'/leaves.png'); FAR = ['rain0', 'rain1', 'angsana0', 'angsana1', 'flame0', 'frang0', 'coco0', 'coco1', 'royal0', 'banana0', 'boug0', 'bush0']; info = {}
glb = OUT+'/nature.glb'
for o in objs.values(): o.hide_render = True
for i, n in enumerate(FAR):  # 8 columns, 2 rows of 256 px
    o = objs[n+'_hi']; q = o.copy(); q.hide_render = False; sc.collection.objects.link(q); b = [Vector(x) for x in o.bound_box]; w = max(-min(p.x for p in b), max(p.x for p in b))*2; h = max(p.z for p in b); s = max(w, h)*1.03; q.scale = (1/s,)*3; q.location = (i % 8+.5, -i/20, 1-(i//8)+.004); info[n] = s
sun = light(sc, 2.2, .8); sun.rotation_euler = (.6, .3, 0); shoot(sc, 2048, 512, OUT+'/_far.png', (4, -30, 1), (math.pi/2, 0, 0), 8)
at = pixels(OUT+'/leaves.png'); at[:512] = bleed(pixels(OUT+'/_far.png'), 256); save(at, OUT+'/leaves.png')
for i, n in enumerate(FAR):
    s = info[n]; T = Tree(); x0, y0 = (i % 8)/8, (256-256*(i//8))/AH; dx, dy = 1/8, 256/AH; e = .0012
    for x, z in ((-1, 0), (1, 0), (1, 1), (-1, 1)): T.v.append(Vector((x*s/2, 0, z*s-.004*s))); T.n.append(Vector((x*.75, -.75, z*1.1+.1))); T.c.append((1, 1, 1)); T.u.append((x0+e+(dx-2*e)*(x+1)/2, y0+e+(dy-2*e)*z))
    T.f.append((0, 1, 2, 3)); T.m.append(1); T.make(n+'_far')
for o in list(sc.collection.objects):
    if not (o.type == 'MESH' and o.name.rsplit('_', 1)[-1] in ('hi', 'lo', 'far')): bpy.data.objects.remove(o)
for o in sc.collection.objects: o.hide_render = False
for m in (bark, leaf): m.node_tree.nodes.clear(); b = m.node_tree.nodes.new('ShaderNodeBsdfPrincipled'); o = m.node_tree.nodes.new('ShaderNodeOutputMaterial'); m.node_tree.links.new(b.outputs[0], o.inputs[0])
kw = {'export_vertex_color': 'ACTIVE'} if 'export_vertex_color' in bpy.ops.export_scene.gltf.get_rna_type().properties else {}
bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', export_image_format='NONE', **kw)
# contact sheet for the artist
if '--sheet' in sys.argv:
    dress(bark, None); dress(leaf, OUT+'/leaves.png'); x = 0; sc.world = None
    for o in list(sc.collection.objects):
        if o.name.endswith('_far'): o.hide_render = True; continue
    for l, y in (('_hi', 0), ('_lo', -40)):
        x = 0
        for n in FAR+['hedge0', 'pot0', 'pot1', 'grass0', 'weed0']:
            o = objs.get(n+l)
            if not o: continue
            w = max(o.dimensions.x, 1.5); o.location = (x+w/2, 0, y/40*17); x += w+.6
    s2 = light(sc, 3.2, .55); s2.rotation_euler = (.9, .5, 0); shoot(sc, 2400, 1100, OUT+'/_sheet.png', (x/2, -60, -1.6), (math.pi/2, 0, 0), x+2)
