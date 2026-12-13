# =====================================================================
#  APEX karakterek — részletesség-javító utómenet a kész char_*.glb-kre
#  (a characters.py kimenetére fut, a forrás CC0 csomagok nélkül is).
#   • a test, a szemek és a ruhák simítása (Subdivision, élsimítás),
#     a csontsúlyok átinterpolálva → a csontnevek (pl. hand_r) maradnak;
#   • ruharedők: anizotróp zajjal eltolt csúcsok (derék, könyök, térd,
#     boka), a széleket nem mozdítjuk, így nincs rés;
#   • az ing alatt teljesen takart pólódarabokat töröljük (nem üt át);
#   • matt szövetanyag; meshopt-tömörítés (a rig.js MeshoptDecoderrel tölti).
#
#  Futtatás (Blender GUI-ban vagy háttérben):
#    blender -b --factory-startup --python tools/blender/detail.py -- IN.glb OUT.glb
#  Csak háttérben fut (a GUI-s Blendert a jelenetváltás összeomlaszthatja).
# =====================================================================
import bpy, bmesh, sys, os, re, json, struct, math
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else globals().get('ARGS', [])
SRC, DST = argv[0], argv[1]

CLOTH = {'Shirt', 'Collar', 'Tee', 'Pants', 'Cuff', 'Boots', 'Belt'}
SUBD = {'Body': 1, 'Eyes': 1, 'Shirt': 1, 'Collar': 1, 'Tee': 1, 'Pants': 1, 'Cuff': 1, 'Boots': 1, 'Belt': 1}


def apply_first(o, md):
    while o.modifiers.find(md.name) > 0:
        with bpy.context.temp_override(object=o, active_object=o):
            bpy.ops.object.modifier_move_up(modifier=md.name)
    with bpy.context.temp_override(object=o, active_object=o):
        bpy.ops.object.modifier_apply(modifier=md.name)


def world_bvh(o):
    bm = bmesh.new(); bm.from_mesh(o.data); bm.transform(o.matrix_world)
    t = BVHTree.FromBMesh(bm); bm.free(); return t


def hide_covered_tee(tee, covers):
    """A póló azon lapjai, amelyek kifelé nézve 3 cm-en belül ingbe ütköznek, törölhetők."""
    trees = [world_bvh(c) for c in covers if c]
    mw = tee.matrix_world; n3 = mw.to_3x3()
    bm = bmesh.new(); bm.from_mesh(tee.data); bm.faces.ensure_lookup_table()
    dele = []
    for f in bm.faces:
        c = mw @ f.calc_center_median(); d = (n3 @ f.normal).normalized()
        ok = True
        for vv in [c] + [mw @ v.co for v in f.verts]:
            if not any(t.ray_cast(vv + d * 0.0005, d, 0.03)[0] for t in trees):
                ok = False; break
        if ok: dele.append(f)
    bmesh.ops.delete(bm, geom=dele, context='FACES')
    # a maradék, részben takart csúcsokat (ing-szegély környéke) beljebb húzzuk, hogy ne üssenek át
    bm.normal_update(); mi = mw.inverted(); pulled = 0
    for v in bm.verts:
        p = mw @ v.co; d = (n3 @ v.normal).normalized()
        for dd in (d, (d + Vector((0, 0, -0.6))).normalized(), (d + Vector((0, 0, 0.6))).normalized()):
            if any(t.ray_cast(p + dd * 0.0005, dd, 0.03)[0] for t in trees):
                v.co = mi @ (p - d * 0.006); pulled += 1; break
    bm.to_mesh(tee.data); bm.free()
    return len(dele), pulled


def relax(o, iters=6, factor=0.5, push=0.0025):
    bm = bmesh.new(); bm.from_mesh(o.data)
    inner = [v for v in bm.verts if not v.is_boundary]
    for _ in range(iters):
        bmesh.ops.smooth_vert(bm, verts=inner, factor=factor, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()
    for v in inner: v.co += v.normal * push
    bm.to_mesh(o.data); bm.free()


def wrinkles(o, arm, zones, amp, seed=0.0):
    """zones: [(z_közép, z_szélesség, súly)] — itt gyűrődik az anyag.
    Anizotróp zaj (z-ben sűrű → vízszintes redők) + finomabb második oktáv.
    Az eltolás iránya a domináns csonttól sugárirányban kifelé mutat, NEM a
    csúcsnormál: így a vastagított (kétfalú) ruha két rétege együtt mozog."""
    mw = o.matrix_world; mi = mw.inverted(); ai = mw.to_3x3().inverted()
    names = {g.index: g.name for g in o.vertex_groups}
    seg = {b.name: (arm.matrix_world @ b.head_local, arm.matrix_world @ b.tail_local) for b in arm.data.bones}
    bm = bmesh.new(); bm.from_mesh(o.data)
    dl = bm.verts.layers.deform.active
    for v in bm.verts:
        p = mw @ v.co
        w = 0.25
        for zc, zw, g in zones:
            w += g * math.exp(-((p.z - zc) / zw) ** 2)
        q = Vector((p.x * 9, p.y * 9, p.z * 34 + seed))
        a = noise.noise(q) + 0.45 * noise.noise(q * 2.3 + Vector((3.1, 1.7, 0)))
        bone = names.get(max(v[dl].items(), key=lambda kv: kv[1])[0]) if dl and v[dl] else None
        if bone not in seg: continue
        h, t = seg[bone]; d = t - h
        k = max(0.0, min(1.0, (p - h).dot(d) / max(d.length_squared, 1e-9)))
        r = p - (h + d * k)
        if r.length < 1e-5: continue
        v.co = mi @ (p + r.normalized() * (a * amp * w))
    bm.to_mesh(o.data); bm.free()


def strip_names(path):
    """GLB anyagnevek: a Blender-másolatok „.001" utótagja le (a rig.js név szerint keres)."""
    d = bytearray(open(path, 'rb').read())
    n = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20 + n])
    for m in j.get('materials', []):
        if not m['name'].startswith('Hair'):
            m['name'] = re.sub(r'\.\d{3}$', '', m['name'])
    s = json.dumps(j, separators=(',', ':')).encode()
    s += b' ' * ((4 - len(s) % 4) % 4)
    rest = d[20 + n:]
    out = d[:12] + struct.pack('<I', len(s)) + b'JSON' + s + rest
    out[8:12] = struct.pack('<I', len(out))
    open(path, 'wb').write(out)
    return [m['name'] for m in j['materials']]


def run():
    # csak háttérben (blender -b): üres alapjelenet, a felhasználó Blenderéhez nem nyúl
    assert bpy.app.background, 'háttérben futtasd: blender -b --factory-startup --python ...'
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    if True:
        bpy.ops.import_scene.gltf(filepath=SRC)
        objs = [o for o in sc.objects]
        arm = next(o for o in objs if o.type == 'ARMATURE')
        M = {o.name.split('.')[0]: o for o in objs if o.type == 'MESH'}
        for o in [o for o in objs if o.type == 'MESH' and o.name.startswith('Icosphere')]:
            bpy.data.objects.remove(o, do_unlink=True)
        print('tee-lapok törölve:', hide_covered_tee(M['Tee'], [M.get('Shirt'), M.get('Collar')]))
        for nm, lvl in SUBD.items():
            o = M.get(nm)
            if not o: continue
            md = o.modifiers.new('subd', 'SUBSURF'); md.levels = md.render_levels = lvl
            md.uv_smooth = 'PRESERVE_BOUNDARIES'; md.boundary_smooth = 'PRESERVE_CORNERS'
            apply_first(o, md)
            for p in o.data.polygons: p.use_smooth = True
        # redők a csontok magasságán (T-póz): derék, könyök (a felkar vonalában), térd, boka
        bz = lambda n: (arm.matrix_world @ arm.data.bones[n].head_local).z
        waist, knee, ankle, sh = bz('spine_01'), bz('calf_l'), bz('foot_l'), bz('upperarm_l')
        wrinkles(M['Shirt'], arm, [(waist + 0.05, 0.07, 1.6), (sh, 0.06, 1.0)], 0.0024, 1.3)
        wrinkles(M['Pants'], arm, [(knee, 0.08, 1.5), (ankle + 0.12, 0.08, 2.2), (waist - 0.06, 0.06, 1.2)], 0.0022, 7.7)
        wrinkles(M['Tee'], arm, [(waist + 0.04, 0.06, 1.4)], 0.0012, 4.2)
        # matt szövet (a normáltérkép a tükrözött UV-k miatt foltos lett, ezért geometriai redők vannak)
        for nm in ('Shirt', 'Pants', 'Tee', 'Cuff'):
            o = M.get(nm)
            for m in (o.data.materials if o else []):
                b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
                b.inputs['Roughness'].default_value = 0.9 if nm != 'Pants' else 0.82
        # export
        for o in sc.objects:
            o.hide_set(False); o.hide_render = False
        bpy.ops.object.select_all(action='SELECT')
        bpy.context.view_layer.objects.active = arm
        bpy.ops.export_scene.gltf(filepath=DST, export_format='GLB', use_selection=True, export_yup=True,
                                  export_apply=False, export_animations=False, export_image_format='JPEG',
                                  export_jpeg_quality=82, export_extras=False,
                                  export_meshopt_compression_enable=True, export_meshopt_extension='EXT_meshopt_compression')
        names = strip_names(DST)
        print('EXPORT', DST, os.path.getsize(DST) // 1024, 'KB', names)
        print({o.name: len(o.data.vertices) for o in sc.objects if o.type == 'MESH'})

run()
