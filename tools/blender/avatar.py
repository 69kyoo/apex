# =====================================================================
#  APEX 3D AVATAR — alapkarakterek (férfi, nő), frizurák, arcszőrzet,
#  tulajdonosi tetoválás + óra, és a fizetős kiegészítők.
#  Futtatás:  blender -b --factory-startup --python tools/blender/avatar.py -- <kimenet.glb> [előnézet-mappa]
#
#  Minden rész külön objektum, a saját csuklópontjához képest (origó =
#  csukló), így a Three.js oldalon csontváz nélkül, csuklók forgatásával
#  animálható (séta, futás, ugrás, tánc). Blender: Z fent, a karakter -Y
#  felé néz; glTF-ben ez +Z előre, Y fent.
# =====================================================================
import sys, os, math, random
sys.path.append(os.path.dirname(__file__))
from lib import *
import lib
import bpy

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else globals().get('ARGS', [])
OUT = argv[0] if argv else 'avatar.glb'
PREV = argv[1] if len(argv) > 1 else None
random.seed(7)
reset('Avatar')

# ---------------------------------------------------------------- anyagok
SHIRT = mat('Shirt', '#a9c98b', rough=.85)
SEAM = mat('ShirtSeam', '#8fb072', rough=.9)
TEE = mat('Tee', '#1b1b1e', rough=.9)
PANTS = mat('Pants', '#1d1d20', rough=.85)
CUFF = mat('Cuff', '#3b3c42', rough=.85)
BOOT = mat('Boot', '#2e2824', rough=.6)
SOLE = mat('Sole', '#121212', rough=.8)
SKIN = mat('Skin', '#e2ad8a', rough=.7)
HAIR = mat('Hair', '#6b4a2f', rough=.8)
BROW = mat('Brow', '#4a3222', rough=.8)
EYEW = mat('EyeWhite', '#f3f1ee', rough=.4)
IRIS = mat('Iris', '#25262c', rough=.3)
LIP = mat('Lip', '#a8625a', rough=.6)
BADGE = mat('Badge', '#f5f6f7', rough=.5)
LOGO = mat('Logo', '#1f8fd8', rough=.5)
ESD = mat('Esd', '#f2c200', rough=.5)
INK = mat('Ink', '#17181b', rough=.6)
BTN = mat('Button', '#e9eadf', rough=.4)
TAT = mat('Tattoo', '#2a2c33', rough=.6)
STEEL = mat('Steel', '#c9ccd2', metal=1, rough=.25)
# kiegészítők
GOLD = mat('Gold', '#ffc53d', metal=1, rough=.22)
RUBY = mat('Ruby', '#ff2a55', rough=.1, emit='#ff1d4d', strength=2.5)
SAPH = mat('Sapphire', '#2d7bff', rough=.1, emit='#3d8bff', strength=2.5)
EMER = mat('Emerald', '#1fe08a', rough=.1, emit='#22ff99', strength=2.5)
IVORY = mat('Ivory', '#efe4c8', rough=.5)
IRON = mat('DarkMetal', '#3a3d45', metal=1, rough=.35)
HALO = mat('HaloGlow', '#fff2a8', emit='#ffe066', strength=6)
NEONC = mat('NeonCyan', '#38f6ff', emit='#38f6ff', strength=5)
NEONP = mat('NeonPink', '#ff4fd8', emit='#ff4fd8', strength=5)
NEONR = mat('NeonRed', '#ff3045', emit='#ff2035', strength=7)
DEVIL = mat('DevilRed', '#b3121f', rough=.35, emit='#ff1020', strength=.6)
LENS = mat('Lens', '#0b0d12', metal=.6, rough=.05)
FEATHER = mat('Feather', '#fbfbff', rough=.6, emit='#ffffff', strength=.25)
MEMB = mat('DragonSkin', '#4b1d7a', rough=.5, emit='#7a2cff', strength=.35)
DBONE = mat('DragonBone', '#1e1428', rough=.5)
VELVET = mat('Velvet', '#9b0f2b', rough=.9)
LEATHER = mat('Leather', '#3a2416', rough=.7)
DUCK = mat('DuckYellow', '#ffd21f', rough=.5)
BEAK = mat('Beak', '#ff8a1f', rough=.5)
WHITE = mat('White', '#f5f5f5', rough=.5)

PARTS = {}          # név -> objektum (világkoordinátában, exporthoz lokalizáljuk)
JOINT = {}          # név -> csuklópont

def part(name, objs, joint):
    o = join(objs, name)
    PARTS[name] = o; JOINT[name] = joint
    return o

# ---------------------------------------------------------------- test
def build_body(px, female):
    s = 'F_' if female else 'M_'
    armx = .232 if female else .255
    legx = .105 if female else .10
    # --- törzs (csípőhöz kötve)
    t = []
    if female:
        t += [prism('a', .80, 1.02, .41, .25, .35, .22, material=SHIRT, bev=.012),
              prism('b', 1.02, 1.30, .35, .22, .41, .25, material=SHIRT, bev=.012),
              prism('c', 1.30, 1.40, .41, .25, .41, .23, material=SHIRT, bev=.012),
              prism('d', 1.40, 1.45, .41, .23, .26, .18, material=SHIRT, bev=.01)]
        front = -.128
    else:
        t += [prism('a', .80, 1.05, .40, .25, .40, .25, material=SHIRT, bev=.012),
              prism('b', 1.05, 1.40, .40, .25, .47, .26, material=SHIRT, bev=.012),
              prism('d', 1.40, 1.46, .47, .26, .30, .20, material=SHIRT, bev=.01)]
        front = -.133
    w_top = .41 if female else .47
    # nadrág dereka az ing alatt
    t.append(prism('p', .74, .84, .36 if not female else .38, .22, material=PANTS, bev=.01))
    # fekete póló a nyaknál + gallér hajtókák
    t.append(prism('tee', 1.33, 1.47, .13, .02, .11, .02, cy=front + .006, material=TEE, bev=.004))
    for sx in (-1, 1):
        t.append(poly('lap', [(sx * .065, 1.47), (sx * .14, 1.46), (sx * .10, 1.36), (sx * .06, 1.30)], .012, material=SHIRT, plane='XZ', offset=front - .004, bev=.003))
        t.append(poly('col', [(sx * .07, 1.47), (sx * .16, 1.475), (sx * .15, 1.44)], .03, material=SHIRT, plane='XZ', offset=front + .03, bev=.003))
    # gombsor és gombok
    t.append(box('plk', (.032, .006, .50), (0, front - .002, 1.05), SEAM, bev=.002))
    for z in (1.27, 1.15, 1.03, .91):
        t.append(box('btn', (.016, .008, .016), (0, front - .005, z), BTN, bev=.003))
    # zsebek
    for sx in (-1, 1):
        t.append(box('cp', (.12, .008, .11), (sx * .115, front - .003, 1.22), SEAM, bev=.003))
        t.append(box('cpf', (.125, .01, .03), (sx * .115, front - .006, 1.285), SHIRT, bev=.003))
        t.append(box('lp', (.14, .008, .13), (sx * .125, front - .003, .92), SEAM, bev=.003))
        t.append(box('lpf', (.145, .01, .03), (sx * .125, front - .006, .99), SHIRT, bev=.003))
    # kitűző (jobb mellen, a néző bal oldalán) + logó, toll
    t.append(box('bdg', (.05, .006, .035), (-.13, front - .009, 1.31), BADGE, bev=.003))
    t.append(box('lg', (.03, .004, .016), (-.13, front - .013, 1.31), LOGO, bev=.002))
    t.append(cyl('pen', .006, .07, (-.085, front - .007, 1.29), INK, seg=6))
    t.append(box('pen2', (.012, .006, .02), (.15, front - .009, 1.28), INK, bev=.002))
    # ESD-háromszög a jobb alsó zsebsarkon + címke alul
    t.append(poly('esd', [(.17, .925), (.20, .925), (.185, .952)], .008, material=ESD, plane='XZ', offset=front - .01))
    t.append(box('tag', (.03, .006, .02), (-.02, front - .006, .83), LOGO, bev=.002))
    torso = part(s + 'Torso', t, (0, 0, .92))

    # --- kar (váll) és alkar (könyök) mindkét oldalon
    for side, sx in (('L', 1), ('R', -1)):
        x = sx * armx
        sw = .13 if female else .15
        aw = .075 if female else .088
        a = [prism('sl', 1.17, 1.45, sw, .14, sw + .01, .15, cx=x, material=SHIRT, bev=.012),
             prism('slh', 1.165, 1.20, sw + .012, .152, material=SEAM, cx=x, bev=.006),
             prism('ua', 1.11, 1.18, aw, aw, cx=x, material=SKIN, bev=.008)]
        part(s + 'Arm' + side, a, (x, 0, 1.41))
        f = [prism('fa', .87, 1.14, aw - .012, aw - .01, aw, aw, cx=x, material=SKIN, bev=.01),
             prism('palm', .78, .88, aw - .012, .09, aw - .008, .08, cx=x, material=SKIN, bev=.012),
             prism('fing', .72, .79, aw - .016, .075, aw - .012, .088, cx=x, material=SKIN, bev=.01),
             box('th', (.025, .03, .06), (x - sx * -.0, -.05, .80), SKIN, bev=.008, rot=(.3, 0, 0))]
        part(s + 'Fore' + side, f, (x, 0, 1.15))

    # --- comb (csípő) és lábszár (térd) + bakancs
    for side, sx in (('L', 1), ('R', -1)):
        x = sx * legx
        part(s + 'Leg' + side, [prism('th', .47, .86, .15, .165, .17, .175, cx=x, material=PANTS, bev=.012)], (x, 0, .90))
        sh = [prism('sh', .17, .50, .14, .15, .15, .165, cx=x, material=PANTS, bev=.012),
              prism('cf', .115, .195, .165, .175, .165, .175, cx=x, material=CUFF, bev=.01),
              prism('bt', .022, .13, .125, .27, .12, .21, cx=x, cy=-.04, oy1=.02, material=BOOT, bev=.025),
              prism('so', 0, .025, .13, .285, cx=x, cy=-.042, material=SOLE, bev=.008),
              box('lc', (.06, .01, .05), (x, -.155, .10), SOLE, bev=.004, rot=(-.6, 0, 0))]
        part(s + 'Shin' + side, sh, (x, 0, .49))

build_body(0, False)
build_body(0, True)

# ---------------------------------------------------------------- fej (közös)
HJ = (0, 0, 1.47)
h = [cyl('neck', .055, .12, (0, .005, 1.50), SKIN, seg=8),
     prism('jaw', 1.535, 1.635, .155, .185, .2, .222, cy=.0, material=SKIN, bev=.022),
     prism('cra', 1.635, 1.805, .2, .222, .185, .205, oy1=.008, material=SKIN, bev=.03),
     box('nose', (.03, .03, .045), (0, -.118, 1.645), SKIN, bev=.01, rot=(.25, 0, 0)),
     box('mouth', (.052, .008, .009), (0, -.106, 1.592), LIP, bev=.003)]
for sx in (-1, 1):
    h += [box('ew', (.036, .008, .02), (sx * .046, -.112, 1.672), EYEW, bev=.004),
          box('ir', (.017, .008, .019), (sx * .046, -.116, 1.672), IRIS, bev=.003),
          box('br', (.048, .012, .011), (sx * .047, -.113, 1.703), BROW, bev=.003, rot=(0, sx * -.12, 0)),
          box('ear', (.022, .04, .055), (sx * .104, .005, 1.66), SKIN, bev=.008)]
part('H_Head', h, HJ)
part('H_Lash', [box('ls', (.042, .01, .008), (sx * .048, -.117, 1.684), IRIS, bev=.002, rot=(0, sx * .2, 0)) for sx in (-1, 1)], HJ)

# ---------------------------------------------------------------- frizurák
def cap(lo=1.70, top=1.83, w=.218, d=.238):
    return [prism('cap', lo, top, w, d, w - .03, d - .03, cy=.008, material=HAIR, bev=.02),
            prism('back', 1.585, lo + .02, w - .005, .07, w, .08, cy=.098, material=HAIR, bev=.015)]

hs = cap() + [prism('fr', 1.745, 1.80, .19, .035, .2, .04, cy=-.112, material=HAIR, bev=.012)]
for sx in (-1, 1): hs.append(box('sb', (.014, .03, .06), (sx * .103, -.02, 1.68), HAIR, bev=.004))
part('Hair_short', hs, HJ)

part('Hair_buzz', [prism('cap', 1.70, 1.815, .208, .228, .19, .21, cy=.006, material=HAIR, bev=.015),
                   prism('back', 1.6, 1.72, .205, .05, cy=.095, material=HAIR, bev=.01),
                   prism('fr', 1.75, 1.79, .18, .02, cy=-.105, material=HAIR, bev=.008)], HJ)

sp = cap(1.71, 1.80, .212, .232)
for i in range(16):
    a = i / 16 * 2 * math.pi
    r = .05 + (i % 3) * .025
    x, y = math.cos(a) * r, math.sin(a) * r * 1.1 - .01
    sp.append(cyl('spk', .035, .09 + random.random() * .05, (x, y, 1.83), HAIR, seg=4, r2=0.002,
                  rot=(math.sin(a) * .5 - .35, -math.cos(a) * .5, a)))
for x in (-.06, -.02, .02, .06):
    sp.append(cyl('frs', .03, .07, (x, -.105, 1.79), HAIR, seg=4, r2=.002, rot=(-1.0, x * 3, 0)))
part('Hair_spiky', sp, HJ)

pn = cap() + [prism('frL', 1.74, 1.80, .1, .035, .11, .04, cx=-.05, cy=-.112, material=HAIR, bev=.012),
              prism('frR', 1.70, 1.80, .06, .035, .07, .04, cx=.08, cy=-.108, material=HAIR, bev=.012)]
pn += [cyl('pt', .045, .26, (0, .15, 1.58), HAIR, seg=7, r2=.03, rot=(.35, 0, 0)),
       cyl('tie', .03, .025, (0, .13, 1.71), INK, seg=7, rot=(.35, 0, 0))]
for sx in (-1, 1): pn.append(prism('sd', 1.60, 1.74, .03, .12, cx=sx * .108, cy=.02, material=HAIR, bev=.01))
part('Hair_pony', pn, HJ)

bb = cap() + [prism('fr', 1.74, 1.80, .2, .035, .2, .04, cy=-.112, material=HAIR, bev=.012)]
for sx in (-1, 1): bb.append(prism('sd', 1.55, 1.76, .04, .2, .035, .2, cx=sx * .112, cy=.01, material=HAIR, bev=.012))
bb.append(prism('bk', 1.55, 1.70, .23, .06, cy=.11, material=HAIR, bev=.012))
part('Hair_bob', bb, HJ)

lg = cap() + [prism('fr', 1.74, 1.80, .2, .035, .2, .04, cy=-.112, material=HAIR, bev=.012),
              prism('bk', 1.30, 1.70, .24, .05, .225, .07, cy=.125, material=HAIR, bev=.015)]
for sx in (-1, 1): lg.append(prism('sd', 1.38, 1.76, .045, .07, .035, .2, cx=sx * .115, cy=.05, material=HAIR, bev=.012))
part('Hair_long', lg, HJ)

cr = []
for i in range(26):
    a = random.random() * 2 * math.pi; e = random.random() * 1.2
    x = math.cos(a) * math.cos(e) * .11; y = math.sin(a) * math.cos(e) * .12 + .02; z = 1.70 + math.sin(e) * .12
    cr.append(ico('cu', .045 + random.random() * .015, (x, y, z), HAIR, sub=1))
part('Hair_curly', cr, HJ)

bn = cap() + [prism('fr', 1.745, 1.80, .19, .035, .2, .04, cy=-.112, material=HAIR, bev=.012),
              ico('bun', .065, (0, .08, 1.86), HAIR, sub=1), cyl('tie', .04, .02, (0, .06, 1.82), INK, seg=7, rot=(-.6, 0, 0))]
part('Hair_bun', bn, HJ)

mh = [prism('side', 1.66, 1.78, .206, .226, .2, .22, cy=.006, material=HAIR, bev=.01)]
for i in range(7):
    y = -.09 + i * .032
    mh.append(cyl('mk', .03, .14 - abs(i - 3) * .012, (0, y, 1.86), HAIR, seg=4, r2=.003, rot=(-.15, 0, 0)))
part('Hair_mohawk', mh, HJ)
part('Hair_bald', [prism('bald', 1.62, 1.66, .2, .2, cy=.09, material=HAIR, bev=.005)], HJ)

# ---------------------------------------------------------------- arcszőrzet
part('Facial_stubble', [prism('st', 1.535, 1.625, .162, .12, .205, .14, cy=-.045, material=HAIR, bev=.02),
                        box('mu', (.07, .01, .014), (0, -.11, 1.607), HAIR, bev=.004)], HJ)
part('Facial_goatee', [box('mu', (.07, .012, .016), (0, -.112, 1.607), HAIR, bev=.005),
                       prism('gt', 1.53, 1.585, .05, .03, .06, .03, cy=-.1, material=HAIR, bev=.008)], HJ)
part('Facial_beard', [prism('bd', 1.50, 1.63, .17, .14, .21, .15, cy=-.045, material=HAIR, bev=.025),
                      box('mu', (.08, .014, .02), (0, -.114, 1.607), HAIR, bev=.005)], HJ)
part('Facial_mustache', [box('mu', (.085, .016, .02), (0, -.114, 1.607), HAIR, bev=.006),
                         box('mL', (.03, .012, .015), (-.05, -.11, 1.595), HAIR, bev=.004, rot=(0, .5, 0)),
                         box('mR', (.03, .012, .015), (.05, -.11, 1.595), HAIR, bev=.004, rot=(0, -.5, 0))], HJ)

# ---------------------------------------------------------------- tulajdonosi tetoválás + óra (jobb alkar)
RX = -.255
tt = []
for i in range(22):
    z = .89 + i * .012
    for k in range(4):
        if random.random() < .62:
            ang = k * math.pi / 2 + (i % 2) * .5
            dx, dy = math.cos(ang) * .045, math.sin(ang) * .043
            tt.append(box('tt', (.03 if k % 2 == 0 else .006, .006 if k % 2 == 0 else .03, .008 + random.random() * .01),
                          (RX + dx, dy, z), TAT, bev=0, rot=(0, 0, 0)))
for i in range(8):
    tt.append(box('hd', (.074, .088, .006), (RX, -.002, .79 + i * .014), TAT, bev=0) if i % 2 == 0 else None)
part('Tattoo', [o for o in tt if o], (RX, 0, 1.15))
part('Watch', [prism('band', .875, .898, .086, .09, material=IRON, cx=RX, bev=.004),
               box('face', (.012, .05, .04), (RX + .046, 0, .886), STEEL, bev=.006)], (RX, 0, 1.15))

# ---------------------------------------------------------------- kiegészítők
def acc(name, objs, joint): return part('Acc_' + name, objs, joint)

# fejfedők
cw = [cyl('ring', .125, .07, (0, 0, 1.855), GOLD, seg=10, cap=False, bev=0), cyl('rin', .118, .068, (0, 0, 1.855), GOLD, seg=10, cap=False)]
for i in range(5):
    a = i / 5 * 2 * math.pi - math.pi / 2
    cw.append(cyl('sp', .035, .09, (math.cos(a) * .12, math.sin(a) * .12, 1.93), GOLD, seg=4, r2=.002))
    cw.append(ico('gem', .016, (math.cos(a) * .127, math.sin(a) * .127, 1.86), RUBY if i % 2 else SAPH))
    cw.append(ico('tip', .012, (math.cos(a) * .12, math.sin(a) * .12, 1.98), EMER))
acc('crown', cw, HJ)

vk = [cyl('dome', .135, .1, (0, .005, 1.82), IRON, seg=10, r2=.1, bev=.01), cyl('top', .1, .05, (0, .005, 1.895), IRON, seg=10, r2=.03),
      cyl('rim', .14, .025, (0, .005, 1.77), GOLD, seg=10), box('nose', (.03, .02, .12), (0, -.14, 1.72), IRON, bev=.006)]
for sx in (-1, 1):
    for k in range(5):
        t = k / 4
        vk.append(cyl('hn', .04 * (1 - t * .8), .07, (sx * (.15 + t * .12), 0, 1.82 + t * t * .2), IVORY, seg=7, r2=.04 * (1 - (t + .25) * .8),
                      rot=(0, sx * (-1.2 + t * 1.1), 0)))
acc('viking', vk, HJ)

th = [cyl('brim', .17, .016, (0, 0, 1.815), INK, seg=14), cyl('crn', .105, .21, (0, 0, 1.92), INK, seg=12, r2=.11),
      cyl('band', .108, .035, (0, 0, 1.84), RUBY, seg=12), box('buckle', (.03, .01, .03), (0, -.11, 1.84), GOLD, bev=.003)]
for o in th: xform(o, rot=(0, .12, 0), pivot=(0, 0, 1.8))
acc('tophat', th, HJ)

acc('halo', [torus('hl', .13, .016, (0, 0, 2.0), HALO, seg=20, rot=(.15, 0, 0))], HJ)

hr = []
for sx in (-1, 1):
    for k in range(5):
        t = k / 4
        hr.append(cyl('hr', .035 * (1 - t * .85), .05, (sx * (.07 + t * .05), -.03 - t * .02, 1.81 + t * .08), DEVIL, seg=6,
                      r2=.035 * (1 - (t + .25) * .85), rot=(.3, sx * (-.5 + t * .4), 0)))
acc('horns', hr, HJ)

ce = []
for sx in (-1, 1):
    ce.append(poly('ear', [(sx * .03, 1.79), (sx * .11, 1.79), (sx * .1, 1.92)], .03, material=NEONP, plane='XZ', offset=-.0, bev=.006))
    ce.append(poly('inr', [(sx * .045, 1.80), (sx * .095, 1.80), (sx * .09, 1.88)], .034, material=NEONC, plane='XZ', offset=-.0))
cb = cyl('band', .115, .02, (0, 0, 1.79), NEONP, seg=12, cap=False)
acc('neonears', ce + [cb], HJ)

# arc
vs = [prism('vis', 1.645, 1.70, .24, .02, .235, .02, cy=-.124, material=NEONC, bev=.006)]
for sx in (-1, 1): vs.append(box('vs', (.012, .16, .035), (sx * .112, -.04, 1.672), IRON, bev=.004))
vs.append(box('vt', (.22, .012, .012), (0, -.126, 1.705), IRON, bev=.003))
acc('visor', vs, HJ)

sh = []
for sx in (-1, 1):
    sh.append(box('ln', (.06, .01, .038), (sx * .046, -.125, 1.668), LENS, bev=.008))
    sh.append(box('fr', (.065, .006, .006), (sx * .046, -.128, 1.69), GOLD, bev=.002))
    sh.append(box('tm', (.006, .13, .008), (sx * .107, -.06, 1.678), GOLD, bev=.002))
sh.append(box('br', (.03, .008, .006), (0, -.128, 1.682), GOLD, bev=.002))
acc('shades', sh, HJ)

mk = []
for sx in (-1, 1):
    mk.append(poly('m', [(sx * .015, 1.64), (sx * .11, 1.65), (sx * .12, 1.72), (sx * .07, 1.735), (sx * .01, 1.70)], .012, material=GOLD, plane='XZ', offset=-.121, bev=.004))
    mk.append(box('eh', (.032, .006, .018), (sx * .046, -.129, 1.672), LENS, bev=.002))
    mk.append(ico('g', .011, (sx * .09, -.13, 1.715), RUBY))
acc('mask', mk, HJ)

# nyak / törzs
TJ = (0, 0, .92)
ch = []
for i in range(15):
    t = i / 14
    x = (t - .5) * .2; z = 1.43 - (1 - (2 * t - 1) ** 2) * .21
    ch.append(torus('lnk', .013, .005, (x, -.137 - (1 - (2 * t - 1) ** 2) * .004, z), GOLD, seg=8, rot=(math.pi / 2, (i % 2) * math.pi / 2, 0)))
ch += [cyl('pd', .042, .012, (0, -.145, 1.175), GOLD, seg=12, rot=(math.pi / 2, 0, 0)),
       box('s', (.012, .006, .05), (0, -.153, 1.175), RUBY, bev=.002), box('s2', (.03, .006, .008), (0, -.153, 1.19), RUBY, bev=.002),
       box('s3', (.03, .006, .008), (0, -.153, 1.16), RUBY, bev=.002)]
acc('chain', ch, TJ)

# hát
aw = []
for sx in (-1, 1):
    for k in range(7):
        ang = .15 + k * .2
        L = .75 - k * .07
        f = prism('fe', 0, L, .1, .02, .03, .012, material=FEATHER, bev=.006)
        xform(f, loc=(sx * .1, .2, 1.28), rot=(0, sx * -(math.pi / 2 - ang), 0))
        aw.append(f)
    aw.append(ico('jt', .05, (sx * .12, .19, 1.3), FEATHER, sub=1))
acc('wings_angel', aw, TJ)

dw = []
for sx in (-1, 1):
    pts = [(sx * .1, 1.36), (sx * .45, 1.75), (sx * .95, 1.55), (sx * .78, 1.25), (sx * .85, 1.0), (sx * .55, 1.05), (sx * .45, .82), (sx * .25, 1.05)]
    dw.append(poly('mb', pts, .015, material=MEMB, plane='XZ', offset=.2))
    for p in ((.45, 1.75), (.95, 1.55), (.85, 1.0), (.45, .82)):
        a = math.atan2(p[1] - 1.36, sx * p[0] - sx * .1)
        Lb = math.hypot(sx * p[0] - sx * .1, p[1] - 1.36)
        b = cyl('bn', .016, Lb, (0, 0, 0), DBONE, seg=5, r2=.007)
        xform(b, rot=(0, math.pi / 2 - a, 0))
        xform(b, loc=(sx * .1 + math.cos(a) * Lb / 2, .19, 1.36 + math.sin(a) * Lb / 2))
        dw.append(b)
    dw.append(cyl('cl', .02, .08, (sx * .45, .19, 1.79), DBONE, seg=4, r2=.002))
acc('wings_dragon', dw, TJ)

jp = [box('pk', (.30, .1, .36), (0, .18, 1.18), IRON, bev=.02)]
for sx in (-1, 1):
    jp += [cyl('tk', .07, .42, (sx * .1, .245, 1.18), STEEL, seg=10, bev=.01), cyl('cap', .07, .06, (sx * .1, .245, 1.42), RUBY, seg=10, r2=.03),
           cyl('nz', .045, .08, (sx * .1, .245, .935), IRON, seg=8, r2=.06)]
jp += [box('st', (.05, .02, .3), (sx * .14, .02, 1.25), LEATHER, bev=.004) for sx in (-1, 1)]
acc('jetpack', jp, TJ)

cp = [prism('cape', .55, 1.42, .78, .04, .46, .04, cy=.17, oy1=-.035, material=VELVET, bev=.01),
      prism('trim', .53, .57, .8, .05, .8, .05, cy=.172, material=GOLD, bev=.006),
      prism('cl', 1.40, 1.49, .5, .2, .36, .2, cy=.04, material=VELVET, bev=.02)]
for sx in (-1, 1): cp.append(ico('clasp', .025, (sx * .1, -.135, 1.42), GOLD, sub=1))
acc('cape', cp, TJ)

kt = [box('bl', (.03, .012, .95), (0, 0, 0), STEEL, bev=.004), box('hd', (.036, .03, .22), (0, 0, .58), INK, bev=.006),
      box('gd', (.09, .04, .02), (0, 0, .47), GOLD, bev=.005), box('sc', (.045, .03, .8), (0, 0, -.05), mat('Saya', '#141018', rough=.3), bev=.008)]
for o in kt: xform(o, rot=(0, .75, 0)); xform(o, loc=(0, .17, 1.12))
acc('katana', kt, TJ)

# kézben (jobb alkar)
FR = (RX, 0, 1.15)
ir = [prism('hn', .70, .80, .035, .05, .035, .05, cx=RX, cy=-.02, material=INK, bev=.008),
      box('bd', (.05, .2, .06), (RX, -.1, .80), GOLD, bev=.012), cyl('tp', .016, .12, (RX, -.25, .80), STEEL, seg=6, r2=.003, rot=(math.pi / 2, 0, 0)),
      box('tr', (.012, .02, .03), (RX, -.05, .76), RUBY, bev=.003), ico('led', .01, (RX, -.06, .835), EMER)]
acc('iron', ir, FR)

sb = [cyl('hilt', .022, .2, (RX, -.04, .78), STEEL, seg=8, rot=(math.pi / 2, 0, 0)), cyl('grip', .024, .1, (RX, .0, .78), INK, seg=8, rot=(math.pi / 2, 0, 0)),
      cyl('emit', .028, .03, (RX, -.14, .78), GOLD, seg=8, rot=(math.pi / 2, 0, 0)),
      cyl('blade', .016, 1.0, (RX, -.65, .78), NEONR, seg=8, r2=.012, rot=(math.pi / 2, 0, 0))]
acc('saber', sb, FR)

# lábon (rakétacsizma)
for side, sx in (('L', 1), ('R', -1)):
    x = sx * .10
    acc('rocket_' + side, [prism('sh', .02, .2, .15, .29, .16, .2, cx=x, cy=-.04, material=STEEL, bev=.02),
                          cyl('nz', .035, .07, (x, .12, .09), IRON, seg=8, r2=.05, rot=(math.pi / 2, 0, 0)),
                          box('st', (.17, .2, .025), (x, -.02, .19), NEONC, bev=.006)], (x, 0, .49))

# háziállatok (a világban lebegnek a gazdi mellett)
part('Pet_duck', [ico('bd', .12, (0, 0, 0), DUCK, sub=2, scale=(1, 1.25, .85)), ico('hd', .075, (0, -.11, .11), DUCK, sub=2),
                  box('bk', (.06, .06, .025), (0, -.19, .1), BEAK, bev=.01), ico('e1', .013, (.035, -.17, .135), IRIS), ico('e2', .013, (-.035, -.17, .135), IRIS),
                  box('tl', (.05, .06, .05), (0, .15, .06), DUCK, bev=.015, rot=(.6, 0, 0))], (0, 0, 0))
dr = [box('b', (.16, .16, .06), (0, 0, 0), IRON, bev=.02), ico('eye', .035, (0, -.08, 0), NEONC, sub=1), box('top', (.1, .1, .02), (0, 0, .04), GOLD, bev=.006)]
for i in range(4):
    a = math.pi / 4 + i * math.pi / 2
    dr += [box('arm', (.16, .02, .015), (math.cos(a) * .12, math.sin(a) * .12, .01), IRON, bev=.004, rot=(0, 0, a)),
           cyl('rt', .07, .006, (math.cos(a) * .19, math.sin(a) * .19, .035), NEONP, seg=10)]
dr.append(cyl('ir', .008, .08, (0, -.02, -.07), STEEL, seg=6, r2=.002))
part('Pet_drone', dr, (0, 0, 0))

# ---------------------------------------------------------------- előnézet
def preview():
    if not PREV: return
    os.makedirs(PREV, exist_ok=True)
    sc = lib.SCN
    for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT', 'BLENDER_WORKBENCH'):
        try: sc.render.engine = eng; break
        except TypeError: pass
    sc.render.resolution_x, sc.render.resolution_y = 900, 900
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.85, .86, .88, 1); bg.inputs[1].default_value = 1.0
    cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.lens = 50
    for n, loc, en in (('K', (2, -3, 4), 900), ('F', (-3, -2, 2), 400), ('B', (0, 3, 3), 500)):
        l = bpy.data.objects.new(n, bpy.data.lights.new(n, 'AREA')); l.data.energy = en; l.data.size = 3
        l.location = loc; sc.collection.objects.link(l)
        l.rotation_euler = (Vector((0, 0, 1)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    def show(names, file, camloc=(0, -4.6, 1.2), tgt=(0, 0, 1.0)):
        for n, o in PARTS.items(): o.hide_render = n not in names
        cam.location = camloc
        cam.rotation_euler = (Vector(tgt) - Vector(camloc)).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(PREV, file)
        bpy.ops.render.render(write_still=True)
    body = lambda s: [s + p for p in ('Torso', 'ArmL', 'ArmR', 'ForeL', 'ForeR', 'LegL', 'LegR', 'ShinL', 'ShinR')]
    show(body('M_') + ['H_Head', 'Hair_short'], 'male.png', (1.4, -4.4, 1.3))
    show(body('F_') + ['H_Head', 'H_Lash', 'Hair_pony'], 'female.png', (1.4, -4.4, 1.3))
    show(body('M_') + ['H_Head', 'Hair_spiky', 'Facial_stubble', 'Tattoo', 'Watch'], 'owner.png', (-1.4, -4.4, 1.3))
    show(body('M_') + ['H_Head', 'Hair_short', 'Acc_crown', 'Acc_wings_angel', 'Acc_chain', 'Acc_saber'], 'acc1.png', (2.2, -4.2, 1.4))
    show(body('M_') + ['H_Head', 'Hair_mohawk', 'Acc_viking', 'Acc_wings_dragon', 'Acc_visor', 'Acc_rocket_L', 'Acc_rocket_R'], 'acc2.png', (-2.2, -4.2, 1.4))
    show(body('F_') + ['H_Head', 'H_Lash', 'Hair_bob', 'Acc_tophat', 'Acc_cape', 'Acc_shades', 'Acc_iron'], 'acc3.png', (1.6, -4.4, 1.3))
    show(body('F_') + ['H_Head', 'H_Lash', 'Hair_long', 'Acc_neonears', 'Acc_jetpack', 'Acc_mask', 'Acc_katana'], 'acc4.png', (2.6, 3.6, 1.5))
    show(body('M_') + ['H_Head', 'Hair_curly', 'Facial_beard', 'Acc_halo', 'Acc_horns'], 'heads.png', (0.6, -1.6, 1.68), (0, 0, 1.68))
    for o in PARTS.values(): o.hide_render = False

preview()

# ---------------------------------------------------------------- export
for n, o in PARTS.items(): localize(o, JOINT[n])
export_glb(OUT, list(PARTS.values()))
# élő Blenderben: kiállítás (a részek összerakva, több figurán bemutatva)
def showroom():
    used = set()
    def put(name, off):
        o = PARTS[name]
        if name in used:
            o = o.copy(); lib.SCN.collection.objects.link(o)
        used.add(name)
        o.location = Vector(JOINT[name]) + Vector(off)
    body = lambda s: [s + p for p in ('Torso', 'ArmL', 'ArmR', 'ForeL', 'ForeR', 'LegL', 'LegR', 'ShinL', 'ShinR')]
    figs = [(body('M_') + ['H_Head', 'Hair_short'], (-1.2, 0, 0)),
            (body('F_') + ['H_Head', 'H_Lash', 'Hair_pony'], (0, 0, 0)),
            (body('M_') + ['H_Head', 'Hair_spiky', 'Facial_stubble', 'Tattoo', 'Watch'], (1.2, 0, 0)),
            (body('M_') + ['H_Head', 'Hair_short', 'Acc_crown', 'Acc_wings_angel', 'Acc_chain', 'Acc_saber', 'Pet_duck'], (-3.2, 2.5, 0)),
            (body('M_') + ['H_Head', 'Hair_mohawk', 'Acc_viking', 'Acc_wings_dragon', 'Acc_visor', 'Acc_rocket_L', 'Acc_rocket_R'], (-.8, 2.5, 0)),
            (body('F_') + ['H_Head', 'H_Lash', 'Hair_bob', 'Acc_tophat', 'Acc_cape', 'Acc_shades', 'Acc_iron'], (1.6, 2.5, 0)),
            (body('F_') + ['H_Head', 'H_Lash', 'Hair_long', 'Acc_neonears', 'Acc_jetpack', 'Acc_mask', 'Acc_katana', 'Pet_drone'], (3.6, 2.5, 0))]
    for names, off in figs:
        for n in names:
            o = off if not n.startswith('Pet_') else (off[0] + .55, off[1], 1.5)
            put(n, o)
    heads = ['Hair_buzz', 'Hair_curly', 'Hair_bun', 'Hair_bald', 'Facial_beard', 'Facial_goatee', 'Facial_mustache', 'Acc_halo', 'Acc_horns']
    for i, n in enumerate(heads):
        off = (-2.4 + i * .6, -1.6, -.6)
        put('H_Head', off); put(n, off)
    for n, o in PARTS.items():
        if n not in used: o.location = Vector(JOINT[n]) + Vector((5.5, 0, 0))
if not bpy.app.background: showroom()
print('JOINTS', {n: tuple(round(v, 4) for v in JOINT[n]) for n in PARTS})
print('EXPORTED', OUT, len(PARTS))
