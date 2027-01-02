"""Piezas comunes de la oficina en 3D: materiales, formas, luz y cámara.
Se ejecuta con Blender como módulo de Python (`pip install bpy pillow numpy`)."""
import math, os, tempfile
import bpy
from mathutils import Matrix, Vector
from PIL import Image, ImageDraw

MARINO, TURQUESA, TINTA, HIELO = '#001D3D', '#00BCD2', '#006D8E', '#F4FBFE'
BLANCO, CREMA, GRIS, ROBLE = '#FFFFFF', '#F1ECE4', '#C9D5DE', '#D9B58A'
# El color de cada departamento es el mismo de src/styles/tokens.css.
COLOR = dict(strategy='#0B3A66', growth='#1B7A5E', creative='#C2472D', operations='#0177B6',
             innovation='#9A6100', tech='#007C89', finance='#3F5B78', lobby='#006D8E')

_mats = {}
_padre = None


def rgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c] + [1]


def mezcla(a, b, t):
    f = lambda h: [int(h[i:i + 2], 16) for i in (1, 3, 5)]
    return '#%02X%02X%02X' % tuple(round(x + (y - x) * t) for x, y in zip(f(a), f(b)))


def mat(color, rug=.55, metal=0., luz=0., alfa=1., trans=0., textura=None):
    clave = (color, rug, metal, luz, alfa, trans, textura)
    if clave in _mats:
        return _mats[clave]
    m = bpy.data.materials.new('m'); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = rgb(color)
    b.inputs['Roughness'].default_value = rug
    b.inputs['Metallic'].default_value = metal
    b.inputs['Alpha'].default_value = alfa
    if trans:
        b.inputs['Transmission Weight'].default_value = trans
    if textura:
        im = nt.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(textura)
        nt.links.new(im.outputs['Color'], b.inputs['Base Color'])
        nt.links.new(im.outputs['Color'], b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = luz
    elif luz:
        b.inputs['Emission Color'].default_value = rgb(color)
        b.inputs['Emission Strength'].default_value = luz
    _mats[clave] = m
    return m


def limpiar():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear(); grupo(None)


def grupo(obj):
    """Todo lo que se cree después cuelga de `obj`."""
    global _padre
    _padre = obj


def nodo(x=0, y=0, z=0, giro=0, escala=1., padre=None):
    e = bpy.data.objects.new('g', None); bpy.context.scene.collection.objects.link(e)
    e.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(giro), 4, 'Z') @ Matrix.Scale(escala, 4)
    if padre:
        e.parent = padre
    return e


def malla(verts, caras, m, suave=False, bisel=0., sub=0, seg=3):
    me = bpy.data.meshes.new('m'); me.from_pydata([tuple(v) for v in verts], [], caras); me.update()
    o = bpy.data.objects.new('o', me); bpy.context.scene.collection.objects.link(o)
    me.materials.append(m)
    if suave:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if bisel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bisel; b.segments = seg; b.limit_method = 'ANGLE'
    if sub:
        s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = sub
    if _padre:
        o.parent = _padre
    return o


def caja(x, y, z, a, f, h, m, bisel=.015, giro=0, sub=0):
    """Caja de ancho a, fondo f y alto h, apoyada en z y centrada en x, y."""
    a, f = a / 2, f / 2
    v = [(-a, -f, 0), (a, -f, 0), (a, f, 0), (-a, f, 0), (-a, -f, h), (a, -f, h), (a, f, h), (-a, f, h)]
    o = malla(v, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)],
              m, bisel=min(bisel, a * .9, f * .9, h * .45), suave=sub > 0)
    o.location = (x, y, z); o.rotation_euler.z = math.radians(giro)
    return o


def torno(perfil, m, x=0, y=0, z=0, n=40, suave=True, ry=1., bisel=0):
    """Sólido de revolución a partir de [(radio, altura), …]."""
    v, c = [], []
    for r, h in perfil:
        v += [(r * math.cos(2 * math.pi * i / n), ry * r * math.sin(2 * math.pi * i / n), h) for i in range(n)]
    for k in range(len(perfil) - 1):
        c += [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for i in range(n)]
    c += [tuple(reversed(range(n))), tuple(range((len(perfil) - 1) * n, len(perfil) * n))]
    o = malla(v, c, m, bisel=bisel)
    if suave:
        o.data.polygons.foreach_set('use_smooth', [len(p.vertices) == 4 for p in o.data.polygons])
    o.location = (x, y, z)
    return o


def cil(x, y, z, r, h, m, n=40, bisel=.01):
    return torno([(r, 0), (r, h)], m, x, y, z, n, bisel=min(bisel, r * .4, h * .4))


def esfera(x, y, z, rx, ry, rz, m, n=24, k=16, f=None):
    """Esfera deformable: f(dirección) devuelve un factor de radio."""
    v, c = [], []
    for j in range(k + 1):
        t = math.pi * j / k
        for i in range(n):
            p = 2 * math.pi * i / n
            d = (math.sin(t) * math.cos(p), math.sin(t) * math.sin(p), math.cos(t))
            q = f(d) if f else 1.
            if isinstance(q, (int, float)):
                q = (q, q, q)
            v.append((d[0] * rx * q[0], d[1] * ry * q[1], d[2] * rz * q[2]))
    for j in range(k):
        c += [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for i in range(n)]
    o = malla(v, c, m, suave=True); o.location = (x, y, z)
    return o


def tubo(puntos, radios, m, n=14, sub=4, aplana=1.):
    """Tubo redondeado que pasa por los puntos, con radio variable."""
    P = [Vector(p) for p in puntos]
    R = list(radios) if hasattr(radios, '__len__') else [radios] * len(P)
    pts, rs = [], []
    for i in range(len(P) - 1):
        a, b, c, d = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
        for s in range(sub):
            t = s / sub
            pts.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
            rs.append(R[i] + (R[i + 1] - R[i]) * t)
    pts.append(P[-1]); rs.append(R[-1])
    # extremos redondeados
    def punta(p, q, r):
        u = (p - q).normalized()
        return [(p + u * r * math.sin(a), r * math.cos(a)) for a in (.5, 1., 1.4)]
    ini, fin = punta(pts[0], pts[1], rs[0]), punta(pts[-1], pts[-2], rs[-1])
    lista = list(reversed(ini)) + list(zip(pts, rs)) + fin
    v, c = [], []; u = None
    for i, (p, r) in enumerate(lista):
        t = (lista[min(i + 1, len(lista) - 1)][0] - lista[max(i - 1, 0)][0]).normalized()
        if u is None:
            u = t.orthogonal().normalized()
        u = (u - t * u.dot(t)).normalized(); w = t.cross(u)
        v += [p + (u * math.cos(2 * math.pi * k / n) + w * math.sin(2 * math.pi * k / n) * aplana) * r for k in range(n)]
    for i in range(len(lista) - 1):
        c += [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for k in range(n)]
    c += [tuple(reversed(range(n))), tuple(range((len(lista) - 1) * n, len(lista) * n))]
    return malla(v, c, m, suave=True)


def panel(x, y, z, a, h, textura, giro=0, luz=.55, marco=MARINO, grosor=.05, inclina=0):
    """Pantalla o lámina vertical cuya cara mira a -y antes de girar."""
    g = nodo(); ant = _padre
    if ant:
        g.parent = ant
    g.location = (x, y, z); g.rotation_euler = (math.radians(inclina), 0, math.radians(giro))
    grupo(g)
    caja(0, grosor / 2, 0, a + .06, grosor, h + .06, mat(marco, .4), .012)
    me = malla([(-a / 2, -.004, .03), (a / 2, -.004, .03), (a / 2, -.004, h + .03), (-a / 2, -.004, h + .03)],
               [(0, 1, 2, 3)], mat('#FFFFFF', .35, luz=luz, textura=textura))
    uv = me.data.uv_layers.new()
    for l, c in zip(uv.data, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        l.uv = c
    grupo(ant)
    return g


_tmp = tempfile.mkdtemp()


def lamina(nombre, a, h, dibujar, fondo='#FFFFFF'):
    """Dibuja una textura. Son dibujos abstractos: nunca cifras ni datos."""
    ruta = os.path.join(_tmp, nombre + '.png')
    if not os.path.exists(ruta):
        im = Image.new('RGB', (a * 2, h * 2), fondo); d = ImageDraw.Draw(im)
        d.e = lambda *xs: [v * 2 for v in xs]
        dibujar(d, a, h); im.resize((a, h), Image.LANCZOS).save(ruta)
    return ruta


def escena(ancho, alto, escala, mira, muestras=48, elev=35.26, azimut=-45., sombra=-.02, sol=2.3, ambiente=.5):
    """Cámara isométrica. `escala` es el ancho del encuadre en metros."""
    s = bpy.context.scene
    s.render.engine = 'CYCLES'; s.cycles.samples = muestras; s.cycles.use_denoising = True
    s.cycles.max_bounces = 6; s.cycles.transparent_max_bounces = 12
    s.render.resolution_x, s.render.resolution_y = ancho, alto
    s.render.film_transparent = True
    s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'
    s.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = rgb('#EAF4FF'); bg.inputs[1].default_value = ambiente
    l = bpy.data.lights.new('sol', 'SUN'); l.energy = sol; l.angle = math.radians(14); l.color = (1, .95, .87)
    o = bpy.data.objects.new('sol', l); s.collection.objects.link(o)
    o.rotation_euler = (math.radians(42), math.radians(8), math.radians(38))
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = escala * (1 if ancho >= alto else alto / ancho); c.clip_end = 500
    cam = bpy.data.objects.new('c', c); s.collection.objects.link(cam); s.camera = cam
    e, a = math.radians(elev), math.radians(azimut)
    d = Vector((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e)))
    cam.location = Vector(mira) + d * 120
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.view_layer.update()
    if sombra is not None:
        o = caja(0, 0, sombra, 400, 400, .01, mat('#FFFFFF')); o.is_shadow_catcher = True
    return cam


def en_pantalla(p):
    """Dónde cae un punto de la escena, en porcentaje del encuadre."""
    from bpy_extras.object_utils import world_to_camera_view
    s = bpy.context.scene
    q = world_to_camera_view(s, s.camera, Vector(p))
    return round(q.x * 100, 2), round((1 - q.y) * 100, 2)


def render(ruta):
    bpy.context.scene.render.filepath = ruta
    bpy.ops.render.render(write_still=True)
