"""Los 26 personajes de Learn5, uno por especialidad. Adultos, estilizados y
originales: se distinguen por oficio (ropa y herramienta), no por adornos."""
import math

from base import *

PIEL = dict(a='#F3CDB0', b='#E3B08C', c='#C98E66', d='#A56B45', e='#7A4B30', f='#553424')
PELO = dict(negro='#1E1B1F', cafe='#3E2A20', castano='#6B4429', cobre='#9C5A33', rubio='#C79A5B', cano='#AEB4BC')
M = lambda c, r=.72: mat(c, r)


def icono(nombre):
    """Lo que se ve en tabletas, láminas y pantallas. Sin cifras."""
    T, N, A, G = TURQUESA, MARINO, '#7FD9E5', '#D6E4EC'
    def d(p, a, h):
        r = lambda *x, c, k=8: p.rounded_rectangle([v * 2 for v in x], k * 2, fill=c)
        o = lambda x, y, q, c: p.ellipse([(x - q) * 2, (y - q) * 2, (x + q) * 2, (y + q) * 2], fill=c)
        l = lambda ps, c, w: p.line([(x * 2, y * 2) for x, y in ps], fill=c, width=w * 2, joint='curve')
        if nombre == 'ruta':
            l([(25, 110), (70, 60), (120, 95), (175, 35)], T, 7); [o(x, y, 10, N) for x, y in ((25, 110), (70, 60), (120, 95))]; o(175, 35, 14, T)
        elif nombre == 'barras':
            [r(25 + i * 40, 120 - q, 52 + i * 40, 125, c=c) for i, (q, c) in enumerate(((35, G), (55, A), (75, T), (95, N)))]
        elif nombre == 'linea':
            l([(20, 105), (60, 80), (95, 92), (135, 50), (180, 30)], T, 7); [l([(20, y), (180, y)], G, 2) for y in (40, 75, 110)]; o(135, 50, 9, N)
        elif nombre == 'flujo':
            [r(x, y, x + 50, y + 34, c=c) for x, y, c in ((15, 20, T), (15, 90, A), (80, 55, N), (140, 20, A), (140, 90, T))]
            l([(65, 37), (80, 66)], G, 4); l([(65, 107), (80, 78)], G, 4); l([(130, 66), (142, 40)], G, 4); l([(130, 78), (142, 104)], G, 4)
        elif nombre == 'lista':
            for i in range(4):
                o(32, 30 + i * 30, 9, T if i < 3 else G); r(54, 25 + i * 30, 175 - i * 14, 35 + i * 30, c=G if i else A, k=4)
        elif nombre == 'imagen':
            r(12, 12, 188, 138, c='#DFF6FA'); o(150, 45, 16, '#FFC857'); p.polygon([v * 2 for v in (20, 130, 80, 55, 125, 130)], fill=T); p.polygon([v * 2 for v in (85, 130, 130, 80, 180, 130)], fill=N)
        elif nombre == 'texto':
            [r(25, 22 + i * 20, 175 - (i % 3) * 30, 31 + i * 20, c=N if i == 0 else G, k=4) for i in range(6)]
        elif nombre == 'codigo':
            for i, (x, w, c) in enumerate(((20, 60, T), (40, 90, A), (40, 60, '#FFC857'), (60, 80, A), (40, 50, T), (20, 40, G))):
                r(x, 20 + i * 19, x + w, 29 + i * 19, c=c, k=4)
        elif nombre == 'escudo':
            p.polygon([v * 2 for v in (100, 12, 155, 32, 150, 90, 100, 138, 50, 90, 45, 32)], fill=T); l([(75, 75), (95, 95), (128, 52)], '#FFFFFF', 11)
        elif nombre == 'curso':
            r(15, 15, 185, 95, c='#DFF6FA'); p.polygon([v * 2 for v in (88, 36, 88, 76, 122, 56)], fill=T); r(15, 110, 185, 118, c=G, k=4); r(15, 110, 110, 118, c=T, k=4)
        elif nombre == 'calc':
            r(20, 12, 180, 45, c=A); [r(20 + i * 42, 58 + j * 28, 54 + i * 42, 78 + j * 28, c=T if i == 3 else N, k=5) for i in range(4) for j in range(3)]
    return lamina('i-' + nombre, 200, 150, d, '#0E2A47' if nombre == 'codigo' else '#FFFFFF')


def _cara(m_lam, a, h, y=-.006):
    """Un dibujo sobre una cara plana que mira a -y, centrado."""
    o = malla([(-a / 2, y, -h / 2), (a / 2, y, -h / 2), (a / 2, y, h / 2), (-a / 2, y, h / 2)], [(0, 1, 2, 3)], m_lam)
    uv = o.data.uv_layers.new()
    for l, c in zip(uv.data, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        l.uv = c
    return o


def herramienta(tipo, dib, color, raiz):
    """La herramienta del oficio, centrada en su propio origen y mirando a -y."""
    n = nodo(padre=raiz); grupo(n)
    pant = lambda a, h, luz=.35: _cara(mat('#FFFFFF', .3, luz=luz, textura=icono(dib)), a, h)
    if tipo in ('tableta', 'lamina', 'portapapeles'):
        a, h = dict(tableta=(.34, .25), lamina=(.42, .32), portapapeles=(.27, .35))[tipo]
        caja(0, .006, -h / 2, a, .016, h, mat({'tableta': '#22374D', 'lamina': '#FFFFFF', 'portapapeles': '#B88A5B'}[tipo], .4), .008)
        pant(a - .03, h - .03 if tipo != 'portapapeles' else .2)
        if tipo == 'portapapeles':
            caja(0, -.004, h / 2 - .03, .1, .02, .035, mat('#8C9AA6', .3, .8), .005)
    elif tipo == 'laptop':  # la pantalla mira a quien la usa: se ve la tapa
        plata = mat('#D5DDE4', .35, .5)
        caja(0, .02, -.11, .36, .25, .014, plata, .006); caja(0, .03, -.095, .31, .11, .002, mat('#22374D', .6), 0)
        g = nodo(padre=n); g.location = (0, -.105, -.1); g.rotation_euler.x = math.radians(18); grupo(g)
        caja(0, 0, 0, .36, .012, .24, plata, .006)
        q = _cara(mat('#FFFFFF', .3, luz=.9, textura=icono(dib)), .33, .21); q.location = (0, .0, .12); q.rotation_euler.z = math.pi
        g2 = torno([(.028, 0), (.028, .003)], mat(TURQUESA, .4, luz=.4)); g2.location = (0, -.006, .12); g2.rotation_euler.x = math.radians(90)
    elif tipo == 'telefono':
        caja(0, 0, -.075, .075, .011, .15, mat('#16283A', .3), .008); pant(.066, .135, .7)
    elif tipo == 'lupa':
        import bpy
        bpy.ops.mesh.primitive_torus_add(major_radius=.075, minor_radius=.011, rotation=(math.pi / 2, 0, 0), major_segments=40)
        o = bpy.context.object; o.data.materials.append(mat(MARINO, .3)); o.parent = n; o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
        g = nodo(padre=n); g.rotation_euler.x = math.radians(90); grupo(g); cil(0, 0, -.003, .072, .004, mat('#BFF1F7', .05, alfa=.45)); grupo(n)
        tubo([(0, 0, -.085), (0, 0, -.2)], .014, mat('#B88A5B', .5), sub=1)
    elif tipo == 'abanico':
        cols = ['#001D3D', '#0177B6', '#006D8E', '#00BCD2', '#7FE3EF', '#FFC857', '#C2472D']
        for i, c in enumerate(cols):
            g = nodo(padre=n); g.location = (0, -.003 * i, -.1); g.rotation_euler.y = math.radians(-48 + 16 * i); grupo(g)
            caja(0, 0, 0, .075, .003, .25, mat(c, .6), .0); caja(0, -.002, .01, .06, .003, .045, mat('#FFFFFF', .6), 0)
    elif tipo == 'libreta':
        g = nodo(padre=n); g.rotation_euler.x = math.radians(-35); grupo(g)
        caja(0, .006, -.1, .32, .012, .22, mat(color, .6), .005); caja(0, -.003, -.093, .3, .01, .205, mat('#FFFFFF', .7), .003)
        for i in range(5):
            caja(-.075, -.009, .07 - i * .032, .11, .002, .008, mat('#AFC4D2', .7), 0)
    elif tipo == 'camara':
        caja(0, 0, -.06, .19, .09, .12, mat('#1C2733', .45), .018); caja(0, 0, .055, .08, .07, .03, mat('#1C2733', .45), .01)
        g = nodo(padre=n); g.rotation_euler.x = math.radians(90); grupo(g)
        cil(0, 0, .04, .05, .09, mat('#2B3A48', .35)); cil(0, 0, .125, .041, .008, mat('#7FE3EF', .08, .3))
    elif tipo == 'cubo':
        for x, y, z, c in ((-.06, 0, -.12, TURQUESA), (.06, 0, -.12, MARINO), (0, 0, 0, '#FFFFFF'), (-.06, .12, -.12, MARINO), (.06, .12, -.12, TURQUESA)):
            caja(x, y, z, .115, .115, .115, mat(c, .4), .012)
    elif tipo == 'prototipo':
        torno([(.1, -.1), (.11, -.085), (.11, -.07), (.03, -.06)], mat('#FFFFFF', .35), n=40)
        esfera(0, 0, .03, .085, .085, .085, mat('#9DEBF4', .1, alfa=.55)); esfera(0, 0, .02, .035, .035, .035, mat('#FFC857', .4, luz=2.))
        for g in (0, 60, 120):
            a = math.radians(g); tubo([(.1 * math.cos(a), .1 * math.sin(a), -.05), (0, 0, .125), (-.1 * math.cos(a), -.1 * math.sin(a), -.05)], .005, mat(MARINO, .4), sub=8)
    elif tipo == 'calculadora':
        caja(0, .008, -.12, .17, .022, .24, mat(MARINO, .45), .012); q = pant(.145, .2)
    elif tipo == 'libros':
        for i, (c, a) in enumerate(((MARINO, .28), (TURQUESA, .25), ('#FFFFFF', .27))):
            caja(.008 * i, -.02, -.09 + i * .05, a, .2, .044, mat(c, .6), .008); caja(.008 * i + .012, -.024, -.084 + i * .05, a - .015, .2, .032, mat('#F4F1EA', .8), 0)
    elif tipo == 'archivador':
        caja(0, .02, -.16, .26, .065, .32, mat(color, .5), .012); caja(0, -.015, .0, .13, .004, .08, mat('#FFFFFF', .6), .002)
    elif tipo == 'carpeta':
        caja(0, .01, -.16, .25, .022, .33, mat(color, .45), .006); caja(0, -.003, -.15, .22, .006, .3, mat('#FFFFFF', .7), .002); q = pant(.19, .145, .1)
    elif tipo == 'conectores':
        for s, c in ((-1, TURQUESA), (1, MARINO)):
            caja(s * .075, 0, -.045, .1, .07, .09, mat(c, .4), .015)
            tubo([(s * .125, 0, 0), (s * .2, 0, -.03), (s * .22, .02, -.15), (s * .16, .06, -.25)], .011, mat('#5B7186', .5))
        for z in (-.02, .02):
            caja(0, 0, z - .006, .05, .014, .012, mat('#E7B64A', .3, .8), .002)
    grupo(raiz)
    return n


# --- cuerpo -----------------------------------------------------------------
TRONCO = {  # (altura, ancho, fondo)
    'r': [(.84, .168, .112), (.95, .172, .118), (1.08, .158, .108), (1.22, .18, .118), (1.34, .2, .116), (1.42, .186, .1), (1.47, .12, .078), (1.5, .07, .062)],
    'e': [(.84, .172, .115), (.94, .172, .118), (1.07, .134, .097), (1.2, .156, .116), (1.31, .172, .114), (1.4, .162, .095), (1.455, .105, .073), (1.49, .062, .057)],
}


def _seccion(t, z):
    for (z0, a0, f0), (z1, a1, f1) in zip(t, t[1:]):
        if z <= z1:
            k = max(0, min(1, (z - z0) / (z1 - z0))); k = k * k * (3 - 2 * k)
            return a0 + (a1 - a0) * k, f0 + (f1 - f0) * k
    return t[-1][1:]


def _frente(t, x, z, sobra):
    a, f = _seccion(t, z)
    return -f * (max(0., 1 - (abs(x) / a) ** 2.5)) ** (1 / 2.5) - sobra


def parche(t, contorno, m, sobra):
    """Una pieza de tela pegada al pecho. contorno: [(z, x_izq, x_der)]."""
    v, c, n = [], [], 9
    filas = []
    for (z0, a0, b0), (z1, a1, b1) in zip(contorno, contorno[1:]):
        for s in range(6):
            k = s / 6; filas.append((z0 + (z1 - z0) * k, a0 + (a1 - a0) * k, b0 + (b1 - b0) * k))
    filas.append(contorno[-1])
    for z, a, b in filas:
        for i in range(n):
            x = a + (b - a) * i / (n - 1); v.append((x, _frente(t, x, z, sobra), z))
    for j in range(len(filas) - 1):
        c += [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for i in range(n - 1)]
    o = malla(v, c, m, suave=True)
    s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .005; s.offset = 0
    return o


def tronco(t, m, desde, hasta, ens=0.):
    n = 32; v, c = [], []
    zs = [desde + (hasta - desde) * i / 22 for i in range(23)]
    for z in zs:
        a, f = _seccion(t, z); a += ens; f += ens
        for i in range(n):
            p = 2 * math.pi * i / n; cx, cy = math.cos(p), math.sin(p)
            v.append((a * math.copysign(abs(cx) ** .8, cx), f * math.copysign(abs(cy) ** .8, cy), z))
    for k in range(len(zs) - 1):
        c += [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for i in range(n)]
    c += [tuple(reversed(range(n))), tuple(range((len(zs) - 1) * n, len(zs) * n))]
    return malla(v, c, m, suave=True)


def brazo(lado, mano, manga, piel, tela, grosor=1., puno=None):
    h = Vector((lado * .186, .0, 1.385)); m = Vector(mano); a, b = .275, .255
    d = m - h; L = min(d.length, (a + b) * .995); u = d.normalized(); m = h + u * L
    k = (a * a - b * b + L * L) / (2 * L); alt = math.sqrt(max(0, a * a - k * k))
    hint = Vector((lado * .38, .5, -.75)); w = (hint - u * hint.dot(u)).normalized()
    codo = h + u * k + w * alt
    g = grosor
    med = codo + (m - codo) * .5
    if manga == 'larga':
        tubo([h, h + (codo - h) * .5, codo, med, m - (m - codo) * .1], [.058 * g, .053 * g, .047 * g, .043 * g, .037 * g], tela)
        if puno:
            e = m - (m - codo) * .1; tubo([e, e + (m - codo) * .05], .039 * g, puno, sub=1)
    else:
        corta = manga == 'corta'
        fin = h + (codo - h) * .72 if corta else codo + (m - codo) * .22
        tubo([h, h + (codo - h) * .4, fin] if corta else [h, h + (codo - h) * .5, codo, fin], [.06 * g, .057 * g, .056 * g] if corta else [.058 * g, .054 * g, .05 * g, .048 * g], tela)
    tubo([h + (codo - h) * .5, codo, med, m], [.041 * g, .038 * g, .034 * g, .026 * g], piel)
    v = (m - codo).normalized(); c = m + v * .035
    e = esfera(c.x, c.y, c.z, .03, .038, .05, piel, 14, 10)
    e.rotation_euler = v.to_track_quat('Z', 'Y').to_euler()
    p = c + Vector((-lado * .03, -.012, .012)); tubo([c, p, p + v * .02], .012, piel, sub=2)
    return m


def _suave(a, b, x):
    t = max(0., min(1., (x - a) / (b - a))); return t * t * (3 - 2 * t)


def cabeza(e, piel, t):
    """Cabeza, cara y pelo, con el origen en la base del cuello."""
    R = (.1, .114, .138); zc = .155
    def craneo(d):
        q = max(0, -d[2]); return (1 - .3 * q ** 2.2, 1 - .12 * q ** 2 + (.06 * q if d[1] < 0 else -.1 * q), 1.)
    tubo([(0, .008, -.05), (0, .006, .06)], [.053, .05] if e.get('c') != 'e' else [.046, .043], piel, sub=2)
    esfera(0, 0, zc, *R, piel, 40, 28, craneo)
    for s in (-1, 1):
        esfera(s * .1, .012, zc - .008, .013, .024, .032, piel, 12, 10)
    sup = lambda x, z, k=0.: -R[1] * math.sqrt(max(0, 1 - (x / R[0]) ** 2 - ((z - zc) / R[2]) ** 2)) - k
    negro = mat('#14222F', .25)
    cierra = t is not None and .82 < t < .9
    for s in (-1, 1):
        x, z = s * .038, zc + .004
        esfera(x, sup(x, z, -.001), z, .0105, .006, .0155 if not cierra else .003, negro, 14, 10)
        esfera(x + .003, sup(x, z, .0045), z + .005, .003, .002, .0035, mat('#FFFFFF', .3, luz=1.), 8, 6)
        zz = zc + .038; cej = mat(PELO[e['pelo']] if e['pelo'] != 'cano' else '#7D858E', .8)
        tubo([(s * .021, sup(s * .021, zz, .001), zz + .006), (s * .038, sup(s * .038, zz, .001), zz + .009), (s * .057, sup(s * .057, zz, .001), zz - .001)], [.0035, .0042, .0028], cej, 8, 3)
    esfera(0, sup(0, zc - .024, .002), zc - .024, .0125, .016, .014, piel, 14, 10)
    boca = mat(mezcla(PIEL[e['piel']], '#8E2F35', .6), .6); zb = zc - .064
    yb = lambda x: -.104 + 9 * x * x
    tubo([(-.024, yb(.024), zb + .006), (-.012, yb(.012), zb), (0, yb(0), zb - .0015), (.012, yb(.012), zb), (.024, yb(.024), zb + .006)], [.0025, .0042, .0046, .0042, .0025], boca, 8, 3)

    # pelo: una esfera que asoma por encima del cráneo solo donde hay pelo
    pm = mat(PELO[e['pelo']], .6); est = e['corte']
    def capa(linea, vol, rizo=0.):
        def f(d):
            fr = -d[1]; lim = linea(d, fr); k = _suave(lim - .07, lim + .1, d[2])
            r = .9 + (.1 + vol(d)) * k
            if rizo:
                r += k * rizo * (math.sin(d[0] * 19 + d[2] * 7) * math.sin(d[1] * 17 + 2) * math.sin(d[2] * 21 + 1))
            c = craneo(d); return (r * c[0], r * c[1], r)
        esfera(0, .004, zc, *R, pm, 64, 48, f)
    corto = lambda d, fr: .5 if fr > .55 else (.5 - (.55 - fr) * 1.15 if fr > -.1 else -.5)
    bajo = lambda d, fr: .52 if fr > .6 else max(-.75, .52 - (.6 - fr) * 2.2)
    def mechones(lista, g=.03):
        for x0, y0, z0, x1, y1, z1 in lista:
            a, b = Vector((x0, y0, z0 + zc)), Vector((x1, y1, z1 + zc)); c = (a + b) / 2; c *= 1.0; c.z += .03
            tubo([a, c, b], [g * .55, g, g * .35], pm, 12, 5, .7)
    if est == 'corto':
        capa(corto, lambda d: .07 + .07 * max(0, d[2]))
        mechones([(-.055 + i * .028, .03 + .01 * (i % 2), .135, -.07 + i * .031, -.098 - .012 * (i % 2) + .02 * abs(i - 2) / 2, .088 + .006 * (i % 2)) for i in range(5)], .024)
    elif est == 'lado':
        capa(corto, lambda d: .08 + .1 * max(0, d[2]) * (1 + .9 * d[0]) + .05 * max(0, -d[1]) * max(0, d[2]))
        mechones([(.06 - .012 * i, .06 - i * .04, .125 + .006 * i, -.085 + .006 * i, .03 - i * .042, .095 - .004 * i) for i in range(4)], .034)
    elif est == 'tupe':
        capa(corto, lambda d: .05 + .17 * max(0, d[2]) ** 2 * (1 + .8 * max(0, -d[1])))
        mechones([(-.05 + i * .025, -.085, .1, -.045 + i * .022, .02, .17 - .004 * abs(i - 2)) for i in range(5)], .027)
    elif est == 'rizado':
        capa(corto, lambda d: .16 + .08 * max(0, d[2]), .16)
    elif est == 'afro':
        capa(bajo, lambda d: .38 + .06 * d[2], .1)
    elif est == 'rapado':
        capa(corto, lambda d: .025)
    elif est in ('melena', 'largo', 'ondas'):
        capa(bajo, lambda d: .1 + .05 * max(0, d[2]) * (1 - .6 * d[0]))
        fin = {'melena': -.03, 'largo': -.17, 'ondas': -.12}[est]; o = .012 if est == 'ondas' else 0
        for i in range(-5, 6):
            a = math.radians(90 + i * 19.5); x, y = math.cos(a), math.sin(a)
            tubo([(x * .1, .01 + y * .106, zc + .05), (x * .112 + o, .012 + y * .116, zc - .05), (x * .11 - o, .016 + y * .112, zc + (fin - .155) * .55), (x * .094 + o, .014 + y * .1, fin)], [.03, .034, .033, .02], pm, 10, 4)
    elif est in ('mono', 'coleta'):
        capa(bajo, lambda d: .06 + .03 * max(0, d[2]))
        if est == 'mono':
            esfera(0, .085, zc + .135, .058, .056, .052, pm, 24, 16)
        else:
            tubo([(0, .105, zc + .07), (0, .165, zc + .05), (.012, .17, zc - .06), (0, .14, zc - .15)], [.026, .04, .034, .012], pm, 14, 5)
    elif est == 'velo':
        vm = mat(e['acento'], .8)
        def f(d):
            fr = -d[1]; ov = (d[0] / .74) ** 2 + ((d[2] - .02) / .8) ** 2
            return 1.12 if fr < .1 or ov > 1.25 else (.86 + .26 * _suave(.75, 1.25, ov))
        esfera(0, .006, zc, R[0] * 1.02, R[1] * 1.02, R[2] * 1.03, vm, 72, 54, f)
        torno([(.155, -.11), (.14, -.05), (.105, .005), (.088, .05), (.08, .09)], vm, 0, .004, 0, 40, ry=.86)
    if e.get('barba'):
        def f(d):
            fr = -d[1]; lim = -.2 - .22 * max(0, fr - .55) * 2
            hueco = ((d[0]) / .3) ** 2 + ((d[2] + .47) / .075) ** 2 < 1 and fr > 0
            k = (1 - _suave(lim - .1, lim + .05, d[2])) * _suave(-.25, .05, fr)
            r = .92 + (.08 + .05) * k * (0 if hueco else 1); c = craneo(d); return (r * c[0], r * c[1], r)
        esfera(0, 0, zc, *R, pm, 72, 54, f)
    import bpy
    def aro(x, y, z, r, g, m, rot):
        bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=g, location=(0, 0, 0), major_segments=32, minor_segments=8)
        q = bpy.context.object; q.data.materials.append(m); q.data.polygons.foreach_set('use_smooth', [True] * len(q.data.polygons))
        q.parent = e['_cab']; q.location = (x, y, z); q.rotation_euler = rot; return q
    if e.get('gafas'):
        gm = mat(e['gafas'], .3)
        for s in (-1, 1):
            aro(s * .039, -.117, zc + .003, .027, .0036, gm, (math.radians(90), 0, math.radians(s * 12)))
            tubo([(s * .066, -.108, zc + .008), (s * .101, -.03, zc + .01), (s * .104, .02, zc + .004)], .003, gm, 8, 2)
        tubo([(-.012, -.122, zc + .008), (.012, -.122, zc + .008)], .003, gm, 8, 1)
    if e.get('auricular'):
        am = mat('#F4F7F9', .35); aro(0, .01, zc + .012, .125, .009, am, (math.radians(90), 0, 0)).scale = (1, 1.18, 1)
        for s in (-1, 1):
            g = nodo(padre=e['_cab']); g.location = (s * .112, .01, zc - .01); g.rotation_euler.y = math.radians(90); grupo(g)
            cil(0, 0, -.014, .036, .028, mat(MARINO, .4)); grupo(e['_cab'])
        if e['auricular'] == 'micro':
            tubo([(.118, -.01, zc - .03), (.098, -.085, zc - .075), (.045, -.13, zc - .08)], .0045, mat(MARINO, .4), 8, 4); esfera(.04, -.132, zc - .08, .01, .009, .009, mat(MARINO, .6), 12, 8)


def personaje(e, t=None, x=0, y=0, z=0, giro=0, escala=1.):
    """Construye un personaje. Con `t` entre 0 y 1, el momento de su gesto de
    trabajo; sin él, la pose quieta de una especialidad sin ejecución."""
    e = dict(e); raiz = nodo(x, y, z, giro, escala); grupo(raiz)
    q = 0 if t is None else 1; f = 2 * math.pi * (t or 0)
    T = TRONCO[e['c']]; piel = mat(PIEL[e['piel']], .55)
    ropa, int_, pant = M(e['ropa']), M(e.get('dentro', '#FFFFFF')), M(e.get('pantalon', '#22374D'))
    zap = mat(e.get('zapato', '#26313C'), .5); tipo = e['traje']
    # piernas
    falda = e.get('falda')
    for s in (-1, 1):
        pie = (s * .1, -.0, .085)
        if falda:
            tubo([(s * .085, 0, .7), (s * .088, -.01, .48), (s * .09, .005, .09)], [.062, .05, .034], piel if falda != 'media' else M('#2A3A4A'))
        else:
            tubo([(s * .083, .0, .9), (s * .092, -.012, .5), (pie[0], .004, .1)], [.088, .068, .057], pant)
        planta = lambda d: (1, 1 + .06 * d[1], 1 if d[2] > 0 else .35)
        esfera(pie[0] + s * .008, -.045, .03, .056, .135, .07, zap, 22, 16, planta)
        esfera(pie[0] + s * .008, -.045, .014, .059, .14, .022, mat('#FFFFFF' if e.get('deportivo') else '#10181F', .6), 22, 10)
    if falda:
        torno([(.19, .5), (.187, .6), (.178, .8), (.168, .95), (.14, 1.05)], M(e['pantalon']), n=40, ry=.72)
    else:
        tronco(T, pant, .84, 1.02, .002)
    # torso
    respira = nodo(padre=raiz); respira.scale = (1, 1 + q * .018 * math.sin(f), 1 + q * .003 * math.sin(f)); grupo(respira)
    if tipo in ('americana', 'bata', 'cardigan'):
        largo = dict(americana=.83, bata=.6, cardigan=.8)[tipo]
        if tipo == 'bata':
            torno([(.205, .56), (.2, .7), (.185, .9), (.17, 1.0)], ropa, n=40, ry=.74)
        tronco(T, ropa, .84, 1.5, .012)
        tronco(T, int_, 1.3, 1.515, .004)
        parche(T, [(1.47, -.055, .055), (1.35, -.05, .05), (1.14, -.008, .008)] if tipo != 'cardigan' else [(1.47, -.055, .055), (1.3, -.05, .05), (.86, -.04, .04)], int_, .0135)
        if tipo != 'cardigan':
            sol = M(mezcla(e['ropa'], '#FFFFFF' if e['ropa'] < '#8' else '#8FA3B3', .14))
            for s in (-1, 1):
                L = [(1.475, .05, .075), (1.38, .05, .1), (1.3, .038, .085), (1.14, .004, .02)]
                parche(T, [(z_, min(s * a, s * b), max(s * a, s * b)) for z_, a, b in L], sol, .0175)
            for z_ in (1.1, 1.02):
                esfera(.012, _frente(T, .012, z_, .014), z_, .008, .004, .008, mat('#2B3A48', .4), 10, 8)
        else:
            for z_ in (1.2, 1.08, .96):
                esfera(.052, _frente(T, .052, z_, .014), z_, .008, .004, .008, mat('#E8D9BE', .4), 10, 8)
        if e.get('corbata'):
            cm = M(e['corbata'], .5); parche(T, [(1.475, -.014, .014), (1.45, -.012, .012), (1.25, -.024, .024), (1.17, -.004, .004)], cm, .02)
    else:
        tronco(T, ropa, .87, 1.505, .006 if tipo != 'sudadera' else .018)
        if tipo in ('camisa', 'chaleco'):
            sobre = M(e['chaleco']) if tipo == 'chaleco' else None
            if sobre:
                tronco(T, sobre, .86, 1.47, .014)
                parche(T, [(1.475, -.07, .07), (1.36, -.05, .05), (1.2, -.004, .004)], ropa, .0165)
                for z_ in (1.14, 1.05, .96):
                    esfera(.0, _frente(T, 0, z_, .016), z_, .008, .004, .008, mat('#E8EEF2', .4), 10, 8)
            else:
                parche(T, [(1.47, -.011, .011), (.9, -.011, .011)], M(mezcla(e['ropa'], '#8FA3B3', .25)), .008)
            for s in (-1, 1):
                malla([(0, -.078, 1.462), (s * .075, -.05, 1.515), (s * .07, -.088, 1.445), (s * .03, -.108, 1.415)], [(0, 1, 2, 3)], ropa).modifiers.new('s', 'SOLIDIFY').thickness = .008
            if e.get('corbata'):
                parche(T, [(1.465, -.015, .015), (1.44, -.012, .012), (1.25, -.025, .025), (1.18, -.004, .004)], M(e['corbata'], .5), .019)
        if tipo == 'sudadera':
            tubo([(-.085, -.055, 1.46), (-.09, .04, 1.5), (0, .1, 1.49), (.09, .04, 1.5), (.085, -.055, 1.46)], .034, ropa, 12, 5)
            for s in (-1, 1):
                tubo([(s * .03, -.108, 1.43), (s * .034, -.14, 1.3)], .005, mat('#FFFFFF', .6), 8, 2)
            parche(T, [(1.06, -.085, .085), (.94, -.11, .11)], M(mezcla(e['ropa'], '#001D3D', .2)), .024)
        if tipo == 'cuello':
            tubo([(-.055, 0, 1.49), (0, -.055, 1.49), (.055, 0, 1.49), (0, .055, 1.49), (-.055, 0, 1.49)], .024, ropa, 12, 5)
    if e.get('delantal'):
        dm = M(e['delantal']); parche(T, [(1.33, -.085, .085), (1.1, -.1, .1), (.87, -.135, .135)], dm, .018)
        torno([(.185, .62), (.184, .75), (.182, .9), (.18, .95)], dm, n=40, ry=.73)
        for s in (-1, 1):
            tubo([(s * .08, -.11, 1.32), (s * .075, -.05, 1.49), (s * .06, .03, 1.52)], .009, dm, 8, 4)
    if e.get('pañuelo'):
        tubo([(-.075, .0, 1.5), (0, -.088, 1.465), (.075, 0, 1.5), (0, .075, 1.5), (-.075, 0, 1.5)], .03, M(e['pañuelo']), 12, 6)
        tubo([(.03, -.095, 1.45), (.045, -.13, 1.34), (.04, -.135, 1.25)], [.028, .03, .022], M(e['pañuelo']), 12, 4, .5)
    if e.get('tarjeta'):
        for s in (-1, 1):
            tubo([(s * .06, -.04, 1.5), (s * .05, -.1, 1.4), (0, -.142, 1.19)], .0045, mat(TURQUESA, .5), 8, 4)
        caja(0, -.145, 1.1, .065, .006, .09, mat('#FFFFFF', .5), .004); caja(0, -.149, 1.15, .065, .004, .022, mat(TURQUESA, .5), 0)
    if e.get('cascos'):
        tubo([(-.1, -.05, 1.44), (-.085, .06, 1.49), (.085, .06, 1.49), (.1, -.05, 1.44)], .01, mat('#F4F7F9', .4), 10, 5)
        for s in (-1, 1):
            esfera(s * .092, -.085, 1.415, .034, .024, .04, mat(MARINO, .4), 18, 12)
    if e.get('insignia'):
        cil(0, 0, 0, .001, .001, ropa)

    # brazos y herramienta
    manga = e.get('manga', 'larga'); puno = int_ if tipo in ('americana', 'bata') else None
    g = .93 if e['c'] == 'e' else 1.
    o = e['usa']; gesto = q * math.sin(f); gesto2 = q * math.sin(2 * f)
    pos, inc, izq, der = {  # centro de la herramienta, inclinación, mano izquierda y derecha
        'sujeta': ((.03, -.3, 1.14), -24, (.16, -.255, 1.06), (-.08 + .05 * gesto, -.325, 1.17 + .035 * gesto2)),
        'muestra': ((0, -.3, 1.17), -12, (.215, -.25, 1.13), (-.215, -.25, 1.13)),
        'costado': ((.235, -.05, 1.02), 0, (.215, -.07, 1.0), (-.25, -.02, .88)),
        'oido': ((-.125, -.03, 1.66), 0, (.2, -.17, 1.02), (-.15, -.07, 1.6)),
        'frente': ((-.1, -.33, 1.34), -8, (.17, -.05, 1.0), (-.12, -.27, 1.28)),
        'bandeja': ((0, -.29, 1.2), 0, (.1, -.25, 1.05), (-.1, -.25, 1.05)),
        'mira': ((-.1, -.34, 1.36), 0, (.2, -.1, .98), (-.1, -.28, 1.17)),
        'teclea': ((0, -.3, 1.14), 0, (.17, -.27, 1.02), (-.07, -.235 + .012 * gesto2, 1.085 + .02 * abs(gesto2))),
    }[e['pose']]
    pos = Vector(pos)
    if e['pose'] in ('muestra', 'bandeja', 'mira', 'frente'):
        dz = Vector((.02 * gesto if e['pose'] in ('mira', 'frente') else 0, 0, .018 * gesto)); pos += dz; der = Vector(der) + dz
        if e['pose'] in ('muestra', 'bandeja'):
            izq = Vector(izq) + dz
    if e['pose'] in ('costado', 'oido') and q:
        der = Vector((-.24, -.2, 1.12 + .05 * gesto)) if e['pose'] == 'costado' else Vector(der)
        izq = Vector(izq) if e['pose'] == 'costado' else Vector((.22, -.22, 1.05 + .05 * gesto))
    if e['pose'] == 'costado' and not q and e.get('bolsillo', True):
        der = (-.2, -.06, .9)
    brazo(1, izq, manga, piel, ropa, g, puno); brazo(-1, der, manga, piel, ropa, g, puno)
    h = herramienta(o, e.get('dib', 'texto'), e.get('color', e['acento']), respira)
    h.location = pos; h.rotation_euler = (math.radians(inc), 0, {'oido': math.radians(-80), 'costado': math.radians(78)}.get(e['pose'], 0))
    if e.get('lapiz'):
        d = Vector(der); tubo([d + Vector((.0, -.05, -.035)), d + Vector((-.02, .0, .1))], [.004, .007], mat(e['lapiz'], .4), 10, 1)

    # cabeza
    cab = nodo(padre=respira); cab.location = (0, 0, 1.515 if e['c'] == 'r' else 1.5)
    mira = {'sujeta': 15, 'bandeja': 13, 'teclea': 15, 'muestra': 2, 'mira': 3}.get(e['pose'], 0)
    cab.rotation_euler = (math.radians(-13 + mira * (1 if q else .3) + q * 2.5 * math.sin(f)), 0, math.radians(q * 7 * math.sin(f + .6) + e.get('ladea', 0)))
    cab.scale = (1.14,) * 3
    e['_cab'] = cab; grupo(cab); cabeza(e, piel, t)
    grupo(None)
    return raiz


S, G, C, O, I, K, F = (COLOR[k] for k in ('strategy', 'growth', 'creative', 'operations', 'innovation', 'tech', 'finance'))
R = dict
ELENCO = {
    'strategy-planning': R(c='e', piel='c', pelo='negro', corte='melena', traje='americana', ropa=S, dentro='#FFFFFF', pantalon=S, acento=S, usa='lamina', dib='ruta', pose='muestra'),
    'strategy-research': R(c='r', piel='b', pelo='cano', corte='lado', barba=1, gafas='#22374D', traje='americana', ropa='#7C93A8', dentro='#FFFFFF', pantalon='#22374D', acento=S, usa='lupa', pose='mira'),
    'strategy-coordination': R(c='r', piel='e', pelo='negro', corte='rapado', auricular='micro', tarjeta=1, traje='camisa', manga='media', ropa='#DCEBF5', pantalon='#1D3852', acento=S, usa='portapapeles', dib='lista', pose='sujeta', lapiz=TURQUESA),
    'growth-research': R(c='e', piel='d', pelo='negro', corte='afro', traje='cuello', ropa='#FFFFFF', pantalon=G, acento=G, usa='tableta', dib='barras', pose='sujeta', ladea=6),
    'growth-proposals': R(c='r', piel='a', pelo='castano', corte='lado', traje='americana', ropa='#24415C', dentro='#FFFFFF', corbata=G, pantalon='#24415C', acento=G, usa='carpeta', dib='texto', pose='costado'),
    'growth-followup': R(c='e', piel='b', pelo='castano', corte='ondas', traje='americana', ropa='#E9E2D5', dentro=G, pantalon='#33495D', acento=G, usa='telefono', dib='lista', pose='mira'),
    'creative-brand': R(c='r', piel='b', pelo='negro', corte='tupe', barba=1, traje='cuello', ropa='#1C2733', pantalon='#3A4C5C', acento=C, usa='abanico', pose='mira', deportivo=1, zapato='#FFFFFF'),
    'creative-design': R(c='e', piel='a', pelo='cobre', corte='mono', gafas='#C2472D', traje='camisa', manga='media', ropa='#FFFFFF', delantal='#24415C', pantalon='#5C7185', acento=C, usa='tableta', dib='imagen', pose='sujeta', lapiz='#FFFFFF', deportivo=1, zapato='#FFFFFF'),
    'creative-copy': R(c='r', piel='d', pelo='negro', corte='rizado', gafas='#3E2A20', traje='cardigan', ropa='#B9794A', dentro='#FFFFFF', pantalon='#22374D', acento=C, color=C, usa='libreta', pose='sujeta', lapiz='#FFC857'),
    'creative-social': R(c='e', piel='b', pelo='rubio', corte='coleta', traje='sudadera', ropa=C, pantalon='#22374D', acento=C, usa='telefono', dib='curso', pose='frente', deportivo=1, zapato='#FFFFFF'),
    'creative-analytics': R(c='r', piel='c', pelo='cafe', corte='corto', traje='camisa', ropa='#F4D9D1', pantalon='#3A4C5C', acento=C, usa='tableta', dib='linea', pose='sujeta', gafas='#22374D'),
    'operations-project': R(c='r', piel='b', pelo='cafe', corte='lado', traje='chaleco', ropa='#FFFFFF', chaleco=O, corbata=MARINO, pantalon='#22374D', acento=O, usa='portapapeles', dib='lista', pose='sujeta', lapiz=MARINO),
    'operations-instruction': R(c='e', piel='e', pelo='negro', corte='mono', traje='americana', ropa='#BFE3F4', dentro='#FFFFFF', falda=1, pantalon=MARINO, acento=O, usa='lamina', dib='flujo', pose='muestra'),
    'operations-content': R(c='r', piel='a', pelo='cobre', corte='corto', barba=1, traje='sudadera', ropa='#33587A', pantalon='#8A7B68', acento=O, usa='laptop', dib='texto', pose='teclea', deportivo=1, zapato='#FFFFFF'),
    'operations-visual': R(c='e', piel='c', pelo='cafe', corte='largo', traje='cuello', ropa='#FFC857', pantalon='#24415C', acento=O, usa='lamina', dib='imagen', pose='muestra'),
    'operations-qa': R(c='e', piel='c', pelo='negro', corte='velo', gafas='#22374D', traje='cardigan', ropa='#2F6F93', dentro='#FFFFFF', falda='media', pantalon=MARINO, acento='#E3F0F6', usa='portapapeles', dib='lista', pose='sujeta', lapiz='#1B7A5E'),
    'operations-media': R(c='r', piel='d', pelo='negro', corte='rizado', barba=1, cascos=1, traje='camisa', manga='corta', ropa='#1C2733', pantalon='#5C7185', acento=O, usa='camara', pose='bandeja', deportivo=1, zapato=TURQUESA),
    'operations-lms': R(c='r', piel='f', pelo='negro', corte='corto', tarjeta=1, traje='cuello', manga='media', ropa=O, pantalon='#22374D', acento=O, usa='cubo', pose='bandeja'),
    'innovation-product': R(c='e', piel='a', pelo='negro', corte='melena', traje='camisa', manga='media', ropa='#FFFFFF', delantal=I, pantalon='#22374D', acento=I, usa='prototipo', pose='bandeja'),
    'innovation-research': R(c='r', piel='c', pelo='cano', corte='rizado', gafas='#9A6100', traje='bata', ropa='#F7FAFC', dentro='#BFE3F4', pantalon='#5C7185', acento=I, usa='tableta', dib='linea', pose='sujeta'),
    'innovation-academy': R(c='e', piel='b', pelo='cano', corte='melena', pañuelo=I, traje='americana', ropa='#24415C', dentro='#FFFFFF', falda='media', pantalon='#24415C', acento=I, usa='libros', pose='bandeja'),
    'finance-costs': R(c='e', piel='d', pelo='cafe', corte='ondas', gafas='#22374D', traje='camisa', ropa='#E6EDF3', pantalon=F, acento=F, usa='calculadora', dib='calc', pose='sujeta'),
    'finance-admin': R(c='r', piel='b', pelo='cano', corte='corto', traje='chaleco', ropa='#FFFFFF', chaleco=F, corbata=TINTA, pantalon='#22374D', acento=F, usa='archivador', pose='costado'),
    'tech-engineering': R(c='r', piel='c', pelo='negro', corte='corto', barba=1, traje='sudadera', ropa='#16324C', pantalon='#5C7185', acento=K, usa='laptop', dib='codigo', pose='teclea', deportivo=1, zapato='#FFFFFF'),
    'tech-integrations': R(c='e', piel='a', pelo='cafe', corte='coleta', tarjeta=1, traje='camisa', manga='media', ropa=K, pantalon='#22374D', acento=K, usa='conectores', pose='bandeja', deportivo=1, zapato='#FFFFFF'),
    'tech-quality': R(c='e', piel='f', pelo='negro', corte='rizado', traje='americana', ropa=K, dentro='#FFFFFF', pantalon='#22374D', acento=K, usa='lamina', dib='escudo', pose='muestra'),
}
