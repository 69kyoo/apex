# Közös Blender-segédfüggvények az Apex 3D modellekhez (háttérben futtatva:
#   blender -b --factory-startup --python tools/blender/avatar.py)
import bpy, bmesh, math
from mathutils import Matrix, Vector

SCN = None
def reset(scene_name='Scene'):
    """Háttérben gyári alaphelyzet; élő Blenderben a megnevezett jelenetet
    ürítjük ki (vagy hozzuk létre), így a Blender-bővítmény kapcsolata és a
    többi jelenet megmarad."""
    global SCN
    MATS.clear()
    if bpy.app.background:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        SCN = bpy.context.scene
        return SCN
    SCN = bpy.data.scenes.get(scene_name) or bpy.data.scenes.new(scene_name)
    for o in list(SCN.objects): bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        for d in list(coll):
            if d.users == 0: coll.remove(d)
    return SCN

def _vl(): return SCN.view_layers[0]

MATS = {}
def mat(name, color, metal=0.0, rough=0.75, emit=None, strength=1.0, alpha=1.0):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    c = tuple(int(color[i:i + 2], 16) / 255 for i in (1, 3, 5))
    lin = tuple((v / 12.92) if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)
    b.inputs['Base Color'].default_value = (*lin, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if emit:
        e = tuple(int(emit[i:i + 2], 16) / 255 for i in (1, 3, 5))
        el = tuple((v / 12.92) if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in e)
        for k in ('Emission Color', 'Emission'):
            if k in b.inputs: b.inputs[k].default_value = (*el, 1); break
        b.inputs['Emission Strength'].default_value = strength
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        try: m.surface_render_method = 'BLENDED'
        except Exception: pass
    m.diffuse_color = (*lin, alpha)
    MATS[name] = m
    return m

def _obj(name, bm, material):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    SCN.collection.objects.link(o)
    if material: me.materials.append(material)
    for p in me.polygons: p.use_smooth = False
    return o

def _bevel(bm, bev, seg=1):
    if bev > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bev, segments=seg, affect='EDGES', profile=0.5, clamp_overlap=True)

def prism(name, z0, z1, w0, d0, w1=None, d1=None, cx=0, cy=0, material=None, bev=0.01, ox1=0, oy1=0):
    """Csonka gúla: alsó lap w0×d0 z0-ban, felső w1×d1 z1-ben (eltolható ox1/oy1-gyel)."""
    w1 = w0 if w1 is None else w1; d1 = d0 if d1 is None else d1
    bm = bmesh.new()
    v = [bm.verts.new(p) for p in (
        (cx - w0 / 2, cy - d0 / 2, z0), (cx + w0 / 2, cy - d0 / 2, z0), (cx + w0 / 2, cy + d0 / 2, z0), (cx - w0 / 2, cy + d0 / 2, z0),
        (cx + ox1 - w1 / 2, cy + oy1 - d1 / 2, z1), (cx + ox1 + w1 / 2, cy + oy1 - d1 / 2, z1), (cx + ox1 + w1 / 2, cy + oy1 + d1 / 2, z1), (cx + ox1 - w1 / 2, cy + oy1 + d1 / 2, z1))]
    for f in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
        bm.faces.new([v[i] for i in f])
    _bevel(bm, bev)
    return _obj(name, bm, material)

def box(name, size, loc, material=None, bev=0.01, rot=None):
    sx, sy, sz = size; x, y, z = loc
    o = prism(name, -sz / 2, sz / 2, sx, sy, material=material, bev=bev)
    m = Matrix.Translation((x, y, z))
    if rot: m = m @ (Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X'))
    o.data.transform(m)
    return o

def cyl(name, r, h, loc, material=None, seg=8, r2=None, rot=None, bev=0.0, cap=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    _bevel(bm, bev)
    o = _obj(name, bm, material)
    m = Matrix.Translation(loc)
    if rot: m = m @ (Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X'))
    o.data.transform(m)
    return o

def ico(name, r, loc, material=None, sub=1, scale=(1, 1, 1)):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    o = _obj(name, bm, material)
    o.data.transform(Matrix.Translation(loc) @ Matrix.Diagonal((*scale, 1)))
    return o

def torus(name, R, r, loc, material=None, seg=16, rseg=6, rot=None):
    bm = bmesh.new()
    verts = []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        ring = []
        for j in range(rseg):
            b = 2 * math.pi * j / rseg
            ring.append(bm.verts.new(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b))))
        verts.append(ring)
    for i in range(seg):
        for j in range(rseg):
            bm.faces.new((verts[i][j], verts[(i + 1) % seg][j], verts[(i + 1) % seg][(j + 1) % rseg], verts[i][(j + 1) % rseg]))
    o = _obj(name, bm, material)
    m = Matrix.Translation(loc)
    if rot: m = m @ (Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X'))
    o.data.transform(m)
    return o

def poly(name, pts2d, thick, material=None, plane='XZ', offset=0.0, bev=0.0):
    """Kihúzott sokszög (pl. szárny, háromszög-matrica). pts2d a megadott síkban."""
    bm = bmesh.new()
    a = [bm.verts.new((0, 0, 0)) for _ in pts2d]
    b = [bm.verts.new((0, 0, 0)) for _ in pts2d]
    for i, (u, w) in enumerate(pts2d):
        if plane == 'XZ': a[i].co = (u, offset - thick / 2, w); b[i].co = (u, offset + thick / 2, w)
        elif plane == 'YZ': a[i].co = (offset - thick / 2, u, w); b[i].co = (offset + thick / 2, u, w)
        else: a[i].co = (u, w, offset - thick / 2); b[i].co = (u, w, offset + thick / 2)
    bm.faces.new(a); bm.faces.new(list(reversed(b)))
    n = len(pts2d)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[i], a[j], b[j], b[i]))
    _bevel(bm, bev)
    return _obj(name, bm, material)

def join(objs, name):
    """Objektumok összevonása tisztán adatszinten (bmesh), operátor nélkül:
    élő Blenderben az object.join operátor időzítőből hívva összeomolhat."""
    objs = [o for o in objs if o]
    if len(objs) == 1:
        objs[0].name = name; objs[0].data.name = name; return objs[0]
    bm = bmesh.new(); mats = []
    for o in objs:
        me = o.data
        remap = []
        for m in me.materials:
            if m not in mats: mats.append(m)
            remap.append(mats.index(m))
        t = bmesh.new(); t.from_mesh(me); t.transform(o.matrix_world)
        for f in t.faces: f.material_index = remap[f.material_index] if remap else 0
        tm = bpy.data.meshes.new('_tmp'); t.to_mesh(tm); t.free()
        bm.from_mesh(tm); bpy.data.meshes.remove(tm)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    for p in me.polygons: p.use_smooth = False
    for o in objs:
        d = o.data; bpy.data.objects.remove(o, do_unlink=True)
        if d.users == 0: bpy.data.meshes.remove(d)
    o = bpy.data.objects.new(name, me); SCN.collection.objects.link(o)
    return o

def xform(o, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), pivot=(0, 0, 0)):
    p = Vector(pivot)
    m = Matrix.Translation(Vector(loc) + p) @ Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X') @ Matrix.Diagonal((*scale, 1)) @ Matrix.Translation(-p)
    o.data.transform(m)
    return o

def mirror_x(o, name):
    c = o.copy(); c.data = o.data.copy(); c.name = name
    SCN.collection.objects.link(c)
    c.data.transform(Matrix.Diagonal((-1, 1, 1, 1)))
    c.data.flip_normals()
    return c

def localize(o, joint):
    """A háló koordinátáit a megadott csuklóponthoz képest írja át (origó = csukló)."""
    o.data.transform(Matrix.Translation(-Vector(joint)))
    o.location = (0, 0, 0)
    return o

def export_glb(path, objs):
    if not bpy.app.background:
        print('élő Blender: export kihagyva (háttérben exportálunk)'); return
    vl = _vl()
    for o in SCN.objects: o.select_set(False, view_layer=vl)
    for o in objs: o.select_set(True, view_layer=vl)
    kw = dict(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True)
    with bpy.context.temp_override(scene=SCN, view_layer=vl):
        try:
            bpy.ops.export_scene.gltf(**kw, export_extras=True)
        except TypeError:
            bpy.ops.export_scene.gltf(**kw)
