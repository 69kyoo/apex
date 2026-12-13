# =====================================================================
#  APEX CSARNOK — fénysütés (lightmap)
#  A kész hall.glb-t betölti, a csarnok minden statikus felületének kap egy
#  második UV-réteget (LM), és Cycles-szel (videókártyán) kiszámolja a
#  mennyezeti lámpák valódi fényét: közvetlen fény + visszaverődés + lágy
#  árnyék. Az eredmény egy lebegőpontos fénytérkép (.npy), amit a
#  tools/blender/lm_encode.py alakít JPG-vé; a böngésző a Three.js
#  lightMap-jébe teszi (uv1).
#  Futtatás:
#   blender -b --factory-startup --python tools/blender/hall_bake.py -- <hall.glb> <ki.glb> <lm.npy> [méret] [minták]
# =====================================================================
import bpy, sys, math, os
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT, LMOUT = argv[0], argv[1], argv[2]
SIZE = int(argv[3]) if len(argv) > 3 else 2048
SAMPLES = int(argv[4]) if len(argv) > 4 else 512

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=SRC)

NOBAKE = ('Screen', 'Dance')          # saját fényű, élő felületek
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
is_col = lambda o: o.name.startswith('COL_') or (o.parent and o.parent.name.startswith('COL_'))
bake = [o for o in meshes if not is_col(o) and not any(o.name.startswith(n) for n in NOBAKE)]
print('BAKE', len(bake), [o.name for o in bake][:12])

# ---- a nagy, egybevont csarnok-hálót szétszedjük: nagy felületek (padló, fal,
# mennyezet, gépek) kapják a fénytérkép 80%-át, az apró alkatrészek a maradékot
def join(objs, name):
    if len(objs) == 1: objs[0].name = name; return objs[0]
    with bpy.context.temp_override(active_object=objs[0], selected_editable_objects=objs, object=objs[0]):
        bpy.ops.object.join()
    objs[0].name = name; objs[0].data.name = name; return objs[0]
hall = bpy.data.objects['Hall']
bpy.ops.object.select_all(action='DESELECT'); hall.select_set(True); bpy.context.view_layer.objects.active = hall
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.separate(type='LOOSE'); bpy.ops.object.mode_set(mode='OBJECT')
pieces = [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('Hall')]
big, small = [], []
for o in pieces:
    d = o.dimensions
    (big if max(d) > 1.6 or sorted(d)[1] > .7 else small).append(o)
print('PIECES', len(pieces), 'big', len(big), 'small', len(small))
hallA = join(big, 'Hall'); hallB = join(small, 'HallDetail')
others = [o for o in bake if o.name not in ('Hall',) and o in bpy.data.objects.values()] if False else []
groups = [([hallA] + [o for o in bpy.data.objects if o.type == 'MESH' and (o.name.startswith('Floor') or o.name.startswith('Label'))], (0, 0, 1, .8)),
          ([hallB], (0, .8, 1, .2))]
bake = [o for g, _ in groups for o in g]
print('BAKE', [o.name for o in bake])

# ---- UV: 0 = meglévő (vagy üres), 1 = LM
for o in bake:
    me = o.data
    if len(me.uv_layers) == 0: me.uv_layers.new(name='UVMap')
    lm = me.uv_layers.new(name='LM')
    me.uv_layers.active = lm
for objs, (x0, y0, sx, sy) in groups:
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.002, area_weight=0, correct_aspect=True, scale_to_bounds=False)
    try: bpy.ops.uv.pack_islands(margin=.0025, rotate=True)
    except Exception as e: print('pack', e)
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in objs:
        uv = o.data.uv_layers['LM'].data
        for l in uv: l.uv = (x0 + l.uv[0] * sx, y0 + l.uv[1] * sy)

# ---- fények: a lámpasorok alá területi fény (tiszta, zajmentes közvetlen fény)
LAMPS = [(x, y, 4.93) for y in (-9, -3, 3, 9) for x in range(-18, 19, 6)]
for (x, y, z) in LAMPS:
    ld = bpy.data.lights.new('lamp', 'AREA'); ld.shape = 'RECTANGLE'; ld.size, ld.size_y = 3.1, .22
    ld.energy = 900; ld.color = (1, .96, .9)
    lo = bpy.data.objects.new('lamp', ld); lo.location = (x, y, z); sc.collection.objects.link(lo)
# színes hangulatfények: tánctér (rózsaszín/türkiz), pihenő (kék képernyő), automaták
for (x, y, z), col, en, sz in (((9, 1, 3.6), (1, .25, .75), 500, 1.2), ((13, 1, 3.6), (.2, .9, .85), 500, 1.2),
                               ((14.0, 14.6, 3.6), (.35, .55, 1), 700, 3.0), ((21.2, 11.8, 1.2), (1, .4, .4), 120, .8)):
    ld = bpy.data.lights.new('mood', 'AREA'); ld.size = sz; ld.energy = en; ld.color = col
    lo = bpy.data.objects.new('mood', ld); lo.location = (x, y, z); sc.collection.objects.link(lo)
    lo.rotation_euler = (0, 0, 0) if z > 3 else (0, math.radians(90), 0)
    if (x, y) == (14.0, 14.6): lo.rotation_euler = (math.radians(-90), 0, 0)

# ---- Cycles, videókártya
sc.render.engine = 'CYCLES'
try:
    pr = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA'):
        try:
            pr.compute_device_type = t; pr.get_devices()
            if any(d.type == t for d in pr.devices):
                for d in pr.devices: d.use = d.type == t
                sc.cycles.device = 'GPU'; print('GPU', t); break
        except Exception: pass
except Exception as e: print('gpu', e)
sc.cycles.samples = SAMPLES
sc.cycles.max_bounces = 6; sc.cycles.diffuse_bounces = 4
sc.render.bake.use_pass_direct = True; sc.render.bake.use_pass_indirect = True; sc.render.bake.use_pass_color = False
sc.render.bake.margin = 6

img = bpy.data.images.new('LM', SIZE, SIZE, float_buffer=True, alpha=False)
added = []
for o in bake:
    for slot in o.material_slots:
        m = slot.material
        if not m or not m.use_nodes: continue
        if any(n.name == 'LM_BAKE' for n in m.node_tree.nodes): continue
        n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.name = 'LM_BAKE'; n.image = img
        m.node_tree.nodes.active = n; added.append((m, n))
bpy.ops.object.select_all(action='DESELECT')
for o in bake: o.select_set(True)
bpy.context.view_layer.objects.active = bake[0]
import time; t0 = time.time()
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=True, margin=6)
print('BAKE_TIME', round(time.time() - t0, 1))
px = np.empty(SIZE * SIZE * 4, dtype=np.float32); img.pixels.foreach_get(px)
np.save(LMOUT, px.reshape(SIZE, SIZE, 4)[:, :, :3])
print('LM stats', float(px.max()), float(np.percentile(px.reshape(-1, 4)[:, :3], 99.5)))

# ---- takarítás és export (a fények, sütő-csomópontok nélkül)
for m, n in added: m.node_tree.nodes.remove(n)
for o in list(bpy.data.objects):
    if o.type == 'LIGHT': bpy.data.objects.remove(o, do_unlink=True)
for o in bake: o.data.uv_layers.active = o.data.uv_layers[0]
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_extras=True, export_texcoords=True,
                          export_meshopt_compression_enable=True, export_meshopt_extension='EXT_meshopt_compression')   # hangout.js: MeshoptDecoder
print('EXPORTED', OUT)
