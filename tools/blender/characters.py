# =====================================================================
#  APEX 3D karakterek — Quaternius „Universal Base Characters" (CC0)
#  alaptestekből: gyári munkaruha (zsályazöld ing nyitva, fekete póló,
#  fekete nadrág felhajtott szárral, öv, bakancs, kitűző, ESD-háromszög,
#  toll) a felhasználó által küldött kép alapján, + 6 frizura.
#  Az animációk a Quaternius „Universal Animation Library" 1 és 2-ből
#  (CC0) jönnek, külön fájlba (assets/models/anims.glb), mert a csontváz
#  mindkét nemnél ugyanaz.
#
#  Futtatás (a CC0 csomagok kicsomagolt mappájával):
#    blender -b --factory-startup --python tools/blender/characters.py -- SRC OUTDIR [PREVIEWDIR]
#  SRC alatt: ubc/Universal Base Characters[Standard]/…,
#             ual/Universal Animation Library[Standard]/…,
#             ual2/Universal Animation Library 2[Standard]/…
#  Letöltés: quaternius.itch.io/universal-base-characters,
#            /universal-animation-library, /universal-animation-library-2
# =====================================================================
import bpy, bmesh, sys, os, math
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else globals().get('ARGS', [])
SRC, OUT = argv[0], argv[1]
PREV = argv[2] if len(argv) > 2 else None
UBC = os.path.join(SRC, 'ubc', 'Universal Base Characters[Standard]')
BASE = os.path.join(UBC, 'Base Characters', 'Godot - UE')
TEX = os.path.join(UBC, 'Base Characters', 'Textures')
HAIR = os.path.join(UBC, 'Hairstyles', 'Rigged to Head Bone', 'glTF (Godot -Unreal)')
UAL1 = os.path.join(SRC, 'ual', 'Universal Animation Library[Standard]', 'Unreal-Godot', 'UAL1_Standard.glb')
UAL2 = os.path.join(SRC, 'ual2', 'Universal Animation Library 2[Standard]', 'Unreal-Godot', 'UAL2_Standard.glb')

HAIRS = ['SimpleParted', 'Buzzed', 'Long', 'Buns', 'BuzzedFemale', 'Beard']
CLIPS = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Jump_Start', 'Jump_Loop', 'Jump_Land',
         'Roll', 'Crouch_Idle_Loop', 'Crouch_Fwd_Loop', 'Dance_Loop', 'Sitting_Idle_Loop', 'Sitting_Enter',
         'Idle_Talking_Loop', 'Punch_Jab', 'Punch_Cross', 'Interact', 'Hit_Chest', 'Swim_Idle_Loop',
         # UAL2
         'Slide_Start', 'Slide_Loop', 'Slide_Exit', 'NinjaJump_Start', 'NinjaJump_Idle_Loop', 'NinjaJump_Land',
         'ClimbUp_1m', 'Sword_Dash', 'Idle_FoldArms_Loop', 'Yes', 'Idle_No_Loop', 'Hit_Knockback', 'Shield_Dash']


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [(v / 12.92) if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]


def material(name, hexcol, rough=0.8, metal=0.0, sheen=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*lin(hexcol), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    m.diffuse_color = (*lin(hexcol), 1)
    return m


def clean_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_gltf(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in before]


# ------------------------------------------------------------------ ruhák
def build_clothes(body, arm, g):
    """A test csúcsait a domináns csont szerint régiókra osztjuk, a régiókból
    kifelé tolt héjakat (ruhadarabokat) készítünk, a takart testrészt töröljük."""
    me = body.data
    mw = body.matrix_world
    names = {vg.index: vg.name for vg in body.vertex_groups}
    bones = {b.name: (arm.matrix_world @ b.head_local, arm.matrix_world @ b.tail_local) for b in arm.data.bones}
    H = max((mw @ v.co).z for v in me.vertices)
    pel = bones['pelvis'][0].z
    waist = pel + (0.085 if g == 'm' else 0.075)
    hem = waist - 0.055
    boot_top = 0.155 * H
    # előre néző tengely: az orr a fej legelőrébb pontja
    FRONT = 1 if (bones['ball_l'][0].y - bones['foot_l'][0].y) > 0 else -1
    region = {}
    for v in me.vertices:
        p = mw @ v.co
        if not v.groups:
            region[v.index] = 'skin'; continue
        b = names[max(v.groups, key=lambda x: x.weight).group]
        r = 'skin'
        if b in ('spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'clavicle_r'):
            r = 'torso'
        elif b.startswith('upperarm'):
            h, t = bones[b]
            d = (t - h); tt = (p - h).dot(d) / d.length_squared
            r = 'sleeve' if tt < 0.58 else 'skin'
        elif b == 'pelvis':
            r = 'hips'
        elif b.startswith('thigh'):
            r = 'leg'
        elif b.startswith('calf'):
            r = 'boot' if p.z < boot_top else 'leg'
        elif b.startswith('foot') or b.startswith('ball'):
            r = 'boot'
        if r == 'torso' and p.z < waist: r = 'hips'
        if r in ('hips',) and p.z > waist: r = 'torso'
        region[v.index] = r

    bm0 = bmesh.new(); bm0.from_mesh(me)
    pos = {v.index: mw @ v.co for v in bm0.verts}

    def face_set(pred):
        return {f.index for f in bm0.faces if pred(f)}

    def allin(f, regs, zmin=-9, zmax=9):
        return all(region[v.index] in regs and zmin <= pos[v.index].z <= zmax for v in f.verts)

    def front_open(f):
        c = sum((pos[v.index] for v in f.verts), Vector()) / len(f.verts)
        chest_top = bones['neck_01'][0].z - 0.02
        w = 0.035 + 0.045 * max(0, min(1, (chest_top - c.z) / 0.12))
        return c.y * FRONT > 0.02 and abs(c.x) < w and c.z > hem - 0.01

    sets = {
        'Tee': face_set(lambda f: allin(f, ('torso', 'hips'), zmin=waist - 0.04)),
        'Shirt': face_set(lambda f: allin(f, ('torso', 'sleeve', 'hips'), zmin=hem) and not front_open(f)),
        'Pants': face_set(lambda f: allin(f, ('torso', 'hips', 'leg', 'boot'), zmin=boot_top - 0.05, zmax=waist + 0.004)),
        'Cuff': face_set(lambda f: allin(f, ('leg', 'boot'), zmin=boot_top - 0.01, zmax=boot_top + 0.065)),
        'Boots': face_set(lambda f: allin(f, ('boot', 'leg'), zmax=boot_top + 0.012)),
        'Collar': face_set(lambda f: allin(f, ('torso',), zmin=bones['neck_01'][0].z - 0.05) and not front_open(f)),
    }
    spec = {  # név: (kifelé tolás, vastagság, anyag)
        'Tee': (0.0045, 0.0, material('Tee', '#151517', 0.9)),
        'Pants': (0.0065, 0.0, material('Pants', '#1b1b1f', 0.78)),
        'Shirt': (0.0135, 0.005, material('Shirt', '#a3c487', 0.86)),
        'Collar': (0.0215, 0.006, material('Shirt', '#a3c487', 0.86)),
        'Cuff': (0.0165, 0.006, material('Cuff', '#232328', 0.8)),
        'Boots': (0.0125, 0.0, material('Boots', '#0f0f11', 0.42)),
    }
    shells = []
    for nm, (off, thick, mt) in spec.items():
        keep = sets[nm]
        if not keep: continue
        o = body.copy(); o.data = body.data.copy(); o.name = nm
        bpy.context.scene.collection.objects.link(o)
        bm = bmesh.new(); bm.from_mesh(o.data)
        bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index not in keep], context='FACES')
        bm.normal_update()
        for v in bm.verts:
            v.co += v.normal * off
        if nm == 'Boots':  # a lábujjakat egybesimítjuk: zárt bakancsorr, vastag talp
            dl = bm.verts.layers.deform.active
            toe_ids = {i for i, n in names.items() if n.startswith('ball')}
            low = [v for v in bm.verts if dl and any(k in toe_ids and w > 0.15 for k, w in v[dl].items()) and not v.is_boundary]
            for _ in range(40):
                bmesh.ops.smooth_vert(bm, verts=low, factor=0.8, use_axis_x=True, use_axis_y=True, use_axis_z=True)
            bm.normal_update()
            for v in low: v.co += v.normal * 0.006
        if nm in ('Shirt', 'Collar'):
            chest_top = bones['neck_01'][0].z - 0.02
            for v in bm.verts:
                if not v.is_boundary: continue
                p = mw @ v.co
                if p.y * FRONT > 0.02 and p.z > hem + 0.01 and abs(p.x) < 0.14:
                    w = 0.035 + 0.045 * max(0, min(1, (chest_top - p.z) / 0.12))
                    p.x = math.copysign(w, p.x if abs(p.x) > 1e-4 else 1)
                    v.co = mw.inverted() @ p
        bm.to_mesh(o.data); bm.free()
        o.data.materials.clear(); o.data.materials.append(mt)
        if o.data.has_custom_normals:
            with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o]):
                try: bpy.ops.mesh.customdata_custom_splitnormals_clear()
                except Exception: pass
        for p in o.data.polygons: p.use_smooth = True
        if thick:
            md = o.modifiers.new('sol', 'SOLIDIFY'); md.thickness = thick; md.offset = -1; md.use_rim = True
            # a solidify legyen az armature ELŐTT
            while o.modifiers.find('sol') > 0:
                with bpy.context.temp_override(object=o): bpy.ops.object.modifier_move_up(modifier='sol')
            with bpy.context.temp_override(object=o, active_object=o):
                bpy.ops.object.modifier_apply(modifier='sol')
        shells.append(o)

    # öv: a derékvonal mentén mért keresztmetszetből húzott szalag
    ring = [mw @ v.co for v in me.vertices if abs((mw @ v.co).z - (waist - 0.012)) < 0.012]
    cx = sum(p.x for p in ring) / len(ring); cy = sum(p.y for p in ring) / len(ring)
    N = 40; rad = []
    for i in range(N):
        a = 2 * math.pi * i / N; d = Vector((math.cos(a), math.sin(a), 0))
        best = max((((p.x - cx) * d.x + (p.y - cy) * d.y) for p in ring if abs(math.atan2(p.y - cy, p.x - cx) - a + math.pi) % (2 * math.pi) - math.pi < 0.25 or True), default=0.15)
        cand = [p for p in ring if abs(((math.atan2(p.y - cy, p.x - cx) - a + math.pi) % (2 * math.pi)) - math.pi) < 0.2]
        r = max((math.hypot(p.x - cx, p.y - cy) for p in cand), default=best)
        rad.append(r + 0.019)
    bm = bmesh.new(); vs = []
    for z in (waist - 0.035, waist + 0.006):
        vs.append([bm.verts.new((cx + math.cos(2 * math.pi * i / N) * rad[i], cy + math.sin(2 * math.pi * i / N) * rad[i], z)) for i in range(N)])
    for i in range(N):
        j = (i + 1) % N; bm.faces.new((vs[0][i], vs[0][j], vs[1][j], vs[1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm_me = bpy.data.meshes.new('Belt'); bm.to_mesh(bm_me); bm.free()
    belt = bpy.data.objects.new('Belt', bm_me); bpy.context.scene.collection.objects.link(belt)
    bm_me.materials.append(material('Belt', '#2b1f17', 0.5))
    vg = belt.vertex_groups.new(name='pelvis'); vg.add(list(range(len(bm_me.vertices))), 1.0, 'REPLACE')
    sol = belt.modifiers.new('sol', 'SOLIDIFY'); sol.thickness = 0.006; sol.offset = 0
    with bpy.context.temp_override(object=belt, active_object=belt): bpy.ops.object.modifier_apply(modifier='sol')
    for p in bm_me.polygons: p.use_smooth = True
    belt.parent = arm; belt.matrix_world = Matrix.Identity(4)
    am = belt.modifiers.new('Armature', 'ARMATURE'); am.object = arm
    shells.append(belt)

    # a ruhák alatt teljesen takart testrészt töröljük (egy sor csúcs ráhagyással)
    covered = set().union(sets['Tee'], sets['Shirt'], sets['Pants'], sets['Boots'])
    border = set()
    for f in bm0.faces:
        if f.index not in covered:
            border.update(v.index for v in f.verts)
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    dele = [f for f in bm.faces if f.index in covered and not any(v.index in border for v in f.verts)]
    bmesh.ops.delete(bm, geom=dele, context='FACES')
    bm.to_mesh(me); bm.free(); bm0.free()

    # ---- apró részletek a mellkason / ujjon (csonthoz kötve)
    shirt = next(o for o in shells if o.name == 'Shirt')
    dg = bpy.context.evaluated_depsgraph_get()

    def stick(name, at_x, at_z, size, mt, bone, shape='box', side_dir=None, depth=0.004, top=False, target=None):
        tg = target or shirt
        origin = Vector((at_x, FRONT * 1.0, at_z)); direc = Vector((0, -FRONT, 0))
        if top:  # felülről lefelé (T-pózban a felkar teteje)
            origin = Vector((at_x, 0.0, at_z)); direc = Vector((0, 0, -1))
        if side_dir is not None:
            origin = Vector((side_dir * 1.0, at_x, at_z)); direc = Vector((-side_dir, 0, 0))
        hit, loc, nor, *_ = tg.ray_cast(tg.matrix_world.inverted() @ origin, tg.matrix_world.inverted().to_3x3() @ direc, depsgraph=dg)
        if not hit: print('nincs találat', name); return None
        loc = tg.matrix_world @ loc; nor = (tg.matrix_world.to_3x3() @ nor).normalized()
        bm = bmesh.new()
        if shape == 'tri':
            s = size[0]
            vs = [bm.verts.new((x, 0, z)) for x, z in ((-s / 2, -s * .43), (s / 2, -s * .43), (0, s * .43))]
            f = bm.faces.new(vs)
            ext = bmesh.ops.extrude_face_region(bm, geom=[f])
            for v in [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]: v.co.y -= depth
        elif shape == 'cyl':
            bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=size[0], radius2=size[0], depth=size[1])
        else:
            bmesh.ops.create_cube(bm, size=1)
            for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * depth, v.co.z * size[1]))
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(size) * 0.2, segments=2, affect='EDGES')
        mesh = bpy.data.meshes.new(name); bm.to_mesh(mesh); bm.free()
        o = bpy.data.objects.new(name, mesh); bpy.context.scene.collection.objects.link(o)
        mesh.materials.append(mt)
        rot = Vector((0, -1, 0)).rotation_difference(nor).to_matrix().to_4x4()
        if shape == 'cyl': rot = Matrix.Identity(4)
        M = Matrix.Translation(loc + nor * 0.0015) @ rot
        o.parent = arm; o.parent_type = 'BONE'; o.parent_bone = bone
        bpy.context.view_layer.update()
        o.matrix_world = M
        return o

    side = 1 if g == 'm' else 1
    chest = bones['spine_03'][0].z + (0.06 if g == 'm' else 0.03)
    extras = []
    badge = stick('Badge', -0.10 * side, chest, (0.06, 0.042), material('Badge', '#1d58c9', 0.45), 'spine_03', depth=0.005)
    logo = stick('BadgeLogo', -0.10 * side, chest + 0.002, (0.03, 0.012), material('BadgeLogo', '#f4f6ff', 0.5), 'spine_03', depth=0.0075)
    pen_x = 0.11
    pen = stick('Pen', pen_x, chest + 0.035, (0.0065, 0.11), material('Pen', '#1a2fa8', 0.35, 0.2), 'spine_03', shape='cyl')
    if pen: pen.location.z += 0  # a tollat a zsebbe ültetjük
    ua = bones['upperarm_l']
    mid = ua[0].lerp(ua[1], 0.3)
    esd = stick('ESD', mid.x, mid.z + 1.0, (0.05,), material('Esd', '#f5c400', 0.5), 'upperarm_l', shape='tri', side_dir=None, top=True)
    for o in (badge, logo, pen, esd):
        if o: extras.append(o)
    # övcsat
    buckle = stick('Buckle', 0.0, waist - 0.015, (0.05, 0.035), material('Buckle', '#b9bcc4', 0.3, 0.9), 'pelvis', depth=0.008, target=next(o for o in shells if o.name == 'Belt'))
    if buckle: extras.append(buckle)
    return shells + extras


# ------------------------------------------------------------------ egy nem
def build_character(g):
    clean_scene()
    src = os.path.join(BASE, f"Superhero_{'Male' if g == 'm' else 'Female'}_FullBody.gltf")
    objs = import_gltf(src)
    arm = next(o for o in objs if o.type == 'ARMATURE')
    for o in objs:
        if o.type == 'MESH' and o.name.startswith('Icosphere'): bpy.data.objects.remove(o, do_unlink=True)
    body = next(o for o in bpy.data.objects if o.type == 'MESH' and o.name.lower().startswith('superhero'))
    body.name = 'Body'
    # világos bőr-textúra (a szín a weben szorozható → bármilyen bőrszín)
    light = os.path.join(TEX, 'T_Superhero_Male_Ligh.png' if g == 'm' else 'T_Superhero_Female_Light_BaseColor.png')
    for m in body.data.materials:
        m.name = 'Skin'
        for n in m.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image and ('Dark' in n.image.name or 'Dark' in (n.image.filepath or '')):
                n.image = bpy.data.images.load(light)
    for o in bpy.data.objects:
        if o.type == 'MESH' and o.name.startswith('Eyebrows'): o.name = 'Brows'
        if o.type == 'MESH' and o.name.startswith('Eyes'): o.name = 'Eyes'
    # frizurák: a saját csontvázukat lecseréljük a karakterére
    for h in HAIRS:
        new = import_gltf(os.path.join(HAIR, f'Hair_{h}.gltf'))
        hm = next(o for o in new if o.type == 'MESH')
        for o in new:
            if o is hm: continue
            bpy.data.objects.remove(o, do_unlink=True)
        mw = hm.matrix_world.copy()
        hm.parent = arm; hm.matrix_world = mw
        md = next((m for m in hm.modifiers if m.type == 'ARMATURE'), None) or hm.modifiers.new('Armature', 'ARMATURE')
        md.object = arm
        hm.name = 'Hair_' + h
        for m in hm.data.materials: m.name = 'Hair'
    clothes = build_clothes(body, arm, g)
    # textúrák kicsinyítése (web)
    for img in bpy.data.images:
        if img.size[0] > 1024:
            n = 512 if ('Rough' in img.name) else 1024
            img.scale(n, n)
    return arm, clothes


def export(path, objs, anims=False):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    kw = dict(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
              export_animations=anims, export_image_format='JPEG', export_jpeg_quality=82, export_extras=False)
    if anims:
        kw.update(export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_frame_step=1,
                  export_optimize_animation_size=True, export_anim_single_armature=True, export_def_bones=False)
    bpy.ops.export_scene.gltf(**kw)
    print('EXPORT', path, os.path.getsize(path) // 1024, 'KB')


def preview(name, arm):
    if not PREV: return
    show = ('Hair_SimpleParted', 'Hair_Beard') if name.endswith('m') else ('Hair_Long',)
    for o in bpy.data.objects:
        if o.name.startswith('Hair_'): o.hide_render = o.name not in show
    sc = bpy.context.scene
    try: sc.render.engine = 'BLENDER_EEVEE'
    except TypeError:
        try: sc.render.engine = 'BLENDER_EEVEE_NEXT'
        except TypeError: pass
    sc.render.resolution_x, sc.render.resolution_y = 900, 1100
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (0.32, 0.33, 0.36, 1); bg.inputs[1].default_value = 1.0
    for rot, en in (((math.radians(50), 0, math.radians(30)), 3.2), ((math.radians(60), 0, math.radians(-140)), 1.5)):
        ld = bpy.data.lights.new('sun', 'SUN'); ld.energy = en
        lo = bpy.data.objects.new('sun', ld); lo.rotation_euler = rot; sc.collection.objects.link(lo)
    cd = bpy.data.cameras.new('cam'); cd.lens = 55
    cam = bpy.data.objects.new('cam', cd); sc.collection.objects.link(cam); sc.camera = cam
    for tag, ang in (('front', 0), ('q', 35), ('back', 180), ('waist', 20), ('feet', 30)):
        a = math.radians(ang)
        cd.lens = 55 if tag in ('front', 'q', 'back') else 140
        z = {'waist': 1.0, 'feet': 0.18}.get(tag, 1.0)
        cam.location = (math.sin(a) * 3.6 * -1, -math.cos(a) * 3.6, z)
        cam.rotation_euler = (math.radians(88), 0, -a)
        sc.render.filepath = os.path.join(PREV, f'{name}_{tag}.png')
        bpy.ops.render.render(write_still=True)


os.makedirs(OUT, exist_ok=True)
for g in ('m', 'f'):
    arm, clothes = build_character(g)
    keep = [arm] + [o for o in bpy.data.objects if o.type == 'MESH']
    # alap-póz az előnézethez: Idle első kocka
    preview('char_' + g, arm)
    export(os.path.join(OUT, f'char_{g}.glb'), keep)

# ------------------------------------------------------------------ animációk
clean_scene()
o1 = import_gltf(UAL1)
arm = next(o for o in o1 if o.type == 'ARMATURE')
o2 = import_gltf(UAL2)
for o in list(bpy.data.objects):
    if o is not arm: bpy.data.objects.remove(o, do_unlink=True)
keep = set(CLIPS)
for a in list(bpy.data.actions):
    base = a.name.split('.')[0]
    if base not in keep or (a.name != base and base in [x.name for x in bpy.data.actions]):
        bpy.data.actions.remove(a)
for a in bpy.data.actions:
    a.use_fake_user = True
print('ANIMS', sorted(a.name for a in bpy.data.actions))
# minden akciót NLA-sávba teszünk, így az exportáló mindet felveszi
ad = arm.animation_data or arm.animation_data_create()
for tr in list(ad.nla_tracks): ad.nla_tracks.remove(tr)
for a in bpy.data.actions:
    tr = ad.nla_tracks.new(); tr.name = a.name
    st = tr.strips.new(a.name, int(a.frame_range[0]), a)
    tr.mute = False
ad.action = None
export(os.path.join(OUT, 'anims.glb'), [arm], anims=True)
