"""Convierte los renders en los recursos de la aplicación y anota dónde va cada
cosa. Ejecutar: python montar.py <renders> <src/assets/hq> <src/office/planos.json>"""
import json, os, sys
import numpy as np
from PIL import Image
from personajes import ELENCO
from salas import PLANTA
from figuras import MOMENTOS

ent, sal, planos = sys.argv[1:]
for d in ('salas', 'figuras', 'gestos', 'retratos'):
    os.makedirs(f'{sal}/{d}', exist_ok=True)
abre = lambda n: Image.open(f'{ent}/{n}.png').convert('RGBA')


def bordes(im, px):
    """La sombra se corta en el borde del encuadre: se desvanece antes."""
    a = np.asarray(im).copy(); h, w = a.shape[:2]
    f = lambda n: np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / px, 0, 1)
    a[..., 3] = (a[..., 3] * np.minimum.outer(f(h), f(w))).astype('uint8'); return Image.fromarray(a)


def guarda(im, ruta, q=86):
    im.save(f'{sal}/{ruta}.webp', quality=q, alpha_quality=80, method=6)


d = dict(sede=json.load(open(f'{ent}/sede.json')), salas={}, figura=json.load(open(f'{ent}/figura.json')) | dict(momentos=MOMENTOS))
im = bordes(abre('sede'), 40); guarda(im, 'sede'); guarda(im.resize((960, 640), Image.LANCZOS), 'sede-movil')
for s in PLANTA:
    guarda(bordes(abre(f'sala-{s}'), 24), f'salas/{s}', 84); d['salas'][s] = json.load(open(f'{ent}/sala-{s}.json'))
for i in ELENCO:
    guarda(bordes(abre(i), 26), f'figuras/{i}'); guarda(abre(f'{i}-retrato').resize((192, 192), Image.LANCZOS), f'retratos/{i}')
    ms = [bordes(abre(f'{i}-{k:02d}'), 15) for k in range(MOMENTOS)]; w, h = ms[0].size
    tira = Image.new('RGBA', (w * MOMENTOS, h))
    for k, m in enumerate(ms):
        tira.paste(m, (k * w, 0))
    guarda(tira, f'gestos/{i}', 78)
json.dump(d, open(planos, 'w'), ensure_ascii=False, separators=(',', ':'))
