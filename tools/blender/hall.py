# =====================================================================
#  APEX CSARNOK — zárt gyártócsarnok a közös „hangout" térhez
#  (a gyári fotó alapján: forrasztó-kemence, alumínium szállítószalagok,
#  kék élű polcrendszer, spirálkorcolt légcsatornák, vörös gerendák,
#  kábeltálcák, pöttyös epoxi padló) + pihenősarok, tánctér, parkour.
#  Futtatás: blender -b --factory-startup --python tools/blender/hall.py -- <kimenet.glb> [előnézet.png]
#
#  COL_* nevű dobozok = ütközők (a böngészőben láthatatlanok).
#  Különleges anyagok, amiket a Three.js tölt ki: Floor (pöttyös textúra),
#  Screen (élő kijelző), Dance (villogó tánctér), Label_* (feliratok).
# =====================================================================
import sys, os, math, random
sys.path.append(os.path.dirname(__file__))
from lib import *
import lib
import bpy, bmesh
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else globals().get('ARGS', [])
OUT = argv[0] if argv else 'hall.glb'
PREV = argv[1] if len(argv) > 1 else None
random.seed(3)
reset('Csarnok')

HX, HY, HZ = 22.0, 15.0, 8.5          # fél-szélesség, fél-mélység, magasság
FLOOR = mat('Floor', '#d9d6cf', rough=.55)
WALL = mat('Wall', '#f2ebe1', rough=.9)
WALLD = mat('WallLow', '#8fd3bf', rough=.85)
CEIL = mat('Ceiling', '#c9c4bd', rough=.95)
REDB = mat('RedBeam', '#b3262b', rough=.6, metal=.3)
GALV = mat('Galv', '#c4c8cc', metal=.9, rough=.35)
DUCT = mat('Duct', '#d8dadc', metal=.85, rough=.3)
ALU = mat('Alu', '#c7ccd1', metal=.8, rough=.32)
DARK = mat('Machine', '#2c3036', metal=.2, rough=.55)
DARK2 = mat('MachineDark', '#1d2025', rough=.6)
BLUE = mat('ShelfBlue', '#1f4f9e', rough=.5)
BEIGE = mat('Beige', '#d9d2bd', rough=.8)
BELT = mat('Belt', '#26272b', rough=.7)
YEL = mat('Yellow', '#f4c000', rough=.5)
GREENB = mat('GreenBtn', '#2fbf5a', emit='#2fdf6a', strength=1.2)
REDS = mat('RedSign', '#d8232a', rough=.5)
WHITE = mat('Paper', '#f3f3ef', rough=.8)
HOSE = mat('Hose', '#141414', rough=.6)
LAMP = mat('Lamp', '#ffffff', emit='#fff7e6', strength=8)
EXIT = mat('ExitSign', '#1fbf62', emit='#28e070', strength=3)
WOOD = mat('Wood', '#b58a5a', rough=.8)
SOFA = mat('Sofa', '#3a5bd9', rough=.9)
SOFA2 = mat('Sofa2', '#e0447a', rough=.9)
PLANT = mat('Plant', '#2e8b4e', rough=.8)
POT = mat('Pot', '#e8e2d6', rough=.7)
TRAFFIC = {c: mat('Tower' + c, h, emit=h, strength=3) for c, h in (('R', '#ff2b2b'), ('Y', '#ffc21a'), ('G', '#22e05a'))}
VEND = mat('VendGlow', '#7cc8ff', emit='#9fd6ff', strength=2.2)
FLOORLINE = mat('FloorLine', '#f2c200', rough=.6)
FLOORG = mat('FloorGreen', '#3e8f5e', rough=.6)

OBJS, COLS, SPECIAL = [], [], []
def add(o): OBJS.append(o); return o
def col(cx, cy, z0, z1, sx, sy, name='c'):
    o = box('COL_' + name, (sx, sy, z1 - z0), (cx, cy, (z0 + z1) / 2), None, bev=0)
    COLS.append(o); return o

def uvplane(name, w, h, loc, rot, material, uscale=None, vscale=None):
    """Négyszög UV-koordinátákkal (feliratokhoz, kijelzőhöz, padlóhoz)."""
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in ((-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2))]
    f = bm.faces.new(vs)
    uv = bm.loops.layers.uv.new('UVMap')
    us = uscale or 1; vsc = vscale or 1
    for lp, (u, v) in zip(f.loops, ((0, 0), (us, 0), (us, vsc), (0, vsc))): lp[uv].uv = (u, v)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); lib.SCN.collection.objects.link(o)
    me.materials.append(material)
    m = Matrix.Translation(loc) @ Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X')
    me.transform(m)
    SPECIAL.append(o)
    return o

# ---------------------------------------------------------------- padló, falak, mennyezet
uvplane('Floor', 2 * HX, 2 * HY, (0, 0, 0), (-math.pi / 2, 0, 0), FLOOR, uscale=HX / 2, vscale=HY / 2)
col(0, 0, -1, 0, 2 * HX, 2 * HY, 'floor')
for sx in (-1, 1):
    add(box('w', (.3, 2 * HY + .6, HZ), (sx * (HX + .15), 0, HZ / 2), WALL, bev=0))
    add(box('wl', (.32, 2 * HY + .6, 1.3), (sx * (HX + .14), 0, .65), WALLD, bev=0))
    col(sx * (HX + .5), 0, 0, HZ + 4, 1, 2 * HY + 2, 'wall')
for sy in (-1, 1):
    add(box('w', (2 * HX + .6, .3, HZ), (0, sy * (HY + .15), HZ / 2), WALL, bev=0))
    add(box('wl', (2 * HX + .6, .32, 1.3), (0, sy * (HY + .14), .65), WALLD, bev=0))
    col(0, sy * (HY + .5), 0, HZ + 4, 2 * HX + 2, 1, 'wall')
add(box('ceil', (2 * HX, 2 * HY, .2), (0, 0, HZ + .1), CEIL, bev=0))
# falpanel-hornyok
for i in range(-10, 11):
    for sy in (-1, 1): add(box('g', (.04, .05, HZ - 1.3), (i * 2.1, sy * (HY - .02), 1.3 + (HZ - 1.3) / 2), WALLD, bev=0))
# szekcionált kapu (zárva) + vészkijárat-táblák
for sx in (-1, 1):
    add(box('door', (.12, 5, 4.5), (sx * (HX - .05), -6, 2.25), GALV, bev=.02))
    for k in range(9): add(box('rib', (.16, 5, .05), (sx * (HX - .07), -6, .3 + k * .5), ALU, bev=0))
    add(box('exit', (.1, .7, .3), (sx * (HX - .1), 6, 2.6), EXIT, bev=.01))
add(box('exitN', (.7, .1, .3), (-8, HY - .1, 2.6), EXIT, bev=.01))

# oszlopok
for x in (-14, -7, 0, 7, 14):
    for y in (-10.5, 10.5):
        add(box('col', (.4, .4, HZ), (x, y, HZ / 2), GALV, bev=.01))
        add(box('colb', (.46, .46, 1.0), (x, y, .5), YEL, bev=.01))
        col(x, y, 0, HZ, .46, .46, 'pillar')

# ---------------------------------------------------------------- mennyezet: vörös gerendák, csatornák, tálcák, lámpák
for x in range(-20, 21, 5):
    add(box('beam', (.35, 2 * HY, .6), (x, 0, HZ - .35), REDB, bev=0))
for y in (-11, -5.5, 0, 5.5, 11):
    add(box('purl', (2 * HX, .15, .25), (0, y, HZ - .75), GALV, bev=0))
for y, r, z in ((-6.5, .45, 6.6), (3.5, .38, 6.9), (9, .3, 6.4)):
    add(cyl('duct', r, 2 * HX - .4, (0, y, z), DUCT, seg=14, rot=(0, math.pi / 2, 0)))
    for x in range(-20, 21, 2):
        add(cyl('rib', r + .02, .05, (x, y, z), GALV, seg=14, rot=(0, math.pi / 2, 0)))
    for x in range(-17, 18, 7):
        add(cyl('drop', r * .55, z - 4.9, (x, y, (z + 4.9) / 2), DUCT, seg=10))
        add(cyl('diff', .5, .12, (x, y, 4.85), GALV, seg=16))
        for k in range(12):
            a = k / 12 * 2 * math.pi
            add(box('slot', (.32, .03, .02), (x + math.cos(a) * .25, y + math.sin(a) * .25, 4.78), DARK2, bev=0, rot=(0, 0, a)))
        for hz in (z + .2, ):
            add(cyl('w', .008, HZ - hz, (x, y, (HZ + hz) / 2), GALV, seg=4))
for y in (-2.5, 7.5):
    add(box('tray', (2 * HX - 1, .6, .05), (0, y, 5.6), GALV, bev=0))
    for sy in (-1, 1): add(box('tl', (2 * HX - 1, .03, .12), (0, y + sy * .3, 5.65), GALV, bev=0))
    for x in range(-20, 21, 1): add(box('tr', (.03, .6, .02), (x, y, 5.62), GALV, bev=0))
    for x in range(-20, 21, 4): add(cyl('hang', .01, HZ - 5.6, (x, y, (HZ + 5.6) / 2), GALV, seg=4))
    for k in range(6): add(cyl('cab', .03 + k * .004, 2 * HX - 1.2, (0, y - .2 + k * .08, 5.68), HOSE if k % 2 else REDB, seg=6, rot=(0, math.pi / 2, 0)))
LIGHTS = []
for y in (-9, -3, 3, 9):
    for x in range(-18, 19, 6):
        add(box('lamp', (3.2, .3, .08), (x, y, 5.0), GALV, bev=.01))
        add(box('lampg', (3.1, .22, .02), (x, y, 4.955), LAMP, bev=0))
        for sx in (-1, 1): add(cyl('lw', .006, HZ - 5.0, (x + sx * 1.4, y, (HZ + 5.0) / 2), GALV, seg=4))
        LIGHTS.append((x, y, 4.9))

# padlójelölés: sárga közlekedő-sávok és zöld ESD-zónák
for y in (-12.6, -4.8, 3.6, 12.6):
    add(box('fl', (2 * HX - 2, .1, .006), (0, y, .003), FLOORLINE, bev=0))
for x in (-20.5, 6.8):
    add(box('fl', (.1, 25.2, .006), (x, 0, .003), FLOORLINE, bev=0))
for y0 in (-9.5, -1.0):
    add(box('esd', (26.5, 3.2, .004), (-7, y0 + .5, .002), FLOORG, bev=0))

# ---------------------------------------------------------------- gyártósorok
def conveyor(x0, x1, y, h=.95, w=.55):
    L = x1 - x0; cx = (x0 + x1) / 2
    for sy in (-1, 1):
        add(box('rail', (L, .08, .12), (cx, y + sy * w / 2, h), ALU, bev=.01))
        add(box('ch', (L, .04, .03), (cx, y + sy * (w / 2 - .06), h + .075), DARK2, bev=0))
        add(box('rl', (L, .1, .08), (cx, y + sy * w / 2, h - .55), ALU, bev=.01))
    add(box('belt', (L, w - .14, .02), (cx, y, h + .04), BELT, bev=0))
    n = max(2, int(L / 1.4) + 1)
    for i in range(n):
        x = x0 + .1 + i * (L - .2) / (n - 1)
        for sy in (-1, 1):
            add(box('leg', (.08, .08, h), (x, y + sy * w / 2, h / 2), ALU, bev=.01))
            add(cyl('foot', .05, .03, (x, y + sy * w / 2, .015), DARK2, seg=8))
        add(box('xb', (.06, w, .06), (x, y, h - .55), ALU, bev=.005))
    col(cx, y, 0, h + .08, L, w + .1, 'conv')

def shelf(x0, x1, y, d=.6, H=2.4):
    L = x1 - x0; cx = (x0 + x1) / 2
    for x in (x0, cx, x1):
        for sy in (-1, 1): add(box('up', (.07, .07, H), (x, y + sy * d / 2, H / 2), BEIGE, bev=.006))
    for z in (1.45, 1.95, H):
        add(box('sh', (L + .07, d, .04), (cx, y, z), GALV, bev=.004))
        add(box('ed', (L + .07, .04, .07), (cx, y - d / 2, z), BLUE, bev=.004))
        add(box('ed2', (L + .07, .04, .07), (cx, y + d / 2, z), BLUE, bev=.004))
    add(box('perf', (L, .02, .45), (cx, y - d / 2 + .01, 2.2), GALV, bev=0))
    for k in range(int(L / .5)):
        add(box('bin', (.32, .4, .18), (x0 + .3 + k * .5, y, 1.56), REDS if k % 3 == 0 else BLUE, bev=.01))
    for x in (x0, cx, x1): col(x, y, 0, H, .1, d + .08, 'shelfpost')
    col(cx, y, H - .03, H + .03, L + .1, d + .08, 'shelftop')

LABELS = []
def oven(x0, y, n):
    L, W, H = 4.6, 1.7, 2.0
    cx = x0 + L / 2
    add(box('ov', (L, W, H), (cx, y, H / 2 + .1), DARK, bev=.03))
    add(box('ovt', (L - .2, W - .1, .12), (cx, y, H + .16), DARK2, bev=.02))
    for k in range(1, 4): add(box('seam', (.02, .005, H - .5), (x0 + k * L / 4, y - W / 2 - .002, H / 2 + .35), DARK2, bev=0))
    add(box('base', (L, W + .04, .25), (cx, y, .125), DARK2, bev=.01))
    for sx in (-1, 1):
        add(box('mouth', (.06, .62, .35), (cx + sx * (L / 2 + .02), y, .98), DARK2, bev=0))
    # ablak + kezelőpanel
    add(box('win', (1.2, .02, .4), (x0 + 1.0, y - W / 2 - .01, 1.3), mat('Glass', '#5a7fa0', metal=.5, rough=.1, emit='#203850', strength=.8), bev=.01))
    add(box('hmi', (.5, .08, .38), (x0 + L - .7, y - W / 2 - .05, 1.45), DARK2, bev=.02))
    add(box('hmis', (.42, .01, .3), (x0 + L - .7, y - W / 2 - .095, 1.45), mat('HMI', '#2d8cff', emit='#3d9cff', strength=1.5), bev=0))
    # figyelmeztető háromszögek
    for k, xx in enumerate((x0 + 1.2, x0 + 2.0)):
        add(poly('tri', [(xx - .17, 1.55), (xx + .17, 1.55), (xx, 1.85)], .015, material=YEL, plane='XZ', offset=y - W / 2 - .01, bev=.004))
        add(poly('tri2', [(xx - .1, 1.6), (xx + .1, 1.6), (xx, 1.77)], .017, material=DARK2, plane='XZ', offset=y - W / 2 - .012))
    # felirat (Three.js rajzolja: Label_oven)
    LABELS.append(uvplane(f'Label_oven_{n}', 1.6, .42, (x0 + .95, y - W / 2 - .02, 1.95 - .05), (0, 0, 0), mat('Label_oven', '#2c3036', emit='#ffffff', strength=.0)))
    LABELS.append(uvplane(f'Label_sheet_{n}', .7, .9, (x0 + L + .015, y, 1.35), (0, 0, math.pi / 2), mat('Label_sheet', '#f3f3ef', rough=.8)))
    # jelzőoszlop
    add(cyl('tpole', .03, .5, (x0 + L - .3, y + .5, H + .45), ALU, seg=8))
    for k, c in enumerate('GYR'):
        add(cyl('tl', .055, .1, (x0 + L - .3, y + .5, H + .73 + k * .105), TRAFFIC[c], seg=10))
    col(cx, y, 0, H + .22, L, W, 'oven')

def robot(x, y):
    add(box('rb', (.5, .5, .2), (x, y + .7, 2.45), DARK2, bev=.02))
    add(box('ra', (.12, .12, .9), (x, y + .5, 2.0), ALU, bev=.01, rot=(.5, 0, 0)))
    add(box('rh', (.6, .12, .12), (x - .25, y + .25, 1.6), ALU, bev=.01))
    add(box('rt', (.12, .15, .3), (x - .5, y + .25, 1.45), DARK2, bev=.01))
    pts = [(x + .1, y + .7, 2.5), (x + .4, y + .5, 2.9), (x + .1, y + .1, 2.7), (x - .3, y + .2, 2.2), (x - .5, y + .25, 1.6)]
    for a, b in zip(pts, pts[1:]):
        a, b = Vector(a), Vector(b); d = b - a
        c = cyl('hose', .045, d.length + .04, (0, 0, 0), HOSE, seg=8)
        c.data.transform(d.to_track_quat('Z', 'Y').to_matrix().to_4x4())
        c.data.transform(Matrix.Translation((a + b) / 2)); add(c)

def line(y, n):
    conveyor(-19, -6.4, y)
    oven(-6.4, y, n)
    conveyor(-1.8, 2.8, y)
    shelf(-17.5, -12.5, y + .05)
    robot(-14, y)
    # nyomógomb-doboz, kézikerék, tiltó tábla
    add(box('pb', (.2, .14, .12), (-2.2, y - .38, 1.08), WHITE, bev=.02)); add(cyl('btn', .03, .03, (-2.2, y - .38, 1.15), GREENB, seg=10))
    add(torus('hw', .12, .015, (-9.5, y - .36, .62), DARK2, seg=14, rot=(math.pi / 2, 0, 0)))
    add(box('ns', (.18, .01, .18), (-3.5, y - .33, .82), REDS, bev=.01))
for i, y in enumerate((-8.5, -.5)):
    line(y, i)

# kocsik (drótpolcos), raklapok, ládák — a ládákból parkour a kemence tetejére
def cart(x, y, rot=0):
    g = []
    for z in (.25, .7, 1.15): g.append(box('cs', (1.0, .6, .03), (0, 0, z), GALV, bev=0))
    for sx in (-1, 1):
        for sy in (-1, 1):
            g.append(box('cp', (.03, .03, 1.2), (sx * .48, sy * .28, .65), GALV, bev=0))
            g.append(cyl('wh', .06, .04, (sx * .45, sy * .26, .07), DARK2, seg=10, rot=(math.pi / 2, 0, 0)))
    for o in g: xform(o, rot=(0, 0, rot)); xform(o, loc=(x, y, 0)); add(o)
    col(x, y, 0, 1.2, 1.0 if not rot else .6, .6 if not rot else 1.0, 'cart')
cart(-10, 2.2); cart(4.5, -6.0, math.pi / 2); cart(-18.5, 6.8); cart(-16.8, 6.8)

def crate(x, y, z, s=.9, m=WOOD):
    add(box('cr', (s, s, s), (x, y, z + s / 2), m, bev=.03))
    for k in (-1, 1): add(box('sl', (s + .01, s + .01, .08), (x, y, z + s / 2 + k * s * .3), mat('WoodDark', '#8a6538', rough=.8), bev=0))
    col(x, y, z, z + s, s, s, 'crate')
def pallet(x, y, z=0):
    add(box('pl', (1.2, 1.0, .14), (x, y, z + .07), WOOD, bev=.01)); col(x, y, z, z + .14, 1.2, 1.0, 'pallet')
# parkour: raklap → láda → ládatorony → kemence teteje (2.2 m) → polc teteje
pallet(-2.4, -6.6); crate(-2.4, -6.6, .14, .7)
crate(-3.6, -6.9, 0, .9, mat('CratePink', '#ff9fbf', rough=.7)); crate(-3.6, -6.9, .9, .9, mat('CrateMint', '#9fe3c4', rough=.7))
crate(-4.6, -7.5, 0, .9, mat('CrateSky', '#9fcfff', rough=.7)); crate(-4.6, -7.5, .9, .9, mat('CrateLemon', '#ffe68a', rough=.7))
pallet(-8, 4.5); crate(-8, 4.5, .14, 1.0); pallet(-9.4, 4.5); pallet(-9.4, 4.5, .14)

# ---------------------------------------------------------------- pihenősarok (hangout)
HXZ = 13.5          # a pihenő középpontja x-ben
add(box('rug', (8, 6, .01), (HXZ + 1, 9.3, .006), mat('Rug', '#5b3fd6', rough=1), bev=0))
def sofa(x, y, rot, m):
    g = [box('s', (2.2, .9, .42), (0, 0, .21), m, bev=.06), box('b', (2.2, .25, .5), (0, .33, .6), m, bev=.06)]
    for sx in (-1, 1): g.append(box('a', (.22, .9, .3), (sx * 1.0, 0, .55), m, bev=.06))
    for o in g: xform(o, rot=(0, 0, rot)); xform(o, loc=(x, y, 0)); add(o)
    w, d = (2.2, .9) if abs(math.sin(rot)) < .5 else (.9, 2.2)
    col(x, y, 0, .45, w, d, 'sofa')
sofa(HXZ, 12.4, 0, SOFA); sofa(HXZ - 2.6, 9.6, -math.pi / 2, SOFA2); sofa(HXZ + 3.6, 9.6, math.pi / 2, SOFA)
add(box('tbl', (1.4, .8, .05), (HXZ + .4, 9.6, .42), WOOD, bev=.01)); add(box('tblL', (1.2, .6, .4), (HXZ + .4, 9.6, .2), DARK2, bev=.01))
col(HXZ + .4, 9.6, 0, .45, 1.4, .8, 'table')
# nagy kijelző a falon (Three.js: Screen)
add(box('tvf', (5.2, .12, 2.9), (HXZ + .5, HY - .08, 3.6), DARK2, bev=.03))
SCREEN = uvplane('Screen', 5.0, 2.7, (HXZ + .5, HY - .15, 3.6), (0, 0, math.pi), mat('Screen', '#101418', emit='#ffffff', strength=1))
# automata, kávégép, növények
add(box('vm', (1.1, .8, 2.0), (HX - .7, 12.5, 1.0), mat('Vend', '#d01e3a', rough=.4), bev=.03))
add(box('vmg', (.02, .6, 1.3), (HX - 1.26, 12.5, 1.2), VEND, bev=0))
col(HX - .7, 12.5, 0, 2.0, 1.1, .8, 'vend')
add(box('vm2', (1.1, .8, 2.0), (HX - .7, 11.2, 1.0), mat('Vend2', '#1f2f8a', rough=.4), bev=.03))
add(box('vm2g', (.02, .6, 1.3), (HX - 1.26, 11.2, 1.2), mat('VendGlow2', '#ffb04d', emit='#ffb04d', strength=2.2), bev=0))
col(HX - .7, 11.2, 0, 2.0, 1.1, .8, 'vend')
add(box('cnt', (2.4, .7, .95), (7.6, 13.9, .475), WOOD, bev=.02)); add(box('cm', (.4, .4, .5), (7.2, 13.9, 1.2), DARK2, bev=.03))
add(box('cmr', (.1, .02, .06), (7.2, 13.69, 1.3), mat('CoffeeLed', '#ff8a2a', emit='#ff8a2a', strength=3), bev=0))
col(7.6, 13.9, 0, .95, 2.4, .7, 'counter')
for x, y in ((HX - .8, 7.2), (6.6, 13.9), (HX - .8, 14.0)):
    add(cyl('pot', .28, .5, (x, y, .25), POT, seg=10, r2=.22))
    for k in range(7):
        a = k / 7 * 2 * math.pi
        add(cyl('lf', .07, .7, (x + math.cos(a) * .12, y + math.sin(a) * .12, .85), PLANT, seg=4, r2=.005, rot=(math.sin(a) * .45, -math.cos(a) * .45, 0)))
    col(x, y, 0, 1.0, .55, .55, 'plant')

# tánctér (Three.js villogtatja)
DANCE = []
for i in range(6):
    for j in range(6):
        t = uvplane(f'Dance_{i}_{j}', .95, .95, (11 + i - 2.5, 1 + j - 2.5, .03), (-math.pi / 2, 0, 0), mat('Dance', '#ffffff', emit='#ffffff', strength=1.5))
        DANCE.append(t)
add(box('dfl', (6.3, 6.3, .05), (11, 1, .02), DARK2, bev=.01))
add(box('stage', (4, 2, .5), (11, -4.2, .25), DARK, bev=.03)); col(11, -4.2, 0, .5, 4, 2, 'stage')
for sx in (-1, 1):
    add(box('spk', (.6, .5, 1.3), (11 + sx * 2.4, -4.4, 1.15), DARK2, bev=.04))
    add(cyl('cone', .2, .02, (11 + sx * 2.4, -4.66, 1.3), GALV, seg=12, rot=(math.pi / 2, 0, 0)))
    add(cyl('cone2', .12, .02, (11 + sx * 2.4, -4.66, .8), GALV, seg=12, rot=(math.pi / 2, 0, 0)))
    col(11 + sx * 2.4, -4.4, 0, 1.8, .6, .5, 'speaker')
# diszkógömb
add(ico('disco', .45, (11, 1, 4.3), mat('Mirror', '#e8ecf4', metal=1, rough=.05), sub=2))
add(cyl('dw', .01, HZ - 4.7, (11, 1, (HZ + 4.7) / 2), GALV, seg=4))


# ---------------------------------------------------------------- CUKI DÍSZLET
# (pasztell színek, szivárvány-falfestmény, zászlófüzérek, lufik, izzósor,
#  lampionok, babzsákok, plüssmaci, gumilabda-automata, játékgép, gömbbokrok)
# Szabadon marad: kezdőhely (6.5, 9), aréna (x 4.6–21.4, y -6.2…-14.6),
# fenyőfa (2.2, 10.6), tánctér (11, 1), a lámpák alatti fénysugarak.
PASTEL = ['#ff8fab', '#ffc46b', '#fff07a', '#8fe3a8', '#7cc7ff', '#b79cff']
PM = [mat('Pastel%d' % i, c, rough=.55) for i, c in enumerate(PASTEL)]
GLOSS = [mat('Balloon%d' % i, c, rough=.18) for i, c in enumerate(PASTEL)]
BULB = [mat('Bulb%d' % i, c, emit=c, strength=4) for i, c in enumerate(('#ffd27a', '#ff8fb8', '#8fd8ff', '#b6ff9a'))]
STRING = mat('String', '#f7f3ee', rough=.8)
FUR = mat('Fur', '#c98d5a', rough=1)
FURL = mat('FurLight', '#f1d2b0', rough=1)
NOSE = mat('BearNose', '#3a2418', rough=.4)
CLOUD = mat('Cloud', '#ffffff', rough=.9)
def sag(a, b, t, d):
    a, b = Vector(a), Vector(b)
    p = a.lerp(b, t); p.z -= d * 4 * t * (1 - t); return p
def rope(a, b, d, r=.012, n=14, m=STRING):
    pts = [sag(a, b, k / n, d) for k in range(n + 1)]
    for p, q in zip(pts, pts[1:]):
        dd = q - p; c = cyl('rope', r, dd.length + .01, (0, 0, 0), m, seg=5)
        c.data.transform(dd.to_track_quat('Z', 'Y').to_matrix().to_4x4()); c.data.transform(Matrix.Translation((p + q) / 2)); add(c)
def bunting(a, b, d=.7, n=None):
    """zászlófüzér: zsinór + lefelé lógó háromszögek, szivárványsorrendben"""
    rope(a, b, d)
    L = (Vector(b) - Vector(a)).length; n = n or int(L / .55)
    ang = math.atan2(b[1] - a[1], b[0] - a[0])
    for k in range(1, n):
        p = sag(a, b, k / n, d)
        t = poly('flag', [(-.17, 0), (.17, 0), (0, -.36)], .012, material=PM[k % 6], plane='XZ')
        xform(t, rot=(0, 0, ang)); xform(t, loc=p); add(t)
def balloon(x, y, z, m, s=1):
    b = ico('balloon', .26 * s, (x, y, z), m, sub=3, scale=(1, 1, 1.18)); add(b)
    add(cyl('knot', .035 * s, .06, (x, y, z - .3 * s), m, seg=6, r2=.01))
    return Vector((x, y, z - .33 * s))
def balloons(x, y, z0=1.0, seed=0):
    rnd = random.Random(seed)
    for k in range(5):
        a = k / 5 * 2 * math.pi + rnd.random()
        top = Vector((x + math.cos(a) * .42, y + math.sin(a) * .42, 2.5 + rnd.random() * .7))
        bot = balloon(top.x, top.y, top.z, GLOSS[(k + seed) % 6], .9 + rnd.random() * .25)
        dd = bot - Vector((x, y, z0)); c = cyl('str', .005, dd.length, (0, 0, 0), STRING, seg=4)
        c.data.transform(dd.to_track_quat('Z', 'Y').to_matrix().to_4x4()); c.data.transform(Matrix.Translation((bot + Vector((x, y, z0))) / 2)); add(c)
def fairy(a, b, d=.35, n=None):
    rope(a, b, d, r=.008, m=DARK2)
    L = (Vector(b) - Vector(a)).length; n = n or int(L / .45)
    for k in range(1, n):
        p = sag(a, b, k / n, d)
        add(ico('bulb', .045, (p.x, p.y, p.z - .06), BULB[k % 4], sub=1, scale=(1, 1, 1.3)))
def blob(name, r, loc, m, scale=(1, 1, 1)):
    return add(ico(name, r, loc, m, sub=2, scale=scale))

# zászlófüzérek: az oszlopsorok mentén és keresztben a tánctér fölött
for y in (-10.5, 10.5):
    for x0, x1 in ((-14, -7), (-7, 0), (0, 7), (7, 14)):
        bunting((x0, y, 4.3), (x1, y, 4.3), .9)
for a, b in (((7, 10.5, 4.3), (14, -10.5, 4.3)), ((14, 10.5, 4.3), (7, -10.5, 4.3)), ((-HX + .2, 0, 4.0), (-14, 10.5, 4.3))):
    bunting(a, b, 1.2)
# lufifürtök az oszlopok tövénél (nem az aréna-oldal oszlopain a lövöldözés miatt is jól látszanak)
for i, (x, y) in enumerate(((x, y) for x in (-14, -7, 0, 7, 14) for y in (-10.5, 10.5))):
    balloons(x + .3, y + (.3 if y > 0 else -.3), 1.0, i)
# színes izzósor a falak mentén
for x0 in range(-21, 21, 6):
    for y in (HY - .25, -HY + .25):
        fairy((x0, y, 3.4), (x0 + 6, y, 3.4))
for y0 in range(-14, 14, 7):
    for x in (HX - .25, -HX + .25):
        if -8.6 < y0 + 3.5 < -3.4: continue      # a kapu fölött nem
        fairy((x, y0, 3.4), (x, y0 + 7, 3.4))
# lampionok a tánctér fölött
for i, (x, y) in enumerate(((8.6, -1.4), (13.4, -1.4), (8.6, 3.4), (13.4, 3.4), (11, -1.8), (11, 3.8))):
    z = 3.7 + (i % 3) * .2
    m = mat('Lantern%d' % i, PASTEL[i % 6], emit=PASTEL[i % 6], strength=1.6)
    add(ico('lant', .32, (x, y, z), m, sub=2, scale=(1, 1, .85)))
    for zz in (z - .27, z + .27): add(cyl('lr', .14, .05, (x, y, zz), DARK2, seg=12))
    add(cyl('lw', .006, HZ - z - .3, (x, y, (HZ + z + .3) / 2), STRING, seg=4))
# szivárvány-falfestmény az északi falon, felhőkkel
RX, RY, RZ = -3.0, HY - .02, 1.6
for k, c in enumerate(PASTEL[::-1]):
    R = 1.4 + k * .26
    t = torus('rain', R, .13, (0, 0, 0), mat('Rain%d' % k, c, rough=.7), seg=40, rot=(math.pi / 2, 0, 0))
    bm_ = t.data
    # alsó fele le: csak a felső félkör marad
    import bmesh as _bm
    b2 = _bm.new(); b2.from_mesh(bm_)
    _bm.ops.delete(b2, geom=[v for v in b2.verts if v.co.z < -.02], context='VERTS')
    b2.to_mesh(bm_); b2.free()
    xform(t, scale=(1, .25, 1)); xform(t, loc=(RX, RY - .05, RZ)); add(t)
for sx in (-1, 1):
    for dx, dz, r in ((0, 0, .42), (.4, -.08, .32), (-.38, -.1, .3), (.15, .25, .3)):
        blob('cloud', r, (RX + sx * 2.25 + dx, RY - .12, RZ + .05 + dz), CLOUD, scale=(1, .35, .85))
# csillagok és szívek a déli falon
for i in range(14):
    x = -19 + i * 2.9; z = 3.2 + (i % 3) * .9
    if i % 2:
        pts = [(math.cos(math.pi / 2 + k * math.pi / 5) * (.45 if k % 2 == 0 else .2), math.sin(math.pi / 2 + k * math.pi / 5) * (.45 if k % 2 == 0 else .2)) for k in range(10)]
    else:
        pts = [((16 * math.sin(t) ** 3) / 40, (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 40) for t in (k / 24 * 2 * math.pi for k in range(24))]
    o = poly('wallart', [(x + u, z + w) for u, w in pts], .03, material=PM[i % 6], plane='XZ', offset=-HY + .03); add(o)

# kerek, csíkos szőnyeg a pihenőben
for k, (r, c) in enumerate(((2.3, '#ffd8e4'), (1.8, '#ffeab0'), (1.3, '#c8f0d8'), (.8, '#d6e6ff'))):
    add(cyl('rrug', r, .012, (HXZ + .4, 9.6, .012 + k * .002), mat('RugRing%d' % k, c, rough=1), seg=40))
# babzsákok
for i, (x, y) in enumerate(((19.2, 6.9), (9.4, 6.9), (17.6, 13.9))):
    bm_ = mat('Bean%d' % i, PASTEL[(i * 2 + 1) % 6], rough=.8)
    blob('bean', .55, (x, y, .32), bm_, scale=(1, 1, .6))
    blob('beanTop', .36, (x + .1, y + .12, .58), bm_, scale=(1, 1, .55))
    col(x, y, 0, .55, .95, .95, 'bean')
# nagy plüssmaci a sarokban (ül)
def bear(x, y, s=1.0, rot=0):
    g = [ico('b', .55 * s, (0, 0, .55 * s), FUR, sub=2, scale=(1, .9, 1.05)),
         ico('b', .2 * s * 1.4, (0, -.42 * s, .5 * s), FURL, sub=2, scale=(1, .45, 1.1)),
         ico('b', .42 * s, (0, 0, 1.38 * s), FUR, sub=2),
         ico('b', .18 * s, (0, -.34 * s, 1.3 * s), FURL, sub=2, scale=(1.1, .8, .85)),
         ico('b', .055 * s, (0, -.5 * s, 1.36 * s), NOSE, sub=1, scale=(1.3, 1, 1)),
         ico('b', .045 * s, (.15 * s, -.37 * s, 1.5 * s), NOSE, sub=1),
         ico('b', .045 * s, (-.15 * s, -.37 * s, 1.5 * s), NOSE, sub=1),
         ico('b', .07 * s, (.24 * s, -.32 * s, 1.32 * s), mat('BearBlush', '#ff9fb4', rough=1), sub=1, scale=(1, .5, .7)),
         ico('b', .07 * s, (-.24 * s, -.32 * s, 1.32 * s), mat('BearBlush', '#ff9fb4', rough=1), sub=1, scale=(1, .5, .7))]
    for sx in (-1, 1):
        g.append(ico('b', .16 * s, (sx * .3 * s, 0, 1.72 * s), FUR, sub=2, scale=(1, .6, 1)))
        g.append(ico('b', .09 * s, (sx * .3 * s, -.07 * s, 1.72 * s), FURL, sub=1, scale=(1, .5, 1)))
        g.append(ico('b', .19 * s, (sx * .52 * s, -.15 * s, .78 * s), FUR, sub=2, scale=(.8, .8, 1.5)))
        g.append(ico('b', .22 * s, (sx * .3 * s, -.55 * s, .2 * s), FUR, sub=2, scale=(.9, 1.4, .8)))
        g.append(ico('b', .12 * s, (sx * .3 * s, -.83 * s, .22 * s), FURL, sub=1, scale=(1, .3, 1)))
    g.append(poly('bow', [(-.22 * s, .0), (0, .06 * s), (.22 * s, 0), (.22 * s, .2 * s), (0, .12 * s), (-.22 * s, .2 * s)], .06 * s, material=PM[0], plane='XZ', offset=-.42 * s))
    xform(g[-1], loc=(0, 0, .95 * s))
    for o in g: xform(o, rot=(0, 0, rot)); xform(o, loc=(x, y, 0)); add(o)
    col(x, y, 0, 1.0 * s, 1.1 * s, 1.1 * s, 'bear')
bear(20.6, 9.4, 1.0, math.pi / 2)
bear(-20.6, 13.6, .7, -math.pi / 2 - .4)
# gumilabda-automata a pult mellett
GX, GY = 9.4, 14.25
add(cyl('gb', .2, .8, (GX, GY, .4), PM[0], seg=16, r2=.16))
add(cyl('gbt', .24, .08, (GX, GY, .84), mat('Chrome', '#e6e9ef', metal=1, rough=.12), seg=16))
add(ico('gbg', .34, (GX, GY, 1.2), mat('GumGlass', '#e8f6ff', rough=.05, alpha=.35), sub=2))
rnd = random.Random(7)
for k in range(26):
    a = rnd.random() * 6.283; r = rnd.random() * .22; z = .95 + rnd.random() * .4
    if (Vector((math.cos(a) * r, math.sin(a) * r, z - 1.2))).length < .27:
        add(ico('gum', .06, (GX + math.cos(a) * r, GY + math.sin(a) * r, z), GLOSS[k % 6], sub=1))
add(ico('gbl', .08, (GX, GY, 1.56), PM[0], sub=1))
col(GX, GY, 0, 1.55, .5, .5, 'gumball')
# játékgép (árkád)
AX, AY = 19.4, 14.35
add(box('arc', (.9, .8, 1.9), (AX, AY, .95), PM[5], bev=.05))
add(box('arcs', (.7, .05, .5), (AX, AY - .41, 1.45), mat('ArcadeScreen', '#5be3ff', emit='#7fe9ff', strength=2.2), bev=.01))
add(box('arcp', (.86, .35, .1), (AX, AY - .52, 1.0), DARK2, bev=.03, rot=(.35, 0, 0)))
add(cyl('joy', .02, .14, (AX - .2, AY - .55, 1.1), DARK2, seg=6)); add(ico('joyb', .045, (AX - .2, AY - .55, 1.18), PM[0], sub=1))
for k, m in enumerate((PM[1], PM[3], PM[4])): add(cyl('ab', .035, .03, (AX + .05 + k * .1, AY - .57, 1.07), m, seg=10))
add(box('arcm', (.9, .1, .22), (AX, AY - .36, 1.83), mat('ArcadeTop', '#ffe066', emit='#ffd94a', strength=1.5), bev=.02))
col(AX, AY, 0, 1.9, .9, .8, 'arcade')
# gömbbokrok cserépben (a gyártósorok végén, a falak mentén)
for i, (x, y) in enumerate(((-21.2, 7.2), (-21.2, -13.8), (-12.5, 14.2), (3.8, 14.2), (21.2, -1.5), (3.8, -14.2))):
    add(cyl('tpot', .3, .5, (x, y, .25), PM[i % 6], seg=14, r2=.24))
    add(cyl('ttr', .05, .5, (x, y, .7), mat('Trunk', '#7a5234', rough=.9), seg=6))
    blob('bush', .45, (x, y, 1.25), PLANT)
    for k in range(5):
        a = k / 5 * 6.283 + i
        add(ico('flower', .06, (x + math.cos(a) * .36, y + math.sin(a) * .36, 1.28 + math.sin(a * 2) * .15), GLOSS[(k + i) % 6], sub=1))
    col(x, y, 0, 1.7, .6, .6, 'bush')
# a parkour-ládák egy része pasztell

# ---------------------------------------------------------------- összevonás és export
# a sima geometriát anyagonként egy objektumba vonjuk össze (kevesebb rajzolási hívás)
hall = join(OBJS, 'Hall')
# a gömbölyű díszek (lufi, lampion, maci, felhő, babzsák, bokor) simított árnyalást kapnak
SMOOTH = ('Balloon', 'Lantern', 'Fur', 'Bear', 'Cloud', 'Bean', 'Plant', 'Gum', 'Bulb')
for p_ in hall.data.polygons:
    m_ = hall.data.materials[p_.material_index]
    if m_ and m_.name.startswith(SMOOTH): p_.use_smooth = True
for o in COLS: o.display_type = 'WIRE'
if PREV:
    sc = lib.SCN
    for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT', 'BLENDER_WORKBENCH'):
        try: sc.render.engine = eng; break
        except TypeError: pass
    sc.render.resolution_x, sc.render.resolution_y = 1400, 800
    for o in COLS: o.hide_render = True
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.6, .6, .62, 1); bg.inputs[1].default_value = .6
    for (x, y, z) in LIGHTS[::2]:
        l = bpy.data.objects.new('L', bpy.data.lights.new('L', 'POINT')); l.data.energy = 900; l.location = (x, y, z - .3); sc.collection.objects.link(l)
    cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.lens = 18
    for nm, loc, tgt in (('a', (-20, -13.5, 3.2), (0, 2, 1.8)), ('b', (20.5, -13, 4.5), (6, 6, 1)), ('c', (-1, -4.5, 1.6), (-8, -8.5, 1.6))):
        cam.location = loc; cam.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = PREV.replace('.png', f'_{nm}.png'); bpy.ops.render.render(write_still=True)
export_glb(OUT, [hall] + COLS + SPECIAL)
print('LIGHTS', LIGHTS)
print('EXPORTED', OUT, len(COLS), 'colliders', len(SPECIAL), 'special')
