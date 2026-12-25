"""A turma da tela de erro, feita no Blender (pip install bpy==5.2.6, Python 3.13).

    AMOSTRAS=48 PX=300 SAIDA=public/personagens python infra/personagens/turma.py [nome,nome]

Sai um .webp por cara e um olhos-*.json, que vai para src/components/erro/personagens.ts.

Cada um tem duas caras: a de sempre e a de susto, para quando alguém pega. A pupila não é desenhada
aqui: o site põe por cima, para o olhar seguir o mouse (o lugar de cada olho sai em olhos.json).
Regra da casa: dois olhos e uma boca, cara simpática. Nada de chifre, presa ou cara de mau.
"""
import bpy, math, sys, json, os
from mathutils import Vector
SAIDA = os.environ.get("SAIDA", os.path.join(os.path.dirname(os.path.abspath(__file__)), "saida")); os.makedirs(SAIDA, exist_ok=True)
SO = sys.argv[1].split(",") if len(sys.argv) > 1 else None
AMOSTRAS = int(os.environ.get("AMOSTRAS", "48")); PX = int(os.environ.get("PX", "340"))

def hexa(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)

AZUL, CIANO, VERDE, AMARELO, LILAS, ROSA = "#1877e0", "#10bfe6", "#22c55e", "#ffc21f", "#9b87f5", "#ff6f91"

# nome: (largura, altura, cor do corpo, olhos (x, z, raio), altura da boca de susto)
TURMA = {
    "bola": (2.0, 2.0, AZUL, [(-0.34, 0.3, 0.27), (0.34, 0.3, 0.27)], -0.36),
    "cubo": (2.0, 2.0, VERDE, [(-0.36, 0.24, 0.27), (0.36, 0.24, 0.27)], -0.4),
    "bola_ri": (2.0, 2.0, AZUL, [(-0.34, 0.3, 0.27), (0.34, 0.3, 0.27)], -0.36),
    "bola_assobia": (2.0, 2.0, AZUL, [(-0.34, 0.28, 0.27), (0.34, 0.28, 0.27)], -0.36),
    "cubo_lingua": (2.0, 2.0, VERDE, [(-0.36, 0.26, 0.27), (0.36, 0.26, 0.27)], -0.4),
    "cubo_dentao": (2.0, 2.0, VERDE, [(-0.36, 0.3, 0.27), (0.36, 0.3, 0.27)], -0.4),
    "gelatina_ri": (2.0, 2.0, ROSA, [(-0.31, 0.26, 0.27), (0.31, 0.26, 0.27)], -0.38),
    "gelatina_lingua": (2.0, 2.0, ROSA, [(-0.31, 0.26, 0.27), (0.31, 0.26, 0.27)], -0.38),
    "triangulo": (2.02, 1.9, "#ff8a3d", [(-0.29, -0.1, 0.25), (0.29, -0.1, 0.25)], -0.58),
    "gota": (1.9, 2.3, CIANO, [(-0.32, -0.1, 0.26), (0.32, -0.1, 0.26)], -0.68),
    "meia": (2.5, 1.5, AMARELO, [(-0.36, 0.08, 0.26), (0.36, 0.08, 0.26)], -0.44),
    "losango": (2.0, 2.0, LILAS, [(-0.31, 0.16, 0.26), (0.31, 0.16, 0.26)], -0.4),
    "flor": (2.1, 2.1, "#1fcfb0", [(-0.34, 0.22, 0.26), (0.34, 0.22, 0.26)], -0.38),
    "pilula": (3.0, 1.5, CIANO, [(-0.42, 0.2, 0.26), (0.42, 0.2, 0.26)], -0.32),
    "gelatina": (2.0, 2.0, ROSA, [(-0.31, 0.26, 0.27), (0.31, 0.26, 0.27)], -0.38),
    "estrela": (2.4, 2.3, AMARELO, [(-0.28, 0.08, 0.24), (0.28, 0.08, 0.24)], -0.38),
    "nuvem": (2.9, 1.9, "#8fd0ff", [(-0.38, 0.06, 0.25), (0.38, 0.06, 0.25)], -0.4),
    "oculos": (1.8, 2.2, "#ff8a4c", [(-0.31, 0.4, 0.27), (0.31, 0.4, 0.27)], -0.18),
    "presente": (2.0, 2.4, AZUL, [(-0.35, -0.14, 0.25), (0.35, -0.14, 0.25)], -0.72),
    "gato": (2.2, 2.1, LILAS, [(-0.4, 0.06, 0.28), (0.4, 0.06, 0.28)], -0.48),
    "robo": (2.3, 2.4, CIANO, [(-0.34, 0.02, 0.25), (0.34, 0.02, 0.25)], -0.54),
    "caneca": (2.5, 1.9, VERDE, [(-0.6, 0.02, 0.26), (0.06, 0.02, 0.26)], -0.46),
    "cacto": (2.3, 2.5, "#1fae5a", [(-0.28, 0.24, 0.26), (0.28, 0.24, 0.26)], -0.34),
    "sapo": (2.1, 2.0, "#7ed321", [(-0.46, 0.52, 0.27), (0.46, 0.52, 0.27)], -0.3),
    "pato": (2.0, 2.3, "#ffd02e", [(-0.34, 0.22, 0.27), (0.34, 0.22, 0.27)], -0.3),
    "urso": (2.2, 2.1, "#c58450", [(-0.34, 0.2, 0.25), (0.34, 0.2, 0.25)], -0.48),
    "sorvete": (1.9, 2.75, "#6fe3cf", [(-0.27, 0.42, 0.23), (0.27, 0.42, 0.23)], -0.02),
    "abacate": (1.9, 2.4, "#3f8f3a", [(-0.27, 0.5, 0.23), (0.27, 0.5, 0.23)], 0.06),
    "rosquinha": (2.2, 2.2, "#eeb06a", [(-0.31, 0.68, 0.25), (0.31, 0.68, 0.25)], None),
}

def limpar():
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = AMOSTRAS; sc.cycles.use_denoising = True
    sc.render.film_transparent = True; sc.view_settings.view_transform = "Standard"
    sc.render.image_settings.file_format = "WEBP"; sc.render.image_settings.quality = 86; sc.render.image_settings.color_mode = "RGBA"
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 0.52
    return sc

def mat(cor, rug=0.36, verniz=0.3, brilho=0.0):
    m = bpy.data.materials.new("m"); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]; c = hexa(cor)
    b.inputs["Base Color"].default_value = (*c, 1); b.inputs["Roughness"].default_value = rug
    b.inputs["Coat Weight"].default_value = verniz; b.inputs["Coat Roughness"].default_value = 0.1
    b.inputs["Subsurface Weight"].default_value = brilho; b.inputs["Subsurface Radius"].default_value = (0.3, 0.3, 0.3)
    return m

def luz(pos, tam, forca):
    d = bpy.data.lights.new("l", "AREA"); d.size = tam; d.energy = forca; o = bpy.data.objects.new("l", d); o.location = pos
    bpy.context.collection.objects.link(o); o.rotation_euler = (-Vector(pos)).to_track_quat("-Z", "Y").to_euler()

def liso(o, m): bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.shade_smooth(); o.data.materials.clear(); o.data.materials.append(m); return o
def esfera(r, pos, m, esc=(1, 1, 1), giro=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=pos, rotation=giro, segments=64, ring_count=32); o = bpy.context.object; o.scale = esc; return liso(o, m)
def anel(R, r, pos, m):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=96, minor_segments=48, rotation=(math.pi / 2, 0, 0), location=pos); return liso(bpy.context.object, m)

def inflar(pontos, fundo, m, canto=0.3, voltas=40, y=0.0):
    """Contorno no plano XZ que vira almofada."""
    if sum(x1 * z2 - x2 * z1 for (x1, z1), (x2, z2) in zip(pontos, pontos[1:] + pontos[:1])) < 0: pontos = pontos[::-1]
    n = len(pontos); me = bpy.data.meshes.new("m"); o = bpy.data.objects.new("m", me); bpy.context.collection.objects.link(o)
    v = [(x, -fundo / 2, z) for x, z in pontos] + [(x, fundo / 2, z) for x, z in pontos]
    me.from_pydata(v, [], [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]); me.update()
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode="OBJECT")
    b = o.modifiers.new("b", "BEVEL"); b.width = canto; b.segments = 10; b.limit_method = "ANGLE"; b.angle_limit = math.radians(18)
    pequeno = fundo < 0.35
    r = o.modifiers.new("r", "REMESH"); r.mode = "VOXEL"; r.voxel_size = 0.012 if pequeno else 0.026; r.use_smooth_shade = True
    s = o.modifiers.new("s", "SMOOTH"); s.factor = 0.5; s.iterations = 10 if pequeno else voltas
    o.location.y = y; return liso(o, m)

def juntar(m, voltas=40):
    bpy.ops.object.select_all(action="SELECT"); bpy.ops.object.join(); o = bpy.context.object; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    r = o.modifiers.new("r", "REMESH"); r.mode = "VOXEL"; r.voxel_size = 0.028; r.use_smooth_shade = True
    s = o.modifiers.new("s", "SMOOTH"); s.factor = 0.5; s.iterations = voltas; return liso(o, m)

def frente(x, z):
    bpy.context.view_layer.update(); ok, loc, *_ = bpy.context.scene.ray_cast(bpy.context.evaluated_depsgraph_get(), Vector((x, -20, z)), Vector((0, 1, 0)))
    return loc.y if ok else 0
def rente(x, z, r): return min(frente(x + r * a, z + r * b) for a, b in [(0, 0), (-.8, 0), (.8, 0), (0, -.8), (0, .8)])

def fio(pts, g, m, colado=True, y=0.0, folga=0.0):
    """Traço redondo que acompanha a superfície."""
    ys = [frente(x, z) - folga for x, z in pts] if colado else [y] * len(pts)
    c = bpy.data.curves.new("c", "CURVE"); c.dimensions = "3D"; c.bevel_depth = g; c.bevel_resolution = 6; s = c.splines.new("BEZIER"); s.bezier_points.add(len(pts) - 1)
    for p, (x, z), yy in zip(s.bezier_points, pts, ys): p.co = (x, yy, z); p.handle_left_type = p.handle_right_type = "AUTO"
    o = bpy.data.objects.new("c", c); bpy.context.collection.objects.link(o); c.materials.append(m)
    for i in (0, -1): esfera(g, (pts[i][0], ys[i], pts[i][1]), m)

def arco(x, z, l, fundo, torto=0.0, n=9):
    return [(x + l * u, z - fundo * (1 - u * u) + torto * (u + 1) / 2) for u in [2 * i / (n - 1) - 1 for i in range(n)]]
def ret(l, a, x=0.0, z=0.0): return [(x - l / 2, z - a / 2), (x + l / 2, z - a / 2), (x + l / 2, z + a / 2), (x - l / 2, z + a / 2)]
def roda(n, r1, r2=None, z=0.0): return [(math.sin(2 * math.pi * i / n) * (r2 if r2 and i % 2 else r1), z + math.cos(2 * math.pi * i / n) * (r2 if r2 and i % 2 else r1)) for i in range(n)]

def corpo(nome, m):
    nome = nome.split("_")[0]
    if nome == "bola": esfera(0.985, (0, 0, 0), m)
    elif nome == "cubo": inflar(ret(1.96, 1.96), 1.5, m, 0.5)
    elif nome == "pilula": inflar(ret(2.95, 1.47), 1.3, m, 0.62)
    elif nome == "gelatina": inflar([(-0.98, -0.95), (0.98, -0.95), (0.62, 0.98), (-0.62, 0.98)], 1.4, m, 0.45)
    elif nome == "triangulo": inflar([(-1.14, -0.96), (1.14, -0.96), (0, 1.16)], 1.35, m, 0.5, 50)
    elif nome == "gota":
        lado = [(0.93 * math.sin(t), -0.2 - 0.93 * math.cos(t)) for t in [2.25 * i / 26 for i in range(27)]]
        inflar([(-x, z) for x, z in lado[1:]][::-1] + lado + [(0.42, 0.66), (0.14, 1.1), (-0.14, 1.1), (-0.42, 0.66)], 1.45, m, 0.42, 26)
    elif nome == "meia": inflar([(math.cos(math.pi * i / 28) * 1.22, -0.72 + math.sin(math.pi * i / 28) * 1.44) for i in range(29)], 1.3, m, 0.36)
    elif nome == "losango": inflar([(0, -1.14), (1.14, 0), (0, 1.14), (-1.14, 0)], 1.35, m, 0.5, 50)
    elif nome == "flor": inflar([(math.sin(a) * (0.93 + 0.075 * math.cos(8 * a)), math.cos(a) * (0.93 + 0.075 * math.cos(8 * a))) for a in [2 * math.pi * i / 84 for i in range(84)]], 1.35, m, 0.3, 22)
    elif nome == "estrela": inflar(roda(10, 1.27, 0.78, -0.13), 1.15, m, 0.22, 56)
    elif nome == "nuvem":
        for x, z, r in [(-0.85, -0.3, 0.6), (0.0, -0.32, 0.6), (0.85, -0.32, 0.6), (-0.42, 0.18, 0.7), (0.42, 0.06, 0.66)]: esfera(r, (x, 0, z), m, (1, 0.85, 1))
        juntar(m)
    elif nome == "oculos": esfera(1.0, (0, 0, -0.12), m, (0.88, 0.85, 0.96)); esfera(0.72, (0, 0, 0.36), m, (0.9, 0.9, 1.0)); juntar(m)
    elif nome == "presente":
        fita = mat(AMARELO); inflar(ret(1.86, 1.62, 0, -0.34), 1.5, m, 0.3); inflar(ret(1.98, 0.42, 0, 0.42), 1.62, m, 0.14, 12); inflar(ret(0.34, 0.46, 0, 0.42), 1.7, fita, 0.08, 10)
        for d in (-1, 1): fio([(0, 0.72), (d * 0.34, 1.08), (d * 0.62, 0.92), (d * 0.36, 0.74), (0, 0.72)], 0.09, fita, False, -0.4)
        esfera(0.15, (0, -0.5, 0.74), fita)
    elif nome == "gato":
        esfera(1.0, (0, 0, -0.14), m, (1.02, 0.85, 0.88))
        for d in (-1, 1): inflar([(d * 0.96, 0.24), (d * 0.24, 0.62), (d * 0.82, 1.0)], 0.6, m, 0.14)
        juntar(m)
        for d in (-1, 1): inflar([(d * 0.8, 0.5), (d * 0.5, 0.64), (d * 0.76, 0.82)], 0.1, mat("#ffb3cf"), 0.04, y=frente(d * 0.7, 0.66))
    elif nome == "robo":
        metal = mat("#c9d4e0", 0.2, 0.8); inflar(ret(1.86, 1.86, 0, -0.22), 1.5, m, 0.42); fio([(0, 0.6), (0, 1.0)], 0.06, metal, False); esfera(0.17, (0, 0, 1.02), mat(AMARELO))
        for d in (-1, 1): inflar(ret(0.24, 0.62, d * 1.02, -0.18), 0.6, metal, 0.1, 10)
        inflar(ret(1.5, 1.36, 0, -0.22), 0.4, mat("#10233f", 0.2, 0.9), 0.18, 20, y=frente(0, -0.2) + 0.1)
    elif nome == "caneca":
        anel(0.42, 0.14, (0.68, 0.1, -0.06), m); inflar(ret(1.84, 1.66, -0.27, -0.1), 1.5, m, 0.34); inflar(ret(1.92, 0.26, -0.27, 0.72), 1.58, mat(AMARELO, 0.2, 0.8), 0.12, 12)
    elif nome == "cacto":
        inflar(ret(1.36, 2.14, 0, -0.14), 1.2, m, 0.62)
        for d, z in ((-1, -0.3), (1, 0.02)): fio([(d * 0.5, z - 0.12), (d * 0.88, z - 0.08), (d * 0.93, z + 0.42)], 0.2, m, False)
        for i in range(5): t = 2 * math.pi * i / 5 + 0.3; esfera(0.15, (0.3 + math.cos(t) * 0.16, -0.32, 0.93 + math.sin(t) * 0.15), mat("#ff5f9e"))
        esfera(0.1, (0.3, -0.46, 0.93), mat(AMARELO))
        for x, z in ((-0.5, 0.62), (0.52, 0.42), (-0.52, -0.62), (0.5, -0.74), (0.06, -0.98), (-0.16, 0.76)): esfera(0.032, (x, frente(x, z), z), mat("#d8f7c4"), (1, 1, 2.2))
    elif nome == "sapo":
        esfera(1.0, (0, 0, -0.24), m, (1.02, 0.85, 0.74))
        for d in (-1, 1): esfera(0.4, (d * 0.46, -0.1, 0.5), m)
        juntar(m, 24)
    elif nome == "pato":
        esfera(0.97, (0, 0, -0.12), m, (1, 0.9, 1.02))
        for x, z, a in ((-0.16, 1.02, 0.5), (0.02, 1.1, 0), (0.18, 1.0, -0.5)): esfera(0.1, (x, 0, z - 0.12), m, (0.8, 0.8, 1.9), (0, -a, 0))
    elif nome == "urso":
        esfera(0.98, (0, 0, -0.08), m, (1.04, 0.85, 0.94))
        for d in (-1, 1): esfera(0.36, (d * 0.7, 0.1, 0.62), m)
        juntar(m, 16); claro = mat("#f3d3ab")
        for d in (-1, 1): esfera(0.2, (d * 0.7, frente(d * 0.7, 0.64) + 0.05, 0.64), claro, (1, 0.5, 1))
        esfera(0.44, (0, frente(0, -0.36) + 0.06, -0.36), claro, (1.05, 0.55, 0.8))
    elif nome == "sorvete":
        casca = mat("#eaa85a", 0.55, 0.05); inflar([(-0.72, 0.0), (0.72, 0.0), (0.16, -1.34), (-0.16, -1.34)], 1.0, casca, 0.16, 16); risco = mat("#c97f34", 0.6, 0)
        for a, b in [((-0.5, -0.42), (0.16, -1.2)), ((-0.1, -0.3), (0.32, -0.82)), ((0.5, -0.42), (-0.16, -1.2)), ((0.1, -0.3), (-0.32, -0.82))]: fio([(a[0] + (b[0] - a[0]) * t / 6, a[1] + (b[1] - a[1]) * t / 6) for t in range(7)], 0.022, risco)
        esfera(0.84, (0, 0, 0.32), m, (1.05, 0.95, 0.95))
        for i, x in enumerate((-0.62, -0.3, 0.05, 0.38, 0.66)): esfera(0.2, (x, -0.42 + abs(x) * 0.5, -0.2 - (0.1 if i % 2 else 0)), m, (1, 0.8, 1.15))
        esfera(0.17, (0.1, -0.1, 1.14), mat("#f0334a")); fio([(0.12, 1.26), (0.2, 1.36)], 0.025, mat("#4a7a2a"), False, -0.1)
    elif nome == "abacate":
        esfera(0.94, (0, 0, -0.24), m, (1, 0.8, 1)); esfera(0.66, (0, 0, 0.52), m, (0.96, 0.85, 1)); juntar(m)
        t = [2 * math.pi * i / 40 for i in range(40)]; larg = lambda z: 0.72 if z < -0.24 else 0.72 - 0.24 * min(1, (z + 0.24) / 0.7)
        inflar([(math.sin(a) * larg(-0.04 + math.cos(a) * 1.0), -0.04 + math.cos(a) * 0.98) for a in t], 0.6, mat("#e3f08c"), 0.12, 20, y=-0.52)
        esfera(0.36, (0, frente(0, -0.52) + 0.06, -0.52), mat("#8a5230", 0.25, 0.8), (1, 0.7, 1))
    elif nome == "rosquinha":
        anel(0.68, 0.405, (0, 0, 0), m); anel(0.68, 0.385, (0, -0.07, 0), mat("#ff7fb6", 0.25, 0.7))
        cores = [mat(c) for c in ("#ffffff", AMARELO, CIANO, VERDE)]
        for i in range(17):
            t = 0.9 + i * 0.36; R = 0.68 + (0.17 if i % 2 else -0.12); x, z = math.sin(t) * R, math.cos(t) * R
            if z > 0.36 and abs(x) < 0.66: continue
            esfera(0.038, (x, frente(x, z), z), cores[i % 4], (1, 1, 2.3), (0, i * 1.9, 0))

def rosto(nome, m, susto, olhos, boca_z):
    preto = mat("#15161a", 0.25, 0.6); branco = mat("#ffffff", 0.18, 0.6); lingua = mat("#ff4d6d", 0.3, 0.4); blush = mat("#ff8fa3", 0.6, 0); pup = []; cx = -0.27 if nome == "caneca" else 0
    fechado = {"bola": {1: 1}, "bola_ri": {0: 1, 1: 1}, "gelatina_ri": {0: 1, 1: 1}, "cubo_lingua": {0: 1}, "meia": {0: 1, 1: 1}, "flor": {0: 1, 1: 1}, "estrela": {1: 1}, "pilula": {0: 1, 1: 1}, "caneca": {0: 1, 1: 1}, "urso": {1: 1}, "nuvem": {0: -1, 1: -1}}.get(nome, {})
    palpebra = {"gelatina": (0.42, 0.42), "losango": (0.34, 0.0), "gelatina_lingua": (0.0, 0.3), "cubo": (0.4, 0.0), "gato": (0.36, 0.36), "abacate": (0.24, 0.24), "sapo": (0.22, 0.22)}.get(nome, (0, 0))
    if nome == "oculos" and not susto:
        for x in (-0.34, 0.34): inflar([(x - 0.31, 0.6), (x + 0.31, 0.6), (x + 0.24, 0.2), (x - 0.24, 0.2)], 0.12, preto, 0.05, y=rente(0, 0.4, 0.3) - 0.1)
        fio([(-0.66, 0.6), (0, 0.62), (0.66, 0.6)], 0.045, preto, False, rente(0, 0.4, 0.3) - 0.12)
        for x in (-0.44, 0.24): fio([(x, 0.5), (x + 0.1, 0.32)], 0.016, branco, False, rente(0, 0.5, 0.1) - 0.02)
        fio(arco(0.06, -0.14, 0.26, 0.09, 0.14), 0.05, preto); return pup
    ys = [rente(x, z, r) for x, z, r in olhos]
    for i, (x, z, r) in enumerate(olhos):
        if fechado.get(i) and not susto: fio(arco(x, z - 0.08 if fechado[i] > 0 else z, r * 0.9, -0.2 if fechado[i] > 0 else 0.15), 0.055, preto); continue
        r2 = r * (1.15 if susto else 1); p = 0 if susto else palpebra[i]; esfera(r2, (x, ys[i] + 0.02, z), branco, (1, 0.5, 1)); pup.append((x, z, r2, p))
        if p:
            o = esfera(r2 * 1.1, (x, ys[i] + 0.02, z), m, (1, 0.56, 1)); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
            bpy.ops.mesh.bisect(plane_co=(x, ys[i], z + (1 - 2 * p) * r2 * 1.1), plane_no=(0, 0, 1), clear_inner=True, use_fill=True); bpy.ops.object.mode_set(mode="OBJECT")
    def boca_o(x, z, r, rz, cor=preto): esfera(r, (x, frente(x, z) + r * 0.2, z), cor, (1, 0.45, rz / r))
    def rindo(x, z, l, a):
        y = rente(x, z, l * 0.7); inflar(arco(x, z + a * 0.35, l, 0.0)[::8] + [(x + math.cos(t) * l, z + a * 0.35 - math.sin(t) * a) for t in [math.pi * i / 16 for i in range(1, 16)]], 0.16, preto, 0.04, y=y + 0.02)
        esfera(l * 0.55, (x, y - 0.05, z - a * 0.36), lingua, (1, 0.3, 0.55)); inflar([(x - l * 0.72, z + a * 0.31), (x + l * 0.72, z + a * 0.31), (x + l * 0.62, z + a * 0.08), (x - l * 0.62, z + a * 0.08)], 0.06, branco, 0.02, y=y - 0.06)
    def linguona(x, z, l, torto=0.0):
        fio(arco(x, z, l, l * 0.42, torto), 0.05, preto); dx = l * 0.28; y = min(frente(x + dx, z - l * k) for k in (0.45, 0.8, 1.15))
        inflar([(x + dx + a * l, z + b * l) for a, b in [(-0.4, -0.36), (0.4, -0.36), (0.4, -0.95), (0.28, -1.25), (0, -1.36), (-0.28, -1.25), (-0.4, -0.95)]], 0.16, lingua, 0.05, y=y - 0.02); fio([(x + dx, z - l * 0.5), (x + dx, z - l * 1.0)], 0.016, mat("#c22645", 0.5), False, y - 0.105)
    def sorrisao(x, z, l, a):
        y = rente(x, z, l * 0.8); forma = lambda k: [(x - l * k, z + a * 0.5 * k), (x + l * k, z + a * 0.5 * k)] + [(x + math.cos(t) * l * k, z + a * 0.5 * k - math.sin(t) * a * k) for t in [math.pi * i / 16 for i in range(1, 16)]]
        inflar(forma(1.0), 0.14, preto, 0.04, y=y + 0.03); inflar(forma(0.84), 0.14, branco, 0.04, y=y - 0.01)
        for u in (-0.42, 0, 0.42): fio([(x + u * l, z + a * 0.36), (x + u * l, z + a * 0.38 - a * 0.72 * math.sqrt(1 - u * u))], 0.011, mat("#b9c0cc", 0.6, 0), False, y - 0.078)
    def bochechas(z, afasta, r=0.13):
        for d in (-1, 1): x = cx + d * afasta; esfera(r, (x, frente(x, z) + 0.035, z), blush, (1.2, 0.35, 0.8))
    def sobrancelha(x, z, l, giro=0.0, curva=-0.07): fio(arco(x, z, l, curva, giro), 0.045, preto, folga=0.03)
    if nome == "rosquinha":
        esfera(0.36, (0, 0.05, 0), preto, (1, 0.2, 1)); esfera(0.2, (0, -0.06, -0.17), lingua, (1.1, 0.4, 0.7)); return pup
    if nome == "pato":
        laranja = mat("#ff8a1f", 0.3, 0.5); y = frente(0, -0.24); a = 0.16 if susto else 0.0
        esfera(0.3, (0, y - 0.02, -0.28 - a / 2), preto, (1, 0.5, 0.55 + a * 1.6)); esfera(0.2, (0, y - 0.13, -0.33 - a), lingua, (1, 0.5, 0.45))
        esfera(0.44, (0, y - 0.05, -0.13), laranja, (1, 0.75, 0.32)); esfera(0.34, (0, y - 0.04, -0.46 - a * 1.2), laranja, (1, 0.7, 0.3))
        for d in (-1, 1): esfera(0.022, (d * 0.1, y - 0.37, -0.07), mat("#b85a08"))
        if not susto: bochechas(-0.1, 0.64)
        return pup
    if nome == "urso": esfera(0.12, (0, frente(0, -0.2) - 0.02, -0.18), preto, (1.3, 0.8, 0.9))
    if nome == "gato":
        esfera(0.075, (0, frente(0, -0.24), -0.24), mat("#ff8fb8"), (1.3, 0.7, 0.9))
        for d in (-1, 1):
            for k in (0, 1): fio([(d * 0.64, -0.3 - k * 0.13), (d * 0.94, -0.27 - k * 0.18)], 0.017, mat("#5b4bb8"), folga=0.02)
    if susto: boca_o(cx, boca_z, 0.14 if nome in ("abacate", "sorvete", "urso") else 0.18, 0.17 if nome in ("abacate", "sorvete", "urso") else 0.23, branco if nome == "robo" else preto); return pup
    gota = mat("#7fdcff", 0.1, 0.9)
    def chorando(x, z): esfera(0.1, (x, frente(x, z) - 0.05, z), gota, (0.85, 0.6, 1.25))
    if nome == "bola": linguona(0, -0.14, 0.42); bochechas(-0.08, 0.66)
    if nome == "bola_ri": rindo(0, -0.24, 0.42, 0.52); chorando(-0.72, 0.14); chorando(0.72, 0.14)
    if nome == "bola_assobia": boca_o(0.2, -0.32, 0.1, 0.12); sobrancelha(-0.34, 0.72, 0.2, 0, -0.08); sobrancelha(0.34, 0.76, 0.2, 0, -0.08); bochechas(-0.12, 0.64)
    if nome == "cubo_lingua": linguona(0, -0.22, 0.42); bochechas(-0.14, 0.72)
    if nome == "cubo_dentao": sorrisao(0, -0.38, 0.54, 0.4)
    if nome == "gelatina_ri": rindo(0, -0.26, 0.4, 0.5); bochechas(-0.1, 0.62)
    if nome == "gelatina_lingua": linguona(0, -0.2, 0.4); sobrancelha(-0.31, 0.68, 0.2, 0, -0.08)
    if nome == "triangulo": linguona(0, -0.42, 0.32); bochechas(-0.42, 0.56, 0.11)
    if nome == "gota": sorrisao(0, -0.62, 0.42, 0.3); bochechas(-0.44, 0.6, 0.11)
    if nome == "meia": rindo(0, -0.34, 0.36, 0.4); chorando(-0.7, -0.06); chorando(0.7, -0.06)
    if nome == "losango": fio(arco(0.08, -0.34, 0.3, 0.09, 0.18), 0.05, preto); sobrancelha(0.31, 0.6, 0.22, 0.05)
    if nome == "flor": fio([(x, -0.3 + 0.035 * math.sin(x * 22)) for x in [-0.3 + 0.6 * i / 16 for i in range(17)]], 0.045, preto); bochechas(-0.12, 0.6, 0.16)
    if nome == "cubo": fio(arco(0.08, -0.36, 0.36, 0.12, 0.2), 0.05, preto); sobrancelha(0.37, 0.7, 0.25, 0.08)
    if nome == "pilula": rindo(0, -0.24, 0.4, 0.5); chorando(-0.76, 0.06); chorando(0.76, 0.06)
    if nome == "gelatina": fio(arco(0.12, -0.3, 0.28, 0.04, 0.14), 0.05, preto); bochechas(-0.12, 0.6)
    if nome == "estrela": rindo(0, -0.36, 0.27, 0.36); bochechas(-0.2, 0.52, 0.1)
    if nome == "nuvem": boca_o(0.02, -0.36, 0.09, 0.11); bochechas(-0.22, 0.68)
    if nome == "presente": sorrisao(0, -0.72, 0.4, 0.28)
    if nome == "gato": fio(arco(-0.15, -0.36, 0.15, 0.1), 0.04, preto); fio(arco(0.15, -0.36, 0.15, 0.1, 0.06), 0.04, preto)
    if nome == "robo": sorrisao(0, -0.52, 0.42, 0.28)
    if nome == "caneca": rindo(cx, -0.4, 0.36, 0.46); chorando(-0.96, -0.1); chorando(0.42, -0.1)
    if nome == "cacto": linguona(0, -0.18, 0.34); bochechas(-0.06, 0.52, 0.1)
    if nome == "sapo": linguona(0, -0.2, 0.52); bochechas(-0.12, 0.72, 0.12)
    if nome == "urso": fio(arco(0.02, -0.4, 0.2, 0.1, 0.05), 0.04, preto); bochechas(-0.12, 0.7, 0.12)
    if nome == "sorvete": rindo(0, 0.04, 0.22, 0.28); bochechas(0.14, 0.5, 0.1)
    if nome == "abacate": fio(arco(0.03, 0.14, 0.2, 0.09, 0.07), 0.04, preto); bochechas(0.24, 0.42, 0.08)
    return pup

olhos = {}
for nome in SO or TURMA:
    l, a, cor, os_olhos, boca_z = TURMA[nome]; olhos[nome] = {}
    for susto in (False, True):
        sc = limpar(); m = mat(cor); corpo(nome, m); p = rosto(nome, m, susto, os_olhos, boca_z)
        luz((-3.2, -5.5, 5.5), 4, 430); luz((4.5, -4, 1), 5, 120); luz((0, 3, 5), 3, 260)
        c = bpy.data.cameras.new("c"); c.type = "ORTHO"; c.ortho_scale = max(l, a); o = bpy.data.objects.new("c", c); o.location = (0, -10, 0); o.rotation_euler = (math.pi / 2, 0, 0)
        bpy.context.collection.objects.link(o); sc.camera = o; e = PX / max(l, a); sc.render.resolution_x = round(l * e); sc.render.resolution_y = round(a * e)
        sc.render.filepath = os.path.join(SAIDA, f"{nome}{'-susto' if susto else ''}.webp"); bpy.ops.render.render(write_still=True)
        # centro (% da caixa), raio (% da largura) e quanto a pálpebra cobre
        olhos[nome]["susto" if susto else "normal"] = [[round(50 + x / l * 100, 1), round(50 - z / a * 100, 1), round(r / l * 100, 1), p_] for x, z, r, p_ in p]
with open(os.path.join(SAIDA, f"olhos-{'-'.join(olhos)[:40]}.json"), "w") as f: json.dump(olhos, f)
