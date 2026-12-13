# =====================================================================
#  APEX karakterek — „cuki" utómenet a kész char_*.glb-kre (detail.py után)
#  A csontváz és a csontnevek NEM változnak (az anims.glb, a ragdoll és a
#  kiegészítők így tovább működnek); csak a háló:
#   • chibi-arány: nagyobb fej (a Head csonthoz kötött csúcsok a fej
#     csuklópontja körül nagyítva, súllyal átmenetezve a nyaknál),
#     kicsit nagyobb kezek, vaskos, széles cipő;
#   • nagy, kifejező szemek (a szemek körüli arcrész „felfújva"),
#     csillanás a szemben, pirospozsgás arc;
#   • ruharészletek: gombsor, mellzseb (benne a toll), csillag- és
#     szívfolt a nadrágon, csillag a hátán, fehér cipőtalp, cipőfűző.
#  FONTOS: a böngésző (js/avatar3d/rig.js, CHIBI) a kiegészítőket ugyanezzel
#  a nagyítással teszi fel — ha itt változik, ott is kell.
#
#  Háttérben (export):
#    blender -b --factory-startup --python tools/blender/cute.py -- IN.glb OUT.glb [előnézet.png]
#  Látható Blenderben (új jelenet, export nélkül):
#    exec(open('tools/blender/cute.py').read(), {'ARGS': ['char_m.glb', 'char_f.glb'], '__name__': 'gui'})
# =====================================================================
import bpy, bmesh, sys, os, re, json, struct, math
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

S_HEAD = 1.58                 # fej nagyítása (rig.js: CHIBI.Head)
S_HAND = 1.12                 # kezek (rig.js: CHIBI.hand_*)
S_FOOT = 1.16                 # cipő vízszintesen (rig.js: CHIBI.foot_*)
EYE_K, EYE_R = 0.55, 0.060    # szem-felfújás erőssége és sugara (m, nagyítás után)
FINGERS = ('index', 'middle', 'pinky', 'ring', 'thumb')

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else globals().get('ARGS', [])
GUI = not bpy.app.background
MATS = {}   # csak a saját anyagaink (a felhasználó azonos nevű anyagaihoz nem nyúlunk)


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [(v / 12.92) if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]


def material(name, hexcol, rough=0.7, metal=0.0, emit=None, strength=0.0, alpha=1.0):
    m = MATS.get(name)
    if m: return m
    m = MATS[name] = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*lin(hexcol), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        for k in ('Emission Color', 'Emission'):
            if k in b.inputs: b.inputs[k].default_value = (*lin(emit), 1); break
        b.inputs['Emission Strength'].default_value = strength
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        try: m.surface_render_method = 'BLENDED'
        except Exception: pass
    m.diffuse_color = (*lin(hexcol), alpha)
    return m


def smooth01(x):
    x = max(0.0, min(1.0, x)); return x * x * (3 - 2 * x)


def gweights(o, pred):
    """csúcsonként a pred(csontnév) csoportok súlyösszege"""
    ids = {g.index for g in o.vertex_groups if pred(g.name)}
    if not ids: return None
    return [min(1.0, sum(e.weight for e in v.groups if e.group in ids)) for v in o.data.vertices]


def deform(o, f):
    """f(index, világ-pont) -> új világ-pont"""
    mw = o.matrix_world; mi = mw.inverted()
    for v in o.data.vertices:
        v.co = mi @ f(v.index, mw @ v.co)
    o.data.update()


def bvh(objs):
    bm = bmesh.new()
    for o in objs:
        t = bmesh.new(); t.from_mesh(o.data); t.transform(o.matrix_world)
        me = bpy.data.meshes.new('_t'); t.to_mesh(me); t.free(); bm.from_mesh(me); bpy.data.meshes.remove(me)
    tr = BVHTree.FromBMesh(bm); bm.free(); return tr


class Char:
    def __init__(self, objs, sc, tag):
        self.sc, self.tag = sc, tag
        self.arm = next(o for o in objs if o.type == 'ARMATURE')
        ico = [o for o in objs if o.type == 'MESH' and o.name.startswith('Icosphere')]
        objs = [o for o in objs if o not in ico]
        for o in ico: bpy.data.objects.remove(o, do_unlink=True)
        self.M = {re.sub(r'\.\d{3}$', '', o.name): o for o in objs if o.type == 'MESH'}
        a = self.arm
        self.B = {b.name: (a.matrix_world @ b.head_local, a.matrix_world @ b.tail_local) for b in a.data.bones}
        self.extras = []

    def skinned(self):
        return [o for o in self.M.values() if o.vertex_groups]

    # ------------------------------------------------ arányok
    def big_head(self):
        P = self.B['Head'][0]
        for o in self.skinned():
            w = gweights(o, lambda n: n == 'Head')
            if not w or max(w) < 0.01: continue
            deform(o, lambda i, p: P + (p - P) * (1 + (S_HEAD - 1) * w[i]))
        # szemközéppontok (a nagyított szemgolyók)
        e = self.M['Eyes']; mw = e.matrix_world
        pts = [mw @ v.co for v in e.data.vertices]
        L = [p for p in pts if p.x > 0]; R = [p for p in pts if p.x < 0]
        self.eyes = [sum(L, Vector()) / len(L), sum(R, Vector()) / len(R)]

    def big_eyes(self):
        for o in self.skinned():
            w = gweights(o, lambda n: n == 'Head')
            if not w: continue
            def f(i, p):
                if w[i] < 0.5: return p
                for c in self.eyes:
                    d = (p - c).length
                    if d < EYE_R:
                        k = EYE_K * (1 - (d / EYE_R) ** 2) ** 2
                        p = c + (p - c) * (1 + k)
                return p
            deform(o, f)

    def big_hands(self):
        for side in ('l', 'r'):
            P = self.B['hand_' + side][0]
            for o in self.skinned():
                w = gweights(o, lambda n: n == 'hand_' + side or (n.startswith(FINGERS) and n.endswith('_' + side)))
                if not w or max(w) < 0.01: continue
                deform(o, lambda i, p: P + (p - P) * (1 + (S_HAND - 1) * w[i]))

    def small_nose(self):
        """az orr (a két szem között, lejjebb) befelé, kisebbre húzva"""
        cL, cR = self.eyes
        mid = (cL + cR) / 2
        span = (cL - cR).length
        Q = Vector((0, mid.y + 0.012, mid.z - span * 0.75))   # az arc belsejében
        R = span * 0.95
        for o in self.skinned():
            w = gweights(o, lambda n: n == 'Head')
            if not w: continue
            def f(i, p):
                if w[i] < 0.5 or p.y > mid.y - 0.005: return p
                d = (p - Q).length
                if d >= R: return p
                k = 0.32 * (1 - (d / R) ** 2) ** 2
                return Q + (p - Q) * (1 - k)
            deform(o, f)

    def soft_skin(self):
        """puhább, rajzfilmes bőr: a karizmok simítva, a bőr normáltérképe le"""
        body = self.M['Body']
        w = gweights(body, lambda n: n.startswith(('upperarm', 'lowerarm')))
        bm = bmesh.new(); bm.from_mesh(body.data); bm.verts.ensure_lookup_table()
        vs = [v for v in bm.verts if w and w[v.index] > 0.6 and not v.is_boundary]
        for _ in range(10):
            bmesh.ops.smooth_vert(bm, verts=vs, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        bm.to_mesh(body.data); bm.free()
        for m in body.data.materials:
            nt = m.node_tree
            for n in [n for n in nt.nodes if n.type == 'NORMAL_MAP']:
                for l in list(n.outputs[0].links): nt.links.remove(l)
            b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
            for l in list(b.inputs['Roughness'].links): nt.links.remove(l)
            b.inputs['Roughness'].default_value = 0.62

    def chunky_shoes(self):
        bo = self.M['Boots']
        for side in ('l', 'r'):
            P = self.B['foot_' + side][0]
            w = gweights(bo, lambda n: n in ('foot_' + side, 'ball_' + side))
            def f(i, p):
                k = (S_FOOT - 1) * w[i] * smooth01((0.11 - p.z) / 0.05)
                q = P + (p - P) * (1 + k); q.z = p.z
                return q
            deform(bo, f)
        # vastag, kerekített fehér talp: a cipő alsó körvonalából kihúzva,
        # a csontsúlyokat a legközelebbi cipőcsúcstól kapja (hajlik a lábujjnál)
        from mathutils.kdtree import KDTree
        mw = bo.matrix_world
        pts = [(mw @ v.co, v.index) for v in bo.data.vertices]
        kd = KDTree(len(pts))
        for p, i in pts: kd.insert(p, i)
        kd.balance()
        bm = bmesh.new()
        for side in (1, -1):
            low = [p for p, _ in pts if p.z < 0.012 and p.x * side > 0]
            cx = sum(p.x for p in low) / len(low); cy = sum(p.y for p in low) / len(low)
            N = 36; ring = []
            for k in range(N):
                a = 2 * math.pi * k / N; d = Vector((math.cos(a), math.sin(a), 0))
                r = max(((p.x - cx) * d.x + (p.y - cy) * d.y) for p in low)
                ring.append((cx + d.x * (r + 0.007), cy + d.y * (r + 0.007)))
            layers = []
            for z, inset in ((-0.019, 0.004), (-0.012, 0.0), (0.016, 0.0), (0.024, 0.003)):
                lay = []
                for x, y in ring:
                    dx, dy = x - cx, y - cy; L = math.hypot(dx, dy) or 1
                    lay.append(bm.verts.new((x - dx / L * inset, y - dy / L * inset, z)))
                layers.append(lay)
            for a_, b_ in zip(layers, layers[1:]):
                for k in range(N):
                    j = (k + 1) % N; bm.faces.new((a_[k], a_[j], b_[j], b_[k]))
            bm.faces.new(list(reversed(layers[0]))); bm.faces.new(layers[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new('Sole'); bm.to_mesh(me); bm.free()
        for p in me.polygons: p.use_smooth = True
        so = bpy.data.objects.new('Sole', me); self.sc.collection.objects.link(so)
        me.materials.append(material('Sole', '#f6f1e7', 0.6))
        names = {g.index: g.name for g in bo.vertex_groups}
        groups = {}
        for v in me.vertices:
            _, i, _ = kd.find(v.co)
            for e in bo.data.vertices[i].groups:
                nm = names[e.group]
                g = groups.get(nm) or so.vertex_groups.new(name=nm); groups[nm] = g
                g.add([v.index], e.weight, 'REPLACE')
        so.parent = self.arm
        md = so.modifiers.new('Armature', 'ARMATURE'); md.object = self.arm
        self.M['Sole'] = so

    # ------------------------------------------------ apró részletek (csonthoz kötve)
    def stick(self, name, shape, at, direc, size, mt, bone, targets, depth=0.004, lift=0.0015, spin=0.0):
        """at: a sugár kiinduló pontja (világ), direc: iránya; a felületre ül, a normál mentén"""
        tr = bvh(targets)
        hit = tr.ray_cast(Vector(at), Vector(direc).normalized(), 2.0)
        if hit[0] is None:
            print('nincs találat', name); return None
        loc, nor = hit[0], hit[1].normalized()
        if nor.dot(Vector(direc)) > 0: nor = -nor
        bm = bmesh.new()
        if shape == 'disc':
            bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=1, radius2=1, depth=1)
            for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.z * depth, v.co.y * size[1]))
        elif shape in ('star', 'heart'):
            pts = []
            if shape == 'star':
                for k in range(10):
                    a = math.pi / 2 + k * math.pi / 5; r = size[0] if k % 2 == 0 else size[0] * 0.45
                    pts.append((math.cos(a) * r, math.sin(a) * r))
            else:
                for k in range(28):
                    t = k / 28 * 2 * math.pi
                    x = 16 * math.sin(t) ** 3; y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
                    pts.append((x / 17 * size[0], y / 17 * size[0]))
            a_ = [bm.verts.new((x, 0, z)) for x, z in pts]
            b_ = [bm.verts.new((x, -depth, z)) for x, z in pts]
            bm.faces.new(a_); bm.faces.new(list(reversed(b_)))
            n = len(pts)
            for i in range(n):
                j = (i + 1) % n; bm.faces.new((a_[i], a_[j], b_[j], b_[i]))
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        elif shape == 'ball':
            bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=1)
            for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * depth, v.co.z * size[1]))
        else:
            bmesh.ops.create_cube(bm, size=1)
            for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * depth, v.co.z * size[1]))
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(min(size), depth) * 0.3, segments=2, affect='EDGES', clamp_overlap=True)
        mesh = bpy.data.meshes.new(name); bm.to_mesh(mesh); bm.free()
        for p in mesh.polygons: p.use_smooth = shape == 'ball'
        o = bpy.data.objects.new(name, mesh); self.sc.collection.objects.link(o)
        mesh.materials.append(mt)
        rot = Vector((0, -1, 0)).rotation_difference(nor).to_matrix().to_4x4() @ Matrix.Rotation(spin, 4, 'Y')
        o.parent = self.arm; o.parent_type = 'BONE'; o.parent_bone = bone
        self.sc.view_layers[0].update()
        o.matrix_world = Matrix.Translation(loc + nor * lift) @ rot
        self.extras.append(o)
        return o

    def paint_blush(self):
        """pirospozsgás arc: a bőrre festett csúcsszín (COLOR_0), lágy széllel.
        A böngésző a csúcsszínnel szorozza a bőr textúráját → bármilyen bőrszínen jó."""
        body = self.M['Body']; me = body.data; mw = body.matrix_world
        span = (self.eyes[0] - self.eyes[1]).length
        cheeks = [Vector((c.x + math.copysign(span * 0.42, c.x), c.y, c.z - span * 0.78)) for c in self.eyes]
        R = span * 0.42
        # a glTF-ből jövő (fehér) csúcsszínbe szorozzuk bele; ha nincs, újat készítünk
        attr = me.color_attributes.active_color or me.color_attributes.new('Col', 'BYTE_COLOR', 'POINT')
        def tint(i, col):
            p = mw @ me.vertices[i].co; k = 0.0
            if p.y < self.eyes[0].y + 0.01:
                for c in cheeks:
                    d = Vector((p.x - c.x, 0, (p.z - c.z) * 1.35)).length
                    k = max(k, 0.85 * smooth01(1 - d / R))
            return (col[0] * (1 + (pink[0] - 1) * k), col[1] * (1 + (pink[1] - 1) * k), col[2] * (1 + (pink[2] - 1) * k), col[3])
        pink = (1.0, 0.56, 0.62)
        if attr.domain == 'POINT':
            for i, d in enumerate(attr.data): d.color = tint(i, tuple(d.color))
        else:
            for l in me.loops: attr.data[l.index].color = tint(l.vertex_index, tuple(attr.data[l.index].color))
        me.color_attributes.active_color = attr
        print('pír:', attr.name, attr.domain, len(me.materials))

    def face(self):
        body = [self.M['Body']]
        spark = material('Sparkle', '#ffffff', 0.2, emit='#ffffff', strength=2.5)
        self.paint_blush()
        for c, sx in zip(self.eyes, (1, -1)):
            # csillanás a szemben (felül, kifelé)
            self.stick('Sparkle', 'ball', (c.x + sx * 0.006, c.y - 0.3, c.z + 0.0015), (0, 1, 0), (0.0052, 0.0052), spark, 'Head', [self.M['Eyes']], depth=0.0016, lift=0.0006)
            self.stick('Sparkle', 'ball', (c.x - sx * 0.005, c.y - 0.3, c.z - 0.0045), (0, 1, 0), (0.0026, 0.0026), spark, 'Head', [self.M['Eyes']], depth=0.001, lift=0.0006)

    def clothes(self):
        g = self.tag; B = self.B
        shirt = [self.M[n] for n in ('Shirt', 'Collar') if n in self.M]
        neck = B['neck_01'][0].z
        chest = B['spine_03'][0].z + (0.06 if g == 'm' else 0.03)
        chest_top = neck - 0.02
        waist = B['pelvis'][0].z + (0.085 if g == 'm' else 0.075)
        bone_at = lambda z: 'spine_03' if z > B['spine_03'][0].z else 'spine_02' if z > B['spine_02'][0].z else 'spine_01'
        btn = material('Button', '#fff4dc', 0.35)
        # gombsor a nyitott ing bal szélén
        for k in range(5):
            z = waist + 0.04 + k * (chest_top - 0.05 - waist - 0.04) / 4
            w = 0.035 + 0.045 * max(0, min(1, (chest_top - z) / 0.12))
            self.stick('Button', 'disc', (w + 0.016, -0.5, z), (0, 1, 0), (0.0085, 0.0085), btn, bone_at(z), shirt, depth=0.004)
        # mellzseb fedővel (a toll ebben van)
        pocket = material('Pocket', '#93b977', 0.86)
        self.stick('Pocket', 'box', (0.11, -0.5, chest - 0.012), (0, 1, 0), (0.085, 0.085), pocket, 'spine_03', shirt, depth=0.004)
        self.stick('PocketFlap', 'box', (0.11, -0.5, chest + 0.028), (0, 1, 0), (0.092, 0.026), material('PocketFlap', '#7fa565', 0.86), 'spine_03', shirt, depth=0.006, lift=0.004)
        self.stick('Button', 'disc', (0.11, -0.5, chest + 0.022), (0, 1, 0), (0.007, 0.007), btn, 'spine_03', shirt, depth=0.004, lift=0.008)
        # csillag a hátán
        self.stick('BackStar', 'star', (0, 0.5, chest - 0.02), (0, -1, 0), (0.07,), material('PatchYellow', '#ffcf3a', 0.7), 'spine_03', shirt, depth=0.003)
        # foltok a nadrágon: csillag a bal, szív a jobb combon
        pants = [self.M['Pants']]
        for side, shape, mt, sz in (('l', 'star', material('PatchYellow', '#ffcf3a', 0.7), 0.042), ('r', 'heart', material('PatchPink', '#ff6f9f', 0.7), 0.036)):
            h, t = B['thigh_' + side]
            p = h.lerp(t, 0.62)
            self.stick('Patch', shape, (p.x, -0.5, p.z), (0, 1, 0), (sz,), mt, 'thigh_' + side, pants, depth=0.003, spin=0.25 if side == 'l' else -0.15)
        # cipőfűző: három fehér pánt a lábfej tetején
        lace = material('Lace', '#ffffff', 0.5)
        for side in ('l', 'r'):
            f0, f1 = B['foot_' + side]
            for k in range(3):
                p = f0.lerp(f1, 0.35 + k * 0.14)
                self.stick('Lace', 'box', (p.x, p.y, 0.5), (0, 0, -1), (0.052, 0.007), lace, 'foot_' + side, [self.M['Boots']], depth=0.005, spin=0.0)
        # nadrág: kicsit játékosabb, kékes árnyalat
        for nm, col in (('Pants', '#44558f'), ('Cuff', '#5a6cb0')):
            o = self.M.get(nm)
            for m in (o.data.materials if o else []):
                b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
                for l in list(b.inputs['Base Color'].links): m.node_tree.links.remove(l)
                b.inputs['Base Color'].default_value = (*lin(col), 1); m.diffuse_color = (*lin(col), 1)

    def run(self):
        self.big_head(); self.big_eyes(); self.soft_skin(); self.big_hands(); self.chunky_shoes()
        self.face(); self.clothes()
        return self


def strip_names(path):
    d = bytearray(open(path, 'rb').read())
    n = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20 + n])
    for m in j.get('materials', []):
        if not m['name'].startswith('Hair'):
            m['name'] = re.sub(r'\.\d{3}$', '', m['name'])
    s = json.dumps(j, separators=(',', ':')).encode()
    s += b' ' * ((4 - len(s) % 4) % 4)
    out = d[:12] + struct.pack('<I', len(s)) + b'JSON' + s + d[20 + n:]
    out[8:12] = struct.pack('<I', len(out))
    open(path, 'wb').write(out)


def import_into(sc, path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in before]


def preview(sc, path):
    for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT', 'BLENDER_WORKBENCH'):
        try: sc.render.engine = eng; break
        except TypeError: pass
    sc.render.resolution_x, sc.render.resolution_y = 700, 900
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.55, .6, .7, 1); bg.inputs[1].default_value = 1.0
    ld = bpy.data.lights.new('sun', 'SUN'); ld.energy = 3.5
    lo = bpy.data.objects.new('sun', ld); lo.rotation_euler = (math.radians(50), 0, math.radians(25)); sc.collection.objects.link(lo)
    cd = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', cd); sc.collection.objects.link(cam); sc.camera = cam
    for tag, loc, tgt, lens in (('full', (0.9, -3.6, 1.1), (0, 0, 0.95), 50), ('face', (0.12, -0.9, 1.75), (0, 0, 1.7), 85), ('back', (-0.8, 3.4, 1.1), (0, 0, 0.95), 50)):
        cd.lens = lens; cam.location = loc
        cam.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = path.replace('.png', f'_{tag}.png'); bpy.ops.render.render(write_still=True)


if not GUI:
    SRC, DST = argv[0], argv[1]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    tag = 'f' if os.path.basename(SRC).startswith('char_f') else 'm'
    c = Char(import_into(sc, SRC), sc, tag).run()
    if len(argv) > 2:
        for o in sc.objects:
            if o.name.startswith('Hair_'): o.hide_render = o.name not in (('Hair_SimpleParted',) if tag == 'm' else ('Hair_Long',))
        preview(sc, argv[2])
    for o in sc.objects: o.hide_set(False); o.hide_render = False
    bpy.ops.object.select_all(action='SELECT')
    bpy.context.view_layer.objects.active = c.arm
    bpy.ops.export_scene.gltf(filepath=DST, export_format='GLB', use_selection=True, export_yup=True,
                              export_apply=False, export_animations=False, export_image_format='JPEG',
                              export_jpeg_quality=82, export_extras=False, export_lights=False, export_cameras=False,
                              export_meshopt_compression_enable=True, export_meshopt_extension='EXT_meshopt_compression')
    strip_names(DST)
    print('EXPORT', DST, os.path.getsize(DST) // 1024, 'KB', len(c.extras), 'extra')

if GUI:
    # látható Blender: új jelenet, a két karakter egymás mellett; export nélkül
    win = bpy.context.window_manager.windows[0]
    sc = bpy.data.scenes.get('Cuki karakterek')
    if sc:
        for o in list(sc.objects): bpy.data.objects.remove(o, do_unlink=True)
    else:
        sc = bpy.data.scenes.new('Cuki karakterek')
    win.scene = sc
    for k, path in enumerate(argv):
        MATS.clear()
        with bpy.context.temp_override(window=win, scene=sc, view_layer=sc.view_layers[0]):
            objs = import_into(sc, path)
        tag = 'f' if os.path.basename(path).startswith('char_f') else 'm'
        c = Char(objs, sc, tag).run()
        for nm, o in c.M.items():
            if nm.startswith('Hair_'):
                o.hide_set(nm not in (('Hair_SimpleParted',) if tag == 'm' else ('Hair_Long',)))
        c.arm.location.x += (k - (len(argv) - 1) / 2) * 1.9
        for o in sc.objects: o.select_set(False)
    for ar in win.screen.areas:
        if ar.type == 'VIEW_3D':
            ar.spaces[0].shading.type = 'MATERIAL'
            r3 = ar.spaces[0].region_3d
            r3.view_location = (0, 0, 1.0); r3.view_distance = 5.5
            r3.view_rotation = Euler((math.radians(82), 0, math.radians(12))).to_quaternion()
            ar.spaces[0].overlay.show_bones = False
    print('KÉSZ: Cuki karakterek jelenet')
