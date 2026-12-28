"""Limestone towers of the Kinta valley. Each tower is a finely displaced surface; its colour and normals are baked to one texture and a light mesh is kept.
blender -b --python karst.py -- RAW OUTDIR   (RAW/ph/marble_cliff_01 and marble_cliff_03 from Poly Haven)
Writes karst.png (2 x 2 towers), karst_nor.png (normals in model space) and karst.glb"""
import bpy, sys, math, os
import numpy as np
RAW, OUT = sys.argv[sys.argv.index('--')+1:][:2]
NU, NV, S = 1024, 1024, 1024
bpy.ops.wm.read_factory_settings(use_empty=True)
def load(p):
    i = bpy.data.images.load(os.path.join(RAW, p)); i.colorspace_settings.name = 'Non-Color'; a = np.empty(i.size[0]*i.size[1]*4, np.float32); i.pixels.foreach_get(a); return a.reshape(i.size[1], i.size[0], 4)[..., :3]
ROCK = [load('ph/marble_cliff_01/Diffuse.jpg'), load('ph/marble_cliff_03/Diffuse.jpg')]
def save(a, p):
    a = np.dstack((np.clip(a, 0, 1), np.ones(a.shape[:2]))).astype(np.float32); i = bpy.data.images.new('o', a.shape[1], a.shape[0]); i.colorspace_settings.name = 'Non-Color'; i.pixels.foreach_set(a.ravel()); i.filepath_raw = p; i.file_format = 'PNG'; i.save()
ss = lambda a, b, x: (lambda t: t*t*(3-2*t))(np.clip((x-a)/(b-a), 0, 1))
class Noise:
    def __init__(s, seed): s.t = np.random.default_rng(seed).random((64, 64, 64)).astype(np.float32)
    def __call__(s, x, y, z):
        i, j, k = (np.floor(q).astype(np.int32) for q in (x, y, z)); u, v, w = x-i, y-j, z-k; u, v, w = (q*q*q*(q*(q*6-15)+10) for q in (u, v, w)); T = lambda a, b, c: s.t[(i+a) & 63, (j+b) & 63, (k+c) & 63]
        l = lambda a, b, t: a+(b-a)*t; return l(l(l(T(0,0,0), T(1,0,0), u), l(T(0,1,0), T(1,1,0), u), v), l(l(T(0,0,1), T(1,0,1), u), l(T(0,1,1), T(1,1,1), u), v), w)
    def fbm(s, x, y, z, o=4, g=.5):
        r, a, n = 0, 1, 0
        for k in range(o): r = r+a*s(x*2**k+k*7.3, y*2**k+k*3.1, z*2**k+k*5.7); n += a; a *= g
        return r/n
def bumps(x, y, z, seed):
    """rounded tree crowns: distance to the nearest of a jittered set of points"""
    r = np.random.default_rng(seed).random((32, 32, 32, 4)).astype(np.float32); i, j, k = (np.floor(q).astype(np.int32) for q in (x, y, z)); best = np.full(x.shape, 9., np.float32); tone = np.zeros_like(best)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1): q = r[(i+a) & 31, (j+b) & 31, (k+c) & 31]; d = (x-i-a-q[..., 0])**2+(y-j-b-q[..., 1])**2+(z-k-c-q[..., 2])**2; m = d < best; best = np.where(m, d, best); tone = np.where(m, q[..., 3], tone)
    return np.sqrt(np.clip(1-best*1.15, 0, 1)), tone
def normals(P):
    du = np.roll(P, -1, 1)-np.roll(P, 1, 1); dv = np.gradient(P, axis=0); n = np.cross(du, dv); return n/np.maximum(np.linalg.norm(n, axis=2), 1e-6)[..., None]
def blur(a, n):
    for _ in range(3):
        c = np.cumsum(np.concatenate((a[:, -n:], a, a[:, :n+1]), 1), 1); a = (c[:, 2*n+1:]-c[:, :-2*n-1])[:, :a.shape[1]]/(2*n+1)
        p = np.pad(a, ((n+1, n), (0, 0)), 'edge'); c = np.cumsum(p, 0); a = (c[2*n+1:]-c[:-2*n-1])/(2*n+1)
    return a
def tower(seed, R, H, stretch, lobes, caves):
    N, N2 = Noise(seed), Noise(seed+50); g = np.random.default_rng(seed); th = np.arange(NU)/NU*2*np.pi; v = np.linspace(0, 1, NV); TH, V = np.meshgrid(th, v); c, s = np.cos(TH), np.sin(TH)
    out = 1+sum(a*np.cos(k*TH+p) for k, a, p in ((2, lobes*.5, g.uniform(0, 6)), (3, lobes, g.uniform(0, 6)), (5, lobes*.55, g.uniform(0, 6)), (8, lobes*.25, g.uniform(0, 6)))); out *= .8+.42*N.fbm(c*2.1+9, s*2.1+9, 0*c, 3)
    top = .62+.62*N.fbm(c*1.3+3, s*1.3+3, 0*c+4, 3)  # the rim is higher on some sides
    C = .70; t = np.clip(V/C, 0, 1); q = np.clip((V-C)/(1-C), 0, 1)  # t climbs the cliff, q runs over the top
    rim = .86-.06*np.cos(TH*2+1); shape = 1.06-.20*t**.7; r = np.where(V < C, shape, (shape*(1-q)**.9)); peak = N2.fbm(c*r*3.2+5, s*r*3.2+5, 0*c+1, 4)
    z = np.where(V < C, t*top, top+(1-(1-q)**1.8)*(.10+.42*peak)*1.0)
    # steps: a few ledges that wander up and down around the tower
    led = 0*TH
    for k in range(3): zl = g.uniform(.25, .85)+.13*np.sin(TH*g.integers(1, 4)+g.uniform(0, 6))+.10*(N(c*3+k*5, s*3, 0*c+k)-.5); on = ss(.42, .62, N(c*1.6+k*3, s*1.6+8, 0*c+k*4)); e = ss(zl-.012, zl+.012, np.where(V < C, t, 1)); led = led+e*on*.115
    r = r*(1-led*np.where(V < C, 1, (1-q)))
    X, Y, Z = c*r*out*R, s*r*out*R*stretch, z*H; cl = np.where(V < C, 1, 1-ss(0, .25, q))
    # flutes, blocks and bedding, pushed along the horizontal outward direction
    f1 = np.abs(N.fbm(X/17, Y/17, Z/95, 3)-.5)*2; f2 = N2.fbm(X/42, Y/42, Z/60, 4)-.5; f3 = N2.fbm(X/6, Y/6, Z/14, 3)-.5; bed = N(0*X+2, 0*X+3, Z/9+f2*1.5)-.5
    dsp = cl*(-9*np.exp(-f1*7)+f2*34+f3*5+bed*3.2); dsp -= cl*13*np.exp(-((Z-7)/8)**2)*ss(.35, .6, N(c*2.4+7, s*2.4, 0*c))  # undercut foot
    cave = 0*TH; brow = 0*TH
    for _ in range(caves):
        a0, z0, w, h, dp = g.uniform(0, 6.28), g.uniform(.10, .62)*H*.8, g.uniform(9, 26), g.uniform(12, 34), g.uniform(14, 30); da = (TH-a0+np.pi) % (2*np.pi)-np.pi; x = da*R*out/w; y = (Z-z0)/h; arch = x*x+np.where(y > 0, y*y*1.0, (y*1.9)**2)+(f2+f3)*.9; m = 1-ss(.55, 1.0, arch); cave = np.maximum(cave, m*cl); brow = np.maximum(brow, np.exp(-((x/1.9)**2+((y-.55)/1.25)**2))*cl); dsp -= m*dp*cl
    X, Y = X+c*dsp, Y+s*dsp; P = np.stack((X, Y, Z), 2); nb = normals(np.stack((blur(X, 5), blur(Y, 5), blur(Z, 5)), 2))
    # jungle wherever the rock is flat enough to hold soil, spilling down cracks
    wet = N2.fbm(X/30+20, Y/30, Z/40, 4); green = np.clip(ss(.30, .52, nb[..., 2]+(wet-.5)*.95-cave*2)+ss(.60, .70, N.fbm(X/14, Y/14, Z/22+7, 4))*ss(.35, .75, wet)*.95*(1-brow*.8)+ss(16, 2, Z)*.9, 0, 1); green *= 1-ss(.3, .7, cave)
    b1, t1 = bumps(X/9.5, Y/9.5, Z/9.5, seed); b2, t2 = bumps(X/4.6, Y/4.6, Z/4.6, seed+9); can = b1*.72+b2*.28; n0 = nb+np.array((0, 0, .8)); n0 /= np.linalg.norm(n0, axis=2)[..., None]; P = P+n0*(green*(can*8.5+1))[..., None]; X, Y, Z = P[..., 0], P[..., 1], P[..., 2]
    n = normals(P); up = nb[..., 2]
    # colour: pale grey limestone, black water streaks, rust and ochre round the overhangs
    al = np.cumsum(np.hypot(np.diff(X, axis=1, prepend=X[:, -1:]), np.diff(Y, axis=1, prepend=Y[:, -1:])).mean(0))[None]*np.ones((NV, 1))
    def rock(k, m): im = ROCK[k]; i = ((Z/m) % 1*1023).astype(int); j = ((al/m) % 1*1023).astype(int); l = im[i, j].mean(2); return l/l.mean()
    d = rock(0, 46)*.6+rock(1, 23)*.4; st = N.fbm(X/5.5, Y/5.5, Z/130, 4); st2 = N2.fbm(X/13+4, Y/13, Z/170, 3); big = N2.fbm(X/70, Y/70, Z/70, 3)
    col = np.array((.70, .675, .62))*(1-.0*d)[..., None]; col = col*(.72+.5*big)[..., None]; col = col*(.42+.58*d)[..., None]
    och = np.clip(ss(.50, .68, st2*.55+big*.45)*.75+brow*1.0*ss(.35, .6, st), 0, 1)*(1-ss(.1, .5, up)); col = col*(1-och[..., None])+np.array((.72, .44, .20))*(.55+.5*d)[..., None]*och[..., None]
    pale = brow*ss(.45, .7, st2)*.7; col = col*(1-pale[..., None])+np.array((.84, .80, .72))*pale[..., None]
    blk = np.clip(ss(.53, .70, st)*.85*(.4+.6*ss(.2, .9, t)), 0, 1)*(1-brow*.7); col = col*(1-blk[..., None]*.72)+np.array((.12, .125, .12))*blk[..., None]*.6
    col *= (1-.90*ss(.25, .9, cave))[..., None]; ao = np.clip(1+(blur(-dsp*0+(X*nb[..., 0]+Y*nb[..., 1]), 14)-(X*nb[..., 0]+Y*nb[..., 1]))*-.035, .45, 1.15) if False else 1
    crease = np.clip(1-.055*(blur(np.hypot(X, Y), 12)-np.hypot(X, Y)), .5, 1.12)*cl+(1-cl); col = col*crease[..., None]*(.80+.20*ss(-.35, .15, nb[..., 2]))[..., None]
    tn = (t1*.65+t2*.35); jg = np.array((.17, .27, .095))*(.55+.75*tn)[..., None]*np.stack((.8+.55*t2, np.ones_like(t2), .75+.4*t1), 2); jg = jg*(.30+.85*can)[..., None]; g2 = ss(.35, .65, green+(can-.5)*.35)[..., None]; col = col*(1-g2)+jg*g2
    return P, n, np.clip(col, 0, 1)
SPEC = [(3, 120, 200, 1.0, .13, 6), (11, 95, 235, .8, .10, 5), (23, 190, 165, .62, .17, 9), (31, 150, 250, .85, .2, 8)]
tex, nor = np.zeros((2*S, 2*S, 3), np.float32), np.zeros((2*S, 2*S, 3), np.float32); mat = bpy.data.materials.new('karst'); mb = {}
for i, a in enumerate(SPEC):
    P, n, col = tower(*a); x, y = (i % 2)*S, (i//2)*S; tex[y:y+S, x:x+S] = col; nor[y:y+S, x:x+S] = n*.5+.5
    for l, nu, nv in (('hi', 128, 56), ('lo', 56, 22)):
        # more rows up the cliff than over the top, all on texel centres
        iu = (np.arange(nu+1)*NU//nu); iv = np.round(np.linspace(0, NV-1, nv+1)).astype(int); V = P[np.ix_(iv, iu % NU)].reshape(-1, 3); e = 3; u = np.clip(iu/NU*S, e, S-e); w = np.clip(iv/(NV-1)*S, e, S-e); uv = np.stack(np.meshgrid((x+u)/(2*S), (y+w)/(2*S)), 2).reshape(-1, 2)
        k = np.arange(nv)[:, None]*(nu+1)+np.arange(nu)[None]; F = np.stack((k, k+1, k+nu+2, k+nu+1), 2).reshape(-1, 4); me = bpy.data.meshes.new(f'karst{i}_{l}'); me.from_pydata(V.tolist(), [], F.tolist()); me.materials.append(mat); me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv[F.ravel()].astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth', [True]*len(F)); o = bpy.data.objects.new(f'karst{i}_{l}', me); bpy.context.scene.collection.objects.link(o); print('@@', o.name, len(F)*2, [round(q) for q in o.dimensions]); mb[o.name] = o
save(tex, OUT+'/karst.png'); save(nor, OUT+'/karst_nor.png')
bpy.ops.export_scene.gltf(filepath=OUT+'/karst.glb', export_format='GLB', export_image_format='NONE', export_materials='EXPORT', use_selection=False)
if '--sheet' in sys.argv:
    sc = bpy.context.scene
    try: sc.render.engine = 'BLENDER_EEVEE'
    except TypeError: sc.render.engine = 'BLENDER_EEVEE_NEXT'
    mat.use_nodes = True; T = mat.node_tree; T.nodes.clear(); im = T.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(OUT+'/karst.png'); nm = T.nodes.new('ShaderNodeTexImage'); nm.image = bpy.data.images.load(OUT+'/karst_nor.png'); nm.image.colorspace_settings.name = 'Non-Color'; q = T.nodes.new('ShaderNodeNormalMap'); q.space = 'OBJECT'; b = T.nodes.new('ShaderNodeBsdfDiffuse'); o = T.nodes.new('ShaderNodeOutputMaterial'); T.links.new(im.outputs[0], b.inputs[0]); T.links.new(nm.outputs[0], q.inputs['Color']); T.links.new(q.outputs[0], b.inputs['Normal']); T.links.new(b.outputs[0], o.inputs[0])
    for i in range(4):
        for j, l in enumerate(('hi', 'lo')): mb[f'karst{i}_{l}'].location = (i*430, 0, -j*300)
        for j in (1,): c = mb[f'karst{i}_hi'].copy(); c.rotation_euler = (0, 0, 2.6); c.location = (i*430, 0, 300); sc.collection.objects.link(c)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (.35, .45, .6, 1); l = bpy.data.lights.new('s', 'SUN'); l.energy = 3.2; lo = bpy.data.objects.new('s', l); lo.rotation_euler = (.9, .5, 0); sc.collection.objects.link(lo)
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 1720; c.clip_end = 9000; co = bpy.data.objects.new('c', c); co.location = (645, -3000, 150); co.rotation_euler = (math.pi/2, 0, 0); sc.collection.objects.link(co); sc.camera = co; sc.view_settings.view_transform = 'Standard'; sc.render.resolution_x, sc.render.resolution_y = 2000, 1100; sc.render.filepath = OUT+'/_karst.png'; bpy.ops.render.render(write_still=True)
