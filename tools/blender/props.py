"""Malaysian street furniture, modelled here, plus two Poly Haven scans (a bin bag and a plastic chair).
Every modelled part shares one material: vertex colour is the paint, u is roughness and v is metalness. Magenta parts take a colour in the game.
blender -b --python props.py -- RAWMODELS OUT.glb [--sheet PNG]"""
import bpy, bmesh, sys, math
from mathutils import Vector, Matrix
RAW, OUT = sys.argv[sys.argv.index('--')+1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def take(d, keep, name, tris, size=512):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{RAW}/{d}/{d}.gltf'); new = [o for o in bpy.data.objects if o not in before]; ks = [o for o in new if o.type == 'MESH' and keep(o.name)]
    for o in new:
        if o not in ks: bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in ks: o.select_set(True)
    bpy.context.view_layer.objects.active = ks[0]
    if len(ks) > 1: bpy.ops.object.join()
    o = bpy.context.active_object; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); o.name = name; b = [Vector(x) for x in o.bound_box]; mid = Vector(((min(p.x for p in b)+max(p.x for p in b))/2, (min(p.y for p in b)+max(p.y for p in b))/2, min(p.z for p in b)))
    for q in o.data.vertices: q.co -= mid
    t = sum(len(p.vertices)-2 for p in o.data.polygons)
    if t > tris: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris/t; bpy.ops.object.modifier_apply(modifier='d')
    for m in o.data.materials:
        for n in m.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image and n.image.size[0] > size: n.image.scale(size, size)
    print('@@', name, t, '->', len(o.data.polygons), [round(x, 2) for x in o.dimensions])
take('trashbag', lambda n: True, 'trashbag', 700); take('plastic_monobloc_chair_01', lambda n: True, 'chair', 900)
M = {  # paint: colour, roughness, metalness
 'galv': ((.50,.52,.53), .5, .7), 'steel': ((.72,.73,.74), .28, .95), 'dark': ((.03,.033,.035), .55, .1), 'black': ((.012,.012,.013), .5, 0), 'rubber': ((.018,.018,.019), .9, 0), 'conc': ((.47,.455,.42), .95, 0), 'concd': ((.33,.32,.295), .95, 0), 'white': ((.80,.79,.75), .5, 0),
 'tint': ((1,0,1), .32, 0), 'green': ((.03,.17,.075), .5, 0), 'lid': ((.024,.14,.06), .5, 0), 'red': ((.52,.025,.02), .4, 0), 'yellow': ((.80,.47,.02), .5, 0), 'orange': ((.80,.17,.015), .55, 0), 'blue': ((.025,.10,.36), .45, 0), 'grey': ((.27,.285,.29), .55, .2), 'tank': ((.36,.39,.38), .5, .3), 'brown': ((.17,.085,.04), .7, 0), 'wood': ((.33,.20,.10), .8, 0), 'soil': ((.055,.036,.022), 1, 0), 'porc': ((.30,.12,.06), .2, 0), 'rust': ((.20,.09,.04), .9, .2), 'chrome': ((.80,.80,.80), .12, 1), 'glass': ((.10,.13,.14), .06, .2), 'lamp': ((.85,.84,.78), .15, 0), 'tail': ((.45,.012,.012), .2, 0), 'paper': ((.74,.72,.66), .9, 0), 'ink': ((.10,.10,.11), .9, 0), 'food': ((.55,.26,.06), .6, 0), 'leafg': ((.10,.26,.05), .7, 0), 'seat': ((.02,.02,.022), .6, 0),
}
KEEP = {'bulb': (.9,.88,.8), 'sig_r': (.3,.01,.01), 'sig_a': (.3,.16,.01), 'sig_g': (.01,.25,.08)}
prop = bpy.data.materials.new('prop'); KM = {n: bpy.data.materials.new(n) for n in KEEP}
class K:
    def __init__(s): s.v, s.f, s.m = [], [], []
    def put(s, V, F, m): i = len(s.v); s.v += [Vector(p) for p in V]; s.f += [tuple(i+k for k in q) for q in F]; s.m += [m]*len(F)
    def tube(s, m, pts, r, n=10, cap=True):
        V, F = [], []; prev = None
        for k, p in enumerate(pts):
            d = (Vector(pts[min(k+1, len(pts)-1)])-Vector(pts[max(k-1, 0)])).normalized(); a = prev or (Vector((0,1,0)) if abs(d.y) < .9 else Vector((1,0,0))); a = (a-d*a.dot(d)).normalized(); prev = a; b = d.cross(a); rr = r[k] if isinstance(r, (list, tuple)) else r
            for i in range(n): q = 2*math.pi*(i+.5)/n; V.append(Vector(p)+(a*math.cos(q)+b*math.sin(q))*rr)
        for k in range(len(pts)-1): F += [(k*n+i, k*n+(i+1) % n, (k+1)*n+(i+1) % n, (k+1)*n+i) for i in range(n)]
        if cap: F += [tuple(range(n)), tuple((len(pts)-1)*n+i for i in range(n))]
        s.put(V, F, m)
    def lathe(s, m, c, prof, n=14, axis='z'):
        """prof is (radius, height) going up"""
        c = Vector(c); V, F = [], []
        for (r, h) in prof:
            for i in range(n): q = 2*math.pi*i/n; p = (math.cos(q)*r, math.sin(q)*r, h); V.append(c+Vector(p if axis == 'z' else (p[2], p[0], p[1])))
        for k in range(len(prof)-1): F += [(k*n+i, k*n+(i+1) % n, (k+1)*n+(i+1) % n, (k+1)*n+i) for i in range(n)]
        s.put(V, F, m)
    def box(s, m, c, d, taper=1, tilt=0):
        d = Vector(d)/2; R = Matrix.Rotation(tilt, 3, 'X'); s.put([Vector(c)+R@Vector((a*d.x*(taper if e > 0 else 1), b*d.y*(taper if e > 0 else 1), e*d.z)) for a in (-1,1) for b in (-1,1) for e in (-1,1)], [(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)], m)
    def slab(s, m, c, d, r=.03, n=3):
        """box with rounded upright corners"""
        X, Y, Z = d[0]/2, d[1]/2, d[2]/2; ring = [(sx*(X-r)+r*math.cos(a0+k/n*1.5708), sy*(Y-r)+r*math.sin(a0+k/n*1.5708)) for sx, sy, a0 in ((1,1,0),(-1,1,1.5708),(-1,-1,3.1416),(1,-1,4.7124)) for k in range(n+1)]; q = len(ring); b = min(r, Z)*.4
        V = [Vector(c)+Vector((x*g, y*g, z)) for z, g in ((-Z, 1), (Z-b, 1), (Z, 1-b/max(X, Y))) for x, y in ring]; s.put(V, [(k*q+i, k*q+(i+1) % q, (k+1)*q+(i+1) % q, (k+1)*q+i) for k in (0, 1) for i in range(q)]+[tuple(range(q)), tuple(2*q+i for i in range(q))], m)
    def loft(s, m, secs, n=8, p=2.6):
        """rounded shell along y: sections of (y, z, half width, half height)"""
        V, F = [], []
        for y, z, w, h in secs:
            for i in range(n): a = 2*math.pi*(i+.5)/n; c, q = math.cos(a), math.sin(a); V.append((math.copysign(abs(c)**(2/p), c)*w, y, z+math.copysign(abs(q)**(2/p), q)*h))
        for k in range(len(secs)-1): F += [(k*n+i, k*n+(i+1) % n, (k+1)*n+(i+1) % n, (k+1)*n+i) for i in range(n)]
        s.put(V, F+[tuple(range(n)), tuple((len(secs)-1)*n+i for i in range(n))], m)
    def make(s, n, angle=.6):
        me = bpy.data.meshes.new(n); me.from_pydata([tuple(x) for x in s.v], [], s.f); mats, ix = [], []
        for m in s.m:
            q = KM.get(m, prop)
            if q not in mats: mats.append(q)
            ix.append(mats.index(q))
        for q in mats: me.materials.append(q)
        me.polygons.foreach_set('material_index', ix); uv = me.uv_layers.new(name='UVMap').data; ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        for f, m in zip(me.polygons, s.m):
            c, r, t = M[m] if m in M else (KEEP[m], .3, 0)
            for l in f.loop_indices: uv[l].uv = (r, 1-t); ca.data[l].color = (*c, 1)
        me.color_attributes.active_color = ca; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new(n, me); sc.collection.objects.link(o); bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.shade_smooth_by_angle(angle=angle)
        for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
        print('@@', n, sum(len(f)-2 for f in s.f), [round(x, 2) for x in o.dimensions]); return o
def ring(c, r, n): return [(c[0], c[1]+r*math.cos(6.2832*k/n), c[2]+r*math.sin(6.2832*k/n)) for k in range(n+1)]
cs = lambda a, r=1: (math.cos(a)*r, math.sin(a)*r)
# ----- things that hold wires and lights; the front is -Y, which is +Z in the game -----
k = K(); k.box('galv', (0,0,.02), (.42,.42,.04)); [k.tube('dark', [(a*.15,b*.15,.03),(a*.15,b*.15,.10)], .018, 5) for a in (-1,1) for b in (-1,1)]
k.tube('galv', [(0,0,.03),(0,0,1.2),(0,0,7.1)], [.115,.10,.06], 8); k.box('dark', (0,-.10,.75), (.10,.03,.34)); k.box('yellow', (0,-.092,2.2), (.13,.01,.17))
k.tube('galv', [(0,0,7.0),(0,-.10,7.55),(0,-.45,7.92),(0,-1.0,8.06),(0,-1.85,8.1)], [.055,.05,.045,.04,.036], 8); k.loft('grey', [(-1.78,8.10,.05,.035),(-1.95,8.10,.13,.045),(-2.35,8.09,.15,.045),(-2.68,8.07,.09,.03)]); k.box('bulb', (0,-2.28,8.04), (.22,.62,.03)); k.make('lamp')
def head(k, c):
    k.box('white', (c[0],c[1]+.10,c[2]), (.66,.015,1.36)); k.box('black', (c[0],c[1]+.09,c[2]), (.60,.02,1.30)); k.slab('black', c, (.35,.2,1.02), .04)
    for i, m in enumerate(('sig_r','sig_a','sig_g')):
        z = c[2]+.32-.32*i; k.tube(m, [(c[0],c[1]-.10,z),(c[0],c[1]-.125,z)], .115, 14); k.box('black', (c[0],c[1]-.19,z+.135), (.27,.18,.015)); [k.box('black', (c[0]+a*.13,c[1]-.17,z+.07), (.012,.14,.13)) for a in (-1,1)]
k = K()
for z in range(6): k.tube('yellow' if z % 2 else 'black', [(0,0,z*.35),(0,0,(z+1)*.35)], .105, 12)
k.tube('galv', [(0,0,2.1),(0,0,6.1)], [.10,.08], 12); k.tube('galv', [(0,0,5.8),(-1.5,0,6.05),(-5.6,0,6.1)], [.07,.06,.045], 8); head(k, (-5.2,-.12,5.75)); head(k, (0,-.28,3.2)); k.make('signal')
def pole(k, x=0, H=9.6): k.tube('conc', [(x,0,0),(x,0,H)], [.17,.095], 12); k.tube('concd', [(x,0,0),(x,0,.35)], [.176,.172], 12, False); k.tube('dark', [(x,0,H-.01),(x,0,H+.05)], [.10,.05], 12)
def arm(k, x, z, L=1.7):
    k.box('galv', (x,-.13,z), (L,.075,.075)); [k.tube('galv', [(x,-.13,z-.55),(x+a*L*.33,-.13,z-.03)], .015, 5) for a in (-1,1)]
    for u in (-.44,0,.44): k.lathe('porc', (x+u*L,-.13,z+.04), [(.012,0),(.045,.03),(.06,.06),(.03,.09),(.055,.12),(.028,.15),(.04,.18),(0,.21)], 8)
k = K(); pole(k); arm(k, 0, 9.0); arm(k, 0, 8.35, 1.2); [k.tube('galv', [(0,-.10,z),(0,-.28,z)], .02, 6) for z in (7.3,6.7)]; k.box('grey', (0,-.19,3.3), (.34,.17,.5)); k.tube('dark', [(.06,-.17,3.5),(.08,-.15,6.9)], .018, 5); k.tube('dark', [(-.07,-.17,0),(-.07,-.17,3.1)], .025, 5); k.box('yellow', (0,-.165,2.1), (.17,.01,.17)); k.box('black', (0,-.166,1.75), (.17,.01,.1)); k.make('pole')
k = K(); [pole(k, a*1.15) for a in (-1,1)]; k.box('galv', (0,-.13,9.0), (3.2,.09,.09)); k.box('galv', (0,-.13,7.7), (2.9,.09,.09)); [k.lathe('porc', (u,-.13,9.04), [(.012,0),(.05,.04),(.065,.08),(.03,.11),(.06,.15),(.03,.19),(0,.24)], 8) for u in (-1.4,-.5,.5,1.4)]
[k.tube('porc', [(u,-.24,7.75),(u,-.32,7.4)], .045, 7) for u in (-.8,0,.8)]; [k.tube('dark', [(u,-.24,7.75),(u*.7,-.2,6.4),(u*.55,-.1,5.35)], .012, 4) for u in (-.8,0,.8)]
[k.box('galv', (0,b*.42,3.55), (2.7,.09,.12)) for b in (-1,1)]; [k.box('galv', (u,0,3.63), (.10,1.1,.05)) for u in (-.8,-.27,.27,.8)]; k.slab('tank', (0,0,4.38), (1.25,.72,1.35), .10); k.slab('tank', (0,0,5.08), (1.35,.82,.06), .10)
[k.box('tank', (-.5+i*.125,b*.46,4.32), (.03,.22,1.05)) for i in range(9) for b in (-1,1)]; [k.lathe('porc', (u,0,5.1), [(.05,0),(.07,.05),(.04,.08),(.065,.13),(.035,.17),(.05,.22),(0,.27)], 8) for u in (-.42,0,.42)]; k.tube('tank', [(.50,-.2,5.3),(.50,.3,5.3)], .12, 10); k.box('yellow', (0,-.585,4.5), (.26,.01,.26)); k.slab('grey', (1.15,-.30,1.5), (.62,.28,.95), .02); k.tube('dark', [(1.15,-.25,1.95),(1.1,-.22,3.5)], .035, 6); k.make('poletx')
# ----- bins, hydrant, small street things -----
k = K(); k.box('green', (0,0,.55), (.50,.56,.92))
for q in k.v:
    if q.z < .3: q.x *= .78; q.y = q.y*.72+.03
k.slab('lid', (0,-.01,1.04), (.58,.66,.07), .05); k.box('lid', (0,.30,1.07), (.5,.06,.05)); [k.tube('rubber', [(a*.24,.24,.10),(a*.30,.24,.10)], .10, 12) for a in (-1,1)]; k.box('white', (0,-.284,.72), (.2,.012,.15)); [k.box('lid', (a*.17,-.262,.55), (.03,.03,.5)) for a in (-1,1)]; k.make('bin')
k = K(); k.tube('steel', [(0,0,0),(0,0,1.25)], .03, 8); k.box('steel', (0,0,.01), (.3,.3,.02)); [k.lathe('steel', (a*.27,0,.32), [(0,0),(.19,0),(.19,.60),(.175,.60),(.175,.12),(0,.12)], 16) for a in (-1,1)]; [k.tube(m, [(a*.27,0,.66),(a*.27,0,.76)], .193, 16, False) for a, m in ((-1,'green'),(1,'blue'))]; k.box('steel', (0,0,.9), (.12,.03,.03)); k.lathe('steel', (0,0,1.18), [(.50,0),(.46,.05),(0,.13)], 16); k.make('binsteel')
k = K(); k.lathe('red', (0,0,0), [(.17,0),(.17,.05),(.105,.07),(.105,.62),(.125,.64),(.125,.70),(.10,.74),(.085,.83),(0,.87)], 14); k.lathe('yellow', (0,0,.70), [(.128,0),(.128,.05),(.10,.09)], 14); [k.tube('red', [(a*.08,-.02,.52),(a*.20,-.02,.50)], .055, 10) for a in (-1,1)]; [k.tube('steel', [(a*.20,-.02,.50),(a*.235,-.02,.495)], .062, 8) for a in (-1,1)]; k.tube('steel', [(0,0,.86),(0,0,.93)], .025, 5); k.box('white', (0,-.108,.35), (.09,.01,.12)); k.make('hydrant')
k = K(); [k.tube('yellow' if i % 2 else 'black', [(0,0,i*.17),(0,0,(i+1)*.17)], .058, 12, False) for i in range(5)]; k.lathe('yellow', (0,0,.85), [(.058,0),(.05,.03),(0,.055)], 12); k.tube('concd', [(0,0,-.01),(0,0,.02)], .12, 12); k.make('bollard')
k = K(); k.box('dark', (0,0,.02), (.40,.40,.04)); k.lathe('orange', (0,0,.04), [(.15,0),(.108,.24)], 14); k.lathe('white', (0,0,.28), [(.108,0),(.08,.15)], 14); k.lathe('orange', (0,0,.43), [(.08,0),(.03,.28),(0,.285)], 14); k.make('cone')
k = K(); k.slab('conc', (0,0,.29), (1.7,.60,.52), .05); k.slab('concd', (0,0,.03), (1.55,.48,.06), .04); k.slab('conc', (0,0,.55), (1.78,.68,.07), .05); k.box('soil', (0,0,.588), (1.5,.42,.02)); k.make('planter')
k = K(); k.slab('grey', (0,0,.65), (1.0,.42,1.18), .02); k.box('concd', (0,0,.04), (1.1,.5,.08)); k.box('galv', (0,0,1.26), (1.08,.5,.04)); [k.box('dark', (a*.25,-.213,.3+.045*i), (.3,.012,.015)) for a in (-1,1) for i in range(5)]; k.box('dark', (0,-.212,.68), (.012,.012,1.1)); k.box('steel', (.07,-.225,.7), (.03,.03,.14)); k.box('yellow', (-.25,-.213,.95), (.16,.012,.16)); k.make('utilbox')
k = K()  # newspaper rack
[k.box('wood', (a*.55,b*.18,.55 if b < 0 else .8), (.05,.05,1.1 if b < 0 else 1.6)) for a in (-1,1) for b in (-1,1)]
for i, (y, z) in enumerate(((-.16,.42),(-.02,.80),(.12,1.18))):
    k.box('wood', (0,y,z), (1.15,.30,.025), tilt=.75); k.box('wood', (0,y-.13,z-.07), (1.15,.02,.07))
    for j in range(5): x = -.44+j*.22; k.box('paper', (x,y-.02,z+.03), (.19,.27,.02), tilt=.75); k.box(('ink','red','blue','ink','green')[(i*2+j) % 5], (x,y+.055,z+.125), (.17,.045,.012), tilt=.75); k.box('grey', (x+.02,y-.045,z+.025), (.11,.09,.012), tilt=.75)
k.box('tint', (0,.02,1.66), (1.35,.75,.03), tilt=-.2); k.make('newsstand')
k = K(); k.lathe('grey', (0,0,0), [(0,.10),(.18,.075),(.32,.02),(.40,-.045)], 18)
for q in k.v: r = Matrix.Rotation(1.1, 3, 'X')@q; q.x, q.y, q.z = r.x, r.y-.30, r.z+.62
k.tube('galv', [(0,0,0),(0,0,.55),(0,-.22,.62)], .022, 6); k.tube('galv', [(0,-.38,.35),(0,-.80,.62)], .012, 5); k.tube('white', [(0,-.76,.64),(0,-.86,.70)], .035, 8); k.make('dish')
k = K()  # little red roadside shrine
k.box('red', (0,0,.35), (.62,.5,.7)); k.box('red', (0,.2,.98), (.62,.06,.56)); [k.box('red', (a*.29,0,.98), (.04,.46,.56)) for a in (-1,1)]; k.box('yellow', (0,0,1.29), (.78,.66,.05)); k.box('yellow', (0,0,1.36), (.6,.46,.1), .5); k.box('yellow', (0,.14,1.0), (.3,.04,.36)); k.box('red', (0,.115,1.0), (.2,.02,.26)); k.lathe('chrome', (0,-.12,.70), [(.05,0),(.07,.05),(.065,.09)], 8); [k.tube('rust', [(a*.015,-.12,.76),(a*.03,-.12,.98)], .004, 3) for a in (-1,0,1)]; [k.lathe('orange', (a*.14,-.1,.70), [(0,0),(.04,.02),(.045,.045),(0,.08)], 7) for a in (-1,1)]; k.make('shrine')
# ----- kopitiam furniture and stalls -----
k = K(); k.lathe('white', (0,0,.72), [(0,0),(.44,0),(.455,.015),(.45,.03),(0,.032)], 22); k.lathe('brown', (0,0,.70), [(.40,0),(.445,.02)], 22); [k.tube('brown', [(*cs(a,.10),.70),(*cs(a,.16),.35),(*cs(a,.34),0)], [.025,.022,.024], 6) for a in (.785,2.356,3.927,5.498)]; k.lathe('white', (.18,.05,.752), [(0,0),(.06,0),(.075,.012),(0,.012)], 10); k.lathe('food', (.18,.05,.764), [(.035,0),(.04,.055),(0,.05)], 8); k.box('steel', (-.12,-.12,.80), (.10,.07,.10)); k.lathe('red', (-.05,.18,.752), [(.03,0),(.03,.10),(.012,.13),(.012,.16)], 7); k.make('table')
k = K(); k.lathe('tint', (0,0,0), [(.145,0),(.15,.02),(.115,.40),(.135,.415),(.135,.44),(.05,.45),(0,.445)], 12); [k.tube('tint', [(*cs(a,.142),.02),(*cs(a,.118),.40)], .012, 4) for a in (.4,1.97,3.54,5.11)]; k.make('stool')
def canopy(k, m1, m2, X, Y, z, rise, n=10, drop=.16):
    """striped awning, open below"""
    for i in range(n):
        a, b = -X+2*X*i/n, -X+2*X*(i+1)/n; m = m1 if i % 2 else m2; k.put([(a,-Y,z),(b,-Y,z),(b,0,z+rise),(a,0,z+rise),(b,Y,z),(a,Y,z),(a,-Y-.01,z-drop),(b,-Y-.01,z-drop),(a,Y+.01,z-drop),(b,Y+.01,z-drop)], [(0,1,2,3),(3,2,4,5),(6,7,1,0),(5,4,9,8)], m)
        k.put([(a,-Y,z-.012),(b,-Y,z-.012),(b,0,z+rise-.012),(a,0,z+rise-.012),(b,Y,z-.012),(a,Y,z-.012)], [(3,2,1,0),(5,4,2,3)], m)
def cart(k, w=1.9, d=.85):
    k.box('steel', (0,0,.82), (w,d,.05)); k.box('tint', (0,-d/2+.02,.50), (w-.06,.02,.60)); [k.box('tint', (a*(w/2-.03),0,.50), (.02,d-.06,.60)) for a in (-1,1)]; k.box('steel', (0,0,.24), (w-.05,d-.05,.03)); [k.box('galv', (a*(w/2-.04),b*(d/2-.04),.42), (.04,.04,.84)) for a in (-1,1) for b in (-1,1)]
    for a in (-1,1): X = a*(w/2+.03); k.tube('rubber', ring((X,.05,.27), .25, 14), .028, 5, False); [k.tube('galv', [(X,.05,.27),(X,.05+.24*math.cos(t),.27+.24*math.sin(t))], .006, 3) for t in (0,1.05,2.1,3.14,4.2,5.24)]
def pot(k, x, y, z, r, h, m='steel', top='food'): k.lathe(m, (x,y,z), [(r*.9,0),(r,.02),(r,h),(r*1.06,h+.01)], 14); k.lathe(top, (x,y,z+h-.03), [(r*.96,0),(0,.015)], 14)
def case(k, x, y, z, w, d, h):
    [k.box('steel', (x+a*w/2,y+b*d/2,z+h/2), (.018,.018,h)) for a in (-1,1) for b in (-1,1)]; k.box('steel', (x,y,z+h), (w+.03,d+.03,.02)); k.box('steel', (x,y,z+h*.45), (w,d,.012)); [k.lathe(('food','leafg','red','yellow')[(i+j) % 4], (x-w*.36+i*w*.24,y,z+.01+j*h*.46), [(.06,0),(.075,.05),(0,.085)], 7) for i in range(4) for j in range(2)]
k = K(); cart(k); [k.tube('galv', [(a*.88,b*.37,.84),(a*.88,b*.37,2.18)], .016, 6) for a in (-1,1) for b in (-1,1)]; canopy(k, 'tint', 'white', 1.15, .82, 2.18, .34, 11); case(k, -.48, -.12, .845, .80, .42, .52); pot(k, .28, .05, .845, .17, .26); pot(k, .66, .05, .845, .15, .20, 'dark'); k.box('white', (.45,-.32,.87), (.5,.16,.03)); k.lathe('tint', (1.18,.18,0), [(.13,0),(.155,.03),(.155,.42),(.10,.52),(.05,.55),(.05,.62)], 12); k.make('stall0')
k = K(); cart(k, 1.55, .8); k.tube('galv', [(0,.18,.3),(0,.18,2.62)], .022, 8); U = 10; R0 = 1.35
for i in range(U):
    a, b = i/U*6.2832, (i+1)/U*6.2832; m = ('tint', 'white')[i % 2]; p = lambda t, r, z: (math.cos(t)*r, .18+math.sin(t)*r, z)
    V = [p(a,.02,2.62), p(a,R0*.55,2.44), p(b,R0*.55,2.44), p(a,R0,2.12), p(b,R0,2.12), p(a,R0+.005,1.99), p(b,R0+.005,1.99)]; k.put(V, [(0,1,2),(1,3,4,2),(3,5,6,4)], m); k.put([(x, y, z-.012) for x, y, z in V], [(2,1,0),(2,4,3,1)], m); k.tube('galv', [p(a,.03,2.45), p(a,R0*.98,2.10)], .006, 3)
k.lathe('tint', (0,.18,2.61), [(.03,0),(.035,.05),(0,.09)], 7); pot(k, -.45, .02, .845, .20, .30); pot(k, .1, -.15, .845, .13, .16, 'dark'); [k.lathe(('yellow','leafg','red')[i % 3], (.35+.13*(i % 3),-.22+.16*(i//3),.845), [(.045,0),(.05,.16),(.02,.2),(.02,.23)], 8) for i in range(6)]; k.make('stall1')
k = K(); [k.box('tint' if i % 2 else 'blue', (.015*(i % 2),.01*i,.15+i*.29), (.50,.36,.27)) for i in range(3)]; [k.box('dark', (0,-.182+.01*i,.17+i*.29), (.40,.01,.12)) for i in range(3)]; k.box('red', (.56,.05,.15), (.50,.36,.27)); k.box('leafg', (.56,.05,.29), (.44,.30,.06)); k.make('crates')
k = K(); k.lathe('tint', (0,0,0), [(.14,0),(.16,.04),(.16,.45),(.11,.56),(.05,.60)], 14); [k.tube('tint', [(*cs(a,.10),.55),(*cs(a,.10),.70)], .012, 4) for a in (0,1.57,3.14,4.71)]; k.tube('steel', [(0,0,.6),(0,0,.68)], .03, 6); k.make('gas')
# ----- bus stop -----
k = K()
for x in (-1.9,1.9): k.tube('galv', [(x,.55,0),(x,.55,2.2),(x,.35,2.55),(x,-.2,2.72),(x,-.95,2.70)], .05, 8)
n = 8; V = [(x, .85-1.9*i/n, 2.52+.26*math.sin(i/n*2.6+.2)) for i in range(n+1) for x in (-2.25,2.25)]; k.put(V, [(2*i,2*i+1,2*i+3,2*i+2) for i in range(n)], 'blue'); k.put([(x, y, z+.035) for x, y, z in V], [(2*i+2,2*i+3,2*i+1,2*i) for i in range(n)], 'galv')
[k.box('glass', (x,.56,1.35), (1.2,.02,1.5)) for x in (-1.25,0,1.25)]; [k.box('galv', (0,.55,z), (3.8,.04,.04)) for z in (.55,2.12)]; [k.box('steel', (0,.22+i*.09,.47), (2.9,.06,.025)) for i in range(4)]; [k.box('galv', (x,.35,.23), (.05,.34,.46)) for x in (-1.2,0,1.2)]; k.box('blue', (0,-.98,2.62), (3.2,.03,.30)); k.make('busstop')
# ----- kapcai: a small underbone motorbike, front towards -Y -----
def wheel(k, y, R=.285, w=.042):
    k.tube('rubber', ring((0,y,R), R-w, 18), w, 6, False); k.tube('chrome', ring((0,y,R), R-w*2-.008, 18), .014, 4, False); k.tube('grey', [(-.05,y,R),(.05,y,R)], .05, 8); [k.tube('chrome', [(0,y,R),(0,y+math.cos(t)*(R-.09),R+math.sin(t)*(R-.09))], .006, 3) for t in [q*.785 for q in range(8)]]
k = K(); wheel(k, -.61); wheel(k, .62); [k.tube('grey', [(a*.075,-.61,.285),(a*.075,-.50,.62),(a*.06,-.42,.80)], .022, 6) for a in (-1,1)]
k.loft('tint', [(-.80,.50,.035,.012),(-.70,.585,.055,.018),(-.56,.60,.06,.02),(-.44,.52,.055,.02)]); k.loft('tint', [(-.50,.84,.06,.05),(-.47,.90,.115,.09),(-.40,.93,.10,.09),(-.34,.92,.05,.05)]); k.box('lamp', (0,-.505,.895), (.13,.03,.10), .8); [k.box('orange', (a*.13,-.46,.85), (.05,.06,.045)) for a in (-1,1)]
V = [(a*w, y+(.05 if abs(a) == 1 else -.03), z) for z, w, y in ((.86,.10,-.40),(.72,.19,-.37),(.52,.21,-.33),(.34,.17,-.27)) for a in (-1,-.5,.5,1)]; F = [(r*4+c, r*4+c+1, r*4+c+5, r*4+c+4) for r in range(3) for c in range(3)]; k.put(V, F, 'tint'); k.put([(x, y+.015, z) for x, y, z in V], [tuple(reversed(q)) for q in F], 'white')
k.loft('tint', [(-.36,.66,.045,.10),(-.18,.52,.055,.075),(.05,.50,.06,.075),(.22,.60,.10,.11),(.45,.70,.12,.10),(.72,.77,.085,.06),(.84,.80,.04,.03)]); k.loft('seat', [(-.02,.70,.06,.03),(.08,.755,.11,.045),(.34,.775,.135,.05),(.62,.80,.12,.045),(.74,.82,.07,.025)]); k.box('tail', (0,.845,.80), (.13,.05,.06)); k.loft('black', [(.44,.60,.05,.012),(.68,.60,.07,.014),(.86,.52,.07,.014),(.95,.40,.065,.012)]); k.box('white', (0,.965,.42), (.20,.008,.13), tilt=.2)
k.loft('grey', [(-.20,.33,.08,.09),(-.02,.31,.10,.10),(.16,.33,.09,.10)]); k.tube('grey', [(0,-.14,.33),(0,-.30,.35)], .055, 8); k.tube('chrome', [(.09,-.12,.26),(.11,.1,.20),(.13,.35,.25),(.13,.82,.37)], [.018,.02,.04,.045], 8); [k.tube('grey', [(a*.075,.05,.38),(a*.085,.62,.285)], .02, 5) for a in (-1,1)]; [k.tube('chrome', [(a*.105,.60,.32),(a*.11,.50,.66)], .024, 6) for a in (-1,1)]; [k.tube('rubber', [(a*.10,0,.26),(a*.24,0,.26)], .017, 6) for a in (-1,1)]
k.tube('dark', [(-.33,-.28,.97),(-.16,-.38,.985),(0,-.41,.96),(.16,-.38,.985),(.33,-.28,.97)], .014, 6); [k.tube('rubber', [(a*.24,-.33,.98),(a*.34,-.275,.97)], .02, 6) for a in (-1,1)]
for a in (-1,1): k.tube('chrome', [(a*.20,-.36,.98),(a*.25,-.40,1.13)], .006, 4); k.loft('black', [(-.405,1.17,.055,.035),(-.385,1.17,.06,.04)]); [setattr(q, 'x', q.x+a*.27) for q in k.v[-16:]]
k.tube('grey', [(-.10,.12,.24),(-.22,.16,.03)], .012, 5); k.make('kapcai', .8)
# ----- old roadster bicycle -----
k = K()
for y in (-.55,.55):
    k.tube('rubber', ring((0,y,.35), .335, 20), .017, 5, False); k.tube('chrome', ring((0,y,.35), .312, 20), .009, 4, False); [k.tube('chrome', [(0,y,.35),(0,y+math.cos(t)*.31,.35+math.sin(t)*.31)], .003, 3) for t in [q*.628 for q in range(10)]]; k.loft('tint', [(y-.36,.42,.024,.006),(y-.22,.64,.03,.008),(y,.73,.03,.008),(y+.24,.64,.03,.008)])
T = lambda *p: k.tube('tint', list(p), .015, 6); T((0,-.40,.86),(0,-.02,.32)); T((0,-.41,.93),(0,.17,.86)); T((0,.18,.92),(0,-.02,.30)); [T((a*.03,-.02,.32),(a*.05,.55,.35)) for a in (-1,1)]; [T((a*.02,.17,.84),(a*.05,.55,.35)) for a in (-1,1)]; [T((a*.02,-.40,.88),(a*.05,-.55,.35)) for a in (-1,1)]
k.loft('brown', [(.02,.99,.02,.02),(.15,1.0,.05,.03),(.30,1.01,.10,.035)]); k.tube('chrome', [(0,.18,.9),(0,.18,.98)], .012, 6); k.tube('chrome', [(-.27,-.20,1.06),(-.22,-.36,1.08),(0,-.43,1.03),(.22,-.36,1.08),(.27,-.20,1.06)], .011, 5); [k.tube('black', [(a*.27,-.20,1.06),(a*.275,-.09,1.05)], .016, 6) for a in (-1,1)]; k.tube('chrome', [(.03,-.02,.30),(.045,-.02,.30)], .09, 12)
k.tube('dark', [(.05,-.02,.30),(.07,.1,.17),(.15,.1,.17)], .01, 5); k.tube('dark', [(-.05,-.02,.30),(-.07,-.14,.43),(-.15,-.14,.43)], .01, 5); k.box('galv', (0,.52,.78), (.13,.36,.015)); [k.tube('galv', [(a*.06,.62,.78),(a*.05,.55,.35)], .006, 4) for a in (-1,1)]; k.tube('dark', [(-.06,.55,.33),(-.18,.62,.02)], .01, 5); k.make('bicycle', .8)
for m in (prop, *KM.values()): m.use_nodes = True
kw = {'export_vertex_color': 'ACTIVE'} if 'export_vertex_color' in bpy.ops.export_scene.gltf.get_rna_type().properties else {}
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_image_format='WEBP', export_image_quality=80, **kw)
if '--sheet' in sys.argv:
    try: sc.render.engine = 'BLENDER_EEVEE'
    except TypeError: sc.render.engine = 'BLENDER_EEVEE_NEXT'
    T = prop.node_tree; b = next(n for n in T.nodes if n.type == 'BSDF_PRINCIPLED'); v = T.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'Color'; T.links.new(v.outputs[0], b.inputs['Base Color']); u = T.nodes.new('ShaderNodeUVMap'); s = T.nodes.new('ShaderNodeSeparateXYZ'); T.links.new(u.outputs[0], s.inputs[0]); T.links.new(s.outputs[0], b.inputs['Roughness'])
    row, x, big = 0, 0, ('lamp','signal','pole','poletx')
    for o in [o for o in sc.collection.objects if o.type == 'MESH']:
        if o.name in big: continue
        w = max(o.dimensions.x, o.dimensions.y)*1.05+.35
        if x+w > 13: x = 0; row += 1
        o.location = (x+w/2, 0, -row*3.0); o.rotation_euler = (0, 0, .7); x += w
    for i, n in enumerate(big): o = bpy.data.objects[n]; o.location = (14.5+i*1.9, 0, -7.6); o.rotation_euler = (0, 0, .7)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (.5, .55, .62, 1); l = bpy.data.lights.new('s', 'SUN'); l.energy = 3; lo = bpy.data.objects.new('s', l); lo.rotation_euler = (.8, .45, 0); sc.collection.objects.link(lo)
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 23; co = bpy.data.objects.new('c', c); co.location = (11, -29.5, 5.2); co.rotation_euler = (math.pi/2-.25, 0, 0); sc.collection.objects.link(co); sc.camera = co; sc.view_settings.view_transform = 'Standard'; sc.render.resolution_x, sc.render.resolution_y = 2200, 1250; sc.render.filepath = sys.argv[sys.argv.index('--sheet')+1]; bpy.ops.render.render(write_still=True)
