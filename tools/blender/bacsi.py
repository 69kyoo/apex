# =====================================================================
#  SESZTÁK BÁCSI — a kaszinó házigazdája, 3D karikatúra (assets/models/bacsi.glb)
#  Pocakos, kapitánysapkás nagybácsi: rozmárbajusz, piros krumpliorr,
#  kockás mellény, sötétkék klubzakó aranygombokkal, csokornyakkendő,
#  szivar, pecsétgyűrű, zsebóralánc.
#  A mozgó részek külön csuklók (üres node-ok), a three.js oldal név szerint
#  mozgatja őket: Root, Body, Head, Jaw, LidL/LidR, PupilL/PupilR,
#  BrowL/BrowR, ArmL/ArmR, Cap, Cigar, Ember, Sweat.
#
#  Futtatás (csak háttérben!):
#    blender -b --factory-startup --python tools/blender/bacsi.py -- OUT.glb [PREVIEW.png]
#  Látható Blenderben (csak megnézni, export nélkül, új jelenetben):
#    blender --python tools/blender/bacsi.py
# =====================================================================
import bpy, bmesh, sys, math
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else 'bacsi.glb'
PREVIEW = argv[1] if len(argv) > 1 else None

if bpy.app.background:
    bpy.ops.wm.read_factory_settings(use_empty=True)
else:  # látható Blenderben: új, üres jelenet a sajátod mellé, a te objektumaidhoz nem nyúl
    bpy.ops.scene.new(type='EMPTY')
    bpy.context.scene.name = 'Seszták bácsi'
sc = bpy.context.scene

# ---------------------------------------------------------------- anyagok
def mat(name, color, rough=0.5, metal=0.0, emit=None, emit_k=0.0, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if coat and 'Coat Weight' in b.inputs:
        b.inputs['Coat Weight'].default_value = coat
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = emit_k
    return m

def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)

M = {
    'skin': mat('Skin', srgb('#f0a682'), 0.5),
    'blush': mat('Blush', srgb('#ea7868'), 0.5),
    'nose': mat('Nose', srgb('#d9483f'), 0.3, coat=0.4),
    'white': mat('EyeWhite', srgb('#fbf8f2'), 0.2, coat=0.6),
    'pupil': mat('Pupil', srgb('#1a1214'), 0.15, coat=1.0),
    'hair': mat('Hair', srgb('#efece6'), 0.75),
    'mouth': mat('MouthIn', srgb('#4a0f18'), 0.6),
    'tongue': mat('Tongue', srgb('#c9545a'), 0.45),
    'navy': mat('Blazer', srgb('#121a36'), 0.55),
    'shirt': mat('Shirt', srgb('#f6f3ec'), 0.6),
    'red': mat('BowTie', srgb('#c3132f'), 0.4, coat=0.3),
    'gold': mat('Gold', srgb('#f0bd4a'), 0.24, metal=1.0),
    'capw': mat('CapWhite', srgb('#fbfaf6'), 0.45),
    'visor': mat('Visor', srgb('#0d0d12'), 0.12, coat=1.0),
    'pants': mat('Trousers', srgb('#ece6d8'), 0.7),
    'shoe': mat('Loafer', srgb('#5a2c18'), 0.25, coat=0.8),
    'cigar': mat('Cigar', srgb('#7a4524'), 0.7),
    'ash': mat('Ash', srgb('#8f8a84'), 0.9),
    'ember': mat('Ember', srgb('#ff5a1a'), 0.5, emit=srgb('#ff6a1a'), emit_k=6.0),
    'sweat': mat('Sweat', srgb('#9fdcff'), 0.05, coat=1.0),
    'ruby': mat('Ruby', srgb('#b0102a'), 0.08, coat=1.0),
}

# kockás mellény-textúra (bordó/arany skót kocka), a glTF PNG-ként viszi
def plaid():
    W, H = 256, 128   # a gömb-UV 2:1 arányú → négyzetes kockák
    img = bpy.data.images.new('VestPlaid', W, H)
    base, dark, gold = srgb('#8e1b2c'), srgb('#5e0f1c'), srgb('#f2c14e')
    px = []
    for y in range(H):
        for x in range(W):
            c = list(base)
            if (x // 6 + y // 6) % 2 == 0:
                c = list(dark)
            if x % 12 == 3 or y % 12 == 3:
                c = [a * .4 + b * .6 for a, b in zip(c, gold)]
            px += [*c, 1]
    img.pixels = px
    img.pack()
    m = mat('Vest', base, 0.7)
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = img
    nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    return m
M['vest'] = plaid()

# ---------------------------------------------------------------- segédek
objs = []
def finish(o, m, sub=2, smooth=True):
    o.data.materials.clear(); o.data.materials.append(m)
    if smooth:
        for p in o.data.polygons: p.use_smooth = True
    if sub:
        md = o.modifiers.new('sub', 'SUBSURF'); md.levels = sub; md.render_levels = sub
    objs.append(o)
    return o

def sphere(name, m, loc, scale=(1, 1, 1), r=1.0, seg=16, ring=10, rot=(0, 0, 0), sub=1):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=ring, radius=r, location=loc, rotation=rot)
    o = bpy.context.active_object; o.name = name; o.scale = scale
    return finish(o, m, sub)

def cyl(name, m, loc, r, depth, rot=(0, 0, 0), verts=32, r2=None, sub=0):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object; o.name = name
    return finish(o, m, sub)

def torus(name, m, loc, R, r, rot=(0, 0, 0), maj=32, mn=10, sub=0):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=maj, minor_segments=mn, location=loc, rotation=rot)
    o = bpy.context.active_object; o.name = name
    return finish(o, m, sub)

def tube(name, m, pts, r, sub=0):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'
    cu.bevel_depth = r; cu.bevel_resolution = 4; cu.resolution_u = 10
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts) - 1)
    for bp, p in zip(sp.bezier_points, pts):
        bp.co = p; bp.handle_left_type = bp.handle_right_type = 'AUTO'
    o = bpy.data.objects.new(name, cu); sc.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.convert(target='MESH'); o = bpy.context.active_object
    return finish(o, m, sub)

def deform(o, f):
    """csúcsonkénti torzítás világkoordinátában"""
    mw = o.matrix_world.copy(); inv = mw.inverted()
    for v in o.data.vertices:
        w = mw @ v.co
        v.co = inv @ Vector(f(w))

def empty(name, loc, parent=None):
    e = bpy.data.objects.new(name, None); e.location = loc
    sc.collection.objects.link(e)
    if parent: setp(e, parent)
    return e

def setp(child, parent):
    bpy.context.view_layer.update()
    mw = child.matrix_world.copy()
    child.parent = parent
    child.matrix_world = mw

# Blender: Z fel, -Y előre (a glTF-ben +Z, a kamera felé)
# ---------------------------------------------------------------- csuklók
root = empty('Root', (0, 0, 0))
body = empty('Body', (0, 0, 0.16), root)
head = empty('Head', (0, -0.01, 0.55), body)
jaw = empty('Jaw', (0, -0.08, 0.655), head)
cap = empty('Cap', (0, 0, 0.86), head)
armL = empty('ArmL', (0.205, -0.01, 0.47), body)   # a figura bal karja (képen jobbra)
armR = empty('ArmR', (-0.205, -0.01, 0.47), body)

# ---------------------------------------------------------------- lábak, cipők
for s in (1, -1):
    o = cyl('Leg' + ('L' if s > 0 else 'R'), M['pants'], (0.075 * s, 0, 0.1), 0.055, 0.16, r2=0.06, sub=1)
    setp(o, root)
    o = sphere('Shoe' + ('L' if s > 0 else 'R'), M['shoe'], (0.08 * s, -0.035, 0.03), (0.062, 0.1, 0.038))
    deform(o, lambda w: (w.x, w.y, max(w.z, 0.0)))
    setp(o, root)

# ---------------------------------------------------------------- törzs: körte alakú pocak
bel = sphere('Belly', M['navy'], (0, 0, 0.33), (0.225, 0.2, 0.235), seg=40, ring=28)
def pear(w):
    z = w.z
    k = 1.0 + 0.16 * max(0.0, min(1.0, (0.4 - z) / 0.2)) - 0.14 * max(0.0, (z - 0.42) / 0.14)
    y = w.y * k
    if w.y < 0: y -= 0.03 * max(0.0, 1 - abs(z - 0.3) / 0.16)  # előreálló has
    return (w.x * k, y, z)
deform(bel, pear)
setp(bel, body)

# mellény: a pocak elülső szelete, kicsit kijjebb, V alakban kivágva a zakóban
vest = bel.copy(); vest.data = bel.data.copy(); vest.name = 'Vest'; sc.collection.objects.link(vest)
vest.modifiers.clear(); vest.data.materials.clear(); vest.data.materials.append(M['vest'])
bm = bmesh.new(); bm.from_mesh(vest.data)
mw = vest.matrix_world
kill = []
for v in bm.verts:
    w = mw @ v.co
    half = 0.045 + (0.56 - w.z) * 0.32    # V: fent keskeny, lent széles
    if w.y > -0.04 or abs(w.x) > half or w.z > 0.535 or w.z < 0.2:
        kill.append(v)
bmesh.ops.delete(bm, geom=kill, context='VERTS')
for v in bm.verts:
    v.co *= 1.012
bm.to_mesh(vest.data); bm.free()
md = vest.modifiers.new('sub', 'SUBSURF'); md.levels = 1
md = vest.modifiers.new('sol', 'SOLIDIFY'); md.thickness = 0.006
objs.append(vest)

# aranygombok a mellényen és a zakó két szélén
for i, z in enumerate((0.46, 0.40, 0.34, 0.28)):
    yb = -0.255 if z < 0.4 else -0.24
    sphere(f'VBtn{i}', M['gold'], (0, yb + (0.02 if z > 0.43 else 0), z), (0.013, 0.008, 0.013), sub=0)
for s in (1, -1):
    for j, z in enumerate((0.44, 0.33)):
        x = (0.045 + (0.56 - z) * 0.32 + 0.03) * s
        sphere(f'JBtn{s}{j}', M['gold'], (x, -0.22, z), (0.016, 0.01, 0.016), sub=0)
# zakó szegélye (arany paszomány)
for s in (1, -1):
    pts = []
    for t in range(9):
        z = 0.54 - t * 0.04
        half = 0.045 + (0.56 - z) * 0.32 + 0.006
        pts.append((half * s, -0.245 - 0.02 * math.sin(t / 8 * math.pi) + (0.05 if z > 0.48 else 0), z))
    tube('Piping' + str(s), M['gold'], pts, 0.004)
# zsebóra lánca
tube('WatchChain', M['gold'], [(-0.03, -0.258, 0.37), (0.05, -0.262, 0.335), (0.13, -0.235, 0.355)], 0.0035)
torus('Watch', M['gold'], (0.135, -0.225, 0.34), 0.018, 0.005, rot=(math.radians(80), 0, 0))
# ing-gallér és csokornyakkendő
cyl('Collar', M['shirt'], (0, -0.005, 0.545), 0.105, 0.05, r2=0.085, sub=1)
for s in (1, -1):
    o = sphere('Bow' + str(s), M['red'], (0.045 * s, -0.135, 0.525), (0.045, 0.02, 0.03), rot=(0, math.radians(12 * s), 0))
sphere('BowKnot', M['red'], (0, -0.145, 0.525), (0.018, 0.016, 0.02))
for o in objs:
    if o.parent is None and o not in (bel,):
        setp(o, body)

# ---------------------------------------------------------------- karok
def arm(s, piv):
    sh = Vector((0.16 * s, 0.0, 0.46))
    el = Vector((0.235 * s, -0.08, 0.34))
    wr = Vector((0.14 * s, -0.25, 0.30))
    a = tube('Sleeve' + ('L' if s > 0 else 'R'), M['navy'], [sh, (sh + el) / 2 + Vector((0.025 * s, 0, 0)), el, (el + wr) / 2, wr], 0.046, sub=1)
    deform(a, lambda w: (w.x, w.y, w.z))
    c = cyl('Cuff' + ('L' if s > 0 else 'R'), M['shirt'], wr + Vector((-0.012 * s, -0.012, 0)), 0.045, 0.03, sub=1,
            rot=(math.radians(70), 0, math.radians(-50 * s)))
    hd = sphere('Hand' + ('L' if s > 0 else 'R'), M['skin'], wr + Vector((-0.04 * s, -0.035, -0.005)), (0.048, 0.042, 0.04))
    th = sphere('Thumb' + ('L' if s > 0 else 'R'), M['skin'], wr + Vector((-0.07 * s, -0.025, 0.03)), (0.018, 0.016, 0.026), rot=(0, math.radians(-30 * s), 0))
    parts = [a, c, hd, th]
    if s < 0:  # pecsétgyűrű a jobb kézen
        parts.append(torus('Ring', M['gold'], wr + Vector((0.075, -0.06, 0.005)), 0.017, 0.006, rot=(0, math.radians(80), 0)))
        parts.append(sphere('RingStone', M['ruby'], wr + Vector((0.08, -0.077, 0.012)), (0.009, 0.006, 0.009), sub=0))
    for p in parts: setp(p, piv)
arm(1, armL); arm(-1, armR)

# ---------------------------------------------------------------- fej
hd0 = len(objs)
sk = sphere('HeadSkin', M['skin'], (0, -0.02, 0.705), (0.175, 0.165, 0.185), seg=40, ring=28)
def jowl(w):  # lefelé szélesedő, pufók arc
    z = w.z
    k = 1.0 + 0.12 * max(0.0, min(1.0, (0.70 - z) / 0.12))
    return (w.x * k, w.y * (1 + 0.05 * max(0.0, (0.7 - z) / 0.12)), z)
deform(sk, jowl)
sphere('DoubleChin', M['skin'], (0, -0.08, 0.585), (0.115, 0.08, 0.05))
for s in (1, -1):
    sphere('Ear' + str(s), M['skin'], (0.178 * s, 0.0, 0.71), (0.03, 0.022, 0.05))
    sphere('Cheek' + str(s), M['blush'], (0.1 * s, -0.135, 0.665), (0.055, 0.035, 0.042))
    sphere('HairTuft' + str(s), M['hair'], (0.155 * s, 0.03, 0.765), (0.045, 0.06, 0.05))
    sphere('HairBack' + str(s), M['hair'], (0.11 * s, 0.11, 0.75), (0.06, 0.05, 0.05))
sphere('Nose', M['nose'], (0, -0.19, 0.705), (0.055, 0.05, 0.048))
sphere('NoseTip', M['nose'], (0, -0.225, 0.69), (0.03, 0.025, 0.028))
# rozmárbajusz: két lelógó, dús tincs + középső tömb
for s in (1, -1):
    tube('Stache' + str(s), M['hair'], [(0.0, -0.2, 0.655), (0.05 * s, -0.198, 0.648), (0.1 * s, -0.17, 0.625), (0.125 * s, -0.14, 0.592)], 0.03, sub=1)
    sphere('StacheTip' + str(s), M['hair'], (0.128 * s, -0.138, 0.588), (0.024, 0.02, 0.026))
sphere('StacheMid', M['hair'], (0, -0.205, 0.652), (0.05, 0.025, 0.026))
# száj belseje (a bajusz alatt, csak nyitott állkapocsnál látszik)
sphere('MouthIn', M['mouth'], (0, -0.155, 0.618), (0.065, 0.03, 0.032), sub=0)
sphere('Tongue', M['tongue'], (0, -0.16, 0.6), (0.04, 0.02, 0.014), sub=0)
# szemek
for s, nm in ((1, 'L'), (-1, 'R')):
    c = Vector((0.06 * s, -0.142, 0.77))
    e = sphere('Eye' + nm, M['white'], c, (0.04, 0.032, 0.046), sub=1)
    pv = empty('Pupil' + nm, c, None)
    p = sphere('PupilMesh' + nm, M['pupil'], c + Vector((0, -0.028, 0)), (0.018, 0.009, 0.022), sub=0)
    sphere('Glint' + nm, M['white'], c + Vector((-0.006, -0.036, 0.008)), (0.005, 0.002, 0.005), sub=0)
    objs[-1].parent = None
    setp(p, pv); setp(objs[-1], pv)
    setp(pv, head)
    # szemhéj: a forgáspont a szem tetején; scale.z 0.18 = nyitva, 1 = csukva
    lid = empty('Lid' + nm, c + Vector((0, 0, 0.049)), head)
    lm = sphere('LidMesh' + nm, M['skin'], c, (0.044, 0.036, 0.049), sub=1)
    deform(lm, lambda w, c=c: (w.x, w.y, w.z if w.z > c.z - 0.002 else c.z - 0.002 + (w.z - c.z) * 0.05))
    setp(lm, lid)
    lid.scale = (1, 1, 0.45)   # three.js: 0.45 nyitva, 1 hunyorgás, 2.1 csukva
    # bozontos szemöldök
    br = empty('Brow' + nm, c + Vector((0, -0.01, 0.058)), head)
    b = sphere('BrowMesh' + nm, M['hair'], c + Vector((0.006 * s, -0.012, 0.062)), (0.052, 0.024, 0.02), rot=(0, math.radians(-14 * s), 0))
    b2 = sphere('BrowTuft' + nm, M['hair'], c + Vector((0.04 * s, -0.006, 0.07)), (0.022, 0.018, 0.016))
    setp(b, br); setp(b2, br)

# állkapocs: áll + alsó ajak, a csuklója a bajusz mögött
ch = sphere('Chin', M['skin'], (0, -0.13, 0.608), (0.08, 0.055, 0.04))
lip = sphere('LowerLip', M['blush'], (0, -0.165, 0.612), (0.05, 0.02, 0.016))
setp(ch, jaw); setp(lip, jaw)

# szivar a száj jobb sarkában (a képen balra), lefelé-előre lóg
cig = empty('Cigar', (-0.07, -0.185, 0.625), head)
ca = Vector((-0.07, -0.185, 0.625)); cb = Vector((-0.15, -0.3, 0.585))
c1 = cyl('CigarBody', M['cigar'], (ca + cb) / 2, 0.016, (cb - ca).length, sub=1)
c1.rotation_mode = 'QUATERNION'; c1.rotation_quaternion = (cb - ca).to_track_quat('Z', 'Y')
c2 = cyl('CigarBand', M['gold'], ca + (cb - ca) * 0.3, 0.0175, 0.014)
c2.rotation_mode = 'QUATERNION'; c2.rotation_quaternion = c1.rotation_quaternion
c3 = cyl('CigarAsh', M['ash'], ca + (cb - ca) * 1.04, 0.0158, 0.012)
c3.rotation_mode = 'QUATERNION'; c3.rotation_quaternion = c1.rotation_quaternion
for o in (c1, c2, c3): setp(o, cig)
emb = empty('Ember', ca + (cb - ca) * 1.1, cig)
e = sphere('EmberMesh', M['ember'], ca + (cb - ca) * 1.09, (0.013, 0.013, 0.013), sub=0)
setp(e, emb)

# izzadságcsepp (csak ijedtségnél látszik, a three.js kapcsolja)
sw = empty('Sweat', (0.16, -0.08, 0.8), head)
d = sphere('SweatMesh', M['sweat'], (0.16, -0.08, 0.8), (0.018, 0.014, 0.026))
deform(d, lambda w: (0.16 + (w.x - 0.16) * (1 - min(1, (w.z - 0.8) / 0.027) * .85 if w.z > 0.8 else 1), -0.08 + (w.y + 0.08) * (1 - min(1, (w.z - 0.8) / 0.027) * .85 if w.z > 0.8 else 1), w.z))
setp(d, sw)

# ---------------------------------------------------------------- kapitánysapka (kicsit félrecsapva)
crown = cyl('CapCrown', M['capw'], (0, 0.01, 0.905), 0.172, 0.08, r2=0.205, sub=1)
top = sphere('CapTop', M['capw'], (0, 0.02, 0.945), (0.205, 0.2, 0.03))
band = cyl('CapBand', M['visor'], (0, 0.0, 0.855), 0.178, 0.045, sub=0)
braid = torus('CapBraid', M['gold'], (0, 0.0, 0.875), 0.18, 0.0055)
vz = bpy.data.meshes.new('Visor')
bm = bmesh.new()
pts_in, pts_out = [], []
for i in range(17):
    a = math.radians(200 + i * (140 / 16))
    pts_in.append(bm.verts.new((math.cos(a) * 0.17, math.sin(a) * 0.17, 0.835)))
    pts_out.append(bm.verts.new((math.cos(a) * 0.235, math.sin(a) * 0.255, 0.81 - 0.01 * math.sin((i / 16) * math.pi))))
for i in range(16):
    bm.faces.new((pts_in[i], pts_in[i + 1], pts_out[i + 1], pts_out[i]))
bm.to_mesh(vz); bm.free()
vo = bpy.data.objects.new('CapVisor', vz); sc.collection.objects.link(vo)
md = vo.modifiers.new('sol', 'SOLIDIFY'); md.thickness = 0.012
finish(vo, M['visor'], sub=1)
# arany horgony-jelvény babérral
bc = Vector((0, -0.195, 0.885))
badge = [torus('BadgeRing', M['gold'], bc, 0.026, 0.004, rot=(math.radians(90), 0, 0)),
         cyl('AnchorShaft', M['gold'], bc, 0.004, 0.04),
         cyl('AnchorBar', M['gold'], bc + Vector((0, -0.004, 0.012)), 0.0035, 0.026, rot=(0, math.radians(90), 0)),
         torus('AnchorHook', M['gold'], bc + Vector((0, -0.004, -0.008)), 0.013, 0.0035, rot=(math.radians(90), 0, 0), maj=20)]
for s in (1, -1):
    for k in range(4):
        badge.append(sphere(f'Laurel{s}{k}', M['gold'], bc + Vector((0.04 * s + 0.012 * k * s, -0.0, 0.004 - k * 0.006)), (0.01, 0.004, 0.005),
                            rot=(0, math.radians(30 * s), 0), sub=0))
for o in [crown, top, band, braid, vo] + badge:
    setp(o, cap)
cap.location.z += 0.03
cap.rotation_euler = (math.radians(-11), math.radians(-7), math.radians(4))
# a sapka csúcsa ne vágjon bele a hajba: a fej részei a Head-hez
for o in objs[hd0:]:
    if o.parent is None:
        setp(o, head)
for o in objs:
    if o.parent is None:
        setp(o, body)

# ---------------------------------------------------------------- kész: modifierek alkalmazása, export
bpy.context.view_layer.update()
for o in objs:
    bpy.context.view_layer.objects.active = o
    for md in list(o.modifiers):
        with bpy.context.temp_override(object=o, active_object=o):
            bpy.ops.object.modifier_apply(modifier=md.name)
tri = sum(len(o.data.polygons) for o in objs)
print('FACES', tri)

if PREVIEW:
    cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam')); sc.collection.objects.link(cam)
    cam.location = (0.9, -2.1, 0.75); cam.data.lens = 70
    cam.rotation_euler = (Vector((0, 0, 0.52)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam
    for loc, e in (((-1.5, -2, 2), 900), ((2, -1, 1), 300), ((0, 2, 2), 500)):
        L = bpy.data.objects.new('L', bpy.data.lights.new('L', 'AREA')); L.data.energy = e * .45; L.data.size = 1.5
        L.location = loc; L.rotation_euler = (Vector((0, 0, 0.5)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        sc.collection.objects.link(L)
    w = bpy.data.worlds.new('W'); w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.25, 0.06, 0.09, 1)
    sc.world = w
    for eng in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE', 'CYCLES'):
        try:
            sc.render.engine = eng; break
        except TypeError:
            pass
    if sc.render.engine == 'CYCLES':
        sc.cycles.samples = 32
    sc.view_settings.view_transform = 'Standard'
    sc.render.resolution_x = 700; sc.render.resolution_y = 900
    sc.render.filepath = PREVIEW
    bpy.ops.render.render(write_still=True)
    # második nézet: szemből
    cam.location = (0, -2.4, 0.6); cam.rotation_euler = (Vector((0, 0, 0.52)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = PREVIEW.replace('.png', '_front.png')
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)

if not bpy.app.background:
    # a látható Blenderben: anyag-nézet, ráközelítés, az export kihagyva
    def show():
        for win in bpy.context.window_manager.windows:
            for ar in win.screen.areas:
                if ar.type == 'VIEW_3D':
                    ar.spaces.active.shading.type = 'MATERIAL'
                    rg = next(r for r in ar.regions if r.type == 'WINDOW')
                    with bpy.context.temp_override(window=win, area=ar, region=rg):
                        bpy.ops.view3d.view_axis(type='FRONT')
                        bpy.ops.view3d.view_all()
        return None
    bpy.app.timers.register(show, first_interval=1.0)
bpy.ops.object.select_all(action='DESELECT')
for o in sc.objects:
    if o.type in ('MESH', 'EMPTY'):
        o.select_set(True)
if bpy.app.background:
  import os
  bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True,
                            export_apply=True, export_animations=False, export_image_format='AUTO',
                            export_extras=False, export_lights=False, export_cameras=False,
                            export_meshopt_compression_enable=True, export_meshopt_extension='EXT_meshopt_compression')
  print('EXPORT', OUT, os.path.getsize(OUT) // 1024, 'KB')
