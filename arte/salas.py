"""El espacio propio de cada departamento, y dónde se para cada especialidad.
Ejecutar: python salas.py <salida> [slug …]"""
import json, sys
from muebles import *
from personajes import ELENCO

ALTO = 2.9
# ancho, fondo, pared izquierda, pared derecha, suelo
PLANTA = {
    'strategy': (10.5, 7.6, COLOR['strategy'], '#F6F9FB', '#E2C6A0'),
    'growth': (10.5, 7.6, '#EFF4F6', '#CFE6DD', '#D5DDE1'),
    'creative': (10.5, 7.6, '#F6DDD5', '#F7F4EF', '#E6DDD0'),
    'operations': (13.2, 8.2, '#E9F2F7', '#CDE5F3', '#CFDAE2'),
    'innovation': (10.5, 7.6, '#F8F4EC', '#F1DFBE', '#E3D9C8'),
    'tech': (10.5, 7.6, '#0C3A48', '#CFE7EA', '#BFCDD5'),
    'finance': (10.5, 7.6, '#E9EFF4', COLOR['finance'], '#DFC8A8'),
}
# Dónde está cada especialidad en su sala, y hacia dónde mira (45 = a cámara).
PUESTOS = {
    'strategy-planning': (2.3, 2.1, 50), 'strategy-research': (8.1, 5.2, 30), 'strategy-coordination': (7.4, 1.3, 40),
    'growth-research': (2.75, 4.65, 52), 'growth-proposals': (4.7, 0.9, 45), 'growth-followup': (8.6, 3.7, 32),
    'creative-brand': (2.2, 4.9, 55), 'creative-design': (3.4, 1.7, 50), 'creative-copy': (5.45, 3.35, 42), 'creative-social': (7.3, 4.6, 40), 'creative-analytics': (7.2, 3.0, 40),
    'operations-project': (1.9, 5.5, 55), 'operations-instruction': (1.9, 2.3, 55), 'operations-content': (5.4, 1.0, 50), 'operations-qa': (5.2, 5.1, 42),
    'operations-visual': (7.9, 5.6, 35), 'operations-media': (11.5, 4.9, 30), 'operations-lms': (9.0, 1.5, 40),
    'innovation-product': (2.4, 3.1, 55), 'innovation-research': (4.9, 4.9, 45), 'innovation-academy': (6.6, 1.2, 35),
    'finance-costs': (3.1, 2.6, 50), 'finance-admin': (8.0, 3.6, 35),
    'tech-engineering': (3.0, 2.0, 50), 'tech-integrations': (5.6, 4.5, 42), 'tech-quality': (7.3, 1.0, 38),
}


def ventanal(x, y, a, giro=0, z=.75, h=1.75):
    f = en(x, y, giro, z); n = max(2, round(a / 1.1))
    panel(0, -.07, -.03, a, h, dib('cielo', 500, max(140, int(500 * h / a))), 0, .55, BLANCO, .06)
    for i in range(n):
        w = a / n
        if i: caja((i - n / 2) * w, -.09, 0, .05, .05, h, B(), .006)
    caja(0, -.1, -.07, a + .16, .24, .04, B(), .01); f()


def cuarto(slug):
    W, D, izq, der, suelo = PLANTA[slug]
    caja(W / 2, D / 2, -.28, W, D, .28, mat('#FFFFFF', .5), .05)
    if suelo in ('#E2C6A0', '#DFC8A8'):  # tarima
        k = 0; y = .0
        while y < D - .01:
            x = -1.3 * ((k * 3) % 4) / 4
            while x < W:
                a, b = max(x, 0), min(x + 2.4, W)
                if b > a + .01: caja((a + b) / 2, y + .19, 0, b - a - .008, .372, .012, mat(mezcla(suelo, ('#C9A676', '#F3E2C8', '#D9BC92')[(k * 5 + int(x * 3)) % 3], .35), .5), .002)
                x += 2.4
            y += .38; k += 1
    else:
        caja(W / 2, D / 2, 0, W, D, .012, mat(suelo, .6), .002)
    caja(-.1, D / 2, -.27, .2, D, ALTO + .27, mat(izq, .8), 0); caja(W / 2 - .1, D + .1, -.27, W + .2, .2, ALTO + .27, mat(der, .8), 0)
    caja(-.1, D / 2 - .05, ALTO, .24, D + .06, .07, B(), .0); caja(W / 2 - .1, D + .1, ALTO, W + .24, .24, .07, B(), .0)
    caja(.02, D / 2, .012, .03, D, .1, B(), .005); caja(W / 2, D - .02, .012, W, .03, .1, B(), .005)
    # línea de luz de la marca, a lo largo de las dos paredes
    caja(.03, D / 2, ALTO - .12, .03, D - .1, .035, mat(TURQUESA, .4, luz=.35), .005); caja(W / 2, D - .03, ALTO - .12, W - .1, .03, .035, mat(TURQUESA, .4, luz=.35), .005)
    return W, D


IZQ = 90  # lo que cuelga de la pared izquierda mira a +x


def strategy():
    W, D = cuarto('strategy'); c = COLOR['strategy']
    pantalla(.07, 3.9, .75, 3.5, 'hoja-ruta', IZQ, .8); ventanal(7.6, D, 4.4); estanteria(3.1, D - .2, a=3.4, h=2.25, semilla=3)
    alfombra(5., 4., 4.4, 0, '#C9D9E6', True); cil(5., 4., .7, 1.3, .05, Rm(), 64); torno([(.55, 0), (.5, .04), (.16, .1), (.16, .7)], B(), 5., 4.)
    cil(5., 4., .75, .42, .02, mat(TURQUESA, .3, luz=.1), 48)
    for i in range(6): a = math.radians(i * 60 + 30); silla(5 + 1.75 * math.cos(a), 4 + 1.75 * math.sin(a), i * 60 + 30 - 90, c)
    globo(.85, 6.8); sofa(9.3, 6.6, 0, 1.5, '#DCE5EC'); planta(W - .5, 5.3, 1.3); planta(.7, .7, 1.7, semilla=3); mesa(9.5, 1.1, .4, .45); sofa(9.5, 2.3, -90 + 180, .95, c, None)
    escritorio(4.7, 1.0, 0, ('flujo',), 1.5, c, con_silla=False); lampara(5, 4, 2.3, .34, c)


def growth():
    W, D = cuarto('growth'); c = COLOR['growth']
    pantalla(.07, 4.7, .75, 3.1, 'embudo', IZQ, .7); ventanal(4.6, D, 4.2); cabina(9.5, 6.75, 0, c); cabina(8.1, 6.75, 0, TINTA)
    escritorio(1.5, 6.3, 0, ('barras', 'lista'), 1.8, c); escritorio(4.3, 6.2, 0, ('linea',), 1.6, c)
    alfombra(7.6, 2., 4.2, 3., '#CFE6DD'); sofa(8.9, 1.5, 90 + 180 + 180, 1.9, '#F3F6F7', c); sofa(7.2, 3.0, 0, 1.5, c, '#FFFFFF'); mesa(7.3, 1.5, .5); torno([(.05, 0), (.08, .12), (.04, .2)], mat(TURQUESA, .4), 7.3, 1.5, .42, 20)
    caja(2.6, 1.6, 1.02, 1.9, .7, .05, Rm(), .02); [caja(2.6 + s * .8, 1.6, 0, .07, .5, 1.02, B(), .015) for s in (-1, 1)]; [taburete(2.1 + i * .95, 1.0, c) for i in range(2)]; monitor(2.6, 1.75, 'ruta', 1.07, .5)
    planta(.6, .7, 1.6); planta(6.6, 7.1, 1.4, semilla=2); planta(W - .5, 4.6, 1.2, c, 5)


def creative():
    W, D = cuarto('creative'); c = COLOR['creative']
    pantalla(.07, 5.1, .6, 3.4, 'moodboard', IZQ, .25, ROBLE, .56); pantalla(5.3, D - .07, .8, 2.7, 'calendario', 0, .3, ROBLE); ventanal(2.1, D, 2.3)
    escritorio(1.25, 1.7, 90, ('imagen',), 1.7, c, con_silla=False); silla(2.05, .9, -120, c); caballete(3.4, 6.1, 12); caballete(6.1, 6.3, -6, 'curso')
    for i, k in enumerate(('#001D3D', '#0177B6', TURQUESA, '#7FE3EF', '#FFC857', c)): cil(.35, 2.9 + i * .0, .0 + i * .11, .16, .1, mat(k, .5), 24)
    escritorio(9.2, 1.5, 0, ('linea', 'barras'), 1.9, c)
    caja(8.7, D - .12, .3, 2.7, .06, 2.3, mat('#F2B8A8', .9), .02); caja(8.7, D - 1.05, .012, 2.7, 1.85, .012, mat('#F2B8A8', .9), .002); foco(7.0, 6.9, 45); foco(10.15, 6.3, -35); tripode(8.5, 4.6, 180); puf(8.5, 6.5, c); puf(9.2, 6.8, TURQUESA, .32); puf(6.9, .9, '#F2B8A8', .36)
    mesa(5.3, 2.1, .55, .72); silla(4.6, 2.7, 130, c, True); silla(6., 1.5, -50, '#F1ECE4', True); [caja(5.2 + i * .08, 2.1, .72 + i * .03, .3, .22, .03, mat(k, .6), .004, 20 * i) for i, k in enumerate((MARINO, BLANCO, c))]
    planta(.6, 6.95, 1.6, c); planta(W - .5, 3.3, 1.3, semilla=4); planta(.6, .5, 1.1, TURQUESA, 6)


def operations():
    W, D = cuarto('operations'); c = COLOR['operations']
    # proyectos y clientes
    pantalla(.07, 6.0, .7, 3.3, 'kanban', IZQ, .3, BLANCO); escritorio(3.9, 7.1, 0, ('lista', 'flujo'), 1.9, c)
    # diseño instruccional
    pantalla(.07, 2.1, .7, 2.9, 'mapa-curso', IZQ, .3, BLANCO); alfombra(3.9, 2.9, 3.3, 0, '#CFE6F4', True); mesa(3.9, 2.9, .85, .73)
    for i in range(4): a = math.radians(i * 90 + 20); silla(3.9 + 1.25 * math.cos(a), 2.9 + 1.25 * math.sin(a), i * 90 + 20 - 90, (c, '#F1ECE4')[i % 2], True)
    [caja(3.8, 2.95, .73 + i * .05, .34 - i * .03, .25, .05, mat(k, .6), .006, 15 * i) for i, k in enumerate((MARINO, TURQUESA, '#FFC857'))]; estanteria(6.3, D - .2, a=2., h=1.5, semilla=8)
    # separación de vidrio entre equipos
    caja(6.55, 2.0, 0, .05, 3.4, 1.25, mat('#BFE9F2', .1, alfa=.35), .01); caja(6.55, 2.0, 1.25, .07, 3.4, .04, B(), .01)
    # producción
    ventanal(6.3, D, 1.9, 0, 1.75, .85); caja(10.7, D - .1, .3, 3.6, .05, 2.35, mat('#2FA36B', .9), .01); caja(10.7, D - .85, .012, 3.6, 1.5, .01, mat('#2FA36B', .9), .002); foco(8.75, 7.3, 50); foco(12.75, 6.9, -35); tripode(10.3, 5.3, 180)
    escritorio(11.6, 2.9, 0, ('edicion', 'edicion'), 2., c); escritorio(8.6, 3.2, 0, ('edicion',), 1.6, c, con_silla=False); micro(8.0, 3.05)
    planta(.6, 7.6, 1.5); planta(.6, .5, 1.3, c, 3); planta(W - .5, .6, 1.5, semilla=7); puf(10.6, .9, TURQUESA, .36)


def innovation():
    W, D = cuarto('innovation'); c = COLOR['innovation']
    pantalla(.07, 5.3, .7, 3.2, 'pizarra', IZQ, .25, ROBLE); ventanal(3., D, 3.)
    f = en(3.3, 6.0); caja(0, 0, .86, 3.3, .85, .06, Rm(), .015)
    for s in (-1, 0, 1): caja(s * 1.5, 0, 0, .09, .7, .86, mat(c, .5), .015)
    impresora(-1.1, .05, .92); torno([(.16, 0), (.17, .03), (.03, .05)], B(), .1, 0, .92); esfera(.1, 0, 1.13, .14, .14, .14, mat('#9DEBF4', .1, alfa=.5), 24, 16); esfera(.1, 0, 1.12, .06, .06, .06, mat('#FFC857', .4, luz=2.), 14, 10)
    [caja(.75 + i * .2, -.05 + .1 * (i % 2), .92, .17, .17, .17 + .08 * i, mat(k, .5), .015, 12 * i) for i, k in enumerate((TURQUESA, c, MARINO))]; f()
    [taburete(2.4 + i * .95, 5.05, c) for i in range(1)]
    alfombra(1.9, 1.5, 2.5, 0, '#F0DDB8', True); mesa(1.7, 1.3, .55, .72); silla(.9, 1.7, 110, c, True); silla(2.3, .6, -30, TURQUESA, True); torno([(.07, 0), (.07, .1), (.02, .16), (.05, .3)], mat(TURQUESA, .3), 1.7, 1.3, .72, 24)
    # Learn5 Academy
    pantalla(7.8, D - .07, .8, 3.1, 'academia', 0, .7); alfombra(7.9, 4.6, 4.3, 2.3, '#F0DDB8'); atril(6.5, 6.3, 25); gradas(9.4, 3.3, 90 - 180, c, 2.7, 2)
    f = en(0, 0); f(); planta(W - .5, 7., 1.5); planta(.6, 7., 1.2, c, 2); planta(5.4, .6, 1.4, semilla=5); puf(8.1, .9, TURQUESA, .36); puf(9.1, 1.1, c, .36)


def tech():
    W, D = cuarto('tech'); c = COLOR['tech']
    pantalla(.07, 4.3, .75, 3.6, 'red', IZQ, 1.1); [rack(6.5 + i * .8, D - .55) for i in range(5)]
    caja(8.1, D - 1.35, 0, 4.4, .04, 2.3, mat('#BFE9F2', .08, alfa=.22), .01); caja(8.1, D - 1.35, 2.3, 4.4, .07, .05, mat(c, .4), .01); ventanal(2.9, D, 3.8)
    escritorio(1.9, 6.1, 0, ('codigo', 'red'), 2., c); escritorio(4.4, 6.1, 0, ('codigo',), 1.6, c)
    alfombra(4.6, 2.9, 3.4, 2.2, '#BFDDE2'); caja(4.6, 2.9, .98, 2., .8, .05, B(.3), .02); [caja(4.6 + s * .8, 2.9, 0, .08, .6, .98, mat(c, .5), .015) for s in (-1, 1)]; monitor(4.2, 3.05, 'flujo', 1.03, .55); [caja(5. + i * .16, 2.8, 1.03, .13, .13, .06 + .05 * i, mat(k, .4), .01) for i, k in enumerate((TURQUESA, MARINO, '#FFC857'))]; [taburete(4. + i * 1.1, 2.15, c) for i in range(2)]
    escritorio(9.5, 3.6, 90, ('escudo', 'codigo'), 1.9, c); puf(9., .9, TURQUESA); planta(.6, .7, 1.6); planta(W - .5, 5., 1.2, c, 2); planta(.6, 7., 1.3, semilla=4)


def finance():
    W, D = cuarto('finance'); c = COLOR['finance']
    pantalla(5.2, D - .07, .8, 3.3, 'dona', 0, .35, BLANCO); ventanal(.02, 4.9, 3.4, IZQ); archivo(9.3, D - .35, n=4); caja_fuerte(.75, 6.95, 90 - 45)
    escritorio(3.2, 5.0, 0, ('calc', 'linea'), 1.9, c); escritorio(6.5, 5.0, 0, ('lista',), 1.7, c)
    alfombra(5.8, 1.9, 3.2, 2.5, '#CBD8E3'); mesa(5.8, 1.9, .65, .73); [silla(5.8 + 1.05 * math.cos(math.radians(a)), 1.9 + 1.05 * math.sin(math.radians(a)), a - 90, MARINO) for a in (0, 120, 240)]
    caja(5.75, 1.95, .73, .32, .24, .03, mat(MARINO, .5), .005, 15); estanteria(.2, 1.7, 90, 2.2, 1.5, B(), 5); sofa(9.5, 1.7, 90, 1.5, '#F3F6F7', TURQUESA)
    planta(.6, .4, 1.3); planta(W - .5, 3.6, 1.5, semilla=4); planta(7.7, 7.1, 1.3, c, 6)


ROLES = lambda slug: [i for i in PUESTOS if i.startswith(slug + '-')]
ESCALA_FIG = 1.2


def encuadre(slug, ancho=1600, muestras=72):
    """Deja lista la sala y su cámara; devuelve dónde se para cada personaje."""
    limpiar(); globals()[slug]()
    W, D = PLANTA[slug][:2]; escala = (W + D) / 2 ** .5 + .9
    alto_m = (W + D) / 2 ** .5 * math.sin(math.radians(35.26)) + ALTO * math.cos(math.radians(35.26)) + .9
    escena(ancho, int(ancho * alto_m / escala), escala, (W / 2, D / 2, ALTO * .5 - .16), muestras, sombra=-.285)
    return dict(proporcion=round(escala / alto_m, 4), metros=round(escala, 3),
                puestos={i: en_pantalla((x, y, 0)) for i, (x, y, _) in PUESTOS.items() if i.startswith(slug + '-')})


if __name__ == '__main__':
    from personajes import personaje
    salida, *slugs = sys.argv[1:]
    prueba = os.environ.get('PRUEBA')
    for s in slugs or PLANTA:
        plano = encuadre(s, 1000 if prueba else 1600, 20 if prueba else 48)
        json.dump(plano, open(f'{salida}/sala-{s}.json', 'w'))
        if prueba:
            for i in ROLES(s): x, y, g = PUESTOS[i]; personaje(ELENCO[i], None, x, y, 0.01, g, ESCALA_FIG)
        render(f'{salida}/sala-{s}.png')
