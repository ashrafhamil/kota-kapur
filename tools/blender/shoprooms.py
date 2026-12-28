# Ten Malaysian shops, each seen through its open front; the facade shader re-projects them with depth. args: OUTDIR
# Order matches KIND in src/signs.js. tools/facade/rooms.mjs packs the pictures.
import bpy, sys, math, random, os
out = sys.argv[-1]; NAMES = ['kopitiam', 'runcit', 'besi', 'kain', 'ubat', 'emas', 'gunting', 'letrik', 'makan', 'motor']; W, H, D = 4.6, 2.95, 5.4
PAL = [(.60,.05,.04),(.78,.42,.04),(.06,.27,.12),(.04,.14,.42),(.75,.72,.62),(.30,.05,.18),(.85,.72,.12),(.06,.36,.40),(.05,.05,.06),(.80,.80,.78),(.55,.20,.08)]
# built straight from data: the operators get slower with every object already in the scene
def solid_mesh(V, F, loc, rot, m, round_=0):
    me = bpy.data.meshes.new('o'); me.from_pydata(V, [], F); me.materials.append(m)
    if round_:
        for p in me.polygons: p.use_smooth = len(p.vertices) == 4
        for e in me.edges: e.use_edge_sharp = (e.vertices[0] < round_) == (e.vertices[1] < round_)
    o = bpy.data.objects.new('o', me); o.location = loc; o.rotation_euler = rot; bpy.context.scene.collection.objects.link(o); return o
def cube(w, d, h, loc, rot, m): return solid_mesh([(x*w/2, y*d/2, z*h/2) for z in (-1, 1) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], loc, rot, m)
def cone(n, r, r2, h, loc, rot, m): return solid_mesh([(math.cos(i*2*math.pi/n)*q, math.sin(i*2*math.pi/n)*q, z) for q, z in ((r, -h/2), (max(r2, 1e-4), h/2)) for i in range(n)], [tuple(reversed(range(n))), tuple(range(n, 2*n))]+[(i, (i+1) % n, n+(i+1) % n, n+i) for i in range(n)], loc, rot, m, n)
def build(ix):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; R = random.Random(ix*13+5); name = NAMES[ix]; mats = {}
    def mat(c, r=.55, m=0, e=0, tex=None):
        k = (tuple(round(v, 3) for v in c), r, m, e, tex)
        if k in mats: return mats[k]
        M = bpy.data.materials.new('m'); M.use_nodes = True; nt = M.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = m; N = nt.nodes.new; Lk = nt.links.new
        if e: b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = e
        if tex:
            co = N('ShaderNodeTexCoord'); mix = N('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs[6].default_value = (*c, 1); Lk(mix.outputs[2], b.inputs['Base Color'])
            if tex == 'dirt': n = N('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 2.2; n.inputs['Detail'].default_value = 9; q = N('ShaderNodeValToRGB'); q.color_ramp.elements[0].position = .42; q.color_ramp.elements[1].position = .75; Lk(co.outputs['Object'], n.inputs['Vector']); Lk(n.outputs['Fac'], q.inputs['Fac']); Lk(q.outputs['Color'], mix.inputs[0]); mix.inputs[7].default_value = (*[v*.62 for v in c], 1)
            if tex in ('check', 'mosaic'): n = N('ShaderNodeTexChecker'); n.inputs['Scale'].default_value = 3.3 if tex == 'check' else 10; Lk(co.outputs['Object'], n.inputs['Vector']); Lk(n.outputs['Fac'], mix.inputs[0]); mix.inputs[7].default_value = (*((.42,.12,.08) if tex == 'check' else [v*.55 for v in c]), 1)
            if tex == 'tile': n = N('ShaderNodeTexBrick'); n.offset = 0; n.inputs['Scale'].default_value = 1; n.inputs['Brick Width'].default_value = .3; n.inputs['Row Height'].default_value = .3; n.inputs['Mortar Size'].default_value = .006; n.inputs['Color1'].default_value = (*c, 1); n.inputs['Color2'].default_value = (*[v*.9 for v in c], 1); n.inputs['Mortar'].default_value = (*[v*.4 for v in c], 1); Lk(co.outputs['Object'], n.inputs['Vector']); Lk(n.outputs['Color'], b.inputs['Base Color'])
            if tex == 'wood': n = N('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 3; n.inputs['Detail'].default_value = 6; mp = N('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, 1, 14); Lk(co.outputs['Object'], mp.inputs['Vector']); Lk(mp.outputs['Vector'], n.inputs['Vector']); Lk(n.outputs['Fac'], mix.inputs[0]); mix.inputs[7].default_value = (*[v*.4 for v in c], 1)
            if tex == 'label': n = N('ShaderNodeTexWave'); n.wave_type = 'BANDS'; n.bands_direction = 'Z'; n.inputs['Scale'].default_value = 4; q = N('ShaderNodeValToRGB'); q.color_ramp.interpolation = 'CONSTANT'; q.color_ramp.elements[1].position = .62; Lk(co.outputs['Generated'], n.inputs['Vector']); Lk(n.outputs['Fac'], q.inputs['Fac']); Lk(q.outputs['Color'], mix.inputs[0]); mix.inputs[7].default_value = (.82,.78,.66, 1)
        mats[k] = M; return M
    def box(x, y, z, w, d, h, c, r=.55, m=0, e=0, rot=0, bev=.01, tex=None, rx=0):  # x across 0..W, y into the room, z bottom
        o = cube(w, d, h, (x, y, z+h/2), (rx, 0, rot), mat(c, r, m, e, tex))
        if bev and min(w, d, h) > .05: q = o.modifiers.new('b', 'BEVEL'); q.width = bev; q.segments = 2
        return o
    def cyl(x, y, z, r, h, c, ro=.4, m=0, e=0, r2=None, rot=None, n=24, tex=None):
        return cone(n, r, r if r2 is None else r2, h, (x, y, z+h/2), rot or (0, 0, 0), mat(c, ro, m, e, tex))
    def ball(x, y, z, r, c, sz=1, ro=.6, e=0): bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=r, location=(x, y, z)); o = bpy.context.active_object; o.scale.z = sz; o.data.materials.append(mat(c, ro, 0, e)); bpy.ops.object.shade_smooth(); return o
    def torus(x, y, z, R_, r, c, rot=(0, 0, 0), ro=.6, m=0): bpy.ops.mesh.primitive_torus_add(location=(x, y, z), rotation=rot, major_radius=R_, minor_radius=r, major_segments=28, minor_segments=8); o = bpy.context.active_object; o.data.materials.append(mat(c, ro, m)); bpy.ops.object.shade_smooth(); return o
    # goods on shelves: facing 'n' (back wall), 'w' or 'e' (side walls); u0..u1 runs along the wall
    def goods(u0, u1, z0, z1, rows, side='n', dep=.32, c=(.38,.26,.15), kinds='mix', back=0):
        def put(u, v, z, w, d, h, col, rnd=0, tx=None):
            x, y = {'n': (u, D-back-v), 'w': (back+v, u), 'e': (W-back-v, u)}[side]; ww, dd = (w, d) if side == 'n' else (d, w)
            return cyl(x, y, z, w*.46, h, col, .3, n=12, tex=tx) if rnd else box(x, y, z, ww, dd, h, col, .5, bev=.004, tex=tx)
        sp = (z1-z0)/rows; put((u0+u1)/2, .01, z0, u1-u0, .02, z1-z0, [v*.6 for v in c])
        for x in (u0, u1): put(x, dep/2, z0, .03, dep, z1-z0, c)
        for i in range(rows):
            z = z0+i*sp; put((u0+u1)/2, dep/2, z, u1-u0, dep, .025, c); u = u0+.06
            while u < u1-.1:
                w = R.uniform(.07, .17) if kinds == 'mix' else R.uniform(.06, .1); h = sp*R.uniform(.42, .78); n = R.randint(2, 5); col = R.choice(PAL); rnd = kinds != 'box' and w < .11
                for _ in range(n):
                    if u+w > u1-.03: break
                    put(u+w/2, dep*.62, z+.025, w*.94, dep*.5, h, col, rnd, 'label'); u += w
                u += R.uniform(.01, .05)
    def marble(x, y): cyl(x, y, .72, .38, .035, (.82,.81,.78), .15, tex='dirt'); cyl(x, y, .66, .30, .06, (.10,.05,.03), .4); cyl(x, y, .05, .045, .62, (.10,.05,.03), .4); cyl(x, y, 0, .22, .05, (.10,.05,.03), .4, r2=.12)
    def bent(x, y, a, c=(.13,.055,.028)):  # bentwood chair
        dx, dy = math.sin(a), math.cos(a); cyl(x, y, .44, .20, .035, c, .35); torus(x-dx*.17, y-dy*.17, .70, .17, .014, c, (math.pi/2, 0, -a)); torus(x-dx*.17, y-dy*.17, .66, .10, .010, c, (math.pi/2, 0, -a))
        for i in (-1, 1):
            for j in (-1, 1): cyl(x+(i*dy+j*dx)*.14, y+(j*dy-i*dx)*.14, 0, .014, .44, c, n=8)
    def stool(x, y, c): cyl(x, y, 0, .17, .43, c, .4, r2=.13, n=16); cyl(x, y, .43, .15, .02, c, .4)
    def tube(x, y, s='x'): box(x, y, H-.10, *((1.25, .05) if s == 'x' else (.05, 1.25)), .035, (.93,.97,1), e=9, bev=0); box(x, y, H-.06, *((1.3, .09) if s == 'x' else (.09, 1.3)), .05, (.75,.75,.72))
    def fan(x, y): cyl(x, y, H-.34, .10, .12, (.75,.74,.68), .3); cyl(x, y, H-.22, .015, .22, (.6,.6,.58)); [box(x+math.cos(a)*.36, y+math.sin(a)*.36, H-.29, .56, .11, .008, (.72,.70,.62), rot=a, bev=0) for a in (.4, 2.49, 4.59)]
    def cal(x, z, side='n'):  # calendar with a big number, or a picture
        p = lambda u, v, zz, w, h, col, e=0: box(*{'n': (x+u, D-.02-v), 'w': (.02+v, x+u), 'e': (W-.02-v, x+u)}[side], zz, *((w, .01) if side == 'n' else (.01, w)), h, col, .6, bev=0); p(0, 0, z, .36, .52, (.85,.83,.76)); p(0, .012, z+.36, .36, .16, R.choice(PAL)); p(0, .012, z+.08, .16, .2, (.6,.03,.03))
    def altar(x): box(x, D-.17, 2.05, .5, .3, .48, (.55,.03,.02), .4); box(x, D-.33, 2.1, .36, .01, .36, (.9,.55,.08), e=.6, bev=0); [ball(x+s*.17, D-.36, 2.12, .03, (1,.12,.04), e=14) for s in (-1, 1)]
    def counter(x, y, w, d=.6, h=1.0, c=(.26,.14,.07), top=(.70,.68,.62)): box(x, y, 0, w, d, h, c, .5, tex='wood'); box(x, y, h, w+.08, d+.08, .04, top, .2); [box(x-w/2+.06+(i+.5)*(w-.12)/max(1, round(w/.6)), y-d/2-.008, .12, (w-.12)/max(1, round(w/.6))-.06, .012, h-.24, [v*1.25 for v in c], .5) for i in range(max(1, round(w/.6)))]
    def glasscase(x, y, w, d=.55, h=1.0, rot=0): box(x, y, 0, *((w, d) if not rot else (d, w)), .38, (.30,.17,.09), .4, tex='wood'); box(x, y, h, *((w, d) if not rot else (d, w)), .025, (.55,.62,.62), .05); [box(x+(sx*(w/2-.015) if not rot else sx*(d/2-.015)), y+(sy*(d/2-.015) if not rot else sy*(w/2-.015)), .38, .025, .025, h-.38, (.7,.7,.68), .2, 1) for sx in (-1, 1) for sy in (-1, 1)]
    # shell
    wall, dado, fl, tx = {'kopitiam': ((.78,.76,.62),(.24,.42,.36),(.66,.60,.48),'check'), 'runcit': ((.72,.76,.72),(.35,.50,.55),(.45,.43,.39),'dirt'), 'besi': ((.66,.64,.56),(.40,.40,.36),(.36,.35,.32),'dirt'), 'kain': ((.80,.72,.62),(.62,.42,.34),(.62,.57,.47),'tile'), 'ubat': ((.82,.84,.80),(.55,.70,.64),(.70,.70,.66),'tile'), 'emas': ((.58,.07,.06),(.34,.03,.03),(.68,.62,.50),'tile'), 'gunting': ((.74,.78,.80),(.22,.42,.55),(.66,.66,.62),'check'), 'letrik': ((.78,.77,.70),(.50,.50,.46),(.52,.51,.48),'tile'), 'makan': ((.80,.70,.44),(.55,.20,.10),(.58,.40,.30),'tile'), 'motor': ((.52,.54,.52),(.12,.22,.36),(.22,.22,.21),'dirt')}[name]
    box(W/2, D/2, -.1, W, D, .1, fl, .35 if tx in ('tile', 'check') else .7, bev=0, tex=tx); box(W/2, D/2, H, W, D, .1, (.72,.71,.66), .9, bev=0, tex='dirt')
    box(W/2, D+.05, 0, W+.2, .1, H, wall, .8, bev=0, tex='dirt'); [box(x, D/2, 0, .1, D, H, wall, .8, bev=0, tex='dirt') for x in (-.05, W+.05)]
    box(W/2, D-.004, 0, W, .012, 1.15, dado, .4, bev=0, tex='dirt'); [box(x, D/2, 0, .012, D, 1.15, dado, .4, bev=0, tex='dirt') for x in (.004, W-.004)]
    if name == 'kopitiam':
        for x, y in ((.95, 1.2), (3.55, 1.35), (.95, 3.0), (2.35, 2.3), (3.6, 3.1)):
            marble(x, y); [bent(x+math.sin(a)*.55, y+math.cos(a)*.55, a+math.pi) for a in (.5, 2.2, 3.9, 5.3)]; cyl(x+.1, y, .755, .04, .06, (.88,.87,.82), r2=.05); cyl(x-.1, y+.1, .755, .035, .12, (.35,.17,.06), .1); cyl(x-.02, y-.15, .755, .03, .11, (.06,.03,.02))
        counter(3.2, 4.45, 2.2, .6, 1.0, (.62,.60,.54), (.80,.79,.75)); [cyl(2.4+i*.28, 4.4, 1.04, .1, .26, (.55,.56,.56), .25, .9) for i in range(3)]; [cyl(3.4+i*.12, 4.35, 1.04, .05, .12, (.85,.84,.80), n=12) for i in range(6)]; goods(2.2, 4.5, 1.35, 2.4, 3, 'n', .24, kinds='tin'); altar(1.2); box(.75, D-.35, 0, .9, .6, 1.75, (.75,.10,.07), .3); box(.75, D-.655, .2, .74, .01, 1.35, (.55,.72,.78), .1, e=.8)
        for z in (.35, .7, 1.05): [cyl(.46+i*.115, D-.67, z, .04, .22, R.choice(PAL), .2, n=10) for i in range(6)]
        cal(4.0, 1.5, 'w'); cal(2.2, 1.55, 'e'); cal(3.4, 1.5, 'e'); fan(1.3, 2.4); fan(3.3, 2.4); tube(W/2, 1.4); tube(W/2, 3.6)
    if name == 'runcit':
        goods(.05, 4.55, .05, 2.5, 6); goods(.5, 5.0, .05, 2.4, 6, 'w'); goods(1.0, 5.0, .05, 2.4, 6, 'e'); counter(3.3, 1.0, 1.5, .55, .95, (.30,.36,.40)); [cyl(2.75+i*.2, 1.0, .99, .085, .22, R.choice(PAL), .15, r2=.075) for i in range(5)]
        for x, y in ((1.0, 1.1), (1.5, 1.35), (1.1, 1.75), (1.65, 1.95)): s = cyl(x, y, 0, .22, .42, (.66,.60,.46), .95, r2=.25); ball(x, y, .42, .21, R.choice([(.80,.76,.66),(.55,.16,.05),(.60,.45,.14),(.28,.16,.07)]), .35, .95)
        box(2.3, 3.0, 0, .8, 1.5, .9, (.62,.52,.38)); [box(2.05+(i%3)*.25, 2.45+(i//3)*.28, .9, .22, .24, .1+.06*R.random(), R.choice(PAL), tex='label') for i in range(12)]
        for i in range(9): y = .8+i*.3; box(1.2+(i%3)*.9, y, 2.2, .16, .02, .5, R.choice(PAL), .3, tex='label')
        [cyl(4.25, .5+i*.34, 0, .15, .55, (.06,.34,.16), .4) for i in range(2)]; tube(W/2, 1.2); tube(W/2, 3.3)
    if name == 'besi':
        goods(.05, 4.55, .05, 2.6, 7, kinds='box'); goods(1.2, 5.0, .05, 2.5, 7, 'e', kinds='box'); counter(2.7, 3.4, 2.4, .6, .95, (.30,.30,.28))
        for i in range(13): cyl(.12+.02*(i%3), .5+i*.09, 0, .018+.012*(i%3), 2.0+.5*R.random(), R.choice([(.75,.76,.74),(.55,.30,.08),(.10,.25,.5)]), n=8)
        for i in range(3):
            for j in range(4): cyl(.55+i*.3, 2.2+j*.3 if False else 2.3, j*.26, .13, .25, R.choice([(.80,.80,.78),(.05,.2,.5),(.6,.08,.05)]), .3, tex='label')
        for i in range(7): torus(.08, 2.3+i*.36, 1.75, .15, .025, R.choice([(.05,.30,.10),(.75,.35,.03),(.05,.05,.05),(.04,.15,.45)]), (0, math.pi/2, 0))
        for i in range(9): box(1.0+i*.33, 1.6+.5*(i%2), 2.15, .035, .035, .7, (.50,.32,.14)); box(1.0+i*.33, 1.6+.5*(i%2), 2.05, .16, .05, .14, (.25,.26,.27), .3, .9)
        [cyl(3.5+i*.3, .8+.2*(i%2), 0, .15, .32, R.choice(PAL), .4, r2=.18) for i in range(3)]; box(2.3, 1.0, 0, .8, .5, .5, (.42,.29,.17), .9); tube(W/2, 1.4); tube(W/2, 3.8)
    if name == 'kain':
        for side, u0, u1 in (('n', .1, 4.5), ('w', .7, 5.0), ('e', .7, 5.0)):
            for r_ in range(5):
                z = .15+r_*.48; u = u0; X = lambda u_, d_: {'n': (u_, D-d_), 'w': (d_, u_), 'e': (W-d_, u_)}[side]; w, d = ((u1-u0), .4) if side == 'n' else (.4, (u1-u0)); box(*X((u0+u1)/2, .2), z-.03, w, d, .03, (.45,.30,.17))
                while u < u1-.1: h = R.uniform(.28,.40); box(*X(u+.05, .2), z, *((.088, .36) if side == 'n' else (.36, .088)), h, [v*R.uniform(.7,1.3) for v in R.choice(PAL)], .95, bev=.025); u += .095
        box(2.3, 2.3, 0, 1.5, 1.9, .82, (.40,.25,.13), tex='wood'); [box(1.85+(i%3)*.45, 1.7+(i//3)*.42, .82+.0, .42, .34, .08+.05*R.random(), R.choice(PAL), .95, bev=.03, rot=R.uniform(-.1,.1)) for i in range(9)]
        for x, c in ((.75, (.55,.06,.10)), (3.85, (.08,.30,.32))): cyl(x, .9, 0, .2, .03, (.5,.5,.5), .3, 1); cyl(x, .9, .06, .26, .85, c, .95, r2=.13); cyl(x, .9, .9, .13, .45, c, .95, r2=.18); ball(x, .9, 1.36, .18, c, .35); cyl(x, .9, 1.38, .05, .14, (.8,.72,.62)); ball(x, .9, 1.62, .10, (.8,.72,.62), 1.3)
        tube(1.4, 2.6, 'y'); tube(3.2, 2.6, 'y')
    if name == 'ubat':
        for i in range(9):
            for j in range(6): box(.35+i*.49, D-.22, .1+j*.24, .46, .4, .22, (.36,.19,.09), .4, tex='wood'); ball(.35+i*.49, D-.44, .21+j*.24, .018, (.75,.55,.2))
        goods(.1, 4.5, 1.6, 2.65, 3, 'n', .28, kinds='tin'); goods(1.0, 5.0, 1.1, 2.5, 4, 'w', kinds='box', c=(.80,.80,.76)); goods(1.0, 5.0, .1, 2.5, 6, 'e', kinds='box', c=(.80,.80,.76)); glasscase(2.5, 3.5, 3.0); [box(1.2+i*.3, 3.45, .62, .22, .3, .12, R.choice(PAL), tex='label') for i in range(9)]; [box(1.2+i*.3, 3.45, .4, .22, .3, .12, R.choice(PAL), tex='label') for i in range(9)]
        [bent(.75+i*.55, 1.3, math.pi, (.45,.47,.48)) for i in range(3)]; box(W/2, D-.03, 2.68, 2.4, .04, .22, (.05,.45,.22), e=1.2); box(3.7, 3.4, 1.03, .3, .3, .25, (.75,.75,.72)); tube(1.5, 2.0, 'y'); tube(3.1, 2.0, 'y')
    if name == 'emas':
        for x, y, w, rot in ((2.3, 3.6, 3.2, 0), (.42, 2.2, 2.8, 1), (4.18, 2.2, 2.8, 1)):
            glasscase(x, y, w, .6, 1.0, rot); L_ = int(w/.17)
            for i in range(L_):
                t = -w/2+.12+i*.17
                for z, dd in ((.42, 0), (.70, .08)): px, py = (x+t, y+dd) if not rot else (x+dd*(1 if x > 2 else -1), y+t); box(px, py, z, .15, .15, .05, (.45,.02,.03), .95, bev=.004); torus(px, py, z+.075, .045, .010, (1,.62,.16), (R.uniform(-.4,.4), .5, 0), .2, 1)
        for i in range(5):
            x = .5+i*.9; box(x, D-.06, 1.15, .8, .08, 1.1, (.42,.02,.03), .95); [torus(x-.26+j*.17, D-.12, 1.85-.05*(j%2), .06+.02*(j%2), .008, (1,.62,.16), (math.pi/2, 0, 0), .2, 1) for j in range(4)]; [torus(x-.2+j*.2, D-.12, 1.45, .055, .012, (1,.62,.16), (math.pi/2, 0, 0), .2, 1) for j in range(3)]
        box(W/2, D-.08, 2.4, 2.6, .05, .36, (.85,.50,.08), .3, .8); [box(1.25+i*.3, D-.12, 2.47, .2, .02, .22, (1,.8,.4), e=3, bev=0) for i in range(8)]; [cyl(.7+i*.65, 2.4, H-.05, .07, .04, (1,.82,.55), e=14) for i in range(6)]; [cyl(1.4+i*.6, 2.75, .42, .16, .05, (.35,.03,.03)) for i in range(4)]; [cyl(1.4+i*.6, 2.75, 0, .02, .42, (.7,.6,.3), .2, 1) for i in range(4)]
    if name == 'gunting':
        for i in range(3):
            y = 1.3+i*1.35; box(.03, y, .95, .02, 1.0, 1.2, (.85,.88,.9), .02, 1); box(.17, y, .82, .32, 1.15, .05, (.75,.74,.70)); [cyl(.15, y-.35+j*.14, .87, .03, .16, R.choice(PAL), .2, n=10) for j in range(5)]; cyl(1.15, y, 0, .25, .05, (.7,.7,.7), .15, 1); cyl(1.15, y, .05, .06, .4, (.7,.7,.7), .15, 1); box(1.15, y, .45, .56, .52, .14, (.45,.03,.03), .3, bev=.05); box(1.42, y, .58, .12, .5, .62, (.45,.03,.03), .3, bev=.05); [box(1.15, y+s*.3, .72, .45, .06, .05, (.75,.75,.75), .15, 1) for s in (-1, 1)]
        [bent(4.2, 1.0+i*.55, -math.pi/2) for i in range(5)]; box(3.2, D-.04, 1.0, 1.6, .03, 1.1, (.85,.88,.9), .02, 1); counter(3.2, D-.3, 1.8, .45, .85, (.65,.65,.62)); [box(W-.02, 1.1+i*.75, 1.55, .012, .5, .65, R.choice(PAL), .6, tex='label') for i in range(4)]; fan(2.6, 2.6); tube(2.3, 1.4); tube(2.3, 3.8); cal(1.0, 1.5); box(2.2, D-.2, 0, .5, .3, 1.7, (.70,.70,.66))
    if name == 'letrik':
        goods(.05, 4.55, .05, 2.5, 5, kinds='box'); goods(1.2, 5.0, .05, 2.4, 5, 'w', kinds='box'); glasscase(3.2, 2.6, 2.2); [box(2.3+i*.24, 2.55, .62, .14, .2, .02, (.02,.02,.03), .1) for i in range(8)]; [box(2.3+i*.24, 2.55, .42, .18, .26, .1, R.choice(PAL)) for i in range(8)]
        for i in range(4): x = .7+i*.55; cyl(x, 1.1+.4*(i%2), 0, .17, .04, (.8,.8,.78)); cyl(x, 1.1+.4*(i%2), .04, .018, 1.05, (.8,.8,.78)); torus(x, 1.05+.4*(i%2), 1.25, .20, .012, R.choice([(.1,.3,.5),(.7,.7,.68),(.1,.4,.3)]), (math.pi/2, 0, 0)); [torus(x, 1.05+.4*(i%2), 1.25, q, .005, (.75,.75,.73), (math.pi/2, 0, 0)) for q in (.06, .11, .155)]
        [(cyl(.8+i*.5, 2.6+.5*(i%2), 2.15+.1*(i%3), .16, .16, R.choice(PAL), r2=.05), ball(.8+i*.5, 2.6+.5*(i%2), 2.15+.1*(i%3), .06, (1,.85,.6), e=12)) for i in range(7)]; [box(W-.04, 1.6+i*.95, 1.3, .06, .8, .5, (.02,.02,.02), .15) for i in range(3)]; [box(W-.075, 1.6+i*.95, 1.33, .004, .74, .43, c, e=1.5, bev=0) for i, c in enumerate(((.1,.4,.7),(.7,.3,.1),(.2,.6,.3)))]; tube(W/2, 1.3); tube(W/2, 3.9)
    if name == 'makan':
        for x, y in ((1.0, 1.3), (3.5, 1.4), (1.0, 2.9), (3.5, 3.0)): box(x, y, .70, 1.15, .7, .04, (.72,.73,.72), .25, .8); [cyl(x+i*.45, y+j*.25, 0, .02, .7, (.6,.6,.6), .3, 1) for i in (-1, 1) for j in (-1, 1)]; [stool(x+i*.35, y+j*.58, R.choice([(.55,.03,.03),(.04,.14,.45),(.03,.30,.16)])) for i in (-1, 1) for j in (-1, 1)]; cyl(x, y, .74, .035, .16, (.6,.04,.03)); cyl(x+.12, y+.1, .74, .04, .12, (.62,.32,.10), .1); cyl(x-.25, y-.05, .74, .13, .015, (.05,.25,.08))
        counter(2.3, 4.4, 3.6, .7, .9, (.66,.67,.66), (.75,.76,.75)); [cyl(.85+i*.42, 4.35, .94, .17, .12, (.7,.7,.7), .2, .9) for i in range(8)]; [cyl(.85+i*.42, 4.35, 1.03, .15, .02, R.choice([(.45,.10,.02),(.55,.28,.03),(.25,.08,.03),(.12,.22,.05)]), .3) for i in range(8)]; box(2.3, 4.12, 1.2, 3.6, .02, .35, (.6,.68,.7), .05); box(2.3, D-.04, 1.75, 3.6, .04, .75, (.62,.05,.04), .5, e=.15); [box(.85+i*.58, D-.07, 1.82, .48, .02, .6, R.choice([(.75,.45,.12),(.6,.25,.08),(.35,.4,.1),(.8,.7,.5)]), .6, tex='dirt') for i in range(6)]; fan(1.4, 2.0); fan(3.2, 2.0); tube(W/2, 1.2); tube(W/2, 3.4); cal(3.2, 1.5, 'w')
    if name == 'motor':
        def bike(x, y, a, c):
            ca, sa = math.cos(a), math.sin(a); P = lambda u: (x+ca*u, y+sa*u); [torus(*P(u), .28, .235, .045, (.02,.02,.02), (math.pi/2, 0, a), .8) for u in (-.6, .6)]; [torus(*P(u), .28, .19, .012, (.6,.6,.6), (math.pi/2, 0, a), .2, 1) for u in (-.6, .6)]; box(*P(-.25), .62, .72, .22, .10, (.03,.03,.03), .5, rot=a, bev=.04); box(*P(.12), .38, .5, .16, .30, c, .25, rot=a, bev=.05); box(*P(-.05), .22, .42, .2, .2, (.4,.4,.4), .3, .8, rot=a); box(*P(.48), .45, .1, .22, .45, c, .25, rot=a, bev=.04); box(*P(.46), .95, .04, .6, .035, (.05,.05,.05), rot=a); ball(*P(.58), .86, .085, (.85,.85,.8))
        bike(1.2, 1.3, 1.2, (.55,.03,.03)); bike(2.4, 1.6, 1.35, (.03,.10,.35)); bike(3.5, 2.6, 1.75, (.03,.03,.04)); goods(.05, 4.55, 1.3, 2.6, 3, kinds='box', c=(.25,.27,.28)); counter(2.6, D-.45, 3.2, .7, .9, (.20,.22,.24), (.28,.28,.27)); [torus(.18, 2.2+i*.12, .32, .27, .055, (.025,.025,.025), (math.pi/2, 0, 0), .85) for i in range(14)]; [torus(.18, 2.2+i*.14, .95, .25, .045, (.025,.025,.025), (math.pi/2, 0, 0), .85) for i in range(12)]; [torus(W-.1, 1.0+(i%6)*.62, 1.5+.62*(i//6), .25, .045, (.025,.025,.025), (0, math.pi/2, 0), .85) for i in range(12)]
        box(4.1, 1.3, 0, .6, .5, .95, (.55,.04,.03), .35); [box(4.1, 1.045, .1+i*.16, .54, .01, .13, (.62,.06,.05), .35) for i in range(5)]; [cyl(4.0+i*.14, 1.3, .95, .05, .18, R.choice(PAL), .3, n=10) for i in range(3)]; box(2.3, D-.02, 1.0, 1.2, .01, .3, (.75,.6,.1)); tube(W/2, 1.3); tube(W/2, 3.6)
    warm = {'emas': (1,.80,.52), 'makan': (1,.90,.74), 'kopitiam': (1,.93,.80)}.get(name, (.95,.98,1)); pw = {'emas': 150, 'motor': 120}.get(name, 140)
    for y in (D*.27, D*.70): l = bpy.data.lights.new('a', 'AREA'); l.energy = pw/2; l.color = warm; l.size = W*.45; l.size_y = .25; l.shape = 'RECTANGLE'; o = bpy.data.objects.new('a', l); o.location = (W/2, y, H-.12); sc.collection.objects.link(o)
    # a little daylight from the street
    l = bpy.data.lights.new('s', 'AREA'); l.energy = 60; l.color = (.85,.93,1); l.size = W; l.size_y = H; l.shape = 'RECTANGLE'; o = bpy.data.objects.new('s', l); o.location = (W/2, -1.2, H*.6); o.rotation_euler = (math.pi/2, 0, 0); sc.collection.objects.link(o)
    cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; co.location = (W/2, -D, H/2); co.rotation_euler = (math.pi/2, 0, 0); cam.sensor_fit = 'HORIZONTAL'; cam.angle = 2*math.atan(W/2/D); cam.clip_start = D-.02
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.5,.6,.75,1); w.node_tree.nodes['Background'].inputs[1].default_value = .12
    r = sc.render; r.engine = 'CYCLES'; sc.cycles.samples = 16; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 5; r.threads_mode = 'FIXED'; r.threads = 3; r.resolution_x, r.resolution_y = 640, 480; ax, ay = W/640, H/480; r.pixel_aspect_x, r.pixel_aspect_y = max(1, ax/ay), max(1, ay/ax); sc.view_settings.view_transform = 'Standard'; r.image_settings.file_format = 'PNG'; r.filepath = f'{out}/{ix:02d}.png'; bpy.ops.render.render(write_still=True); print('@@', name, flush=True)
only = [int(v) for v in os.environ.get('ONLY', '').split(',') if v] or list(range(10))
for ix in only:
    try: import time; t0 = time.time(); build(ix); print('@@ took', round(time.time()-t0), flush=True)
    except Exception as e:
        import traceback; traceback.print_exc(); print('@@ FAILED', NAMES[ix], flush=True)
