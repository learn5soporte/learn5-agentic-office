"""Mobiliario de la oficina. Todo mira a -y antes de girar y se apoya en z=0."""
import random
import bpy
from base import *
from personajes import icono

NEG, ACERO = '#22374D', '#B9C6D0'
B = lambda r=.45: mat(BLANCO, r)
Rm = lambda: mat(ROBLE, .5)


def en(x, y, giro=0, z=0):
    """Abre un grupo en esa posición; devuelve la función que lo cierra."""
    import base
    ant = base._padre
    g = nodo()
    if ant:
        g.parent = ant
    g.location = (x, y, z); g.rotation_euler.z = math.radians(giro); grupo(g)
    return lambda: grupo(ant)


def dib(nombre, a, h):
    """Murales y pantallas grandes: formas, sin cifras ni nombres."""
    T, N, A, G, O = TURQUESA, MARINO, '#7FD9E5', '#D6E4EC', '#FFC857'
    def d(p, w, H):
        r = lambda x, y, x1, y1, c, k=8: p.rounded_rectangle([v * 2 for v in (x, y, x1, y1)], k * 2, fill=c)
        o = lambda x, y, q, c: p.ellipse([(x - q) * 2, (y - q) * 2, (x + q) * 2, (y + q) * 2], fill=c)
        l = lambda ps, c, g: p.line([(x * 2, y * 2) for x, y in ps], fill=c, width=int(g * 2), joint='curve')
        rnd = random.Random(nombre)
        if nombre == 'hoja-ruta':
            ps = [(50, 190), (150, 130), (250, 165), (350, 85), (450, 60)]
            l(ps, A, 7); [o(x, y, 17, '#FFFFFF') for x, y in ps]; [o(x, y, 11, T) for x, y in ps]; o(450, 60, 24, O)
            [r(x - 32, y + 28, x + 32, y + 36, '#3C6285', 4) for x, y in ps[:-1]]
        elif nombre == 'embudo':
            for i, (q, c) in enumerate(((210, N), (160, TINTA), (110, T), (62, A))):
                p.polygon([v * 2 for v in (170 - q / 1.5, 32 + i * 50, 170 + q / 1.5, 32 + i * 50, 170 + q / 1.5 - 30, 74 + i * 50, 170 - q / 1.5 + 30, 74 + i * 50)], fill=c)
            [r(350, 45 + i * 50, 460 - i * 18, 57 + i * 50, G, 6) for i in range(4)]
        elif nombre == 'moodboard':
            cs = ['#C2472D', '#F2B8A8', T, N, '#F1ECE4', O, '#7FE3EF', '#E3EEF3', TINTA]
            x = 14
            while x < w - 30:
                y = 14; a = rnd.choice((54, 70, 84))
                while y < H - 30:
                    b = rnd.choice((40, 58, 76)); c = rnd.choice(cs); r(x, y, min(x + a, w - 12), min(y + b, H - 12), c, 4)
                    if rnd.random() < .45: o(x + a / 2, y + b / 2, 13, rnd.choice(cs))
                    y += b + 9
                x += a + 9
        elif nombre == 'calendario':
            for i in range(6):
                for j in range(4):
                    c = rnd.choice((G, G, G, T, '#F2B8A8', A)); r(20 + i * 79, 22 + j * 58, 90 + i * 79, 72 + j * 58, c, 6)
        elif nombre == 'kanban':
            for i in range(4):
                r(18 + i * 118, 18, 126 + i * 118, 34, (N, TINTA, T, '#8BC9B3')[i], 5)
                for j in range((4, 2, 3, 2)[i]):
                    r(18 + i * 118, 46 + j * 50, 126 + i * 118, 88 + j * 50, ('#FFF3CF', '#D9F4F8', '#E4EDF3', '#D9F4F8')[(i + j) % 4], 5); r(28 + i * 118, 58 + j * 50, 90 + i * 118, 64 + j * 50, '#9DB3C2', 3)
        elif nombre == 'mapa-curso':
            ns = [(70, 130), (180, 65), (180, 195), (300, 130), (420, 65), (420, 195)]
            for a_, b_ in ((0, 1), (0, 2), (1, 3), (2, 3), (3, 4), (3, 5)): l([ns[a_], ns[b_]], '#9DB3C2', 4)
            for i, (x, y) in enumerate(ns): r(x - 42, y - 26, x + 42, y + 26, (N, T, T, O, A, A)[i], 10); r(x - 24, y - 4, x + 24, y + 4, '#FFFFFF', 4)
        elif nombre == 'edicion':
            r(14, 14, w - 14, 165, '#24415C', 6); p.polygon([v * 2 for v in (225, 60, 225, 120, 280, 90)], fill='#FFFFFF')
            for j in range(3):
                x = 14
                while x < w - 40:
                    a = rnd.choice((50, 80, 110)); r(x, 180 + j * 25, min(x + a, w - 14), 199 + j * 25, rnd.choice((T, A, O, '#5C85A3')), 4); x += a + 6
        elif nombre == 'red':
            ns = [(rnd.randint(30, w - 30), rnd.randint(25, H - 25)) for _ in range(20)]
            for i, a_ in enumerate(ns):
                for b_ in ns[i + 1:]:
                    if (a_[0] - b_[0]) ** 2 + (a_[1] - b_[1]) ** 2 < 15000: l([a_, b_], '#1E6F84', 2.5)
            for i, (x, y) in enumerate(ns): o(x, y, 7 + (i % 4) * 2, T if i % 3 else '#FFFFFF')
        elif nombre == 'dona':
            p.pieslice([60, 60, 400, 400], -90, 150, fill=T); p.pieslice([60, 60, 400, 400], 150, 230, fill=N); p.pieslice([60, 60, 400, 400], 230, 270, fill=A); o(115, 115, 46, '#FFFFFF')
            for i, q in enumerate((90, 130, 70, 160, 120)): r(240 + i * 48, 215 - q, 274 + i * 48, 215, (A, T, A, N, T)[i], 5)
        elif nombre == 'pizarra':
            l([(40, 190), (110, 80), (170, 150), (240, 60)], N, 4); o(330, 110, 48, '#E4F7FA'); l([(330, 62), (330, 158)], T, 4); l([(282, 110), (378, 110)], T, 4)
            [r(405, 50 + i * 42, 480, 80 + i * 42, c, 4) for i, c in enumerate((O, A, '#F2B8A8', T))]; l([(60, 220), (250, 220)], '#9DB3C2', 4)
        elif nombre == 'cielo':
            for y in range(H): k = y / H; p.rectangle([0, y * 2, w * 2, y * 2 + 2], fill=(int(120 + 110 * k), int(190 + 50 * k), int(232 + 18 * k)))
            for x, y, q in ((90, 60, 26), (130, 50, 34), (170, 64, 24), (350, 100, 22), (385, 90, 30), (420, 104, 20)): o(x, y, q, '#F2FAFE')
            for i in range(22): x = i * 24; q = rnd.randint(40, 110); p.rectangle([x * 2, (H - q) * 2, (x + 20) * 2, H * 2], fill=('#A9CFE0', '#BBDBE8', '#9CC5D9')[i % 3])
            for i in range(14): o(i * 40, H, 26, '#8CC3A0')
        elif nombre == 'academia':
            r(0, 0, w, H, '#0E2A47', 0); p.polygon([v * 2 for v in (250, 40, 390, 95, 250, 150, 110, 95)], fill=T); p.polygon([v * 2 for v in (170, 128, 250, 160, 330, 128, 330, 175, 250, 205, 170, 175)], fill='#FFFFFF'); l([(390, 95), (390, 170)], O, 6); o(390, 176, 9, O)
    fondo = {'hoja-ruta': '#0E3357', 'red': '#06263D', 'edicion': '#12293F', 'moodboard': '#FBF7F2'}.get(nombre, '#FFFFFF')
    return lamina('d-' + nombre, a, h, d, fondo)


def pantalla(x, y, z, a, nombre, giro=0, luz=.6, marco=NEG, prop=.52):
    return panel(x, y, z, a, a * prop, dib(nombre, 500, int(500 * prop)), giro, luz, marco)


def silla(x, y, giro=0, c=NEG, madera=False):
    f = en(x, y, giro); m = mat(c, .7)
    if madera:
        caja(0, 0, .43, .46, .46, .05, m, .03); caja(0, .21, .5, .44, .045, .36, m, .03)
        for a in (-.19, .19):
            for b in (-.18, .18): tubo([(a * .9, b * .9, .44), (a * 1.1, b * 1.1, .01)], [.019, .012], Rm(), 10, 1)
    else:
        caja(0, 0, .44, .5, .49, .08, m, .035); g = caja(0, .25, .56, .47, .07, .55, m, .035); g.rotation_euler.x = math.radians(-8)
        cil(0, 0, .1, .028, .36, mat(ACERO, .3, .8), 16)
        for i in range(5):
            a = i * 1.2566; tubo([(0, 0, .11), (.27 * math.cos(a), .27 * math.sin(a), .05)], [.022, .014], mat(ACERO, .3, .8), 8, 1); esfera(.27 * math.cos(a), .27 * math.sin(a), .03, .03, .03, .03, mat(NEG), 10, 8)
        for s in (-1, 1): tubo([(s * .25, .1, .5), (s * .28, .08, .68), (s * .28, -.12, .69)], .018, mat(NEG, .5), 8, 3)
    f()


def monitor(x, y, nombre, z=.75, a=.62, giro=0):
    f = en(x, y, giro, z); cil(0, .06, 0, .11, .012, mat(ACERO, .3, .7), 24); caja(0, .07, 0, .045, .03, .2, mat(ACERO, .3, .7), .008)
    panel(0, 0, .14, a, a * .58, icono(nombre) if nombre in ICONOS else dib(nombre, 500, 290), 0, .75, NEG, .03); f()


ICONOS = ('ruta', 'barras', 'linea', 'flujo', 'lista', 'imagen', 'texto', 'codigo', 'escudo', 'curso', 'calc')


def escritorio(x, y, giro=0, pantallas=('texto',), a=1.6, c=NEG, tapa=None, cajonera=True, con_silla=True):
    f = en(x, y, giro); t = tapa or Rm()
    caja(0, 0, .71, a, .75, .04, t, .015)
    for s in (-1, 1):
        caja(s * (a / 2 - .06), 0, 0, .05, .66, .71, B(), .012)
    if cajonera:
        caja(a / 2 - .32, .05, .12, .42, .56, .58, B(), .015)
        for i in range(3): caja(a / 2 - .32, -.235, .22 + i * .18, .14, .015, .018, mat(ACERO, .3, .8), .004)
    n = len(pantallas)
    for i, p in enumerate(pantallas):
        k = i - (n - 1) / 2; monitor(k * .66, .12 + .05 * abs(k), p, giro=-k * 16)
    caja(-.05, -.2, .75, .44, .14, .016, mat('#E8EFF3', .5), .006); caja(.27, -.2, .75, .06, .1, .02, mat('#E8EFF3', .5), .01)
    torno([(.032, 0), (.038, .09), (.034, .09), (.03, .02)], mat(c, .4), -a / 2 + .2, -.16, .75, 20)
    if con_silla: silla(-.05, -.62, 180, c)
    f()


def planta(x, y, h=1.5, maceta=BLANCO, semilla=1):
    f = en(x, y); rnd = random.Random(semilla * 7 + int(x * 10)); q = h / 1.5
    torno([(.15 * q, 0), (.21 * q, .4 * q), (.19 * q, .4 * q), (.18 * q, .36 * q)], mat(maceta, .5)); cil(0, 0, .3 * q, .185 * q, .05 * q, mat('#5B4636', .9), 24)
    vs = [mat(c, .55) for c in ('#2F7D4F', '#3E9460', '#25693F', '#58A86F')]
    for i in range(17):
        a = i * 2.4 + rnd.random() * .5; l = (.5 + .5 * rnd.random()) * .62 * q; alto = (.45 + .65 * rnd.random()) * q
        b = Vector((0, 0, .34 * q)); m_ = Vector((math.cos(a) * l * .45, math.sin(a) * l * .45, .36 * q + alto)); e = Vector((math.cos(a) * l, math.sin(a) * l, .3 * q + alto * .72))
        pts = [b.lerp(m_, t / 4).lerp(m_.lerp(e, t / 4), t / 4) for t in range(5)]
        an = [.006, .04 * q, .085 * q, .075 * q, .004]; w = Vector((-math.sin(a), math.cos(a), 0)); v = []
        for p, k in zip(pts, an): v += [p - w * k, p + Vector((0, 0, -.018 * (k > .02))), p + w * k]
        c = []
        for j in range(4): c += [(j * 3, j * 3 + 1, j * 3 + 4, j * 3 + 3), (j * 3 + 1, j * 3 + 2, j * 3 + 5, j * 3 + 4)]
        malla(v, c, vs[i % 4], suave=True)
    f()


def arbol(x, y, h=4.5, semilla=1):
    f = en(x, y); rnd = random.Random(semilla); tubo([(0, 0, 0), (.06, 0, h * .3), (0, .04, h * .62)], [.13, .1, .06], mat('#8A6B4F', .9), 12, 3)
    for i in range(15):
        a = i * 2.4; r = h * .2 * math.sqrt(i / 15); q = h * (.13 + .05 * rnd.random())
        esfera(r * math.cos(a), r * math.sin(a), h * (.58 + .3 * rnd.random()), q, q, q * .9, mat(('#5FAE7B', '#4B9C69', '#7CC08F')[i % 3], .8), 16, 12)
    f()


def sofa(x, y, giro=0, a=1.9, c='#E4EBF0', cojin=TURQUESA):
    f = en(x, y, giro); m = mat(c, .85)
    caja(0, 0, .1, a, .85, .28, m, .07); caja(0, .33, .3, a, .22, .5, m, .09)
    n = max(1, round(a / .85))
    for i in range(n): caja((i - (n - 1) / 2) * (a - .3) / n, -.06, .36, (a - .32) / n - .01, .66, .14, m, .05)
    for s in (-1, 1): caja(s * (a / 2 - .08), -.01, .09, .18, .88, .5, m, .07)
    if cojin:
        g = caja(-a / 2 + .38, .12, .5, .4, .14, .36, mat(cojin, .8), .06); g.rotation_euler.x = math.radians(-14)
    for s in (-1, 1):
        for b in (-.33, .33): cil(s * (a / 2 - .12), b, 0, .022, .11, Rm(), 12)
    f()


def mesa(x, y, r=.5, h=.42, tapa=None, pie=BLANCO):
    cil(x, y, h - .04, r, .04, tapa or Rm(), 48); torno([(r * .5, 0), (r * .48, .02), (.05, .05), (.05, h - .04)], mat(pie, .5), x, y, 0, 32)


def alfombra(x, y, a, f_, c, redonda=False):
    if redonda: cil(x, y, .0, a / 2, .018, mat(c, .95), 64)
    else: caja(x, y, 0, a, f_, .018, mat(c, .95), .008)


def estanteria(x, y, giro=0, a=1.6, h=2., c=None, semilla=1, libros=(MARINO, TURQUESA, BLANCO, '#7C93A8', '#D9B58A')):
    f = en(x, y, giro); m = c or Rm(); rnd = random.Random(semilla); n = int(h / .4)
    caja(0, .16, 0, a, .02, h, m, .004)
    for s in (-1, 1): caja(s * (a / 2 - .015), 0, 0, .03, .34, h, m, .006)
    for i in range(n + 1):
        z = i * (h - .03) / n; caja(0, 0, z, a - .03, .33, .03, m, .004)
        if i == n: break
        u = -a / 2 + .08
        while u < a / 2 - .15:
            if rnd.random() < .2:
                if rnd.random() < .5: torno([(.05, 0), (.08, .09), (.04, .18), (.045, .2)], mat(rnd.choice((BLANCO, TURQUESA, CREMA)), .5), u + .1, 0, z + .03, 20)
                u += .25
            else:
                w = .03 + rnd.random() * .03; k = .2 + rnd.random() * .1; caja(u + w / 2, .0, z + .03, w, .2, k, mat(rnd.choice(libros), .7), .003); u += w + .003
    f()


def rack(x, y, giro=0, h=2.1):
    f = en(x, y, giro); caja(0, 0, 0, .7, .8, h, mat('#16283A', .4, .3), .02)
    for i in range(int(h / .17) - 1):
        z = .12 + i * .17; caja(0, -.402, z, .6, .012, .13, mat('#0B1926', .35), .004)
        for j in range(6): caja(-.24 + j * .05, -.41, z + .055, .026, .006, .02, mat((TURQUESA, TURQUESA, '#8CF5C9')[(i * 5 + j) % 3], .4, luz=2.6), 0)
        caja(.16, -.41, z + .05, .2, .006, .03, mat('#24506B', .4), 0)
    f()


def foco(x, y, giro=0, h=1.95):
    f = en(x, y, giro)
    for i in range(3): a = i * 2.094 + .5; tubo([(0, 0, .6), (.42 * math.cos(a), .42 * math.sin(a), .01)], .013, mat(NEG, .5), 8, 1)
    cil(0, 0, .1, .016, h - .1, mat(NEG, .5), 12); g = nodo(); import base; g.parent = base._padre; g.location = (0, 0, h); g.rotation_euler.x = math.radians(-22); ant = base._padre; grupo(g)
    caja(0, .06, -.32, .72, .1, .64, mat(NEG, .5), .03); caja(0, .0, -.29, .66, .02, .58, mat('#FFFDF6', .5, luz=1.5), .01); grupo(ant); f()


def tripode(x, y, giro=0):
    f = en(x, y, giro)
    for i in range(3): a = i * 2.094 + .5; tubo([(0, 0, 1.25), (.36 * math.cos(a), .36 * math.sin(a), .01)], .016, mat(NEG, .5), 8, 1)
    caja(0, 0, 1.27, .16, .28, .17, mat('#16222D', .4), .025); g = en(0, -.14, 0, 1.355)
    o = cil(0, 0, 0, .065, .17, mat('#16222D', .35)); o.rotation_euler.x = math.radians(90); o = cil(0, -.168, 0, .05, .008, mat('#7FE3EF', .1, .3)); o.rotation_euler.x = math.radians(90); g(); f()


def caballete(x, y, giro=0, nombre='imagen', h=1.05):
    f = en(x, y, giro)
    for s in (-1, 1): tubo([(s * .42, -.08, .01), (s * .1, .06, 1.75)], .018, Rm(), 8, 1)
    tubo([(0, .5, .01), (0, .08, 1.6)], .018, Rm(), 8, 1); caja(0, -.03, .62, .9, .07, .03, Rm(), .006)
    g = panel(0, -.02, .65, .95, .71, icono(nombre), 0, .1, BLANCO, .025, -7); f()


def impresora(x, y, z=.9, giro=0):
    f = en(x, y, giro, z); m = mat('#E8EFF3', .4)
    for a in (-.26, .26):
        for b in (-.24, .24): caja(a, b, 0, .04, .04, .62, m, .006)
    caja(0, 0, 0, .56, .52, .08, m, .01); caja(0, 0, .58, .56, .52, .05, m, .01); caja(0, 0, .38, .5, .035, .035, mat(NEG, .4), .006); caja(.02, -.02, .33, .07, .08, .1, mat(TURQUESA, .4), .01)
    torno([(.07, .08), (.12, .14), (.1, .2), (.05, .24)], mat('#FFC857', .5)); f()


def cabina(x, y, giro=0, c=TINTA):
    f = en(x, y, giro); caja(0, 0, 0, 1.2, 1.1, .08, B(), .03); caja(0, .5, .08, 1.18, .09, 2.1, mat(c, .8), .03)
    for s in (-1, 1): caja(s * .56, 0, .08, .08, 1.1, 2.1, mat(c, .8), .03)
    caja(0, 0, 2.16, 1.2, 1.1, .1, B(), .03); caja(0, .32, .5, 1.0, .36, .1, mat('#7FC9D2', .9), .04); caja(.3, .1, .95, .44, .4, .04, Rm(), .01)
    caja(0, .2, 2.13, .5, .1, .03, mat('#FFF6DD', .5, luz=3.), .01); f()


def archivo(x, y, giro=0, c='#E6EDF2', n=3):
    f = en(x, y, giro)
    for k in range(n):
        u = (k - (n - 1) / 2) * .52; caja(u, 0, 0, .5, .5, 1.25, mat(c, .45), .015)
        for i in range(4): caja(u, -.255, .06 + i * .3, .45, .02, .27, mat('#F7FAFC', .45), .01); caja(u, -.275, .22 + i * .3, .16, .02, .025, mat(ACERO, .3, .8), .005)
    f()


def caja_fuerte(x, y, giro=0):
    f = en(x, y, giro); caja(0, 0, 0, .95, .8, 1.15, mat('#33495D', .35, .4), .04); caja(0, -.41, .1, .78, .05, .95, mat('#4A6580', .3, .5), .025)
    g = en(0, -.44, 0, .62); o = torno([(.17, 0), (.17, .03), (.05, .05), (.05, .08)], mat(ACERO, .25, .9), n=32); o.rotation_euler.x = math.radians(90)
    for i in range(3): a = i * 1.047; tubo([(.17 * math.cos(a), -.06, .17 * math.sin(a)), (-.17 * math.cos(a), -.06, -.17 * math.sin(a))], .013, mat(ACERO, .25, .9), 10, 1)
    g(); f()


def taburete(x, y, c=NEG, h=.72):
    cil(x, y, h - .07, .19, .07, mat(c, .8), 32, .025); torno([(.19, 0), (.18, .015), (.022, .04), (.022, h - .07)], mat(ACERO, .3, .8), x, y, 0, 24)


def puf(x, y, c, r=.42):
    torno([(r * .8, 0), (r, .1), (r, .28), (r * .8, .38), (r * .3, .4)], mat(c, .9), x, y, 0, 36)


def gradas(x, y, giro, c, a=2.6, n=3):
    f = en(x, y, giro)
    for i in range(n):
        caja(0, i * .62, 0, a, .62, .34 * (i + 1), B(), .02); caja(0, i * .62 - .02, .34 * (i + 1), a - .1, .52, .06, Rm(), .02)
        for k in range(3):
            if (k + i) % 2 == 0: caja((k - 1) * .8, i * .62, .34 * (i + 1) + .06, .46, .42, .08, mat(c if k else TURQUESA, .9), .035)
    f()


def atril(x, y, giro=0, c=MARINO):
    f = en(x, y, giro); caja(0, 0, 0, .5, .36, .04, mat(c, .5), .015); caja(0, 0, .04, .3, .2, .95, mat(c, .5), .03); g = caja(0, -.02, 1., .62, .44, .05, Rm(), .015); g.rotation_euler.x = math.radians(-16); f()


def globo(x, y):
    torno([(.22, 0), (.2, .03), (.03, .06), (.03, .62)], Rm(), x, y); esfera(x, y, .95, .3, .3, .3, mat('#BDEBF3', .35), 36, 24)
    rnd = random.Random(4)
    for i in range(11):
        a, b = rnd.random() * 6.28, rnd.random() * 2 - 1; s = math.sqrt(1 - b * b); o = esfera(x + .285 * s * math.cos(a), y + .285 * s * math.sin(a), .95 + .285 * b, .11, .11, .11, mat(TINTA, .6), 14, 10)
    bpy.ops.mesh.primitive_torus_add(major_radius=.34, minor_radius=.014, location=(x, y, .95), rotation=(math.radians(90), 0, math.radians(20)), major_segments=48); o = bpy.context.object; o.data.materials.append(mat(ROBLE, .4)); import base; o.parent = base._padre


def micro(x, y, z=.75):
    torno([(.07, 0), (.07, .015), (.01, .02), (.01, .26)], mat(NEG, .5), x, y, z, 20); esfera(x, y, z + .32, .045, .045, .07, mat('#33495D', .5), 18, 12)


def lampara(x, y, z, r=.3, c=BLANCO):
    cil(x, y, z, .006, 1.2, mat(NEG), 8, 0); torno([(r, -.0), (r * .75, .14), (.05, .2)], mat(c, .5), x, y, z, 36); esfera(x, y, z + .02, .08, .08, .07, mat('#FFF3D0', .5, luz=4.), 14, 10)
