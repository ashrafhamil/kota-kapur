# Walk-in rooms with light baked into one texture each. args: OUTDIR NAME. Door is at y=0, x=0; the room runs to +y.
import bpy, sys, math, random, json
out, name = sys.argv[-2:]; W, D, H = {'safe': (8, 9.5, 2.9), 'wear': (10, 11, 3.6), 'arms': (8, 9, 3.2), 'bar': (10, 11, 3.4), 'kedai': (8, 9, 3.2), 'emas': (8, 9, 3.2), 'ubat': (8, 9, 3.2)}[name]; R = random.Random(name); mats, solid = {}, []; bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
PAL = [(.5,.06,.05),(.65,.38,.06),(.08,.22,.12),(.05,.13,.33),(.62,.58,.5),(.25,.06,.14),(.10,.35,.37),(.05,.05,.06),(.5,.22,.13),(.75,.73,.70)]
def mat(c, r=.6, m=0, e=0):
    k = (tuple(round(v, 3) for v in c), r, m, e)
    if k not in mats:
        M = bpy.data.materials.new('m'); M.use_nodes = True; b = M.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = m*.5
        if e: b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = e
        mats[k] = M
    return mats[k]
# built straight from data: the operators get slower with every object already in the scene
def solid_mesh(V, F, loc, rot, m, round_=0):
    me = bpy.data.meshes.new('o'); me.from_pydata(V, [], F); me.materials.append(m)
    if round_:
        for p in me.polygons: p.use_smooth = len(p.vertices) == 4
        for e in me.edges: e.use_edge_sharp = (e.vertices[0] < round_) == (e.vertices[1] < round_)
    o = bpy.data.objects.new('o', me); o.location = loc; o.rotation_euler = rot; bpy.context.scene.collection.objects.link(o); return o
def cube(w, d, h, loc, rot, m): return solid_mesh([(x*w/2, y*d/2, z*h/2) for z in (-1, 1) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], loc, rot, m)
def cone(n, r, r2, h, loc, rot, m): return solid_mesh([(math.cos(i*2*math.pi/n)*q, math.sin(i*2*math.pi/n)*q, z) for q, z in ((r, -h/2), (max(r2, 1e-4), h/2)) for i in range(n)], [tuple(reversed(range(n))), tuple(range(n, 2*n))]+[(i, (i+1) % n, n+(i+1) % n, n+i) for i in range(n)], loc, rot, m, n)
def box(x, y, z, w, d, h, c, r=.6, m=0, e=0, rot=0, bev=.012, hit=False, rx=0):
    o = cube(w, d, h, (x, y, z+h/2), (rx, 0, rot), mat(c, r, m, e))
    if bev and min(w, d, h) > .04: q = o.modifiers.new('b', 'BEVEL'); q.width = bev; q.segments = 1 if name in ('kedai', 'emas', 'ubat') else 2
    if hit: solid.append([round(v, 3) for v in (x, z+h/2, -y, w/2, h/2, d/2)])
    return o
def cyl(x, y, z, r, h, c, ro=.5, m=0, e=0, r2=None, rot=None, n=20):
    return cone(n, r, r if r2 is None else r2, h, (x, y, z+h/2), rot or (0, 0, 0), mat(c, ro, m, e))
def ball(x, y, z, r, c, sz=1, e=0): bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=r, location=(x, y, z)); o = bpy.context.active_object; o.scale.z = sz; o.data.materials.append(mat(c, .6, 0, e)); bpy.ops.object.shade_smooth(); return o
def table(x, y, r=.42, c=(.36,.21,.11)): cyl(x, y, .72, r, .04, c); cyl(x, y, 0, .035, .72, (.05,.05,.05)); cyl(x, y, 0, .24, .025, (.05,.05,.05)); solid.append([x, .37, -y, r*.8, .37, r*.8])
def chair(x, y, a, c=(.28,.16,.08), s=.43):
    dx, dy = math.sin(a), math.cos(a); box(x, y, .43, s, s, .05, c, rot=-a); box(x-dx*s*.46, y-dy*s*.46, .48, s, .035, .44, c, rot=-a); [cyl(x+(i*dy+j*dx)*s*.42, y+(j*dy-i*dx)*s*.42, 0, .016, .43, (.06,.06,.06), n=8) for i in (-1, 1) for j in (-1, 1)]
def plant(x, y, s=1):
    cyl(x, y, 0, .17*s, .34*s, (.5,.45,.4), .8, r2=.21*s)
    for i in range(20): a, t = i*2.4, R.uniform(.25, .95); o = box(x+math.cos(a)*.17*s, y+math.sin(a)*.17*s, .38*s+t*.5*s, .09*s, .015, .44*s, (.05,.16,.05), bev=0); o.rotation_euler = (R.uniform(-.6,.6), R.uniform(-.6,.6), a)
def pend(x, y, z=2.1, c=(.06,.06,.06), p=30): cyl(x, y, z, .18, .18, c, r2=.04); ball(x, y, z+.02, .055, (1,.80,.52), e=20); cyl(x, y, z+.18, .006, H-z-.18, (.03,.03,.03), n=6); lamp(x, y, z-.08, p, (1,.78,.5), .12)
def lamp(x, y, z, p, c, s, sy=None): l = bpy.data.lights.new('a', 'AREA'); l.energy = p; l.color = c; l.shape = 'RECTANGLE'; l.size = s; l.size_y = sy or s; o = bpy.data.objects.new('a', l); o.location = (x, y, z); sc.collection.objects.link(o)
def frame(x, y, z, w, h, side='n'):
    a = {'n': 0, 'w': math.pi/2, 'e': -math.pi/2}[side]; ox, oy = {'n': (0, -.03), 'w': (.03, 0), 'e': (-.03, 0)}[side]; box(x+ox, y+oy, z, w, .04, h, (.05,.045,.04), rot=a); box(x+ox*1.8, y+oy*1.8, z+.04, w-.08, .012, h-.08, (.7,.67,.6), rot=a, bev=0)
    for i in range(3): box(x+ox*2.1+math.cos(a)*(i-1)*w*.22, y+oy*2.1+math.sin(a)*(i-1)*w*.22, z+h*R.uniform(.15,.4), w*.2, .01, h*R.uniform(.25,.5), R.choice(PAL), rot=a, bev=0)
def books(x0, x1, y, z, dep=.2):
    u = x0
    while u < x1-.05: w = R.uniform(.025,.05); box(u+w/2, y, z, w*.92, dep, R.uniform(.2,.3), [v*.75 for v in R.choice(PAL)], bev=0); u += w+.002
def rack(x, y, L, n):
    [cyl(x+s*L/2, y, 0, .018, 1.5, (.6,.6,.6), .2, 1, n=10) for s in (-1, 1)]; box(x, y, 1.48, L+.05, .03, .03, (.6,.6,.6), .2, 1); c = R.choice(PAL); solid.append([x, .75, -y, L/2, .75, .25])
    for i in range(n): box(x-L/2+.06+i*(L-.12)/(n-1), y, .62+R.uniform(0,.13), .045, .44, .80, [v*R.uniform(.6,1.2) for v in (c if R.random() < .5 else R.choice(PAL))], .9)
def manne(x, y, c):
    cyl(x, y, 0, .24, .03, (.5,.5,.5), .3, 1); cyl(x, y, 0, .017, .85, (.5,.5,.5), .3, 1, n=10); cyl(x, y, .8, .16, .30, c, .9, r2=.14); cyl(x, y, 1.1, .14, .44, c, .9, r2=.18); ball(x, y, 1.54, .18, c, .35); cyl(x, y, 1.57, .05, .13, (.8,.76,.7)); ball(x, y, 1.8, .1, (.8,.76,.7), 1.3); cyl(x, y, .28, .20, .54, [v*.6 for v in c], .9, r2=.16); solid.append([x, .9, -y, .22, .9, .22])
def gun(x, y, z, k, side='n'):
    a = {'n': 0, 'w': math.pi/2, 'e': -math.pi/2}[side]; c, s = math.cos(a), math.sin(a); B = lambda u, v, w, h, col, r=.35: box(x+c*u, y+s*u, z+v, w, .035, h, col, r, .8, rot=a, bev=.004); dk, wd = (.035,.036,.04), (.24,.11,.05)
    if k: B(0, .03, .42, .07, dk); B(.40, .055, .42, .022, dk); B(.26, .015, .24, .05, wd if k > 1 else dk); B(-.34, -.02, .30, .10, wd if k > 1 else dk); B(-.10, -.09, .05, .12, dk); B(.06, -.12, .06, .15, dk)
    else: B(0, 0, .2, .045, dk); B(-.07, -.09, .05, .10, dk)
# shell
wall, fl, ce = {'safe': ((.66,.62,.54),(.30,.18,.10),(.80,.79,.76)), 'wear': ((.78,.76,.71),(.42,.30,.20),(.82,.81,.79)), 'arms': ((.33,.35,.32),(.36,.35,.33),(.25,.25,.24)), 'bar': ((.20,.08,.055),(.20,.11,.06),(.06,.05,.05)), 'kedai': ((.62,.68,.62),(.46,.42,.36),(.74,.73,.69)), 'emas': ((.62,.50,.38),(.66,.60,.50),(.80,.77,.70)), 'ubat': ((.76,.79,.77),(.70,.71,.68),(.82,.82,.80))}[name]
box(0, D/2, -.2, W+.4, D+.4, .2, [v*.5 for v in fl], bev=0); box(0, D/2, H, W+.4, D+.4, .2, ce, .95, bev=0); box(0, D+.1, 0, W+.4, .2, H, wall, .95, bev=0); box(0, -.1, 0, W+.4, .2, H, wall, .95, bev=0); [box(s*(W/2+.1), D/2, 0, .2, D+.4, H, wall, .95, bev=0) for s in (-1, 1)]
TILED = {'kedai': ((.52,.47,.38),(.36,.12,.08)), 'emas': ((.70,.64,.54),(.62,.55,.44)), 'ubat': ((.74,.75,.72),(.66,.70,.68))}.get(name)
if TILED: [box(-W/2+.25+i*.5, .25+j*.5, 0, .494, .494, .006, [v*R.uniform(.9,1.06) for v in TILED[(i+j) % 2]], .3, bev=0) for i in range(int(W/.5)) for j in range(int(D/.5))]
elif name != 'arms': 
    for i in range(int(W/.18)): k = R.uniform(.75,1.2); box(-W/2+.09+i*.18, D/2, 0, .173, D, .006, [v*k for v in fl], .5, bev=0)
else: [box(-W/2+i*.8, D/2, 0, .012, D, .004, (.2,.2,.19), bev=0) for i in range(11)]; [box(0, i*.8, 0, W, .012, .004, (.2,.2,.19), bev=0) for i in range(12)]
[box(x, y, 0, w, d, .11, [min(1, v*1.15) for v in wall]) for x, y, w, d in ((0, D-.015, W, .03), (-W/2+.015, D/2, .03, D), (W/2-.015, D/2, .03, D))]
if not TILED: box(0, .01, 0, 1.25, .08, 2.25, (.10,.07,.05)); box(0, .05, .03, 1.05, .05, 2.12, (.22,.12,.07) if name != 'arms' else (.25,.27,.28)); ball(.42, .1, 1.05, .035, (.7,.6,.35)); box(0, 1.0, .006, 1.4, .9, .015, (.12,.11,.10), .95)
S = lambda *a, **k: box(*a, hit=True, **k)
if name == 'safe':
    c = (.13,.20,.25); S(-2.4, 4.6, .08, 2.3, .95, .36, c, bev=.06); box(-2.4, 5.0, .32, 2.3, .24, .52, c, bev=.07); [box(-2.4+s*1.06, 4.6, .1, .2, .95, .52, c, bev=.05) for s in (-1, 1)]; [box(-3.0+i*1.2, 4.75, .5, .42, .16, .38, R.choice(PAL), bev=.06, rot=.15) for i in (0, 1)]
    S(-2.4, 3.2, .32, 1.1, .6, .05, (.30,.17,.09)); box(-2.4, 3.2, 0, .9, .45, .32, (.24,.13,.07)); box(-2.1, 3.2, .37, .28, .2, .03, (.6,.1,.08)); cyl(-2.7, 3.15, .37, .04, .09, (.85,.83,.78)); box(-2.4, 3.9, .006, 3.2, 2.9, .015, (.44,.33,.26), .98); box(-2.4, 3.9, .012, 2.9, 2.6, .013, (.55,.47,.40), .98)
    S(-2.4, 1.45, 0, 1.7, .42, .45, (.22,.13,.07)); box(-2.4, 1.45, .5, 1.35, .06, .78, (.015,.015,.018), .2); box(-2.4, 1.485, .53, 1.29, .01, .72, (.12,.22,.36), e=1.2, bev=0)
    S(2.7, 7.6, .1, 1.8, 2.2, .3, (.26,.15,.08)); box(2.7, 7.55, .38, 1.74, 2.15, .22, (.78,.75,.70), .95, bev=.07); box(2.7, 7.1, .5, 1.82, 1.4, .14, (.12,.18,.28), .95, bev=.06); [box(2.28+i*.84, 8.4, .58, .66, .42, .16, (.86,.84,.80), .95, bev=.07) for i in (0, 1)]; box(2.7, D-.08, .2, 2.0, .1, 1.1, (.24,.14,.07)); S(1.4, 8.7, 0, .48, .45, .52, (.26,.15,.08)); cyl(1.4, 8.7, .52, .07, .16, (.5,.45,.4)); cyl(1.4, 8.7, .68, .16, .22, (1,.78,.5), e=5, r2=.11); lamp(1.4, 8.7, 1.1, 10, (1,.76,.5), .2)
    S(-1.9, D-.32, 0, 3.4, .62, .88, (.36,.42,.40)); box(-1.9, D-.34, .88, 3.46, .68, .045, (.10,.10,.10), .2); box(-1.9, D-.2, 1.5, 3.4, .36, .74, (.36,.42,.40)); [box(-3.3+i*.7, D-.64, .1, .62, .014, .70, (.40,.46,.44)) for i in range(5)]; [box(-3.3+i*.7, D-.39, 1.54, .62, .014, .66, (.40,.46,.44)) for i in range(5)]; S(.25, D-.36, 0, .74, .70, 1.95, (.68,.69,.70), .3, .9); box(-1.4, D-.34, .93, .62, .5, .012, (.02,.02,.02), .1); cyl(-1.5, D-.3, .94, .11, .14, (.6,.6,.6), .3, 1); table(-1.6, 7.3, .55); chair(-2.35, 7.3, 1.57); chair(-.85, 7.3, -1.57); cyl(-1.6, 7.3, .76, .14, .07, (.75,.72,.66), r2=.2); [ball(-1.62+i*.08, 7.28+.05*(i%2), .85, .045, R.choice([(.6,.08,.04),(.75,.35,.03)])) for i in range(3)]
    S(3.35, 3.4, .74, .75, 1.6, .04, (.30,.17,.09)); [box(3.35, 3.4+s*.76, 0, .7, .04, .74, (.1,.1,.1)) for s in (-1, 1)]; box(3.55, 3.4, .92, .04, .72, .42, (.015,.015,.018), .2); box(3.522, 3.4, .94, .01, .68, .38, (.10,.25,.42), e=1.5, bev=0); cyl(3.55, 3.4, .78, .03, .15, (.05,.05,.05)); chair(2.65, 3.4, 1.57, (.06,.06,.07), .5); [box(3.85, 1.2, z, .28, 1.5, .03, (.24,.14,.07)) for z in (.4, .8, 1.2, 1.6, 2.0)]; solid.append([3.85, 1, -1.2, .15, 1, .75])
    for z in (.43, .83, 1.23, 1.63):
        u = .5
        while u < 1.85: w = R.uniform(.025,.05); box(3.85, u, z, .2, w*.92, R.uniform(.2,.3), [v*.75 for v in R.choice(PAL)], bev=0); u += w+.002
    frame(-2.4, D, 0, .1, .1) if 0 else None; frame(-W/2, 4.4, 1.35, 1.3, .85, 'w'); frame(W/2, 5.4, 1.4, .7, .9, 'e'); plant(-3.5, 2.0, 1.4); plant(3.5, 5.6, 1.1); pend(-1.6, 7.3, 1.75, (.5,.2,.05), 25); pend(-2.4, 3.6, 2.2, (.75,.70,.6), 45); lamp(1.4, 3, H-.05, 60, (1,.86,.70), 1.2)
if name == 'wear':
    [rack(x, y, 1.7, 20) for x, y in ((-3.2, 3.2), (-3.2, 5.0), (-3.2, 6.8), (3.2, 3.2), (3.2, 5.0))]; [manne(x, y, c) for x, y, c in ((-1.3, 1.9, (.5,.06,.05)), (1.6, 1.7, (.06,.07,.10)), (2.5, 1.5, (.68,.60,.46)), (-2.2, 1.6, (.08,.22,.24)))]
    S(0, 4.4, 0, 1.5, .9, .76, (.52,.40,.28)); [box(-.5+(i%4)*.34, 4.2+(i//4)*.4, .76, .28, .34, .05+.035*(i%3), R.choice(PAL), .95) for i in range(8)]; S(.4, 9.0, 0, 3.0, .7, 1.05, (.24,.15,.09)); box(.4, 8.97, 1.05, 3.1, .8, .05, (.74,.72,.68), .3); box(1.3, 9.0, 1.1, .36, .28, .26, (.05,.05,.05)); box(1.3, 9.1, 1.36, .4, .03, .28, (.02,.02,.02), rx=-.2)
    for i in range(5):
        for z in (.9, 1.5, 2.1): box(-3.9+i*1.0, D-.2, z, .95, .36, .03, (.40,.28,.18)); [box(-4.2+i*1.0+j*.3, D-.2, z+.03, .26, .3, .07+.04*R.randint(0, 3), R.choice(PAL), .95) for j in range(3)]
    solid.append([-1.9, 1, -(D-.2), 2.5, 1, .2]); [box(x, D-.05, .15, 1.0, .05, 2.2, (.78,.80,.82), .1, 1) for x in (2.3, 3.6)]; [S(x+.66, D-.8, 0, .06, 1.6, 2.3, (.70,.67,.6)) for x in (1.0, 2.3, 3.6)]; box(4.55, 6.9, 0, .6, 1.8, .44, (.30,.12,.09), .95, bev=.05); solid.append([4.55, .22, -6.9, .3, .22, .9]); frame(W/2, 5.0, 1.6, 1.2, 1.4, 'e'); frame(-W/2, 5.0, 1.8, 1.8, 1.1, 'w'); plant(4.4, 8.3, 1.5); plant(-4.4, .8, 1.4)
    box(0, D-.05, 2.75, 3.2, .06, .5, (.05,.05,.05)); [box(-1.35+i*.3, D-.1, 2.88, .16, .03, .24, (1,.82,.6), e=6, bev=0) for i in range(10)]
    for x in (-2.8, 0, 2.8): box(x, D/2, H-.06, .1, D-1, .05, (.05,.05,.05)); [cyl(x, y, H-.22, .06, .16, (.05,.05,.05), r2=.04) for y in (2, 4, 6, 8.5)]; lamp(x, 3.2, H-.25, 70, (1,.90,.78), .5, 3); lamp(x, 7.6, H-.25, 70, (1,.90,.78), .5, 3)
if name == 'arms':
    S(0, 6.6, 0, 6.2, .75, .96, (.16,.10,.06)); box(0, 6.6, .96, 6.3, .85, .05, (.24,.14,.08), .35); box(0, 6.21, .35, 5.6, .02, .5, (.25,.32,.34), .1); [gun(-2.4+i*.6, 6.6, 1.03, 0) for i in range(9)]; box(2.6, 6.7, 1.01, .34, .28, .26, (.05,.05,.05))
    box(0, D-.05, .95, 7.2, .06, 1.95, (.20,.12,.07)); [box(0, D-.09, 1.0+i*.12, 7.2, .012, .015, (.10,.06,.035), bev=0) for i in range(16)]; [gun(-2.9+c*1.2, D-.14, 1.25+r*.42, 1+(c+r) % 2) for c in range(6) for r in range(4)]; S(0, D-.25, 0, 7.2, .45, .85, (.18,.11,.065)); [box(-3.2+i*.8, D-.485, .08, .72, .015, .7, (.23,.14,.08)) for i in range(9)]
    for s, sd in ((-1, 'w'), (1, 'e')):
        x = s*(W/2-.04); box(x, 3.4, .95, .06, 4.2, 1.7, (.20,.12,.07)); [gun(x-s*.08, 2.0+c*1.35, 1.2+r*.45, 1+(c+r) % 2, sd) for c in range(3) for r in range(3)]; S(s*(W/2-.3), 3.4, 0, .5, 4.2, .85, (.18,.11,.065))
        for i in range(14): box(s*(W/2-.3), 1.6+i*.27, .85, .3, .2, .1+.05*(i%3), R.choice([(.25,.28,.16),(.42,.30,.10),(.35,.08,.05)]), .8)
    S(-1.6, 2.6, 0, 1.0, .7, .5, (.22,.25,.15)); box(-1.6, 2.6, .5, 1.04, .74, .06, (.19,.22,.13)); S(-1.5, 2.5, .56, .7, .5, .34, (.26,.18,.10)); S(1.7, 3.2, 0, .9, .9, .4, (.26,.18,.10)); [cyl(1.45+i*.25, 3.2, .4, .09, .3, (.24,.27,.17)) for i in range(3)]; box(0, D-.12, 2.94, 2.6, .05, .2, (1,.45,.12), e=4)
    for y in (2.4, 5.0, 7.6): box(0, y, H-.1, 4.2, .22, .06, (.92,.96,1), e=5, bev=0); box(0, y, H-.05, 4.3, .3, .05, (.3,.3,.3)); lamp(0, y, H-.14, 75, (.93,.97,1), 4, .2)
if name == 'bar':
    S(.6, 8.6, 0, 7.6, .7, 1.08, (.14,.065,.03)); box(.6, 8.5, 1.08, 7.8, .95, .06, (.085,.035,.018), .25); [box(-3.0+i*.9, 8.235, .12, .8, .02, .84, (.18,.085,.04)) for i in range(9)]; cyl(.6, 8.15, .18, .02, 7.4, (.6,.45,.2), .2, 1, rot=(0, math.pi/2, 0)).location.z = .2
    for r_ in range(3):
        box(.6, D-.18, 1.25+r_*.48, 7.0, .3, .035, (.10,.05,.025)); box(.6, D-.03, 1.22+r_*.48, 7.0, .02, .03, (1,.52,.2), e=10)
        for i in range(48): cyl(-2.75+i*.143, D-.18+R.uniform(-.05,.05), 1.285+r_*.48, .036, R.uniform(.2,.32), R.choice([(.25,.09,.02),(.03,.13,.05),(.5,.45,.4),(.4,.2,.04),(.3,.04,.03)]), .15, n=8)
    S(.6, D-.25, 0, 7.2, .5, .95, (.12,.055,.03))
    for i in range(7): x = -2.4+i; cyl(x, 7.75, .74, .19, .07, (.30,.045,.035)); cyl(x, 7.75, 0, .024, .74, (.55,.55,.55), .2, 1); cyl(x, 7.75, 0, .2, .025, (.55,.55,.55), .2, 1)
    for x, y in ((-1.9, 2.6), (.6, 2.9), (-1.6, 5.2), (1.0, 5.4)): table(x, y, .5, (.17,.08,.04)); chair(x-.72, y, 1.57); chair(x+.72, y, -1.57); cyl(x+.12, y-.1, .76, .045, .13, (.45,.24,.05), .2); cyl(x-.15, y+.05, .76, .045, .08, (.45,.24,.05), .2); pend(x, y, 1.95, (.30,.18,.04), 16)
    for y in (2.4, 4.6): S(4.35, y, 0, .75, 1.7, .46, (.30,.045,.035), bev=.06); box(4.72, y, .46, .2, 1.7, .62, (.30,.045,.035), bev=.06)
    S(-4.2, 5.6, .78, 1.25, 2.3, .12, (.16,.08,.04)); box(-4.2, 5.6, .9, 1.05, 2.1, .012, (.04,.20,.10), .98); [box(-4.2+s*.5, 5.6+t*.95, 0, .12, .12, .8, (.16,.08,.04)) for s in (-1, 1) for t in (-1, 1)]; [ball(-4.35+(i%3)*.12, 5.2+(i//3)*.12, .94, .03, R.choice(PAL)) for i in range(9)]; lamp(-4.2, 5.6, 1.9, 22, (1,.82,.55), .5, 1.6); box(-4.2, 5.6, 1.95, .4, 1.5, .14, (.05,.16,.08))
    [pend(-2.4+i*1.2, 8.4, 2.1, (.30,.18,.04), 12) for i in range(6)]; frame(-W/2, 2.4, 1.3, 1.5, 1.0, 'w'); frame(W/2, 3.5, 1.6, 2.2, .9, 'e'); frame(-W/2, 8.8, 1.4, .8, 1.1, 'w'); box(W/2-.05, 6.6, 1.9, .04, 1.4, .5, (1,.08,.22), e=5); lamp(W/2-.3, 6.6, 2.1, 14, (1,.1,.25), .3, 1.2); lamp(0, 1.6, H-.1, 25, (1,.6,.35), 1)
# shelves stocked from end to end. side: 'n' back wall, 'w' or 'e' side walls, 'i' an island facing -x and +x
def stock(u0, u1, z0, z1, rows, side, dep=.34, c=(.34,.24,.15), at=0, small=False):
    def put(u, v, z, w, d, h, col, rnd=0, r=.45):
        x, y = {'n': (u, D-v), 'w': (-W/2+v, u), 'e': (W/2-v, u), 'l': (at-v, u), 'r': (at+v, u)}[side]
        if rnd: return cyl(x, y, z, w*.46, h, col, .3, n=9)
        ww, dd = (w, d) if side == 'n' else (d, w); return box(x, y, z, ww, dd, h, col, r, bev=0)
    sp = (z1-z0)/rows; put((u0+u1)/2, .012, z0, u1-u0, .024, z1-z0, [v*.6 for v in c]); put((u0+u1)/2, dep/2, z1, u1-u0, dep, .03, c)
    for i in range(int((u1-u0)/1.3)+2): u = min(u1, u0+i*(u1-u0)/(int((u1-u0)/1.3)+1)); put(u, dep/2, z0, .03, dep, z1-z0, c)
    for i in range(rows):
        z = z0+i*sp; put((u0+u1)/2, dep/2, z, u1-u0, dep, .026, c); put((u0+u1)/2, dep+.004, z-.004, u1-u0, .008, .036, (.80,.76,.60)); u = u0+.05
        while u < u1-.12:
            w = R.uniform(.07,.11) if small else R.uniform(.08,.19); h = sp*R.uniform(.45,.80); n = R.randint(2, 5); col = R.choice(PAL); lab = R.choice([(.80,.76,.66),(.75,.60,.12),(.78,.78,.76),(.6,.06,.05)]); rnd = w < .11 and R.random() < .6
            for _ in range(n):
                if u+w > u1-.03: break
                put(u+w/2, dep*.68, z+.026, w*.94, dep*.46, h, col, rnd)
                if rnd: put(u+w/2, dep*.68, z+.026+h*.3, w*1.0, 0, h*.36, lab, 1)
                else: put(u+w/2, dep*.915, z+.026+h*.28, w*.76, .006, h*.4, lab)
                u += w
            u += R.uniform(.01,.04)
def tubes(ys, p=80, c=(.95,.98,1)):
    for y in ys:
        for x in (-1.9, 1.9): box(x, y, H-.10, 1.3, .05, .035, c, e=8, bev=0); box(x, y, H-.06, 1.36, .12, .06, (.72,.72,.70)); lamp(x, y, H-.13, p, c, 1.3, .15)
# the way out: folding grille pushed aside, bright street behind
def shopdoor(c=(.10,.22,.19)):
    box(0, .03, 0, 2.7, .06, 2.7, (1,.95,.84), e=1.6, bev=0); [box(x, .09, 0, .12, .14, 2.8, c) for x in (-1.38, 1.38)]; box(0, .09, 2.68, 2.88, .14, .14, c); [box(s*(1.3-i*.075), .11+.03*(i % 2), .03, .02, .03, 2.62, c, .4, .6, bev=0) for s in (-1, 1) for i in range(7)]; [box(s*1.08, .12, z, .5, .012, .025, c, bev=0) for s in (-1, 1) for z in (.4, 1.0, 1.6, 2.2)]; pass
def cfan(x, y): cyl(x, y, H-.42, .10, .12, (.75,.74,.68), .3); cyl(x, y, H-.3, .015, .3, (.6,.6,.58), n=8); [box(x+math.cos(a)*.42, y+math.sin(a)*.42, H-.36, .66, .13, .01, (.70,.68,.60), rot=a, bev=0) for a in (.4, 2.49, 4.59)]
def vitrine(x, y, w, d=.62, rot=0, fill=None):  # glass topped case, goods inside
    q = (w, d) if not rot else (d, w); S(x, y, 0, *q, .46, (.27,.13,.07)); solid[-1][1] = .5; solid[-1][4] = .5; [box(x+a*(q[0]/2-.015), y+b*(q[1]/2-.015), .46, .03, .03, .52, (.75,.60,.28), .25, 1, bev=0) for a in (-1, 1) for b in (-1, 1)]
    [box(x, y+b*(q[1]/2-.015), .97, q[0], .03, .03, (.75,.60,.28), .25, 1, bev=0) for b in (-1, 1)]; [box(x+a*(q[0]/2-.015), y, .97, .03, q[1], .03, (.75,.60,.28), .25, 1, bev=0) for a in (-1, 1)]; box(x, y, .46, q[0]-.05, q[1]-.05, .02, (.40,.02,.03) if name == 'emas' else (.75,.77,.76), .95, bev=0)
    n = int((w-.16)/.19)
    for i in range(n):
        for j in (-1, 1): t = -w/2+.17+i*.19; px, py = (x+t, y+j*.15) if not rot else (x+j*.15, y+t); fill(px, py, .48)
def ring(x, y, z, r1, r2, rot=(0, 0, 0)): bpy.ops.mesh.primitive_torus_add(location=(x, y, z), rotation=rot, major_radius=r1, minor_radius=r2, major_segments=14, minor_segments=5); o = bpy.context.active_object; o.data.materials.append(mat((1,.60,.13), .3, .4)); bpy.ops.object.shade_smooth()
def letters(t, x, y, z, size, c, e=0):
    bpy.ops.object.text_add(location=(x, y, z), rotation=(math.pi/2, 0, 0)); o = bpy.context.active_object; o.data.body = t; o.data.size = size; o.data.align_x = 'CENTER'; o.data.extrude = .012; o.data.materials.append(mat(c, .4, 0, e)); bpy.ops.object.convert(target='MESH')
if name == 'kedai':
    shopdoor(); stock(1.2, 6.9, .08, 2.45, 6, 'w'); stock(1.2, 6.9, .08, 2.45, 6, 'e'); stock(-3.9, 3.9, .08, 2.45, 6, 'n'); solid += [[-W/2+.2, 1.2, -4.05, .2, 1.2, 2.85], [W/2-.2, 1.2, -4.05, .2, 1.2, 2.85], [0, 1.2, -D+.2, 3.9, 1.2, .2]]
    stock(2.2, 4.8, .06, 1.4, 4, 'l', .3, at=-1.9); stock(2.2, 4.8, .06, 1.4, 4, 'r', .3, at=-1.9); solid.append([-1.9, .7, -3.5, .32, .7, 1.32])
    S(.4, 6.5, 0, 4.2, .7, .92, (.32,.19,.10)); box(.4, 6.5, .92, 4.3, .78, .05, (.62,.60,.54), .25); [box(-1.4+i*.72, 6.14, .1, .62, .02, .72, (.40,.24,.13)) for i in range(6)]; box(1.6, 6.5, .97, .42, .36, .1, (.05,.05,.055)); box(1.6, 6.62, 1.07, .34, .05, .24, (.03,.03,.035), .2)
    for i in range(6): x = -1.35+i*.27; cyl(x, 6.4, .97, .105, .24, R.choice(PAL), .15); cyl(x, 6.4, 1.21, .085, .05, (.60,.05,.04)); cyl(x, 6.4, 1.03, .109, .1, (.8,.76,.64))
    [box(.55+i*.24, 6.32, .97, .2, .24, .09+.04*(i % 2), R.choice(PAL), bev=0) for i in range(3)]
    for i, (x, y) in enumerate(((2.75, 1.0), (2.25, 1.35), (2.8, 1.7), (2.3, 2.05), (2.8, 2.4))): cyl(x, y, 0, .23, .44, (.66,.60,.46), .95, r2=.27); cyl(x, y, .42, .275, .06, (.70,.64,.50), .95, r2=.24); ball(x, y, .45, .22, [(.82,.78,.68),(.50,.12,.04),(.60,.45,.12),(.25,.14,.05),(.78,.70,.50)][i], .38)
    solid.append([2.55, .3, -1.7, .5, .3, 1.0]); [cyl(-3.2+(i % 3)*.36, .45+(i//3)*.36, 0, .16, .58, (.05,.32,.15), .35) for i in range(3)]; solid.append([-2.85, .3, -.5, .6, .3, .25])
    for i in range(16): box(-1.6+i*.24, 5.75+.03*(i % 3), 2.15, .17, .02, .46, R.choice(PAL), .3, bev=0); box(-1.6+i*.24, 5.735+.03*(i % 3), 2.27, .13, .008, .14, (.85,.8,.6), bev=0)
    box(.3, 5.75, 2.63, 4.2, .02, .02, (.5,.5,.5)); box(0, D-.36, 2.56, 5.2, .05, .44, (.60,.04,.03), .4); letters('BERAS  GULA  TEPUNG  SUSU', 0, D-.4, 2.68, .26, (.95,.88,.62), .4); cfan(0, 3.6); tubes((2.0, 4.6, 7.4), 62)
if name == 'emas':
    shopdoor((.42,.30,.12)); gold = lambda x, y, z: (box(x, y, z, .16, .24, .05, (.42,.02,.03), .95, bev=0), ring(x, y-.05, z+.075, R.uniform(.035,.055), .009, (R.uniform(-.5,.5), .5, 0)), ring(x, y+.06, z+.07, .028, .008, (.9, 0, 0)))
    vitrine(.3, 6.5, 4.6, fill=gold); vitrine(-3.55, 3.6, 4.0, rot=1, fill=gold); vitrine(3.55, 3.6, 4.0, rot=1, fill=gold)
    box(0, D-.05, .95, 7.2, .1, 1.62, (.36,.02,.03), .95); [box(0, D-.09, z, 7.3, .12, .06, (.75,.52,.18), .25, .8) for z in (.92, 2.55)]; [box(-3.65+i*1.46, D-.09, .95, .06, .12, 1.62, (.75,.52,.18), .25, .8) for i in range(6)]
    for i in range(5):
        x = -2.92+i*1.46; [ring(x-.5+j*.25, D-.12, 2.0-.1*(1-abs(j-2)/2), .10-.012*abs(j-2), .008, (math.pi/2, 0, 0)) for j in range(5)]; [ring(x-.45+j*.18, D-.12, 1.6, .055, .012, (math.pi/2, 0, 0)) for j in range(6)]; [ring(x-.4+j*.2, D-.12, 1.25, .04, .008, (math.pi/2, 0, 0)) for j in range(5)]; box(x, D-.14, 2.5, 1.2, .03, .02, (1,.80,.5), e=9, bev=0); lamp(x, D-.35, 2.5, 10, (1,.80,.52), .9, .1)
    S(0, D-.28, 0, 7.2, .45, .88, (.27,.13,.07)); letters('EMAS 916', 0, D-.12, 2.70, .36, (1,.70,.22), 1.2); box(1.7, 6.5, 1.0, .36, .3, .07, (.05,.05,.055)); box(-.9, 6.5, 1.0, .26, .22, .1, (.7,.7,.68)); box(.4, 6.45, 1.0, .5, .32, .015, (.36,.02,.03), .95)
    for s, sd in ((-1, 'w'), (1, 'e')):
        [frame(s*W/2, y, 1.45, .95, 1.1, sd) for y in (2.4, 4.8)]; box(s*(W/2-.1), 3.6, 2.78, .12, 4.0, .05, (.75,.52,.18), .3, .8); lamp(s*(W/2-.5), 3.6, 2.9, 32, (1,.86,.66), .3, 3.6)
    for x, y in ((-1.4, 5.65), (-.2, 5.65)): cyl(x, y, .44, .18, .06, (.36,.03,.03)); cyl(x, y, 0, .022, .44, (.7,.55,.25), .2, 1); cyl(x, y, 0, .18, .025, (.7,.55,.25), .2, 1); solid.append([x, .25, -y, .16, .25, .16])
    box(0, 3.4, H-.12, 4.6, 3.6, .12, (.84,.80,.72)); [cyl(x, y, H-.135, .07, .02, (1,.86,.66), e=14, n=14) for x in (-1.8, -.6, .6, 1.8) for y in (2.0, 3.4, 4.8)]; [lamp(x, y, H-.16, 34, (1,.87,.70), .5) for x in (-1.3, 1.3) for y in (2.2, 4.6)]; lamp(0, 7.4, H-.1, 45, (1,.87,.70), 2.6, .3); plant(-3.3, .75, 1.3); plant(3.3, .75, 1.3)
if name == 'ubat':
    shopdoor((.45,.47,.48)); WH = (.78,.79,.77); stock(1.0, 6.9, .08, 2.3, 6, 'w', .32, WH, small=True); stock(1.0, 6.9, .08, 2.3, 6, 'e', .32, WH, small=True); stock(-3.9, 3.9, .95, 2.45, 5, 'n', .3, WH, small=True); S(0, D-.25, 0, 7.8, .46, .92, WH); solid += [[-W/2+.18, 1.2, -3.95, .18, 1.2, 2.95], [W/2-.18, 1.2, -3.95, .18, 1.2, 2.95]]
    stock(2.0, 4.8, .06, 1.35, 4, 'l', .3, WH, at=-1.9, small=True); stock(2.0, 4.8, .06, 1.35, 4, 'r', .3, WH, at=-1.9, small=True); solid.append([-1.9, .7, -3.4, .32, .7, 1.42]); tin = lambda x, y, z: box(x, y, z, .15, .22, .07+.05*R.random(), R.choice(PAL), bev=0)
    vitrine(.3, 6.5, 4.4, fill=tin); box(1.7, 6.5, 1.0, .4, .3, .06, (.05,.05,.055)); box(1.7, 6.6, 1.06, .36, .04, .28, (.03,.03,.035), .2); box(-.8, 6.5, 1.0, .34, .28, .16, (.75,.76,.75)); [cyl(.2+i*.14, 6.45, 1.0, .045, .13, R.choice(PAL), .2) for i in range(5)]
    box(0, D-.33, 2.52, 4.6, .05, .46, (.03,.36,.18), .4, e=.25); letters('KAUNTER UBAT', 0, D-.37, 2.64, .30, (.95,.97,.94), 1.0); box(-1.95, D-.38, 2.72, .28, .03, .09, (.95,.97,.94), e=1); box(-1.95, D-.38, 2.625, .09, .03, .28, (.95,.97,.94), e=1)
    [chair(2.4, 1.2+i*.62, -1.57, (.10,.30,.36)) for i in range(3)]; solid.append([2.4, .4, -1.8, .25, .4, .85]); S(3.2, .5, 0, .5, .4, 1.4, (.7,.7,.68)); tubes((2.0, 4.6, 7.4), 66)
import time; T0 = time.time(); print('@@ modelled', len(sc.objects), flush=True)
for o in sc.objects: o.select_set(o.type == 'MESH')
bpy.context.view_layer.objects.active = next(o for o in sc.objects if o.type == 'MESH'); bpy.ops.object.convert(target='MESH'); bpy.ops.object.join(); o = bpy.context.active_object; o.name = 'room'; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 0
r = sc.render; r.engine = 'CYCLES'; r.threads_mode = 'FIXED'; r.threads = 3
# the shops are plain colours with thousands of small things, so their light goes into the corners of the mesh: quicker than a texture, and sharper
if TILED:
    import bmesh
    b = bmesh.new(); b.from_mesh(o.data)
    for _ in range(6):
        long = [e for e in b.edges if e.calc_length() > .42]
        if not long: break
        bmesh.ops.subdivide_edges(b, edges=long, cuts=1, use_grid_fill=True)
    bmesh.ops.triangulate(b, faces=[f for f in b.faces if len(f.verts) > 4]); b.to_mesh(o.data); b.free()
    c = o.data.color_attributes.new('light', 'BYTE_COLOR', 'CORNER'); o.data.color_attributes.active_color = c; o.data.color_attributes.render_color_index = 0
    sc.cycles.samples = 64 if name == 'emas' else 32; sc.cycles.max_bounces = 4; r.bake.target = 'VERTEX_COLORS'; print('@@ corners', len(o.data.loops), flush=True); bpy.ops.object.bake(type='COMBINED', target='VERTEX_COLORS', use_clear=True)
    M = bpy.data.materials.new('baked'); o.data.materials.clear(); o.data.materials.append(M)
    for p in o.data.polygons: p.material_index = 0; p.use_smooth = False
    bpy.ops.export_scene.gltf(filepath=f'{out}/room_{name}.glb', export_format='GLB', export_normals=False, export_texcoords=False, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, use_selection=True); json.dump({'w': W, 'd': D, 'h': H, 'solid': solid, 'light': 'vertex'}, open(f'{out}/room_{name}.json', 'w')); print('@@', name, len(o.data.polygons), round(time.time()-T0), 's', flush=True); sys.exit()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0012, area_weight=.0); bpy.ops.object.mode_set(mode='OBJECT')
img = bpy.data.images.new('bake', 2048, 2048, float_buffer=True)
for m in o.data.materials: t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = img; m.node_tree.nodes.active = t
r = sc.render; r.engine = 'CYCLES'; sc.cycles.samples = 64; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 5; r.threads_mode = 'FIXED'; r.threads = 3; r.bake.margin = 3; bpy.ops.object.bake(type='COMBINED', use_clear=True)
sc.view_settings.view_transform = 'Standard'; r.image_settings.file_format = 'JPEG'; r.image_settings.quality = 88; img.save_render(f'{out}/room_{name}.jpg', scene=sc)
M = bpy.data.materials.new('baked'); o.data.materials.clear(); o.data.materials.append(M)
for p in o.data.polygons: p.material_index = 0
bpy.ops.export_scene.gltf(filepath=f'{out}/room_{name}.glb', export_format='GLB', export_normals=False, use_selection=True); json.dump({'w': W, 'd': D, 'h': H, 'solid': solid}, open(f'{out}/room_{name}.json', 'w')); print('@@', name, len(o.data.polygons), round(time.time()-T0), 's', flush=True)
