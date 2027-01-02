"""Cada personaje suelto, sobre fondo transparente: quieto, con su gesto de
trabajo en doce momentos, y de retrato. Ejecutar: python figuras.py <salida> [id …]"""
import json, sys
from base import *
from personajes import ELENCO, personaje
from salas import PUESTOS

ANCHO, ALTO, MOMENTOS = 1.56, 2.08, 12


def figura(i, t, ruta, px, muestras):
    limpiar(); personaje(ELENCO[i], t, giro=PUESTOS[i][2])
    escena(px, round(px * ALTO / ANCHO), ANCHO, (-.06, .06, .86), muestras, sombra=-.002)
    bpy.context.scene.camera.data.ortho_scale = ALTO
    bpy.context.view_layer.update(); render(ruta)
    return en_pantalla((0, 0, 0))


if __name__ == '__main__':
    salida, *ids = sys.argv[1:]
    for i in ids or ELENCO:
        pies = figura(i, None, f'{salida}/{i}.png', 420, 48)
        json.dump(dict(ancho=ANCHO, alto=ALTO, pies=pies), open(f'{salida}/figura.json', 'w'))
        limpiar(); e = dict(ELENCO[i]); personaje(e, None, giro=56)
        escena(288, 288, .62, (0, 0, 1.62), 48, elev=7, sombra=None, sol=1.3, ambiente=.85); render(f'{salida}/{i}-retrato.png')
        for k in range(MOMENTOS):
            figura(i, k / MOMENTOS, f'{salida}/{i}-{k:02d}.png', 240, 20)
