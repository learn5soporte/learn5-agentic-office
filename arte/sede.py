"""La sede circular: siete departamentos y la recepción alrededor del atrio.
Ejecutar: python sede.py <salida>"""
import json, sys
from muebles import *

R0, R1 = 3.9, 12.
# En el sentido de las agujas del reloj visto en pantalla, con la recepción delante.
RUMBO = dict(strategy=135, creative=90, innovation=45, tech=0, lobby=-45, finance=-90, operations=-135, growth=180)
SUELO = {s: mezcla(COLOR[s], '#F4F1EC', .74) for s in RUMBO}
FIG = 1.4
# Dónde se para cada personaje, en píxeles de un encuadre de 1100 × 733: se eligen
# sobre el render para que ningún mueble quede delante de ellos.
PUESTOS = {
    'strategy-planning': (487, 262), 'strategy-research': (652, 236), 'strategy-coordination': (572, 284),
    'growth-research': (296, 288), 'growth-proposals': (404, 297), 'growth-followup': (338, 224),
    'creative-brand': (737, 215), 'creative-design': (697, 262), 'creative-copy': (738, 312), 'creative-social': (806, 268), 'creative-analytics': (778, 322),
    'operations-project': (318, 346), 'operations-instruction': (352, 392), 'operations-content': (296, 405), 'operations-qa': (254, 358),
    'operations-visual': (242, 418), 'operations-media': (146, 388), 'operations-lms': (188, 430),
    'innovation-product': (782, 394), 'innovation-research': (822, 408), 'innovation-academy': (884, 380),
    'finance-costs': (352, 566), 'finance-admin': (296, 570),
    'tech-engineering': (728, 560), 'tech-integrations': (880, 542), 'tech-quality': (812, 590),
}


def polar(az, r, u=0):
    """u: metros a la derecha de quien mira desde el centro hacia fuera… en pantalla."""
    a = math.radians(az); return r * math.cos(a) + u * math.sin(a), r * math.sin(a) - u * math.cos(a)


def sector(r0, r1, a0, a1, z, h, m, n=24, bisel=0):
    v, c = [], []
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n); x, y = math.cos(a), math.sin(a)
        v += [(r0 * x, r0 * y, z), (r1 * x, r1 * y, z), (r1 * x, r1 * y, z + h), (r0 * x, r0 * y, z + h)]
    for i in range(n):
        k = i * 4; c += [(k + j, k + (j + 1) % 4, k + 4 + (j + 1) % 4, k + 4 + j) for j in range(4)]
    if abs(a1 - a0) < 359.9: c += [(3, 2, 1, 0), (n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 3)]
    return malla(v, c, m, bisel=bisel)


def dentro(slug, r, u=0, giro=None):
    x, y = polar(RUMBO[slug], r, u); return en(x, y, GIRO[slug] if giro is None else giro, .032)


GIRO = dict(strategy=45, creative=0, innovation=67, tech=22, lobby=45, finance=67, operations=22, growth=90)


def edificio():
    cil(0, 0, -.55, 14.2, .25, mat('#E3EBF0', .7), 128, .05); cil(0, 0, -.3, 12.9, .3, mat('#F7FAFC', .5), 128, .05)
    for s, az in RUMBO.items():
        sector(R0, R1, az - 22.1, az + 22.1, 0, .03, mat(SUELO[s], .75))
        sector(R1 - .12, R1, az - 22.1, az + 22.1, .03, .02, mat(COLOR[s], .5))
        if s != 'lobby':
            a = math.radians(az); x, y = math.cos(a), math.sin(a); n = (-y * .05, x * .05)
            malla([(R0 * x - n[0], R0 * y - n[1], .036), (R0 * x + n[0], R0 * y + n[1], .036), (5.3 * x + n[0], 5.3 * y + n[1], .036), (5.3 * x - n[0], 5.3 * y - n[1], .036)], [(3, 2, 1, 0)], mat('#8FE6F0', .4, luz=.3))
    # fachada: alta y acristalada detrás, baja delante para ver dentro
    vid = mat('#CDEFF7', .06, alfa=.3)
    sector(R1 + .02, R1 + .1, 24, 246, .0, .28, B()); sector(R1 + .04, R1 + .08, 24, 246, .28, 2.5, vid, 60)
    sector(R1 - .12, R1 + .3, 22, 248, 2.78, .2, B(), 72, .04); sector(R1 - .135, R1 - .12, 22, 248, 2.84, .06, mat(TURQUESA, .4, luz=.35), 72)
    for i in range(38):
        a = math.radians(24 + i * 6); caja(R1_(a)[0], R1_(a)[1], .2, .07, .07, 2.6, B(), .01, math.degrees(a))
    for a0, a1 in ((-112, -67.5), (-22.5, 22)):
        sector(R1, R1 + .1, a0, a1, 0, .2, B()); sector(R1 + .03, R1 + .07, a0, a1, .2, .55, vid); sector(R1 - .02, R1 + .12, a0, a1, .75, .06, B())
    # tabiques: muro claro con remate del color de la sala a la que miran
    for az, s in ((22.5, 'tech'), (67.5, 'innovation'), (112.5, 'creative'), (157.5, 'growth'), (202.5, 'operations'), (247.5, 'finance')):
        x, y = polar(az, (5. + R1) / 2); caja(x, y, 0, R1 - 5., .12, 1.3, mat('#F2F6F8', .6), .01, az); caja(x, y, 1.3, R1 - 5., .16, .06, mat(mezcla(COLOR[s], '#FFFFFF', .15), .5), .01, az)
    # atrio
    cil(0, 0, 0, R0 - .05, .06, mat('#FFFFFF', .35), 96); sector(3.35, 3.6, 0, 360, .06, .03, mat(TURQUESA, .4, luz=.35), 96); cil(0, 0, .06, 2.9, .12, mat('#EAF6FA', .25), 96, .03)
    for i in range(8):
        a = RUMBO['strategy'] + 22.5 + i * 45; 
        sector(3.55, 4.15, a - 9, a + 9, .03, .34, B(), 12, .03); sector(3.62, 4.08, a - 8.4, a + 8.4, .3, .09, mat('#5B4636', .9), 12)
        for k in (-6, 0, 6): x, y = polar(a + k, 3.85); planta_suelta(x, y, .36, i * 3 + k)


R1_ = lambda a: ((R1 + .06) * math.cos(a), (R1 + .06) * math.sin(a))


def planta_suelta(x, y, z, s, h=.75):
    f = en(x, y, 0, z); rnd = random.Random(s)
    for i in range(7): a = i * 2.4; esfera(.1 * math.cos(a), .1 * math.sin(a), .1 + .05 * i * h, .17, .17, .15, mat(('#3E9460', '#58A86F', '#2F7D4F')[i % 3], .8), 10, 8)
    f()


def contenido():
    c = COLOR
    f = dentro('strategy', 8.4); alfombra(0, 0, 3.9, 0, '#C9D9E6', True); cil(0, 0, .7, .95, .05, Rm(), 48); cil(0, 0, .75, .3, .02, mat(TURQUESA, .3)); torno([(.4, 0), (.14, .1), (.14, .7)], B(), 0, 0)
    for i in range(6): a = math.radians(i * 60); silla(1.35 * math.cos(a), 1.35 * math.sin(a), i * 60 - 90, c['strategy'])
    pantalla(0, 2.9, .75, 3.1, 'hoja-ruta', 0, .7); estanteria(-2.9, 2.35, 14, 1.5, 1.8, semilla=3); globo(2.7, 2.3); f()
    f = dentro('growth', 8.5); pantalla(-.3, 2.95, .75, 2.9, 'embudo', 0, .5); escritorio(-1.9, 1.5, 0, ('barras', 'lista'), 1.7, c['growth']); cabina(2.5, 2.0, 0, c['growth']); sofa(.9, -.3, 0, 1.5, c['growth'], '#FFFFFF'); mesa(.9, -1.35, .4); f()
    f = dentro('creative', 8.6); pantalla(-1.2, 2.95, .7, 2.5, 'moodboard', 0, .25, ROBLE); caja(1.9, 2.7, .05, 2., .06, 2., mat('#F2B8A8', .9), .02); caja(1.9, 1.9, .035, 2., 1.5, .012, mat('#F2B8A8', .9), 0); foco(3.1, 2., -35, 1.8); puf(1.9, 2.2, c['creative'], .36)
    caballete(-2.9, 1.9, 20); escritorio(-.7, .9, 0, ('imagen',), 1.5, c['creative']); mesa(.9, -.6, .5, .72); silla(.9, .15, 0, c['creative'], True); puf(-1.5, -1.9, TURQUESA, .32); f()
    f = dentro('innovation', 8.3); pantalla(-1.0, 2.55, .45, 2.7, 'pizarra', 0, .25, ROBLE); caja(-.9, .9, .86, 2.5, .75, .06, Rm(), .015); [caja(-.9 + s * 1.1, .9, 0, .09, .6, .86, mat(c['innovation'], .5), .01) for s in (-1, 1)]; impresora(-1.6, .9, .92); esfera(-.5, .9, 1.1, .15, .15, .15, mat('#9DEBF4', .1, alfa=.6)); caja(.0, .9, .92, .2, .2, .25, mat(TURQUESA, .5), .015); f()
    f = dentro('innovation', 9.6, 1.9, 0); gradas(0, .2, 20, c['innovation'], 1.9, 2); f(); f = dentro('innovation', 6., 1.2, 0); puf(0, 0, TURQUESA, .32); f()
    f = dentro('tech', 8.4); [rack(-1.0 + i * .78, 2.3, 0, 1.95) for i in range(5)]; escritorio(-1.5, .6, 0, ('codigo', 'red'), 1.7, c['tech']); escritorio(1.1, .2, 0, ('codigo',), 1.5, c['tech']); f()
    f = dentro('operations', 8.3); pantalla(1.1, 2.25, .4, 2.5, 'kanban', 0, .3, BLANCO); pantalla(-1.7, 2.25, .4, 2.4, 'mapa-curso', 0, .3, BLANCO); mesa(-1.3, .9, .6, .73); [silla(-1.3 + .95 * math.cos(math.radians(a)), .9 + .95 * math.sin(math.radians(a)), a - 90, c['operations'], True) for a in (100, 220, 340)]; f()
    f = dentro('operations', 9.9, -1.5, 90); tripode(-.9, .1, -120); f()
    f = dentro('finance', 8.5); pantalla(-.9, 2.35, .4, 2.5, 'dona', 0, .35, BLANCO); archivo(1.6, 2.0, n=3); escritorio(-1.4, .7, 0, ('calc', 'linea'), 1.7, c['finance']); caja_fuerte(1.5, .45, 0); f()
    f = dentro('lobby', 7.6); torno([(1.5, 0), (1.5, .95), (1.6, .97), (1.6, 1.03), (1.05, 1.03), (1.05, .97), (1.1, .9), (1.1, 0)], mat('#FFFFFF', .35), n=64); sector(1.505, 1.52, 0, 360, .3, .05, mat(TURQUESA, .4, luz=.4), 48); cil(0, 0, .05, 1.12, .03, mat('#DCE8F0', .6), 48); f()
    for s, g in ((-1, 90), (1, 0)): f = dentro('lobby', 9.1, s * 2.4, g); sofa(0, 0, 0, 1.5, '#F3F6F7', TURQUESA); f()
    for s in (-1, 1): f = dentro('lobby', 11.4, s * 1.7, 0); planta(0, 0, 1.5); f()
    for s, r, u, h in (('strategy', 10.9, -3.6, 1.5), ('strategy', 10.9, 3.6, 1.5), ('growth', 11.1, -3.5, 1.4), ('creative', 11., 3.6, 1.4), ('innovation', 11.2, -.8, 1.5), ('tech', 11.2, 2.2, 1.3), ('tech', 5.6, .9, 1.1), ('finance', 11.2, 1.6, 1.3), ('finance', 5.7, -.9, 1.1), ('operations', 11.1, .9, 1.4)):
        x, y = polar(RUMBO[s], r, u); planta(x, y, h, semilla=int(r * u))


def jardin():
    for i, a in enumerate((38, 62, 84, 106, 128, 150, 172, 194, 216, 236)):
        x, y = polar(a, 13.45 + .3 * (i % 2)); arbol(x, y, 2.5 + .3 * (i % 2) if 70 < a < 200 else 3.5, i)
    for a0, a1 in ((30, 240), (-104, -70), (-20, 14)):
        sector(13.0, 13.9, a0, a1, -.3, .22, mat('#8CC3A0', .95), 60, .05)
    for a in (-100, -88, -76, -14, -2, 10): x, y = polar(a, 13.45); planta_suelta(x, y, -.12, a)
    for k in range(3):
        x, y = polar(-45, 13.1 + k * .42); caja(x, y, -.3, 5.2 + k * .7, .5, .2 - k * .07, mat('#F7FAFC', .5), .02, 45)


if __name__ == '__main__':
    salida = sys.argv[1]; prueba = os.environ.get('PRUEBA'); limpiar(); edificio(); contenido(); jardin()
    ancho = 1100 if prueba else 1920; escala = 29.4; alto = int(ancho * 2 / 3)
    escena(ancho, alto, escala, (-.35, .35, .7), 16 if prueba else 56, sombra=-.56)
    render(f'{salida}/sede.png')
    p = lambda s, r, u=0, z=0: en_pantalla((*polar(RUMBO[s], r, u), z))
    json.dump(dict(metros=escala, figura=FIG, nucleo=en_pantalla((0, 0, .2)), radio=round(3.2 / escala * 100, 2),
                   puestos={i: (round(x / 11, 2), round(y / 7.33, 2)) for i, (x, y) in PUESTOS.items()},
                   trazas={s: [p(s, 3.2), p(s, 6.2)] for s in RUMBO},
                   suelos={s: [en_pantalla((*polar(RUMBO[s] + d, r), .03)) for r, d in [(R0, -22)] + [(R1, x) for x in (-22, -11, 0, 11, 22)] + [(R0, 22), (R0, 0)]] for s in RUMBO}),
              open(f'{salida}/sede.json', 'w'), indent=1)
