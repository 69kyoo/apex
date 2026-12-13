# =====================================================================
#  APEX 3D AVATAR — fizetős kiegészítők az új (csontvázas) karakterekre
#  Futtatás:
#   blender -b --factory-startup --python tools/blender/gear.py -- <char-mappa> <kimenet.glb> [előnézet-mappa]
#
#  A két alaptestet (char_m.glb, char_f.glb) betölti, lemér rajtuk mindent
#  (fej, szem, nyak, hát, kéz, csukló, sarok — sugárkövetéssel a ruha
#  felületére), és mindkét nemre külön, pontosan illesztve modellezi meg a
#  kiegészítőket. Minden rész a karakter alap (bind) pózában, a karakter
#  koordinátáiban áll; a „bone" egyedi tulajdonság mondja meg, melyik
#  csonthoz rögzíti a böngésző (js/avatar3d/rig.js).
#
#  Nevek:  Acc_<id>_<m|f>  (üres gyökér) → gyerekei a csontra rögzített részek
#          Pet_<id>        (kísérők, nem csonthoz kötöttek)
#  Extrák: bone, spin (forgó rész), flap (+1/-1 szárny), cape (lobogó palást),
#          fx = 'flame' (lángcsóva helye: üres objektum)
# =====================================================================
import bpy, bmesh, math, sys, os, random
from mathutils import Vector, Matrix, Quaternion

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
CHAR = argv[0] if argv else 'assets/models'
OUT = argv[1] if len(argv) > 1 else 'gear.glb'
PREV = argv[2] if len(argv) > 2 else None
random.seed(11)
V = Vector
TAU = math.tau

bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene
COLL = SC.collection

# ---------------------------------------------------------------- anyagok
MATS = {}
def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c)
def mat(name, color, metal=0., rough=.5, emit=None, es=1., alpha=1., sheen=0., coat=0.):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*lin(color), 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if emit:
        for k in ('Emission Color', 'Emission'):
            if k in b.inputs: b.inputs[k].default_value = (*lin(emit), 1); break
        b.inputs['Emission Strength'].default_value = es
    if sheen and 'Sheen Weight' in b.inputs:
        b.inputs['Sheen Weight'].default_value = sheen
    if coat and 'Coat Weight' in b.inputs:
        b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .05
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        try: m.surface_render_method = 'BLENDED'
        except Exception: pass
    m.diffuse_color = (*lin(color), alpha)
    MATS[name] = m
    return m

GOLD = mat('G_Gold', '#ffcf5a', metal=1, rough=.16)
GOLDD = mat('G_GoldDark', '#c8902e', metal=1, rough=.32)
CHROME = mat('G_Chrome', '#eef2f8', metal=1, rough=.07)
STEEL = mat('G_Steel', '#a9afb8', metal=1, rough=.32)
GUN = mat('G_Gunmetal', '#3b4049', metal=.9, rough=.33)
HELM = mat('G_Helmet', '#6f747d', metal=.9, rough=.42)
BRONZE = mat('G_Bronze', '#b8823a', metal=1, rough=.3)
LACQ = mat('G_Lacquer', '#0d0d11', rough=.18, coat=1)
SILK = mat('G_Silk', '#121217', rough=.38, sheen=.5)
VELV = mat('G_Velvet', '#8e0f24', rough=.8, sheen=1)
VELVD = mat('G_VelvetIn', '#3a0712', rough=.9, sheen=.6)
IVORY = mat('G_Ivory', '#efe3c6', rough=.42, coat=.4)
RUBY = mat('G_Ruby', '#ff1744', rough=.04, emit='#ff1744', es=1.4)
SAPH = mat('G_Sapphire', '#2962ff', rough=.04, emit='#3d74ff', es=1.4)
EMER = mat('G_Emerald', '#00e676', rough=.04, emit='#00ff88', es=1.2)
PEARL = mat('G_Pearl', '#f4f0ea', rough=.18, coat=1)
FEATH = mat('G_Feather', '#f8f9ff', rough=.75, emit='#ffffff', es=.18, sheen=.6)
FEATHG = mat('G_FeatherGold', '#ffe7a8', rough=.5, metal=.3, emit='#ffcc55', es=.35)
DBONE = mat('G_DragonBone', '#1b1322', rough=.4, coat=.5)
MEMB = mat('G_Membrane', '#4b1a7a', rough=.55, emit='#7c3aed', es=.55, sheen=.4)
CLAW = mat('G_Claw', '#e9e2d0', rough=.3)
NPINK = mat('G_NeonPink', '#ff4fd8', emit='#ff4fd8', es=5)
NCYAN = mat('G_NeonCyan', '#38f6ff', emit='#38f6ff', es=5)
FUR = mat('G_Fur', '#17151c', rough=.9, sheen=1)
HORN = mat('G_Horn', '#5a0a10', rough=.22, emit='#ff1a2a', es=.9, coat=.8)
GLASS = mat('G_VisorGlass', '#0b1420', metal=.4, rough=.04, coat=1)
LENS = mat('G_Lens', '#2b1d0a', metal=.9, rough=.03)
SCORE = mat('G_SaberCore', '#ffffff', emit='#ffe3e6', es=9)
SGLOW = mat('G_SaberGlow', '#ff2244', emit='#ff1133', es=6, alpha=.42)
HOT = mat('G_HotTip', '#ff6a00', emit='#ff7a1a', es=7)
GRIP = mat('G_Grip', '#141416', rough=.85)
WRAPW = mat('G_Wrap', '#e9e4da', rough=.9)
STRAP = mat('G_Strap', '#1b1a1d', rough=.7, sheen=.3)
TANK = mat('G_Tank', '#d4d9e1', metal=.9, rough=.22)
REDP = mat('G_RedPaint', '#e0262f', rough=.3, coat=1)
WFACE = mat('G_WatchFace', '#0b0c10', rough=.08, coat=1)
DUCK = mat('G_Duck', '#ffd21a', rough=.28, coat=.6)
BEAK = mat('G_Beak', '#ff8c1a', rough=.35, coat=.5)
EYEB = mat('G_EyeBlack', '#08080a', rough=.05, coat=1)
WHITE = mat('G_White', '#f4f6fa', rough=.3, coat=.5)
DRONE = mat('G_DroneDark', '#1a1d24', metal=.5, rough=.3)
PROP = mat('G_Prop', '#2a2e36', rough=.4)

# ---------------------------------------------------------------- geometria
def mk(name, verts, faces, m, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.validate(clean_customdata=False)
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); COLL.objects.link(o)
    me.materials.append(m)
    for p in me.polygons: p.use_smooth = smooth
    return o

def apply_mod(o, kind, **kw):
    md = o.modifiers.new('m', kind)
    for k, v in kw.items(): setattr(md, k, v)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear(); old = o.data; o.data = me; bpy.data.meshes.remove(old)
    return o
def subsurf(o, lv=1): return apply_mod(o, 'SUBSURF', levels=lv, render_levels=lv)
def solid(o, t, off=0.): return apply_mod(o, 'SOLIDIFY', thickness=t, offset=off)

def rings_mesh(name, rings, m, cap0=True, cap1=True, closed=True, smooth=True):
    """rings: lista csúcs-gyűrűkről (mind ugyanannyi pont, vagy 1 pont = csúcs)."""
    verts, faces, idx = [], [], []
    for r in rings:
        if len(r) == 1: idx.append([len(verts)]); verts.append(r[0])
        else: idx.append(list(range(len(verts), len(verts) + len(r)))); verts.extend(r)
    n = max(len(r) for r in rings)
    seg = n if closed else n - 1
    for a, b in zip(idx, idx[1:]):
        for k in range(seg):
            k2 = (k + 1) % n
            if len(a) == 1 and len(b) == 1: continue
            if len(a) == 1: faces.append([a[0], b[k2], b[k]] if True else None)
            elif len(b) == 1: faces.append([a[k], a[k2], b[0]])
            else: faces.append([a[k], a[k2], b[k2], b[k]])
    if closed:
        if cap0 and len(idx[0]) > 2:
            c = len(verts); verts.append(sum((V(v) for v in rings[0]), V()) / len(rings[0]))
            faces += [[c, idx[0][(k + 1) % n], idx[0][k]] for k in range(n)]
        if cap1 and len(idx[-1]) > 2:
            c = len(verts); verts.append(sum((V(v) for v in rings[-1]), V()) / len(rings[-1]))
            faces += [[c, idx[-1][k], idx[-1][(k + 1) % n]] for k in range(n)]
    return mk(name, verts, faces, m, smooth)

def frame(origin, zax, yhint=V((0, 0, 1))):
    z = V(zax).normalized()
    if abs(z.dot(V(yhint).normalized())) > .98: yhint = V((1, 0, 0)) if abs(z.x) < .9 else V((0, 1, 0))
    x = V(yhint).cross(z).normalized(); y = z.cross(x)
    m = Matrix.Identity(4)
    for i in range(3): m[i][0], m[i][1], m[i][2], m[i][3] = x[i], y[i], z[i], origin[i]
    return m

def lathe(name, prof, m, M=Matrix.Identity(4), n=40, sx=1., sy=1., cap0=True, cap1=True, warp=None):
    rings = []
    for r, z in prof:
        if r < 1e-7: rings.append([M @ V((0, 0, z))]); continue
        ring = []
        for k in range(n):
            a = TAU * k / n; p = V((math.cos(a) * r * sx, math.sin(a) * r * sy, z))
            if warp: p = warp(p, a, r)
            ring.append(M @ p)
        rings.append(ring)
    return rings_mesh(name, rings, m, cap0, cap1)

def tube(name, pts, radii, m, n=12, cap=True, ratio=1., up=None, twist=0.):
    pts = [V(p) for p in pts]; N = len(pts)
    if not hasattr(radii, '__len__'): radii = [radii] * N
    tans = []
    for i in range(N):
        t = pts[min(i + 1, N - 1)] - pts[max(i - 1, 0)]; tans.append(t.normalized())
    a = V(up) if up else (V((0, 0, 1)) if abs(tans[0].z) < .9 else V((1, 0, 0)))
    nrm = tans[0].cross(a).normalized()
    rings = []
    for i in range(N):
        if i:
            q = tans[i - 1].rotation_difference(tans[i]); nrm = q @ nrm
            nrm = (nrm - tans[i] * nrm.dot(tans[i])).normalized()
        b = tans[i].cross(nrm); r = radii[i]
        if r < 1e-7: rings.append([pts[i]]); continue
        ring = []
        for k in range(n):
            ang = TAU * k / n + twist * i
            ring.append(pts[i] + nrm * math.cos(ang) * r + b * math.sin(ang) * r * ratio)
        rings.append(ring)
    return rings_mesh(name, rings, m, cap, cap)

def ellipsoid(name, c, r, m, u=24, v=14, M=None):
    rings = []
    for j in range(v + 1):
        ph = -math.pi / 2 + math.pi * j / v
        if j in (0, v): rings.append([V((0, 0, math.sin(ph) * r[2]))]); continue
        rings.append([V((math.cos(TAU * k / u) * math.cos(ph) * r[0], math.sin(TAU * k / u) * math.cos(ph) * r[1], math.sin(ph) * r[2])) for k in range(u)])
    T = (M if M else Matrix.Translation(V(c)))
    rings = [[T @ p for p in ring] for ring in rings]
    return rings_mesh(name, rings, m)

def torus_geo(R, r, seg=16, rseg=8, sx=1.):
    verts, faces = [], []
    for i in range(seg):
        a = TAU * i / seg
        for j in range(rseg):
            b = TAU * j / rseg
            verts.append(V(((R + r * math.cos(b)) * math.cos(a) * sx, (R + r * math.cos(b)) * math.sin(a), r * math.sin(b))))
    for i in range(seg):
        for j in range(rseg):
            a0 = i * rseg + j; a1 = i * rseg + (j + 1) % rseg; b0 = ((i + 1) % seg) * rseg + j; b1 = ((i + 1) % seg) * rseg + (j + 1) % rseg
            faces.append([a0, b0, b1, a1])
    return verts, faces
def torus(name, R, r, m, M, seg=32, rseg=10, sx=1.):
    vs, fs = torus_geo(R, r, seg, rseg, sx)
    return mk(name, [M @ v for v in vs], fs, m)

def box(name, size, M, m, bev=.002):
    sx, sy, sz = (s / 2 for s in size)
    vs = [V((x, y, z)) for x in (-sx, sx) for y in (-sy, sy) for z in (-sz, sz)]
    fs = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]
    o = mk(name, [M @ v for v in vs], fs, m, smooth=False)
    if bev: apply_mod(o, 'BEVEL', width=bev, segments=2)
    return o

def gem(name, M, size, m):
    """csiszolt drágakő (brilliáns-szerű, 8 oldalú)"""
    n = 8; rings = [[V((0, 0, -size * .75))],
                    [V((math.cos(TAU * k / n) * size, math.sin(TAU * k / n) * size, 0)) for k in range(n)],
                    [V((math.cos(TAU * (k + .5) / n) * size * .62, math.sin(TAU * (k + .5) / n) * size * .62, size * .32)) for k in range(n)]]
    o = rings_mesh(name, [[M @ p for p in r] for r in rings], m, smooth=False)
    return o

def join(objs, name):
    objs = [o for o in objs if o]
    if len(objs) == 1: objs[0].name = name; return objs[0]
    with bpy.context.temp_override(active_object=objs[0], selected_editable_objects=objs, object=objs[0]):
        bpy.ops.object.join()
    objs[0].name = name; objs[0].data.name = name
    return objs[0]

def set_origin(o, p):
    p = V(p); o.data.transform(Matrix.Translation(-p)); o.location = p

ALL = []
def part(root, o, bone, **props):
    o.parent = root; o['bone'] = bone
    for k, v in props.items(): o[k] = v
    return o
def new_root(name):
    e = bpy.data.objects.new(name, None); COLL.objects.link(e); ALL.append(e); return e
def fx_empty(parent, name, loc):
    e = bpy.data.objects.new(name, None); COLL.objects.link(e)
    e.location = V(loc) - parent.location; e.parent = parent; e['fx'] = 'flame'; return e

# ---------------------------------------------------------------- karakter mérése
CH = []
def load_char(g):
    for o in list(bpy.data.objects):
        if o.get('char'): bpy.data.objects.remove(o, do_unlink=True)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(CHAR, f'char_{g}.glb'))
    new = [o for o in bpy.data.objects if o not in before]
    for o in new: o['char'] = g
    return new

def measure(g, objs):
    arm = next(o for o in objs if o.type == 'ARMATURE')
    def B(n): b = arm.data.bones[n]; return arm.matrix_world @ b.head_local, arm.matrix_world @ b.tail_local
    ob = {o.name.split('.')[0]: o for o in objs if o.type == 'MESH'}
    body = ob['Body']; bv = [body.matrix_world @ v.co for v in body.data.vertices]
    ev = [ob['Eyes'].matrix_world @ v.co for v in ob['Eyes'].data.vertices]
    h0 = B('Head')[0]
    hv = [v for v in bv if v.z > h0.z + .01 and abs(v.x) < .16]
    top = max(v.z for v in hv)
    def ring(z, tol=.007):
        s = [v for v in hv if abs(v.z - z) < tol]
        return (min(v.x for v in s), max(v.x for v in s), min(v.y for v in s), max(v.y for v in s))
    eyeZ = sum(v.z for v in ev) / len(ev); eyeY = min(v.y for v in ev); eyeX = max(abs(v.x) for v in ev) * .62
    zb = top - .05
    x0, x1, y0, y1 = ring(zb)
    eyeRing = ring(eyeZ + .01)
    surf = [ob[n] for n in ('Body', 'Shirt', 'Tee', 'Collar', 'Pants') if n in ob]
    dg = bpy.context.evaluated_depsgraph_get()
    def hit(origin, d, objs=surf):
        best = None; d = V(d).normalized()
        for o in objs:
            inv = o.matrix_world.inverted()
            ok, loc, nor, _ = o.ray_cast(inv @ V(origin), (inv.to_3x3() @ d).normalized(), depsgraph=dg)
            if ok:
                w = o.matrix_world @ loc; dist = (w - V(origin)).length
                if not best or dist < best[0]: best = (dist, w, (o.matrix_world.to_3x3() @ nor).normalized())
        return (best[1], best[2]) if best else (None, None)
    # csukló sugara
    le, lt = B('lowerarm_r'); fdir = (lt - le).normalized()
    wrist = lt - fdir * .03
    wv = [v for v in bv if abs((v - wrist).dot(fdir)) < .008 and (v - wrist).length < .08]
    wr_y = max(abs(v.y - wrist.y) for v in wv) if wv else .03; wr_z = max(abs(v.z - wrist.z) for v in wv) if wv else .03
    hb = B('hand_r'); mid = B('middle_01_r')[0]; idx = B('index_01_r')[0]; pk = B('pinky_01_r')[0]; th = B('thumb_01_r')[0]
    m = dict(g=g, top=top, zb=zb, hx=(x1 - x0) / 2, hy=(y1 - y0) / 2, hcy=(y0 + y1) / 2,
             eyeZ=eyeZ, eyeY=eyeY, eyeX=eyeX, ex=(eyeRing[1] - eyeRing[0]) / 2, ey0=eyeRing[2], ey1=eyeRing[3],
             head=h0, neck=B('neck_01')[0], spine=B('spine_03')[0], pelvis=B('pelvis')[0],
             sh_l=B('upperarm_l')[0], sh_r=B('upperarm_r')[0], wrist=wrist, fdir=fdir, wr=(wr_y, wr_z),
             hand=hb[0], mid=mid, idx=idx, pinky=pk, thumb=th,
             foot_l=B('foot_l')[0], foot_r=B('foot_r')[0], ball_l=B('ball_l')[0], ball_r=B('ball_r')[0], hit=hit, ob=ob, arm=arm)
    print(g, {k: (tuple(round(x, 3) for x in v) if isinstance(v, Vector) else round(v, 3) if isinstance(v, float) else '') for k, v in m.items() if not callable(v)})
    return m

# ---------------------------------------------------------------- KIEGÉSZÍTŐK
def hat_frame(m): return V((0, m['hcy'], m['zb']))

def crown(m, s):
    r = new_root('Acc_crown_' + s); c = hat_frame(m)
    R0x, R0y = m['hx'] + .03, m['hy'] + .026
    n, H, SP = 96, .046, .05
    z0 = c.z - .012
    def topz(a):
        p = (a * 8 / TAU + .25) % 1; tri = 1 - abs(p - .5) * 2
        return H + SP * tri ** 2.2
    outer, inner = [], []
    rows = 6
    for j in range(rows + 1):
        o_ring, i_ring = [], []
        for k in range(n):
            a = TAU * k / n; t = j / rows; z = t * topz(a)
            fl = 1 + .16 * (z / (H + SP))
            o_ring.append(V((math.cos(a) * R0x * fl, c.y + math.sin(a) * R0y * fl, z0 + z)))
            i_ring.append(V((math.cos(a) * (R0x - .006) * fl, c.y + math.sin(a) * (R0y - .006) * fl, z0 + z)))
        outer.append(o_ring); inner.append(i_ring)
    band = rings_mesh('crown_band', outer + inner[::-1], GOLD, cap0=False, cap1=False)
    parts = [band]
    parts.append(tube('crown_rim', [V((math.cos(TAU * k / 64) * (R0x + .002), c.y + math.sin(TAU * k / 64) * (R0y + .002), z0 + .002)) for k in range(65)], .0055, GOLDD, n=10))
    parts.append(tube('crown_rim2', [V((math.cos(TAU * k / 64) * (R0x + .004) * 1.045, c.y + math.sin(TAU * k / 64) * (R0y + .004) * 1.045, z0 + H * .95)) for k in range(65)], .0035, GOLDD, n=8))
    gems = [RUBY, SAPH, EMER, SAPH]
    for k in range(8):
        a = TAU * k / 8 + TAU / 32 * 0 - math.pi / 2 + TAU / 16
        a2 = TAU * k / 8 - math.pi / 2 + TAU / 16 * 0
        tip = V((math.cos(a2) * R0x * 1.16, c.y + math.sin(a2) * R0y * 1.16, z0 + H + SP + .006))
        parts.append(ellipsoid('pearl', tip, (.0085, .0085, .0085), PEARL, 12, 8))
        am = a2 + TAU / 16
        p = V((math.cos(am) * (R0x + .007) * 1.05, c.y + math.sin(am) * (R0y + .007) * 1.05, z0 + H * .5))
        nrm = V((math.cos(am), math.sin(am), 0))
        parts.append(gem('gem', frame(p, nrm), .011 if k % 2 == 0 else .008, gems[k % 4]))
    # elöl nagy rubin
    a = -math.pi / 2; p = V((0, c.y - (R0y + .01) * 1.06, z0 + H * .55))
    parts.append(gem('gemF', frame(p, V((0, -1, 0))), .017, RUBY))
    cap = ellipsoid('crown_cap', V((0, c.y, z0 + H * .6)), (R0x * 1.02, R0y * 1.02, .055), VELV, 28, 14)
    parts.append(cap)
    parts.append(ellipsoid('orb', V((0, c.y, z0 + H + .062)), (.016, .016, .016), GOLD, 16, 10))
    parts.append(box('cr1', (.006, .006, .03), Matrix.Translation(V((0, c.y, z0 + H + .09))), GOLD, .001))
    parts.append(box('cr2', (.022, .006, .006), Matrix.Translation(V((0, c.y, z0 + H + .093))), GOLD, .001))
    part(r, join(parts, 'crown_' + s), 'Head')

def halo(m, s):
    r = new_root('Acc_halo_' + s)
    c = V((0, m['hcy'] + .015, m['top'] + .13))
    M = Matrix.Translation(c) @ Matrix.Rotation(math.radians(-14), 4, 'X')
    o = join([torus('halo_t', .115, .011, mat('G_Halo', '#fff1a8', metal=.6, rough=.2, emit='#ffd966', es=6), M, 64, 12),
              torus('halo_t2', .115, .0035, mat('G_HaloCore', '#ffffff', emit='#fff6d0', es=12), M @ Matrix.Translation(V((0, 0, .011))), 64, 6)], 'halo_' + s)
    set_origin(o, c)
    part(r, o, 'Head', spin=1.2)

def tophat(m, s):
    r = new_root('Acc_tophat_' + s); c = hat_frame(m)
    sx = (m['hx'] + .02) / .1; sy = (m['hy'] + .02) / .1
    prof = [(.098, 0), (.165, -.003), (.185, .004), (.183, .013), (.168, .011), (.104, .013), (.102, .03), (.099, .15), (.104, .165), (.096, .17), (0, .171)]
    def warp(p, a, rr):
        if rr > .12: p.z += .028 * (math.cos(a) ** 2) * ((rr - .12) / .065)
        return p
    tilt = Matrix.Translation(c + V((-.006, 0, -.022))) @ Matrix.Rotation(math.radians(-7), 4, 'Y') @ Matrix.Rotation(math.radians(-4), 4, 'X')
    hat = lathe('hat', prof, SILK, tilt, 56, sx, sy, warp=warp)
    band = lathe('band', [(.1035, .03), (.1035, .058)], VELV, tilt, 56, sx, sy, cap0=False, cap1=False)
    buckle = box('buckle', (.03, .006, .026), tilt @ Matrix.Translation(V((.104 * sx, 0, .044))) @ Matrix.Rotation(math.pi / 2, 4, 'Z'), GOLD, .002)
    g1 = gem('g', tilt @ frame(V((.107 * sx, 0, .044)), V((1, 0, 0))), .008, RUBY)
    part(r, join([hat, band, buckle, g1], 'tophat_' + s), 'Head')

def viking(m, s):
    r = new_root('Acc_viking_' + s); c = hat_frame(m)
    R = m['hx'] + .032; Ry = m['hy'] + .03; base = c.z - .035; H = m['top'] - base + .045
    prof = [(R * math.cos(t), H * math.sin(t)) for t in [i / 14 * math.pi / 2 for i in range(15)]]
    prof[-1] = (0, H)
    M = Matrix.Translation(V((0, c.y, base)))
    dome = lathe('dome', prof, HELM, M, 48, 1, Ry / R, cap0=False)
    parts = [dome]
    parts.append(tube('rim', [V((math.cos(TAU * k / 64) * (R + .004), c.y + math.sin(TAU * k / 64) * (Ry + .004), base + .008)) for k in range(65)], .011, BRONZE, n=10, ratio=.55))
    for ax in (0, 1):
        # egyszerűbb: félkörív a kupolán
        pts = []
        for i in range(25):
            t = math.pi * i / 24
            pts.append(V(((R + .006) * math.cos(t) if ax == 0 else 0, c.y + ((Ry + .006) * math.cos(t) if ax == 1 else 0), base + (H + .006) * math.sin(t))))
        parts.append(tube('band', pts, .0085, BRONZE, n=8, ratio=.5))
        for i in range(2, 23, 3):
            parts.append(ellipsoid('rivet', pts[i] + (pts[i] - V((0, c.y, base))).normalized() * .006, (.0045, .0045, .0045), STEEL, 8, 6))
    # orrvédő
    ny = c.y - Ry - .006
    parts.append(join([box('nose', (.016, .007, .075), Matrix.Translation(V((0, ny, base - .03))) @ Matrix.Rotation(math.radians(8), 4, 'X'), BRONZE, .002)], 'nose'))
    for sd in (-1, 1):
        b0 = V((sd * (R - .004), c.y, base + .045))
        pts = [b0, b0 + V((sd * .05, -.004, .02)), b0 + V((sd * .1, -.018, .07)), b0 + V((sd * .125, -.04, .135)), b0 + V((sd * .12, -.07, .19)), b0 + V((sd * .095, -.1, .225))]
        from_r = [.032, .03, .025, .018, .01, 0]
        # sima ív: interpoláció
        sm, rr = [], []
        for i in range(len(pts) - 1):
            for k in range(6):
                t = k / 6; sm.append(pts[i].lerp(pts[i + 1], t)); rr.append(from_r[i] + (from_r[i + 1] - from_r[i]) * t)
        sm.append(pts[-1]); rr.append(0)
        parts.append(tube('horn', sm, rr, IVORY, n=14))
        parts.append(torus('hring', .033, .006, GOLDD, frame(pts[0] + V((sd * .012, 0, .004)), (pts[1] - pts[0]))))
    part(r, join(parts, 'viking_' + s), 'Head')

def horns(m, s):
    r = new_root('Acc_horns_' + s); parts = []
    for sd in (-1, 1):
        b0 = V((sd * m['hx'] * .55, m['hcy'] - m['hy'] * .55, m['top'] - .028))
        ctrl = [b0, b0 + V((sd * .012, .0, .03)), b0 + V((sd * .022, .012, .062)), b0 + V((sd * .022, .035, .088)), b0 + V((sd * .012, .06, .1))]
        pts, rr = [], []
        N = 28
        for i in range(N + 1):
            t = i / N; f = t * (len(ctrl) - 1); k = min(int(f), len(ctrl) - 2); u = f - k
            pts.append(ctrl[k].lerp(ctrl[k + 1], u))
            rr.append(.021 * (1 - t) ** .85 * (1 + .08 * math.sin(t * 40)) if i < N else 0)
        parts.append(tube('horn', pts, rr, HORN, n=14))
    part(r, join(parts, 'horns_' + s), 'Head')

def neonears(m, s):
    r = new_root('Acc_neonears_' + s); parts = []
    zb, top, hx, cy = m['zb'] - .01, m['top'], m['hx'], m['hcy'] + .01
    arc = []
    for i in range(33):
        t = math.pi * i / 32
        arc.append(V(((hx + .02) * math.cos(t), cy, zb - .02 + (top + .022 - zb + .02) * math.sin(t) ** .8)))
    parts.append(tube('band', arc, .0055, FUR, n=8, ratio=.6))
    for sd in (-1, 1):
        base = V((sd * (hx * .62), cy, top - .002 + .012))
        Mx = Matrix.Translation(base) @ Matrix.Rotation(sd * math.radians(-22), 4, 'Y')
        def tri(w, h, z0, inset, mm, dy):
            pts = [V((-w, 0, 0)), V((w, 0, 0)), V((w * .18, 0, h)), V((-w * .1, 0, h * .96))]
            verts = [Mx @ (p * inset + V((0, dy, z0))) for p in pts]
            o = mk('ear', verts + [Mx @ (p * inset + V((0, dy + .012, z0))) for p in pts], [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]], mm, smooth=False)
            apply_mod(o, 'BEVEL', width=.004, segments=3)
            subsurf(o, 1)
            return o
        parts.append(tri(.042, .085, 0, 1, FUR, -.006))
        parts.append(tri(.042, .085, .01, .62, NPINK, -.0095))
        parts.append(tube('rim', [Mx @ V((-.036, -.009, 0)), Mx @ V((-.004, -.009, .072)), Mx @ V((.006, -.009, .074)), Mx @ V((.036, -.009, 0))], .0022, NPINK, n=6))
    part(r, join(parts, 'neonears_' + s), 'Head')

def shades(m, s):
    r = new_root('Acc_shades_' + s); parts = []
    ez, ey = m['eyeZ'] - .002, m['eyeY'] - .018
    for sd in (-1, 1):
        cx = sd * (m['eyeX'] + .004)
        Mx = Matrix.Translation(V((cx, ey, ez))) @ Matrix.Rotation(sd * math.radians(14), 4, 'Z')
        outline = []
        for k in range(48):
            a = TAU * k / 48
            x, z = math.cos(a) * .029, math.sin(a) * .021
            if z < 0: z *= 1.18; x *= 1 + .12 * sd * 0
            x += sd * .004 * max(0, -math.sin(a))
            outline.append(V((x, -.003 * (1 - (x * x + z * z) / .0009), z)))
        disc = rings_mesh('lens', [[Mx @ p for p in outline], [Mx @ V((0, -.004, 0))]], LENS, cap0=False, cap1=False)
        parts.append(disc)
        parts.append(tube('frame', [Mx @ p for p in outline + outline[:1]], .0017, GOLD, n=6))
        # szár a fül felé
        a0 = Mx @ V((sd * .031, 0, .006))
        ear = V((sd * (m['ex'] + .006), m['hcy'] + .02, ez + .012))
        parts.append(tube('temple', [a0, a0.lerp(ear, .3) + V((sd * .008, 0, .002)), ear, ear + V((0, .022, -.018))], .0016, GOLD, n=6))
    l = V(((m['eyeX'] + .004) - .029, ey, ez + .012))
    parts.append(tube('bridge', [V((-l.x, l.y, l.z)), V((0, l.y - .004, l.z + .006)), l], .0018, GOLD, n=6))
    parts.append(tube('bridge2', [V((-l.x + .004, l.y, l.z - .012)), V((0, l.y - .006, l.z - .008)), V((l.x - .004, l.y, l.z - .012))], .0015, GOLD, n=6))
    part(r, join(parts, 'shades_' + s), 'Head')

def face_pt(m, ang, z, off):
    """az arc felülete adott szögben (0 = előre) és magasságban, kifelé eltolva"""
    cy = m['hcy']; d = V((math.sin(ang), -math.cos(ang), 0))
    p, n = m['hit'](V((0, cy, z)) + d * .4, -d, [m['ob']['Body']])
    if p is None: p = V((0, cy, z)) + d * .1; n = d
    return p + d * off

def visor(m, s):
    r = new_root('Acc_visor_' + s); parts = []
    ez = m['eyeZ'] + .004
    n, A = 40, math.radians(118)
    rows = []
    for zz in (-.024, -.012, 0, .012, .024):
        row = []
        for k in range(n + 1):
            a = -A + 2 * A * k / n
            row.append(face_pt(m, a, ez + zz, .016 + .004 * (1 - abs(zz) / .024)))
        rows.append(row)
    # sima, egyenletes ív: soronként simítás
    verts, faces = [], []
    for row in rows: verts += row
    W = n + 1
    for j in range(len(rows) - 1):
        for k in range(n): faces.append([j * W + k, j * W + k + 1, (j + 1) * W + k + 1, (j + 1) * W + k])
    o = mk('visor', verts, faces, GLASS); solid(o, .004); subsurf(o, 1)
    parts.append(o)
    parts.append(tube('stripe', [face_pt(m, -A * .9 + 2 * A * .9 * k / 30, ez, .021) for k in range(31)], .0022, NCYAN, n=6))
    for sd in (-1, 1):
        p = face_pt(m, sd * A, ez, .014)
        Mx = frame(p, V((sd, .3, 0)))
        parts.append(lathe('pod', [(0, -.01), (.017, -.01), (.019, .0), (.017, .012), (.01, .016), (0, .016)], GUN, Mx, 20))
        parts.append(torus('podr', .015, .0022, NCYAN, Mx @ Matrix.Translation(V((0, 0, .006))), 24, 6))
    part(r, join(parts, 'visor_' + s), 'Head')

def mask(m, s):
    r = new_root('Acc_mask_' + s)
    ez = m['eyeZ'] + .002; hw = m['ex'] * .98
    NU, NZ = 84, 42
    grid = {}
    def inside(X, Z):
        if abs(X) > 1: return False
        up = .95 + .55 * abs(X) ** 2.6
        lo = -.7 + .25 * X * X + .55 * math.exp(-(X / .2) ** 2)
        if not (lo <= Z <= up): return False
        ex = (abs(X) - .43) / .26; ez2 = (Z - .08) / .42
        return ex * ex + ez2 * ez2 > 1
    verts, faces, vid = [], [], {}
    for i in range(NU + 1):
        for j in range(NZ + 1):
            X = -1.05 + 2.1 * i / NU; Z = -.8 + 1.9 * j / NZ
            ang = math.asin(max(-1, min(1, X * .92))) * 1.15
            vid[i, j] = len(verts); verts.append(face_pt(m, ang, ez + Z * .036, .009))
    for i in range(NU):
        for j in range(NZ):
            cs = [(-1.05 + 2.1 * (i + a) / NU, -.8 + 1.9 * (j + b) / NZ) for a in (0, 1) for b in (0, 1)]
            if all(inside(*c) for c in cs): faces.append([vid[i, j], vid[i + 1, j], vid[i + 1, j + 1], vid[i, j + 1]])
    o = mk('mask', verts, faces, GOLD)
    bm = bmesh.new(); bm.from_mesh(o.data)
    for _ in range(25):
        bd = [v for v in bm.verts if v.is_boundary]
        bmesh.ops.smooth_vert(bm, verts=bd, factor=.6, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(o.data); bm.free()
    solid(o, .004); subsurf(o, 1)
    parts = [o]
    parts.append(gem('g', frame(face_pt(m, 0, ez + .036, .016), V((0, -1, .2))), .012, RUBY))
    for sd in (-1, 1):
        parts.append(gem('g2', frame(face_pt(m, sd * .95, ez + .04, .014), V((sd * .7, -.7, .2))), .007, SAPH))
    # tollak a bal oldalon
    for k, (rot, L) in enumerate(((-.25, .11), (.05, .13), (.35, .1))):
        p0 = face_pt(m, .9, ez + .04, .012)
        parts.append(feather('pl', p0, V((.35 + rot * .5, .15, 1)).normalized(), V((1, -.4, 0)).normalized(), L, .022, mat('G_PlumeP', '#6a2bd9', rough=.6, emit='#a05bff', es=.5, sheen=.8)))
    part(r, join(parts, 'mask_' + s), 'Head')

def feather(name, p0, d, side, L, W, m, bend=.25, nu=9):
    d = V(d).normalized(); side = (V(side) - d * V(side).dot(d)).normalized(); nrm = d.cross(side)
    rows = []
    for i in range(nu + 1):
        t = i / nu
        w = W * math.sin(math.pi * min(1, t * 1.05) ** .7) * (1 - .25 * t) if i < nu else 0
        c = p0 + d * (L * t) + nrm * (-bend * L * t * t)
        if w < 1e-6: rows.append([c]); continue
        rows.append([c - side * w, c - side * w * .3 + nrm * W * .08, c + side * w * .3 + nrm * W * .08, c + side * w])
    verts, faces, ids = [], [], []
    for row in rows:
        ids.append(list(range(len(verts), len(verts) + len(row)))); verts += row
    for a, b in zip(ids, ids[1:]):
        if len(a) == 1: faces += [[a[0], b[k + 1], b[k]] for k in range(3)]
        elif len(b) == 1: faces += [[a[k], a[k + 1], b[0]] for k in range(3)]
        else: faces += [[a[k], a[k + 1], b[k + 1], b[k]] for k in range(3)]
    return mk(name, verts, faces, m)

def chain(m, s):
    r = new_root('Acc_chain_' + s)
    nz = m['neck'].z + .01; cy = m['neck'].y - .005
    pts = []
    N = 64
    for i in range(N + 1):
        th = TAU * i / N                       # 0 = hátul
        front = (1 - math.cos(th)) / 2         # 0 hátul, 1 elöl
        z = nz + .012 - .16 * front ** 3.2
        d = V((math.sin(th), math.cos(th), 0))
        p, n = m['hit'](V((0, cy, z)) + d * (.14 + .3 * front ** 3), -d)
        if p is None: continue
        pts.append(p + d * .009)
    # simítás
    for _ in range(3): pts = [pts[0]] + [(pts[i - 1] + pts[i] * 2 + pts[i + 1]) / 4 for i in range(1, len(pts) - 1)] + [pts[-1]]
    L = sum((pts[i + 1] - pts[i]).length for i in range(len(pts) - 1))
    link_len = .0165; nl = int(L / link_len)
    vs0, fs0 = torus_geo(.0068, .0022, 12, 6, sx=1.45)
    verts, faces = [], []
    acc, seg = 0, 0
    def at(dist):
        dd = dist
        for i in range(len(pts) - 1):
            l = (pts[i + 1] - pts[i]).length
            if dd <= l: return pts[i].lerp(pts[i + 1], dd / l), (pts[i + 1] - pts[i]).normalized()
            dd -= l
        return pts[-1], (pts[-1] - pts[-2]).normalized()
    for k in range(nl):
        p, t = at(k * L / nl)
        out = V((p.x, p.y - cy, 0)).normalized() if abs(p.x) + abs(p.y - cy) > 1e-4 else V((0, -1, 0))
        Mx = Matrix.Identity(4)
        x = t; y = out.cross(t).normalized() if k % 2 == 0 else out; z = x.cross(y)
        for i in range(3): Mx[i][0], Mx[i][1], Mx[i][2], Mx[i][3] = x[i], y[i], z[i], p[i]
        base = len(verts); verts += [Mx @ v for v in vs0]; faces += [[base + a for a in f] for f in fs0]
    ch = mk('chain', verts, faces, GOLD)
    # medál
    low = min(pts, key=lambda p: p.z)
    pc = low + V((0, -.012, -.04))
    pr, _ = m['hit'](V((0, -.5, pc.z)), V((0, 1, 0)))
    if pr is not None: pc.y = pr.y - .012
    Mx = frame(pc, V((0, -1, .12)))
    med = lathe('med', [(0, -.003), (.03, -.003), (.034, 0), (.03, .004), (.025, .005), (0, .005)], GOLD, Mx, 40)
    rim = torus('medr', .031, .0025, GOLDD, Mx @ Matrix.Translation(V((0, 0, .003))), 40, 8)
    bail = torus('bail', .007, .002, GOLD, Matrix.Translation(low + V((0, -.006, -.006))) @ Matrix.Rotation(math.pi / 2, 4, 'Y'), 16, 6)
    cu = bpy.data.curves.new('dollar', 'FONT'); cu.body = '$'; cu.size = .046; cu.extrude = .0025; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    to = bpy.data.objects.new('dollar', cu); COLL.objects.link(to)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(to.evaluated_get(dg))
    bpy.data.objects.remove(to); dl = bpy.data.objects.new('dollar_m', me); COLL.objects.link(dl)
    dl.data.transform(Mx @ Matrix.Translation(V((0, 0, .008))) @ Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Rotation(math.pi, 4, 'Y') @ Matrix.Rotation(0, 4, 'X'))
    dl.data.materials.clear(); dl.data.materials.append(RUBY)
    part(r, join([ch, med, rim, bail, dl], 'chain_' + s), 'spine_03')

def back_y(m, x, z, off=.0):
    p, n = m['hit'](V((x, .8, z)), V((0, -1, 0)))
    return (p.y if p is not None else .15) + off

def katana(m, s):
    r = new_root('Acc_katana_' + s); parts = []
    pel, sp = m['pelvis'], m['spine']
    a = V((-.17, 0, pel.z + .02)); b = V((.15, 0, m['neck'].z + .02))
    a.y = back_y(m, a.x * .7, a.z, .045); b.y = back_y(m, b.x * .6, b.z - .05, .05)
    d = (b - a).normalized()
    # tok (hüvely) a hilttől lefelé, a markolat a bal váll fölött kiáll
    sc0 = a - d * .12; sc1 = b - d * .02
    N = 20
    spine = [sc0.lerp(sc1, i / N) + V((0, .012 * math.sin(math.pi * i / N), 0)) for i in range(N + 1)]
    parts.append(tube('saya', spine, [.019 * (.75 if i == 0 else 1) for i in range(N + 1)], LACQ, n=14, ratio=.55, up=V((0, 1, 0))))
    for t in (.02, .3, .62):
        p = spine[int(t * N)]; parts.append(tube('kojiri', [p - d * .008, p + d * .008], .0205, GOLDD, n=14, ratio=.6, up=V((0, 1, 0))))
    parts.append(tube('kurikata', [sc1 - d * .01, sc1], .021, GOLD, n=14, ratio=.62, up=V((0, 1, 0))))
    tsuba_c = sc1 + d * .006
    parts.append(lathe('tsuba', [(0, -.004), (.038, -.004), (.042, 0), (.038, .004), (0, .004)], GOLD, frame(tsuba_c, d, V((0, 1, 0))), 32, 1, .72))
    hilt0 = tsuba_c + d * .006; hilt1 = hilt0 + d * .21
    parts.append(tube('tsuka', [hilt0, hilt1], .0145, GRIP, n=12, ratio=.75, up=V((0, 1, 0))))
    for i in range(9):
        p = hilt0.lerp(hilt1, (i + .5) / 9)
        parts.append(tube('ito', [p - d * .006, p + d * .006], .0155, WRAPW if i % 2 else GRIP, n=4, ratio=.8, up=V((0, 1, 0)), twist=.0))
    parts.append(ellipsoid('kashira', hilt1 + d * .008, (.016, .016, .013), GOLD, 14, 8, frame(hilt1 + d * .008, d)))
    # pánt a mellkason át (hátoldali része)
    part(r, join(parts, 'katana_' + s), 'spine_03')

def cape(m, s):
    r = new_root('Acc_cape_' + s)
    nz = m['neck'].z; sh = m['sh_l']
    NX, NZ = 18, 30
    top_z = nz - .005; bot_z = m['pelvis'].z * .38
    W0, W1 = abs(sh.x) * .95, abs(sh.x) * 1.9
    verts = []
    yrow = []
    for j in range(NZ + 1):
        t = j / NZ; z = top_z + (bot_z - top_z) * t
        ys = [back_y(m, x, max(z, .45), 0) for x in (-.12, -.06, 0, .06, .12)]
        y = max(ys) + .035 + .05 * t
        if yrow: y = max(y, yrow[-1] - .004)
        yrow.append(y)
    for _ in range(4): yrow = [yrow[0]] + [(yrow[i - 1] + yrow[i] + yrow[i + 1]) / 3 for i in range(1, len(yrow) - 1)] + [yrow[-1]]
    for j in range(NZ + 1):
        t = j / NZ
        z = top_z + (bot_z - top_z) * t
        w = W0 + (W1 - W0) * t ** .8
        for i in range(NX + 1):
            u = -1 + 2 * i / NX
            x = u * w
            y = yrow[j] - .02 * u * u
            if t < .25:
                # felső rész: a váll felé kissé előre hajlik
                y -= (1 - t / .25) * .06 * abs(u) ** 2.5
            fold = .022 * t ** .9 * math.sin(u * 7.5 + 1.3) + .01 * t * math.sin(u * 17)
            verts.append(V((x, y + fold + .02 * t * t, z - .015 * t * abs(math.sin(u * 7.5)))))
    faces = [[j * (NX + 1) + i, j * (NX + 1) + i + 1, (j + 1) * (NX + 1) + i + 1, (j + 1) * (NX + 1) + i] for j in range(NZ) for i in range(NX)]
    o = mk('cape', verts, faces, VELV); solid(o, .006, 1); subsurf(o, 1)
    edge = [verts[NZ * (NX + 1) + i] + V((0, .004, -.004)) for i in range(NX + 1)]
    side_l = [verts[j * (NX + 1)] for j in range(NZ + 1)]; side_r = [verts[j * (NX + 1) + NX] for j in range(NZ + 1)]
    trims = [tube('trim', edge, .0055, GOLD, n=8), tube('trim', side_l, .004, GOLD, n=8), tube('trim', side_r, .004, GOLD, n=8)]
    clasps = []
    for sd in (-1, 1):
        p = verts[sd == 1 and NX or 0] + V((0, -.03, -.01))
        p, _ = m['hit'](V((sd * W0 * .78, -.5, nz - .03)), V((0, 1, 0)))
        if p is None: continue
        Mx = frame(p + V((0, -.008, 0)), V((0, -1, 0)))
        clasps.append(lathe('clasp', [(0, 0), (.022, 0), (.024, .003), (.02, .006), (0, .007)], GOLD, Mx, 28))
        clasps.append(gem('cg', Mx @ Matrix.Translation(V((0, 0, .008))), .011, RUBY))
    o2 = join([o] + trims + clasps, 'cape_' + s)
    set_origin(o2, V((0, back_y(m, 0, top_z, .03), top_z)))
    part(r, o2, 'spine_03', cape=1)

def jetpack(m, s):
    r = new_root('Acc_jetpack_' + s); parts = []
    zc = (m['spine'].z + m['neck'].z) / 2 - .06
    yb = back_y(m, 0, zc, 0)
    y = yb + .085
    for sd in (-1, 1):
        cx = sd * .078
        Mx = Matrix.Translation(V((cx, y, zc - .17)))
        prof = [(0, 0), (.04, .0), (.06, .015), (.066, .04), (.066, .3), (.058, .33), (.035, .35), (0, .356)]
        parts.append(lathe('tank', prof, TANK, Mx, 32))
        parts.append(lathe('stripe', [(.0675, .2), (.0675, .235)], REDP, Mx, 32, cap0=False, cap1=False))
        parts.append(lathe('stripe2', [(.0672, .06), (.0672, .075)], GUN, Mx, 32, cap0=False, cap1=False))
        Mn = Matrix.Translation(V((cx, y, zc - .17)))
        parts.append(lathe('nozzle', [(.034, .0), (.036, -.01), (.05, -.06), (.053, -.068), (.046, -.07), (.03, -.02), (.0, -.02)], GUN, Mn, 28))
        parts.append(lathe('glow', [(.0, -.03), (.042, -.064), (0, -.064)], HOT, Mn, 24))
        parts.append(lathe('cap', [(0, .0), (.02, 0), (.02, .02), (0, .022)], GUN, Matrix.Translation(V((cx, y, zc + .186))), 16))
    parts.append(box('core', (.1, .075, .27), Matrix.Translation(V((0, y - .02, zc - .0))), GUN, .012))
    parts.append(box('panel', (.06, .004, .1), Matrix.Translation(V((0, y + .019, zc + .03))), REDP, .002))
    parts.append(lathe('gauge', [(0, 0), (.018, 0), (.02, .004), (0, .005)], CHROME, frame(V((0, y + .02, zc - .07)), V((0, 1, 0))), 20))
    parts.append(lathe('gaugeg', [(0, 0), (.013, 0), (0, .001)], NCYAN, frame(V((0, y + .0255, zc - .07)), V((0, 1, 0))), 20))
    parts.append(box('fin_t', (.24, .03, .02), Matrix.Translation(V((0, y - .01, zc + .14))), GUN, .006))
    # vállpántok: a váll tetején át előre
    for sd in (-1, 1):
        xs = sd * .125
        pts = []
        for k in range(14):
            t = k / 13
            yy = (y - .04) + (-.22 - (y - .04)) * t
            p, _ = m['hit'](V((xs, yy, 2.2)), V((0, 0, -1)))
            if p is None or p.z < m['spine'].z: continue
            pts.append(p + V((0, 0, .008)))
        fr = []
        for k in range(1, 6):
            p, _ = m['hit'](V((xs * 1.05, -.5, pts[-1].z - .035 * k)), V((0, 1, 0)))
            if p is not None: fr.append(p + V((0, -.008, 0)))
        bk = []
        for k in range(1, 4):
            p, _ = m['hit'](V((xs, .5, pts[0].z - .04 * k)), V((0, -1, 0)))
            if p is not None: bk.append(p + V((0, .008, 0)))
        line = bk[::-1] + pts + fr
        parts.append(tube('strap', line, .016, STRAP, n=8, ratio=.22, up=V((0, 0, 1))))
        if fr: parts.append(box('buck', (.03, .008, .022), Matrix.Translation(fr[-1] + V((0, -.006, 0))), CHROME, .002))
    o = join(parts, 'jetpack_' + s)
    for sd in (-1, 1): fx_empty(o, 'Fx_jet', V((sd * .078, y, zc - .17 - .07)))
    part(r, o, 'spine_03')

def wing_frame(m, sd, out_ang, up_ang=0):
    zc = m['spine'].z + .06
    hinge = V((sd * .07, back_y(m, sd * .07, zc, .03), zc))
    o = V((sd * math.cos(math.radians(out_ang)), math.sin(math.radians(out_ang)), 0)).normalized()
    u = V((0, 0, 1)); n = o.cross(u).normalized()
    return hinge, o, u, n

def wings_angel(m, s):
    r = new_root('Acc_wings_angel_' + s)
    for sd in (-1, 1):
        hinge, o, u, n = wing_frame(m, sd, 38)
        P = lambda a, b, c=0: hinge + o * a + u * b + n * c * sd
        arm = [P(0, 0), P(.16, .14), P(.36, .27), P(.58, .3), P(.78, .22), P(.9, .12)]
        parts = []
        arr = []
        for i in range(len(arm) - 1):
            for k in range(5): arr.append(arm[i].lerp(arm[i + 1], k / 5))
        arr.append(arm[-1])
        parts.append(tube('bone', arr, [.03 - .022 * i / len(arr) for i in range(len(arr))], FEATH, n=10))
        def along(t):
            f = t * (len(arm) - 1); k = min(int(f), len(arm) - 2); return arm[k].lerp(arm[k + 1], f - k)
        # elsődleges, másodlagos tollak, fedőtollak (három sor)
        rows = [(26, .05, 1.0, .0, (.26, .62), FEATH), (20, .0, .97, .012, (.16, .3), FEATH), (16, .0, .92, .022, (.08, .15), FEATHG)]
        for cnt, t0, t1, lay, (L0, L1), mm in rows:
            for k in range(cnt):
                t = t0 + (t1 - t0) * k / (cnt - 1)
                p = along(t) + n * (lay * sd * -1) - u * .006
                ang = math.radians(-90 + 78 * t ** 1.3)
                d = (o * math.cos(ang) + u * math.sin(ang)).normalized()
                L = L0 + (L1 - L0) * (t ** 1.4 if mm is FEATH and L1 > .5 else math.sin(math.pi * min(1, t * 1.2)) * .6 + .4)
                parts.append(feather('f', p, d, o, L, .028 + .018 * (L / .6), mm, bend=.12))
        w = join(parts, f'wing_{"L" if sd > 0 else "R"}_{s}')
        set_origin(w, hinge)
        part(r, w, 'spine_03', flap=sd)

def wings_dragon(m, s):
    r = new_root('Acc_wings_dragon_' + s)
    for sd in (-1, 1):
        hinge, o, u, n = wing_frame(m, sd, 34)
        P = lambda a, b, c=0: hinge + o * a + u * b + n * c * sd
        elbow, wrist = P(.22, .16, .02), P(.46, .34, .04)
        tips = [P(1.02, .26, .06), P(.98, -.08, .07), P(.78, -.38, .06), P(.46, -.56, .04)]
        body_pt = P(.04, -.34, .0)
        parts = []
        def bone(a, b, r0, r1, nn=10):
            pts = [a.lerp(b, i / nn) for i in range(nn + 1)]
            return tube('b', pts, [r0 + (r1 - r0) * i / nn for i in range(nn + 1)], DBONE, n=10)
        parts += [bone(hinge, elbow, .026, .02), bone(elbow, wrist, .02, .016)]
        for tp in tips: parts.append(bone(wrist, tp, .013, .004, 12))
        parts.append(ellipsoid('joint', elbow, (.024, .024, .024), DBONE, 12, 8))
        parts.append(ellipsoid('joint', wrist, (.022, .022, .022), DBONE, 12, 8))
        # karmok
        parts.append(tube('claw', [wrist, wrist + u * .05 + o * .01, wrist + u * .08 - o * .01], [.012, .007, 0], CLAW, n=8))
        for tp in tips[:3]:
            dd = (tp - wrist).normalized()
            parts.append(tube('claw', [tp, tp + dd * .03 - u * .01], [.006, 0], CLAW, n=6))
        # hártya: szektorok a csuklóból, csipkézett kilépőéllel
        edge_pts = tips + [body_pt]
        verts, faces = [], []
        NR, NU = 7, 8
        for si in range(len(edge_pts) - 1):
            A, Bp = edge_pts[si], edge_pts[si + 1]
            mid = (A + Bp) / 2; mid = mid.lerp(wrist, .28)
            base = len(verts)
            for i in range(NR + 1):
                rr = i / NR
                for j in range(NU + 1):
                    uu = j / NU
                    e = A * (1 - uu) ** 2 + mid * 2 * uu * (1 - uu) + Bp * uu * uu
                    p = wrist.lerp(e, rr) + n * sd * (-.04 * math.sin(math.pi * rr) * math.sin(math.pi * uu))
                    verts.append(p)
            for i in range(NR):
                for j in range(NU):
                    a0 = base + i * (NU + 1) + j
                    faces.append([a0, a0 + 1, a0 + NU + 2, a0 + NU + 1])
        # váll–könyök–csukló közti hártya (elülső)
        base = len(verts)
        for i in range(9):
            t = i / 8; e = hinge.lerp(elbow, min(1, t * 2)) if t < .5 else elbow.lerp(wrist, (t - .5) * 2)
            verts += [e, e.lerp(body_pt.lerp(edge_pts[-2], t), .9 if t < 1 else 1)]
        for i in range(8): faces.append([base + 2 * i, base + 2 * i + 2, base + 2 * i + 3, base + 2 * i + 1])
        mem = mk('membrane', verts, faces, MEMB)
        parts.append(mem)
        w = join(parts, f'wing_{"L" if sd > 0 else "R"}_{s}')
        set_origin(w, hinge)
        part(r, w, 'spine_03', flap=sd)

def grip_frame(m):
    """jobb kéz: a markolat tengelye a bütykök vonalán (mutató→kisujj), a penge a hüvelykujj felé"""
    pc = (m['hand'] + m['mid']) / 2
    kn = (m['pinky'] - m['idx']).normalized()          # mutatóujjtól a kisujjig
    fwd = -kn                                             # penge iránya (a hüvelyk felől)
    fing = (m['mid'] - m['hand']).normalized()
    palm = kn.cross(fing).normalized()
    if palm.dot(m['thumb'] - m['hand']) < 0: palm = -palm
    gp = pc + palm * .028 + fing * .012
    return gp, fwd, fing, palm

def saber(m, s):
    r = new_root('Acc_saber_' + s)
    gp, fwd, fing, palm = grip_frame(m)
    Mx = frame(gp - fwd * .1, fwd, palm)
    hilt = [lathe('pommel', [(0, 0), (.016, 0), (.019, .008), (.017, .02), (.0155, .03)], CHROME, Mx, 24, cap1=False),
            lathe('grip', [(.0155, .03), (.0165, .03)] + [(.0165 if k % 2 else .0145, .03 + k * .0085) for k in range(1, 15)] + [(.017, .16)], GRIP, Mx, 24, cap0=False, cap1=False),
            lathe('neck', [(.017, .16), (.019, .162), (.019, .2), (.022, .205), (.024, .225), (.02, .232), (.012, .234), (0, .234)], CHROME, Mx, 24, cap0=False),
            box('btn', (.008, .006, .012), Mx @ Matrix.Translation(V((0, .019, .18))), mat('G_Btn', '#ff2a2a', emit='#ff2a2a', es=3), .001),
            box('plate', (.004, .02, .05), Mx @ Matrix.Translation(V((.018, 0, .19))), GUN, .001)]
    blade_core = lathe('core', [(0, .23), (.007, .232), (.0075, .95), (.006, 1.0), (0, 1.008)], SCORE, Mx, 16)
    blade_glow = lathe('glow', [(0, .228), (.0155, .234), (.016, .95), (.012, 1.01), (0, 1.02)], SGLOW, Mx, 16)
    part(r, join(hilt + [blade_core, blade_glow], 'saber_' + s), 'hand_r')

def iron(m, s):
    r = new_root('Acc_iron_' + s)
    gp, fwd, fing, palm = grip_frame(m)
    # markolat a bütykök vonalán, a cső az ujjak irányába (mutatóujj fölött)
    Mg = frame(gp, fwd, palm)
    parts = [lathe('grip', [(0, -.055), (.017, -.055), (.019, -.03), (.018, .02), (.02, .045), (0, .05)], GOLD, Mg, 20, sx=1, sy=1.25)]
    top = gp + fwd * .055
    Mb = frame(top - fing * .03, fing, palm)
    parts.append(lathe('body', [(0, 0), (.026, 0), (.03, .02), (.028, .08), (.022, .1), (.012, .11), (0, .11)], GOLD, Mb, 24))
    parts.append(lathe('ring', [(.0305, .03), (.0305, .045)], GUN, Mb, 24, cap0=False, cap1=False))
    parts.append(lathe('ring2', [(.0295, .06), (.0295, .07)], RUBY, Mb, 24, cap0=False, cap1=False))
    parts.append(lathe('shaft', [(0, .1), (.007, .1), (.006, .2), (.004, .24), (0, .245)], CHROME, Mb, 16))
    parts.append(lathe('tip', [(.0042, .235), (.004, .25), (.0012, .272), (0, .274)], HOT, Mb, 12))
    parts.append(torus('heat', .009, .0018, HOT, Mb @ Matrix.Translation(V((0, 0, .2))), 16, 6))
    parts.append(box('trigger', (.008, .02, .03), Matrix.Translation(gp + fwd * .03 - palm * .02) , GUN, .002))
    part(r, join(parts, 'iron_' + s), 'hand_r')

def rocket(m, s):
    r = new_root('Acc_rocket_' + s)
    for side, sd in (('l', 1), ('r', -1)):
        ft, bl = m['foot_' + side], m['ball_' + side]
        heel_y = ft.y + .07
        p = V((ft.x, heel_y, .075))
        d = V((0, .55, -1)).normalized()
        Mx = frame(p, d, V((1, 0, 0)))
        parts = [lathe('noz', [(0, -.02), (.028, -.02), (.032, .0), (.03, .025), (.042, .055), (.045, .06), (.038, .061), (.024, .03), (0, .03)], CHROME, Mx, 28),
                 lathe('glow', [(0, .035), (.034, .058), (0, .058)], NCYAN, Mx, 24),
                 torus('band', .031, .003, NCYAN, Mx @ Matrix.Translation(V((0, 0, .012))), 28, 6)]
        # oldalsó szárnyacskák a boka két oldalán
        for ss in (-1, 1):
            c0 = V((ft.x + ss * .075, ft.y + .02, .14))
            fin = mk('fin', [c0, c0 + V((0, .07, -.05)), c0 + V((0, .1, .04)), c0 + V((0, .03, .06))], [[0, 1, 2, 3]], CHROME, smooth=False)
            solid(fin, .006); apply_mod(fin, 'BEVEL', width=.0015, segments=2)
            parts.append(fin)
            parts.append(tube('fe', [c0 + V((ss * .004, .07, -.05)), c0 + V((ss * .004, .1, .04))], .0022, NCYAN, n=6))
        # bokagyűrű a bakancs szárán
        ring_pts = []
        for k in range(41):
            a = TAU * k / 40; dd = V((math.cos(a), math.sin(a), 0))
            q, _ = m['hit'](V((ft.x, ft.y - .01, .225)) + dd * .3, -dd, [m['ob']['Boots']])
            if q is not None: ring_pts.append(q + dd * .004)
        if len(ring_pts) > 10: parts.append(tube('ankle', ring_pts + ring_pts[:1], .007, CHROME, n=8, ratio=1.6))
        o = join(parts, f'rocket_{side}_{s}')
        fx_empty(o, 'Fx_rocket', p + d * .065)
        part(r, o, 'foot_' + side)

def watch(m, s):
    r = new_root('Acc_watch_' + s)
    w, f = m['wrist'], m['fdir']
    up = V((0, 0, 1)); up = (up - f * up.dot(f)).normalized()
    side = f.cross(up).normalized()
    ry, rz = m['wr'][0] + .004, m['wr'][1] + .004
    band = []
    for j in (-1, 1):
        row = []
        for k in range(40):
            a = TAU * k / 40
            row.append(w + f * (j * .011) + side * math.cos(a) * ry + up * math.sin(a) * rz)
        band.append(row)
    bo = rings_mesh('band', band, GOLDD, cap0=False, cap1=False); solid(bo, .003, 1)
    top = w + up * (rz + .004)
    Mx = frame(top, up, f)
    parts = [bo, lathe('case', [(0, -.004), (.021, -.004), (.023, .0), (.022, .007), (.019, .009), (0, .009)], GOLD, Mx, 32),
             lathe('face', [(0, .0092), (.0175, .0092), (0, .0094)], WFACE, Mx, 32),
             torus('bezel', .0195, .0018, GOLD, Mx @ Matrix.Translation(V((0, 0, .0095))), 32, 6),
             box('crown', (.004, .006, .004), Mx @ Matrix.Translation(V((.024, 0, .003))), GOLD, .001)]
    for k in range(12):
        a = TAU * k / 12
        parts.append(box('idx', (.0016, .004 if k % 3 == 0 else .0024, .001), Mx @ Matrix.Translation(V((math.cos(a) * .0145, math.sin(a) * .0145, .0098))) @ Matrix.Rotation(a + math.pi / 2, 4, 'Z'), GOLD, 0))
    parts.append(box('hand1', (.0016, .011, .0008), Mx @ Matrix.Translation(V((0, .0045, .0102))), GOLD, 0))
    parts.append(box('hand2', (.0013, .0085, .0008), Mx @ Matrix.Rotation(1.9, 4, 'Z') @ Matrix.Translation(V((0, .0035, .0106))), GOLD, 0))
    parts.append(gem('wg', Mx @ Matrix.Translation(V((0, -.0125, .0098))), .0022, RUBY))
    part(r, join(parts, 'watch_' + s), 'lowerarm_r')

# ---------------------------------------------------------------- kísérők
def duck():
    r = new_root('Pet_duck')
    mb = bpy.data.metaballs.new('duckmb'); mb.resolution = .008; mb.render_resolution = .008
    for (x, y, z), rad, sc in (((0, 0, 0), .12, (1, 1.25, .82)), ((0, .12, .05), .06, (1, 1, 1)), ((0, -.07, .12), .085, (1, 1, 1)), ((0, -.04, .06), .07, (1, 1, 1))):
        e = mb.elements.new(); e.co = (x, y, z); e.radius = rad; e.type = 'ELLIPSOID'; e.size_x, e.size_y, e.size_z = [v * rad for v in sc]
    mo = bpy.data.objects.new('duckmb', mb); COLL.objects.link(mo)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(mo.evaluated_get(dg))
    bpy.data.objects.remove(mo); body = bpy.data.objects.new('duck_b', me); COLL.objects.link(body)
    me.materials.append(DUCK)
    for p in me.polygons: p.use_smooth = True
    parts = [body, ellipsoid('beak', V((0, -.16, .115)), (.04, .05, .016), BEAK, 18, 10), ellipsoid('beak2', V((0, -.155, .1)), (.032, .04, .01), BEAK, 16, 8)]
    for sd in (-1, 1):
        parts.append(ellipsoid('eye', V((sd * .042, -.125, .155)), (.014, .012, .017), EYEB, 12, 8))
        parts.append(ellipsoid('hl', V((sd * .046, -.135, .162)), (.004, .003, .004), WHITE, 8, 6))
        parts.append(ellipsoid('wing', V((sd * .1, .02, .02)), (.025, .08, .045), DUCK, 14, 8))
    o = join(parts, 'duck'); o.parent = r

def drone():
    r = new_root('Pet_drone')
    parts = [lathe('shell', [(0, -.02), (.07, -.02), (.08, .0), (.075, .02), (.05, .035), (0, .04)], WHITE, Matrix.Identity(4), 32),
             lathe('under', [(0, -.035), (.06, -.035), (.068, -.02), (0, -.02)], DRONE, Matrix.Identity(4), 32),
             ellipsoid('dome', V((0, -.0, .04)), (.035, .035, .022), mat('G_DroneDome', '#0b2a3a', rough=.05, emit='#38f6ff', es=1.2), 20, 10),
             lathe('cam', [(0, 0), (.018, 0), (.02, .015), (0, .02)], DRONE, frame(V((0, -.075, -.01)), V((0, -1, 0))), 16),
             ellipsoid('lens', V((0, -.095, -.01)), (.01, .004, .01), mat('G_CamLens', '#101010', rough=.02, emit='#ff4fd8', es=2), 12, 6)]
    rotors = []
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2; d = V((math.cos(a), math.sin(a), 0))
        e = d * .17
        parts.append(tube('arm', [d * .06, e], .009, DRONE, n=8, ratio=.7))
        parts.append(tube('led', [d * .07 + V((0, 0, -.008)), e * .92 + V((0, 0, -.008))], .003, NPINK if k % 2 else NCYAN, n=6))
        parts.append(lathe('motor', [(0, -.02), (.02, -.02), (.022, .0), (.02, .018), (0, .02)], GUN, Matrix.Translation(e), 20))
        parts.append(torus('guard', .075, .004, WHITE, Matrix.Translation(e + V((0, 0, .02))), 40, 6))
        bl = []
        for sgn in (-1, 1):
            pts = [V((0, 0, 0)), V((sgn * .03, .004 * sgn, .002)), V((sgn * .065, .0, .004))]
            bl.append(tube('blade', pts, [.006, .009, .004], PROP, n=6, ratio=.25))
        bl.append(lathe('hub', [(0, 0), (.008, 0), (.006, .01), (0, .012)], CHROME, Matrix.Identity(4), 12))
        ro = join(bl, f'Rotor_{k}'); ro.data.transform(Matrix.Translation(e + V((0, 0, .025)))); set_origin(ro, e + V((0, 0, .025)))
        rotors.append(ro)
    # forrasztóhegy lóg alul
    parts.append(lathe('iron', [(0, 0), (.006, 0), (.005, -.07), (.002, -.09), (0, -.092)], CHROME, Matrix.Translation(V((0, 0, -.035))), 12))
    parts.append(lathe('ironhot', [(.0021, -.085), (.0015, -.097), (0, -.1)], HOT, Matrix.Translation(V((0, 0, -.035))), 10))
    body = join(parts, 'drone'); body.parent = r
    for ro in rotors: ro.parent = body; ro['spin'] = 40.0


# ---------------------------------------------------------------- KARÁCSONYI KIEGÉSZÍTŐK (031)
XRED = mat('G_XmasRed', '#c8102e', rough=.75, sheen=.6)
XFUR = mat('G_XmasFur', '#fbf7f0', rough=.95, sheen=1.)
XGREEN = mat('G_XmasGreen', '#1f8a4c', rough=.8, sheen=.5)
XBELL = mat('G_XmasBell', '#ffc93c', metal=1., rough=.22)
XANT = mat('G_Antler', '#8a5a36', rough=.7)
XNOSE = mat('G_RudolphNose', '#ff2030', rough=.25, emit='#ff2030', es=2.5, coat=1.)
XCANE_R = mat('G_CaneRed', '#e0182e', rough=.25, coat=1.)
XCANE_W = mat('G_CaneWhite', '#fff8f2', rough=.25, coat=1.)
XKNIT_R = mat('G_KnitRed', '#b3122b', rough=.9, sheen=.8)
XKNIT_W = mat('G_KnitWhite', '#f4efe6', rough=.9, sheen=.8)
XSACK = mat('G_Sack', '#9a6a3c', rough=.95, sheen=.4)
XROPE = mat('G_Rope', '#d9b77a', rough=.9)
XGIFT1 = mat('G_Gift1', '#2a7de1', rough=.4, coat=.6)
XGIFT2 = mat('G_Gift2', '#18a558', rough=.4, coat=.6)
XSNOW = mat('G_Snow', '#ffffff', rough=.6, sheen=.6)
XCOAL = mat('G_Coal', '#141414', rough=.4)
XCARROT = mat('G_Carrot', '#ff7a1a', rough=.6)
XSTICK = mat('G_Stick', '#5b3a22', rough=.9)

def _cap_hat(m, s, name, body_m, rim_m, tip_path, tip_r, ball_m, ball_r, bell=False):
    r = new_root(f'Acc_{name}_' + s); c = hat_frame(m)
    sx = (m['hx'] + .016) / .1; sy = (m['hy'] + .016) / .1
    Mb = Matrix.Translation(c + V((0, .004, -.028))) @ Matrix.Rotation(math.radians(-8), 4, 'X')
    base = lathe(name + 'b', [(.101, -.01), (.1, .02), (.09, .06), (.07, .095), (.05, .115)], body_m, Mb, 48, sx, sy, cap0=False, cap1=False)
    rim = lathe(name + 'r', [(.098, -.028), (.112, -.03), (.124, -.012), (.123, .01), (.112, .024), (.099, .022)], rim_m, Mb, 48, sx, sy, cap0=False, cap1=False)
    top = Mb @ V((0, 0, .115))
    pts = [top + V(p) for p in tip_path]
    tip = tube(name + 't', [top - V((0, 0, .01))] + pts, tip_r, body_m, n=20)
    end = pts[-1]
    ball = ellipsoid(name + 'p', end, (ball_r, ball_r, ball_r), ball_m, 18, 10)
    parts = [base, rim, tip, ball]
    if bell:
        parts.append(torus(name + 'bl', .008, .002, XBELL, Matrix.Translation(end + V((0, 0, -ball_r - .004))), 16, 6))
    part(r, join(parts, name + '_' + s), 'Head')

def santa(m, s):
    _cap_hat(m, s, 'santa', XRED, XFUR, [(0, .02, .05), (0, .06, .075), (.0, .11, .06), (.01, .15, .02), (.015, .17, -.03)],
             [.052 * (m['hx'] + .016) / .1, .045, .034, .024, .016, .011], XFUR, .03)

def elf(m, s):
    _cap_hat(m, s, 'elf', XGREEN, XRED, [(0, 0, .06), (.01, .01, .13), (.04, .03, .19), (.09, .05, .2), (.12, .06, .16)],
             [.05 * (m['hx'] + .016) / .1, .042, .028, .018, .011, .007], XBELL, .016, bell=True)

def antlers(m, s):
    r = new_root('Acc_antlers_' + s); c = hat_frame(m); parts = []
    for sd in (-1, 1):
        b = c + V((sd * m['hx'] * .55, .01, -.03))
        beam = [b, b + V((sd * .04, .005, .06)), b + V((sd * .075, .02, .13)), b + V((sd * .085, .045, .2)), b + V((sd * .07, .075, .25))]
        parts.append(tube('beam', beam, [.013, .012, .01, .008, .005], XANT, n=12))
        parts.append(tube('t1', [beam[1] + V((sd * .01, 0, .02)), beam[1] + V((-sd * .015, -.03, .08)), beam[1] + V((-sd * .01, -.035, .11))], [.009, .007, .004], XANT, n=10))
        parts.append(tube('t2', [beam[2] + V((sd * .005, .005, .02)), beam[2] + V((sd * .05, -.005, .07)), beam[2] + V((sd * .07, -.01, .09))], [.008, .006, .0035], XANT, n=10))
        parts.append(tube('t3', [beam[3], beam[3] + V((-sd * .02, -.03, .045))], [.007, .003], XANT, n=10))
    nose = V((0, m['eyeY'] - .022, m['eyeZ'] - .038))
    parts.append(ellipsoid('nose', nose, (.017, .015, .015), XNOSE, 18, 10))
    part(r, join(parts, 'antlers_' + s), 'Head')

def scarf(m, s):
    r = new_root('Acc_scarf_' + s); parts = []
    nz = m['neck'].z + .035; cy = m['neck'].y + .005
    surf = [m['ob'][n] for n in ('Body', 'Collar', 'Shirt', 'Tee') if n in m['ob']]
    ring = []
    N = 36
    for i in range(N):
        th = TAU * i / N; d = V((math.sin(th), math.cos(th), 0))
        p, n = m['hit'](V((0, cy, nz)) + d * .13, -d, surf)
        dist = (p - V((0, cy, nz))).length if p is not None else 1
        if p is None or dist > .1: p = V((0, cy, nz)) + d * .075
        ring.append(p + d * .02)
    for _ in range(3): ring = [(ring[i - 1] + ring[i] * 2 + ring[(i + 1) % N]) / 4 for i in range(N)]
    loop = ring + ring[:3]
    parts.append(tube('scarf', loop, .03, XKNIT_R, n=14, ratio=.62, up=V((0, 0, 1))))
    for k in range(0, N, 4):
        c0, c1 = ring[k], ring[(k + 1) % N]
        parts.append(tube('stripe', [c0.lerp(c1, .2), c0.lerp(c1, .8)], .0315, XKNIT_W, n=14, ratio=.64, up=V((0, 0, 1)), cap=False))
    # két lelógó vég elöl
    for x0, dx in ((.035, .006), (.075, .016)):
        pts = []
        for j in range(8):
            z = nz - .02 - j * .04
            p, n = m['hit'](V((x0 + dx * j, -.5, z)), V((0, 1, 0)))
            if p is None: break
            pts.append(p + V((0, -.02 - j * .002, 0)))
        if len(pts) > 2:
            parts.append(tube('tail', pts, .022, XKNIT_R, n=10, ratio=.32, up=V((0, 1, 0))))
            for k in range(1, len(pts) - 1, 2):
                parts.append(tube('ts', [pts[k].lerp(pts[k + 1], .3), pts[k].lerp(pts[k + 1], .7)], .0232, XKNIT_W, n=10, ratio=.34, up=V((0, 1, 0)), cap=False))
    part(r, join(parts, 'scarf_' + s), 'spine_03')

def candycane(m, s):
    r = new_root('Acc_candycane_' + s); parts = []
    gp, fwd, fing, palm = grip_frame(m)
    a = gp - fwd * .12; b = gp + fwd * .42
    path = [a.lerp(b, i / 18) for i in range(19)]
    cen = b + palm * .075
    for i in range(1, 13):
        t = math.pi * i / 12
        path.append(cen - palm * math.cos(t) * .075 + fwd * math.sin(t) * .075)
    for k in range(len(path) - 1):
        parts.append(tube('cc', [path[k], path[k + 1]], .019, XCANE_R if k % 2 == 0 else XCANE_W, n=16, cap=(k == 0 or k == len(path) - 2)))
    part(r, join(parts, 'candycane_' + s), 'hand_r')

def giftsack(m, s):
    r = new_root('Acc_giftsack_' + s); parts = []
    sp = m['spine']
    by = back_y(m, 0, sp.z - .05, 0)
    c = V((.02, by + .15, sp.z - .06))
    mb = bpy.data.metaballs.new('sackmb'); mb.resolution = .012; mb.render_resolution = .012
    for (x, y, z), rad in (((0, 0, 0), .17), ((.06, .02, -.08), .13), ((-.07, .0, -.05), .12), ((0, .0, .14), .08), ((0, 0, .2), .045)):
        e = mb.elements.new(); e.co = (x, y, z); e.radius = rad
    mo = bpy.data.objects.new('sackmb', mb); COLL.objects.link(mo)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(mo.evaluated_get(dg))
    bpy.data.objects.remove(mo); body = bpy.data.objects.new('sack_b', me); COLL.objects.link(body)
    me.materials.append(XSACK); me.transform(Matrix.Translation(c))
    for p in me.polygons: p.use_smooth = True
    parts.append(body)
    parts.append(torus('rope', .05, .008, XROPE, Matrix.Translation(c + V((0, 0, .17))), 24, 6))
    for (dx, dy, dz, sz, mt, rot) in ((-.05, .01, .24, .07, XGIFT1, 12), (.05, -.01, .25, .06, XGIFT2, -18), (0, .03, .28, .05, XRED, 30)):
        M = Matrix.Translation(c + V((dx, dy, dz))) @ Matrix.Rotation(math.radians(rot), 4, 'Z') @ Matrix.Rotation(math.radians(rot * .5), 4, 'X')
        parts.append(box('gift', (sz, sz, sz), M, mt, .004))
        parts.append(box('rib1', (sz * 1.02, sz * .2, sz * 1.02), M, XBELL, .001))
        parts.append(box('rib2', (sz * .2, sz * 1.02, sz * 1.02), M, XBELL, .001))
    # vállszíj
    sh = m['sh_l']
    parts.append(tube('strap', [c + V((-.12, -.02, .1)), V((sh.x * .8, back_y(m, sh.x * .8, sh.z + .04, .01), sh.z + .05)), V((sh.x * .7, sh.y - .08, sh.z + .02))], .012, XROPE, n=8, ratio=.5))
    part(r, join(parts, 'giftsack_' + s), 'spine_03')

def snowman():
    r = new_root('Pet_snowman'); parts = []
    for (z, rad) in ((-.07, .1), (.06, .075), (.165, .055)):
        parts.append(ellipsoid('snow', V((0, 0, z)), (rad, rad, rad * .95), XSNOW, 24, 14))
    for sd in (-1, 1):
        parts.append(ellipsoid('eye', V((sd * .02, -.05, .18)), (.008, .006, .009), XCOAL, 10, 6))
        parts.append(tube('arm', [V((sd * .07, 0, .07)), V((sd * .13, -.01, .11)), V((sd * .16, 0, .15))], [.006, .005, .003], XSTICK, n=6))
    for k in range(3):
        parts.append(ellipsoid('btn', V((0, -.072 - (k == 1) * .004, .09 - k * .045)), (.009, .006, .009), XCOAL, 10, 6))
    parts.append(lathe('nose', [(.011, 0), (.006, .03), (0, .055)], XCARROT, frame(V((0, -.05, .165)), V((0, -1, 0))), 12))
    for k in range(5):
        a = math.radians(-50 + k * 25); parts.append(ellipsoid('m', V((math.sin(a) * .028, -.048 + abs(math.sin(a)) * .01, .148 - math.cos(a) * .008)), (.004, .004, .004), XCOAL, 8, 5))
    parts.append(lathe('hat', [(0, .205), (.06, .205), (.06, .212), (.035, .214), (.034, .27), (0, .272)], SILK, Matrix.Identity(4), 28))
    parts.append(lathe('band', [(.0355, .214), (.0355, .228)], XRED, Matrix.Identity(4), 28, cap0=False, cap1=False))
    ring = [V((math.cos(TAU * i / 24) * .062, math.sin(TAU * i / 24) * .062, .12)) for i in range(25)]
    parts.append(tube('scarf', ring, .014, XKNIT_R, n=8))
    parts.append(tube('tail', [V((.04, -.05, .12)), V((.06, -.07, .07)), V((.065, -.072, .03))], .012, XKNIT_R, n=8, ratio=.4))
    o = join(parts, 'snowman'); o.parent = r

# ---------------------------------------------------------------- futtatás
BUILD = [crown, halo, tophat, viking, horns, neonears, shades, visor, mask, chain, katana, cape, jetpack, wings_angel, wings_dragon, saber, iron, rocket, watch, santa, elf, antlers, scarf, candycane, giftsack]
MEAS = {}
for g in ('m', 'f'):
    objs = load_char(g)
    m = MEAS[g] = measure(g, objs)
    for fn in BUILD:
        try: fn(m, g)
        except Exception as e:
            import traceback; traceback.print_exc(); print('HIBA', fn.__name__, g, e)
    if PREV:
        os.makedirs(PREV, exist_ok=True)
        # előnézet: karakter + kiegészítők (minden csoport külön kép)
        sc = SC
        for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
            try: sc.render.engine = eng; break
            except TypeError: pass
        sc.render.resolution_x, sc.render.resolution_y = 720, 900
        if not sc.world:
            w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
            bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.16, .17, .2, 1); bg.inputs[1].default_value = 1
            for rot, en in (((math.radians(50), 0, math.radians(30)), 3.2), ((math.radians(60), 0, math.radians(-140)), 2.0), ((math.radians(100), 0, math.radians(180)), 1.2)):
                ld = bpy.data.lights.new('sun', 'SUN'); ld.energy = en
                lo = bpy.data.objects.new('sun', ld); lo.rotation_euler = rot; COLL.objects.link(lo)
            cd = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', cd); COLL.objects.link(cam); sc.camera = cam
        cam = sc.camera
        hairs = {'m': 'Hair_SimpleParted', 'f': 'Hair_Long'}
        sets = {'a': ['crown', 'chain', 'wings_angel', 'saber', 'watch'], 'b': ['viking', 'wings_dragon', 'rocket', 'iron', 'shades'],
                'c': ['tophat', 'cape', 'mask'], 'd': ['neonears', 'jetpack', 'visor'], 'e': ['horns', 'halo', 'katana'], 'x': ['santa', 'scarf', 'giftsack', 'candycane'], 'w': ['scarf'], 'y': ['elf'], 'z': ['antlers']}
        for key, items in sets.items():
            if os.environ.get('GEAR_ONLY') and key not in os.environ['GEAR_ONLY']: continue
            show = {f'Acc_{i}_{g}' for i in items}
            for o in bpy.data.objects:
                if o.name.startswith('Acc_') and o.type == 'EMPTY':
                    vis = o.name in show
                    for ch in o.children_recursive: ch.hide_render = not vis
                if o.get('char') == g and o.name.startswith('Hair_'): o.hide_render = o.name != hairs[g] or key in ('a', 'b', 'e', 'c') and False
                if o.get('char') and o.get('char') != g: o.hide_render = True
            for tag, ang, z, lens, dist in (('front', 20, 1.15, 50, 4.2), ('back', 160, 1.15, 50, 4.2), ('head', 25, m['eyeZ'] + .03, 120, 2.2)):
                a = math.radians(ang)
                cam.data.lens = lens
                cam.location = (-math.sin(a) * dist, -math.cos(a) * dist, z)
                cam.rotation_euler = (math.radians(90), 0, -a)
                sc.render.filepath = os.path.join(PREV, f'gear_{g}_{key}_{tag}.png')
                bpy.ops.render.render(write_still=True)
    # a karakter maradjon a következő nem méréséig, aztán töröljük
    for o in list(bpy.data.objects):
        if o.get('char'): bpy.data.objects.remove(o, do_unlink=True)

duck(); drone(); snowman()

# export
for o in bpy.data.objects: o.select_set(False)
sel = []
for root in ALL:
    sel.append(root); sel += list(root.children_recursive)
for o in sel: o.select_set(True)
bpy.context.view_layer.objects.active = sel[0]
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_extras=True)
print('KÉSZ', OUT, os.path.getsize(OUT))
