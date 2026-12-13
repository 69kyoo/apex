# =====================================================================
#  APEX — filmes átmenetek (Apex ⇄ Kaszinó ⇄ Csarnok)
#  Futtatás (háttérben, a GUI-tól függetlenül):
#    blender -b -P tools/blender/transition.py -- <from> <to> <outdir> [w h]
#  from/to: apex | casino | hall
#  Kimenet: <outdir>/<from>-<to>/0001.png … (a webm-et az ffmpeg rakja össze,
#  lásd tools/blender/transitions.sh)
#
#  A jelenet: a kiinduló világ jelképe előtt indul a kamera (Apex: neon
#  „A"-kapu; Kaszinó: óriás zseton kártyákkal, kockákkal; Csarnok: karácsonyfa
#  ajándékokkal, hóval), átrepül a kapun, egy színátmenetes gyűrű-alagúton
#  száguld végig (a kiinduló színekből a cél színeibe), közben a világokra
#  jellemző tárgyak (érmék / hópelyhek / kristályok) suhannak el mellette,
#  végül a cél jelképe elé ér, és fényes villanással kifehéredik a kép
#  (az új oldal ebből a színből úszik be).
# =====================================================================
import bpy, math, random, sys, os
from mathutils import Vector, Euler

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['apex', 'casino', '//out']
SRC, DST, OUT = argv[0], argv[1], argv[2]
W, H = (int(argv[3]), int(argv[4])) if len(argv) > 4 else (1280, 720)
FPS, FRAMES = 30, 72
random.seed(hash((SRC, DST)) & 0xffff)

PAL = {   # fő szín, másodlagos, sötét háttér, villanás
  'apex':   ((0.55, 0.30, 1.00), (0.15, 0.95, 1.00), (0.020, 0.012, 0.050), (0.80, 0.70, 1.00)),
  'casino': ((1.00, 0.72, 0.15), (1.00, 0.18, 0.32), (0.040, 0.010, 0.012), (1.00, 0.88, 0.55)),
  'hall':   ((0.12, 0.85, 0.45), (1.00, 0.22, 0.28), (0.008, 0.030, 0.020), (0.92, 1.00, 0.95)),
}
LABEL = {'apex': 'APEX', 'casino': 'KASZINÓ', 'hall': 'CSARNOK'}

# ---------------------------------------------------------------- tiszta jelenet
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.resolution_x, sc.render.resolution_y = W, H
sc.render.fps = FPS
sc.frame_start, sc.frame_end = 1, FRAMES
engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
sc.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in engines else ('BLENDER_EEVEE' if 'BLENDER_EEVEE' in engines else engines[0])
try: sc.eevee.taa_render_samples = 24
except Exception: pass
for attr, val in (('use_motion_blur', True), ('motion_blur_shutter', .3)):
    try: setattr(sc.render, attr, val)
    except Exception: pass
try: sc.view_settings.view_transform = 'AgX'
except TypeError:
    try: sc.view_settings.view_transform = 'Filmic'
    except TypeError: pass
try: sc.view_settings.look = 'AgX - Punchy'
except Exception: pass
sc.render.image_settings.file_format = 'PNG'
sc.render.film_transparent = False

world = bpy.data.worlds.new('W'); sc.world = world; world.use_nodes = True
bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')

# ---------------------------------------------------------------- anyagok
def emis(name, col, strength=4.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission')
    e.inputs['Color'].default_value = (*col, 1); e.inputs['Strength'].default_value = strength
    nt.links.new(e.outputs[0], o.inputs[0]); return m
def pbr(name, col, metal=0.0, rough=0.4, em=None, ems=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if em:
        key = 'Emission Color' if 'Emission Color' in b.inputs else 'Emission'
        b.inputs[key].default_value = (*em, 1); b.inputs['Emission Strength'].default_value = ems
    return m
def mesh_obj(name, data, mat=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    o = bpy.data.objects.new(name, data); sc.collection.objects.link(o)
    o.location, o.rotation_euler, o.scale = loc, rot, scale
    if mat: o.data.materials.append(mat)
    return o
def prim(kind, name, mat=None, **kw):
    getattr(bpy.ops.mesh, 'primitive_' + kind + '_add')(**kw)
    o = bpy.context.active_object; o.name = name
    if mat: o.data.materials.clear(); o.data.materials.append(mat)
    return o
def smooth(o):
    for p in o.data.polygons: p.use_smooth = True
def text(name, body, size, mat, loc, extrude=.12, fonts=('C:/Windows/Fonts/seguibl.ttf', 'C:/Windows/Fonts/ariblk.ttf')):
    cu = bpy.data.curves.new(name, 'FONT'); cu.body = body; cu.size = size; cu.extrude = extrude; cu.bevel_depth = .02
    cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    for f in fonts:
        if os.path.exists(f): cu.font = bpy.data.fonts.load(f); break
    o = mesh_obj(name, cu, mat, loc, (math.radians(90), 0, math.pi)); return o

# ---------------------------------------------------------------- világok jelképei
# a tengely: a kamera −Y irányba repül (Blender: Z felfelé)
def emblem(kind, y, facing=1):
    p, s, dark, flash = PAL[kind]
    root = bpy.data.objects.new('E_' + kind, None); sc.collection.objects.link(root); root.location = (0, y, 0)
    parts = []
    def add(o): o.parent = root; parts.append(o); return o
    if kind == 'apex':
        # neon „A"-kapu: két ferde oszlop + keresztgerenda, körülötte gyűrű
        m1, m2 = emis('apexA', p, 6), emis('apexB', s, 5)
        for sgn in (-1, 1):
            o = prim('cube', 'leg', m1, size=1); o.scale = (.32, .32, 3.4); o.location = (sgn * 1.15, 0, 0); o.rotation_euler = (0, -sgn * math.radians(20), 0); add(o)
        o = prim('cube', 'bar', m2, size=1); o.scale = (1.7, .3, .28); o.location = (0, 0, -.45); add(o)
        r = prim('torus', 'ring', m2, major_radius=3.3, minor_radius=.07, major_segments=96, minor_segments=8); r.rotation_euler = (math.radians(90), 0, 0); add(r)
        r2 = prim('torus', 'ring2', m1, major_radius=3.9, minor_radius=.03, major_segments=96, minor_segments=6); r2.rotation_euler = (math.radians(90), 0, 0); add(r2)
        for i in range(14):   # lebegő kristályok
            a = i / 14 * math.tau; o = prim('ico_sphere', 'cr', emis('cr%d' % i, s if i % 2 else p, 3), subdivisions=1, radius=.16)
            o.location = (math.cos(a) * 4.6, random.uniform(-.6, .6), math.sin(a) * 2.6); add(o)
    elif kind == 'casino':
        gold = pbr('gold', (1, .74, .28), 1, .18, (1, .6, .1), .6)
        red = pbr('chipRed', (.75, .04, .08), 0, .35)
        white = pbr('chipW', (.95, .93, .88), 0, .35)
        chip = prim('cylinder', 'chip', red, vertices=64, radius=2.3, depth=.36); chip.rotation_euler = (math.radians(90), 0, 0); smooth(chip); add(chip)
        for i in range(8):
            a = i / 8 * math.tau; o = prim('cube', 'stripe', white, size=1); o.scale = (.5, .38, .3)
            o.location = (math.cos(a) * 2.05, 0, math.sin(a) * 2.05); o.rotation_euler = (0, -a, 0); add(o)
        inner = prim('cylinder', 'inner', gold, vertices=64, radius=1.45, depth=.42); inner.rotation_euler = (math.radians(90), 0, 0); add(inner)
        t = text('star', '★', 1.7, emis('starE', (1, .95, .7), 5), (0, .25, -.05), fonts=('C:/Windows/Fonts/seguisym.ttf',)); add(t)
        ring = prim('torus', 'ring', emis('casRing', p, 5), major_radius=3.4, minor_radius=.06, major_segments=96, minor_segments=8); ring.rotation_euler = (math.radians(90), 0, 0); add(ring)
        # repkedő kártyák és kockák
        for i in range(6):
            a = i / 6 * math.tau + .3
            c = prim('cube', 'card', white, size=1); c.scale = (.55, .02, .8); c.location = (math.cos(a) * 4.2, random.uniform(-.8, .8), math.sin(a) * 2.4)
            c.rotation_euler = (random.uniform(-.5, .5), random.uniform(-.8, .8), a); add(c)
            d = prim('cube', 'die', red if i % 2 else white, size=.45); d.location = (math.cos(a + .5) * 3.2, random.uniform(-1, 1), math.sin(a + .5) * 3.0)
            d.rotation_euler = (random.random() * 3, random.random() * 3, 0)
            bev = d.modifiers.new('b', 'BEVEL'); bev.width = .08; bev.segments = 3; add(d)
    else:   # hall — karácsonyfa
        green, dk = pbr('tree', (.06, .42, .18), 0, .7), pbr('tree2', (.04, .30, .13), 0, .75)
        for i, (r, h, z) in enumerate([(1.9, 1.7, -1.3), (1.5, 1.5, -.1), (1.1, 1.3, .95), (.7, 1.1, 1.85)]):
            c = prim('cone', 'tier', green if i % 2 == 0 else dk, vertices=40, radius1=r, depth=h); c.location = (0, 0, z); smooth(c); add(c)
            for k in range(int(r * 7)):
                a = k / int(r * 7) * math.tau + i
                b = prim('uv_sphere', 'orn', emis('o%d%d' % (i, k), [(1, .2, .3), (1, .8, .2), (.3, .6, 1), (1, 1, 1)][(k + i) % 4], 3), radius=.09, segments=12, ring_count=8)
                b.location = (math.cos(a) * r * .78, math.sin(a) * r * .78, z - h * .32); add(b)
        st = prim('ico_sphere', 'star', emis('treeStar', (1, .9, .45), 12), subdivisions=1, radius=.28); st.location = (0, 0, 2.6); st.scale = (1, 1, 1.35); add(st)
        trunk = prim('cylinder', 'trunk', pbr('trunk', (.3, .17, .08), 0, .8), radius=.25, depth=.6); trunk.location = (0, 0, -2.3); add(trunk)
        for i, (x, sz, c1) in enumerate([(-1.6, .55, (.85, .1, .16)), (1.5, .45, (.1, .6, .3)), (-.7, .38, (1, .75, .2)), (.8, .6, (.3, .4, .95))]):
            g = prim('cube', 'gift', pbr('g%d' % i, c1, 0, .4), size=sz); g.location = (x, .4 + (i % 2) * .5, -2.3 + sz / 2); g.rotation_euler = (0, 0, i * .6); add(g)
            rb = prim('cube', 'rib', pbr('rb%d' % i, (1, .95, .8), .6, .3), size=sz * 1.02); rb.scale = (.18, 1, 1); rb.location = g.location; rb.rotation_euler = g.rotation_euler; add(rb)
        ring = prim('torus', 'ring', emis('hallRing', s, 4), major_radius=3.4, minor_radius=.05, major_segments=96, minor_segments=8); ring.rotation_euler = (math.radians(90), 0, 0); add(ring)
    return root, parts

e_src, _ = emblem(SRC, 0)
Y_END = -64.0
e_dst, _ = emblem(DST, Y_END)
lbl = text('label', LABEL[DST], .62, emis('lbl', PAL[DST][3], 9), (0, Y_END + 3.2, -1.45))
lbl.scale = (0, 0, 0)

# ---------------------------------------------------------------- alagút: gyűrűk színátmenettel
def lerp(a, b, t): return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))
N_RING = 26
for i in range(N_RING):
    t = i / (N_RING - 1); y = -6 - t * (abs(Y_END) - 12)
    col = lerp(PAL[SRC][0], PAL[DST][0], t) if i % 2 == 0 else lerp(PAL[SRC][1], PAL[DST][1], t)
    r = prim('torus', 'tun%d' % i, emis('tun%d' % i, col, 2.2 + 1.2 * math.sin(i)), major_radius=4.2 + .6 * math.sin(i * .7), minor_radius=.045, major_segments=72, minor_segments=6)
    r.location = (0, y, 0); r.rotation_euler = (math.radians(90), 0, i * .35)
    r.scale = (1, 1, 1)
    # a gyűrűk lassan forognak
    r.keyframe_insert('rotation_euler', frame=1); r.rotation_euler[2] += .9 * (1 if i % 2 else -1); r.keyframe_insert('rotation_euler', frame=FRAMES)

# suhanó tárgyak: a kiinduló világ tárgyai az elején, a célé a végén
def shard(kind, loc, col):
    if kind == 'casino':
        o = prim('cylinder', 'coin', pbr('coin', (1, .76, .3), 1, .2, (1, .55, .1), 1.2), vertices=24, radius=.17, depth=.04)
    elif kind == 'hall':
        o = prim('ico_sphere', 'flake', emis('flake', (.9, .97, 1), 5), subdivisions=1, radius=.07)
    else:
        o = prim('cone', 'tri', emis('tri', col, 6), vertices=3, radius1=.16, depth=.05)
    o.location = loc; o.rotation_euler = (random.random() * 6, random.random() * 6, random.random() * 6)
    o.keyframe_insert('rotation_euler', frame=1); o.rotation_euler[0] += random.uniform(4, 9); o.keyframe_insert('rotation_euler', frame=FRAMES)
    return o
for i in range(150):
    t = random.random(); y = -3 - t * (abs(Y_END) - 6)
    a = random.random() * math.tau; rr = random.uniform(1.4, 3.8)
    kind = SRC if t < .5 else DST
    shard(kind, (math.cos(a) * rr, y, math.sin(a) * rr), PAL[kind][1])

# fénycsíkok (warp-sávok) az alagút falán
for i in range(60):
    t = random.random(); y = -8 - t * (abs(Y_END) - 18); a = random.random() * math.tau; rr = random.uniform(3.0, 4.0)
    o = prim('cube', 'streak', emis('st%d' % i, lerp(PAL[SRC][1], PAL[DST][1], t), 3), size=1)
    o.scale = (.02, random.uniform(1.5, 4.0), .02); o.location = (math.cos(a) * rr, y, math.sin(a) * rr)

# ---------------------------------------------------------------- fények
for (loc, col, en) in [((0, 6, 3), PAL[SRC][3], 3000), ((0, Y_END + 6, 3), PAL[DST][3], 3000), ((3, 4, -2), PAL[SRC][1], 900), ((-3, Y_END + 5, -2), PAL[DST][1], 900)]:
    L = bpy.data.lights.new('L', 'POINT'); L.energy = en; L.color = col; L.shadow_soft_size = 1.5
    o = bpy.data.objects.new('L', L); sc.collection.objects.link(o); o.location = loc

# ---------------------------------------------------------------- kamera + animáció
cam_d = bpy.data.cameras.new('Cam'); cam_d.lens = 26
cam = bpy.data.objects.new('Cam', cam_d); sc.collection.objects.link(cam); sc.camera = cam
cam.rotation_euler = (math.radians(90), 0, math.pi)
def key_cam(f, y, z=0, roll=0, lens=26):
    cam.location = (0, y, z); cam.rotation_euler = (math.radians(90), roll, math.pi); cam_d.lens = lens
    cam.keyframe_insert('location', frame=f); cam.keyframe_insert('rotation_euler', frame=f); cam_d.keyframe_insert('lens', frame=f)
key_cam(1, 9.5, .2, 0, 30)          # a kiinduló jelkép előtt
key_cam(14, 4.5, .1, .15, 24)       # rágyorsít
key_cam(24, -6, 0, .7, 16)          # átrepül a kapun, széles látószög (sebesség-érzet)
key_cam(50, Y_END + 18, 0, 2.2, 16) # alagút, csavarodva
key_cam(62, Y_END + 8.5, .1, math.tau, 24)  # lassít a cél előtt
key_cam(72, Y_END + 6.4, .1, math.tau, 26)
for fc in (cam.animation_data.action.fcurves if hasattr(cam.animation_data.action, 'fcurves') else []):
    for kp in fc.keyframe_points: kp.interpolation = 'BEZIER'; kp.easing = 'EASE_IN_OUT'

# a jelképek forognak; a cél jelképe „kinyílik" (nő) a végén
e_src.keyframe_insert('rotation_euler', frame=1); e_src.rotation_euler[1] = 1.2; e_src.keyframe_insert('rotation_euler', frame=30)
e_dst.scale = (.4, .4, .4); e_dst.rotation_euler[1] = -1.4; e_dst.keyframe_insert('scale', frame=44); e_dst.keyframe_insert('rotation_euler', frame=44)
e_dst.scale = (1, 1, 1); e_dst.rotation_euler[1] = 0; e_dst.keyframe_insert('scale', frame=64); e_dst.keyframe_insert('rotation_euler', frame=64)
lbl.scale = (0, 0, 0); lbl.keyframe_insert('scale', frame=54); lbl.scale = (1, 1, 1); lbl.keyframe_insert('scale', frame=63)

# háttér: a kiinduló sötét színből a cél sötét színébe, a végén villanás a cél fényszínébe
bgc = bg.inputs['Color']; bgs = bg.inputs['Strength']
bgc.default_value = (*PAL[SRC][2], 1); bgs.default_value = 1; bgc.keyframe_insert('default_value', frame=1); bgs.keyframe_insert('default_value', frame=1)
bgc.default_value = (*PAL[DST][2], 1); bgc.keyframe_insert('default_value', frame=46)
bgc.keyframe_insert('default_value', frame=64); bgs.default_value = 1; bgs.keyframe_insert('default_value', frame=64)
bgc.default_value = (*PAL[DST][3], 1); bgs.default_value = 40; bgc.keyframe_insert('default_value', frame=72); bgs.keyframe_insert('default_value', frame=72)

# ---------------------------------------------------------------- kompozitor: ragyogás (glare) + vignetta
sc.use_nodes = True
try:
    nt = sc.node_tree if getattr(sc, 'node_tree', None) else None
    if nt is None:
        nt = bpy.data.node_groups.new('Comp', 'CompositorNodeTree'); sc.compositing_node_group = nt
    for n in list(nt.nodes): nt.nodes.remove(n)
    rl = nt.nodes.new('CompositorNodeRLayers')
    gl = nt.nodes.new('CompositorNodeGlare')
    for prop, val in (('glare_type', 'FOG_GLOW'), ('quality', 'HIGH'), ('size', 8), ('threshold', 1.4), ('mix', -.55)):
        try: setattr(gl, prop, val)
        except Exception:
            k = {'glare_type': 'Type', 'quality': 'Quality', 'size': 'Size', 'threshold': 'Threshold', 'mix': 'Strength'}[prop]
            if k in gl.inputs:
                try: gl.inputs[k].default_value = val if prop != 'mix' else .35
                except Exception: pass
    outs = [n for n in ('CompositorNodeComposite', 'NodeGroupOutput')]
    out = None
    for t in outs:
        try: out = nt.nodes.new(t); break
        except Exception: continue
    if out.bl_idname == 'NodeGroupOutput' and not nt.interface.items_tree:
        nt.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    nt.links.new(rl.outputs['Image'], gl.inputs['Image'])
    nt.links.new(gl.outputs[0], out.inputs[0])
except Exception as ex:
    print('KOMPOZITOR KIHAGYVA:', ex)

os.makedirs(OUT, exist_ok=True)
sc.render.filepath = os.path.join(OUT, '')
if len(argv) > 5 and argv[5] == 'preview':
    for f in (1, 14, 24, 38, 50, 58, 64, 70):
        sc.frame_set(f); sc.render.filepath = os.path.join(OUT, 'p%02d.png' % f); bpy.ops.render.render(write_still=True)
else:
    bpy.ops.render.render(animation=True)
print('KESZ', SRC, DST)
