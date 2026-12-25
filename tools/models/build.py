"""Builds the game's models in Blender and exports them as .glb.

    python -m venv .venv && .venv/bin/pip install bpy scikit-image
    .venv/bin/python tools/models/build.py           # every model
    .venv/bin/python tools/models/build.py rabbit    # only the ones named

Writes src/models/*.glb for the game and models/*.blend to open in Blender.
Positions use the game's axes: x is left, y is up and z is forward, in metres.
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from skimage.measure import marching_cubes

ROOT = Path(__file__).resolve().parents[2]


# --- Sculpting: soft shapes that melt into each other -------------------------

class Part:
    """A rounded cone between two points, which bends with one bone."""

    def __init__(self, a, ra, b, rb, bone, narrow=1.0, blend=0.06):
        self.a, self.b = np.array(a, float), np.array(b, float)
        self.ra, self.rb, self.bone, self.narrow, self.blend = ra, rb, bone, narrow, blend

    def gap(self, p):
        scale = np.array([1 / self.narrow, 1, 1])
        a, b, p = self.a * scale, self.b * scale, p * scale
        ab = b - a
        t = np.clip(((p - a) @ ab) / max(ab @ ab, 1e-9), 0, 1)
        away = np.linalg.norm(p - a - t[:, None] * ab, axis=1)
        return (away - (self.ra + (self.rb - self.ra) * t)) * min(1.0, self.narrow + 0.15)


def melt(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def sculpt(parts, voxel):
    ends = np.array([p.a - p.ra for p in parts] + [p.b - p.rb for p in parts]
                    + [p.a + p.ra for p in parts] + [p.b + p.rb for p in parts])
    low, high = ends.min(0) - 0.05, ends.max(0) + 0.05
    axes = [np.arange(l, h, voxel) for l, h in zip(low, high)]
    grid = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)
    field = np.full(len(grid), 9.0)
    for p in parts:
        field = melt(field, p.gap(grid), p.blend)
    verts, faces, _, _ = marching_cubes(field.reshape([len(a) for a in axes]), 0.0, spacing=(voxel,) * 3)
    return verts + low, faces[:, ::-1]


# --- Blender helpers ----------------------------------------------------------

def to_blender(v):
    v = np.asarray(v, float)
    return np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1)


def from_blender(v):
    v = np.asarray(v, float)
    return np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)


def fresh_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make(name, verts, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(to_blender(verts).tolist(), [], [list(map(int, f)) for f in faces])
    mesh.validate()
    made = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(made)
    return made


def simplify(thing, triangles):
    smooth = thing.modifiers.new("smooth", "SMOOTH")
    smooth.factor, smooth.iterations = 0.5, 4
    fewer = thing.modifiers.new("fewer", "DECIMATE")
    fewer.ratio = min(1.0, triangles / len(thing.data.polygons))
    bpy.context.view_layer.objects.active = thing
    thing.select_set(True)
    for m in list(thing.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    thing.select_set(False)


def points(thing):
    return from_blender(np.array([v.co[:] for v in thing.data.vertices]))


def linear(hexed):
    c = np.array([int(hexed[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def paint(thing, colours):
    layer = thing.data.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    for i, c in enumerate(colours):
        layer.data[i].color = (*c, 1.0)


def flat(thing, hexed):
    paint(thing, [linear(hexed)] * len(thing.data.vertices))


def paint_material():
    material = bpy.data.materials.new("painted")
    material.use_nodes = True
    nodes = material.node_tree.nodes
    colour = nodes.new("ShaderNodeVertexColor")
    colour.layer_name = "Color"
    shader = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Roughness"].default_value = 0.9
    material.node_tree.links.new(colour.outputs["Color"], shader.inputs["Base Color"])
    return material


def join(things, name):
    for t in things:
        t.select_set(True)
    bpy.context.view_layer.objects.active = things[0]
    bpy.ops.object.join()
    whole = bpy.context.view_layer.objects.active
    whole.name = whole.data.name = name
    whole.select_set(False)
    return whole


def tube(name, path, radii, sides=5):
    """A thin branch that follows a list of points."""
    path = np.array(path, float)
    verts, faces = [], []
    for i, (p, r) in enumerate(zip(path, radii)):
        way = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]
        way /= np.linalg.norm(way)
        side = np.cross(way, [0, 0, 1] if abs(way[2]) < 0.9 else [1, 0, 0])
        side /= np.linalg.norm(side)
        other = np.cross(way, side)
        for s in range(sides):
            a = s / sides * math.tau
            verts.append(p + (side * math.cos(a) + other * math.sin(a)) * r)
    for i in range(len(path) - 1):
        for s in range(sides):
            a, b = i * sides + s, i * sides + (s + 1) % sides
            faces += [[a, b, b + sides], [a, b + sides, a + sides]]
    faces += [[0, s + 1, s] for s in range(1, sides - 1)]
    last = (len(path) - 1) * sides
    faces += [[last, last + s, last + s + 1] for s in range(1, sides - 1)]
    return make(name, np.array(verts), faces)


def ball(name, centre, size, detail=1):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=detail, radius=1)
    made = bpy.context.active_object
    made.name = name
    local = from_blender(np.array([v.co[:] for v in made.data.vertices])) * np.array(size) + np.array(centre)
    for v, p in zip(made.data.vertices, to_blender(local)):
        v.co = p
    made.data.uv_layers.remove(made.data.uv_layers[0]) if made.data.uv_layers else None
    made.select_set(False)
    return made


def export(name):
    (ROOT / "models").mkdir(exist_ok=True)
    (ROOT / "src/models").mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / f"models/{name}.blend"), compress=True)
    bpy.ops.export_scene.gltf(
        filepath=str(ROOT / f"src/models/{name}.glb"), export_format="GLB",
        # Without normals, the game shades each face flat, which is the painted look.
        export_normals=False, export_texcoords=False, export_animations=False,
        export_vertex_color="ACTIVE", export_all_vertex_colors=False,
        export_morph=True, export_morph_normal=False, export_skins=True, export_yup=True,
    )
    total = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == "MESH")
    print(f"{name}: {total} faces, {(ROOT / f'src/models/{name}.glb').stat().st_size // 1024} KB")


# --- The deer -----------------------------------------------------------------

TILT = 0.5            # how far the neck leans forward in the model itself
NECK = np.array([0, 1.06, 0.5])
HEAD = NECK + 0.5 * np.array([0, math.cos(TILT), math.sin(TILT)])

BONES = {
    "body": ((0, 0.98, 0), None), "neck": (NECK, "body"), "head": (HEAD, "neck"),
    "tail": ((0, 1.09, -0.7), "body"),
}
for side, name in ((1, "L"), (-1, "R")):
    BONES[f"ear{name}"] = (HEAD + [side * 0.062, 0.095, -0.015], "head")
    BONES[f"front{name}"] = ((side * 0.12, 0.84, 0.4), "body")
    BONES[f"frontKnee{name}"] = ((side * 0.115, 0.43, 0.41), f"front{name}")
    BONES[f"back{name}"] = ((side * 0.12, 0.92, -0.42), "body")
    BONES[f"backKnee{name}"] = ((side * 0.12, 0.48, -0.62), f"back{name}")


def deer_parts():
    parts = [
        Part((0, 0.93, 0.42), 0.215, (0, 0.92, 0.1), 0.24, "body", 0.76, 0.1),
        Part((0, 0.92, 0.1), 0.24, (0, 0.97, -0.3), 0.2, "body", 0.8, 0.1),
        Part((0, 0.99, -0.3), 0.2, (0, 0.99, -0.55), 0.175, "body", 0.86, 0.1),
        Part((0, 1.07, 0.38), 0.12, (0, 1.06, -0.45), 0.13, "body", 0.75, 0.1),
        Part((0, 0.96, 0.52), 0.165, NECK + (HEAD - NECK) * 0.35, 0.125, "neck", 0.78, 0.09),
        Part(NECK + (HEAD - NECK) * 0.25, 0.125, HEAD - [0, 0.01, 0.01], 0.078, "neck", 0.78, 0.07),
        Part(HEAD + [0, 0.035, 0.0], 0.078, HEAD + [0, 0.02, 0.1], 0.07, "head", 0.86, 0.05),
        Part(HEAD + [0, 0.012, 0.1], 0.062, HEAD + [0, -0.045, 0.255], 0.036, "head", 0.8, 0.04),
        Part(HEAD + [0, -0.03, 0.06], 0.045, HEAD + [0, -0.062, 0.22], 0.026, "head", 0.8, 0.03),
    ]
    for side, name in ((1, "L"), (-1, "R")):
        x = side
        parts += [
            Part((x * 0.085, 0.98, 0.42), 0.12, (x * 0.115, 0.72, 0.36), 0.075, f"front{name}", 0.8, 0.07),
            Part((x * 0.115, 0.72, 0.36), 0.07, (x * 0.115, 0.44, 0.41), 0.038, f"front{name}", 1, 0.03),
            Part((x * 0.115, 0.44, 0.41), 0.036, (x * 0.115, 0.13, 0.4), 0.022, f"frontKnee{name}", 1, 0.02),
            Part((x * 0.115, 0.13, 0.4), 0.026, (x * 0.115, 0.035, 0.435), 0.03, f"frontKnee{name}", 0.95, 0.015),
            Part((x * 0.085, 1.0, -0.46), 0.165, (x * 0.12, 0.72, -0.34), 0.11, f"back{name}", 0.74, 0.07),
            Part((x * 0.12, 0.72, -0.34), 0.1, (x * 0.12, 0.49, -0.61), 0.042, f"back{name}", 0.8, 0.04),
            Part((x * 0.12, 0.49, -0.62), 0.04, (x * 0.12, 0.13, -0.56), 0.024, f"backKnee{name}", 0.95, 0.02),
            Part((x * 0.12, 0.13, -0.56), 0.027, (x * 0.12, 0.035, -0.525), 0.031, f"backKnee{name}", 0.95, 0.015),
        ]
    return parts


def coat(p):
    """Colours each point by where it sits on the animal."""
    tawny, back, pale = linear("#94704a"), linear("#6b5038"), linear("#d9ccb2")
    dark, leg = linear("#2f2822"), linear("#7d6046")
    colours = np.tile(tawny, (len(p), 1))

    def blend(to, amount):
        nonlocal colours
        a = np.clip(amount, 0, 1)[:, None]
        colours = colours * (1 - a) + to * a

    x, y, z = p.T
    torso = (z < 0.6) & (z > -0.8)
    blend(back, np.where(torso, (y - 1.02) / 0.14, 0) * 0.85)
    blend(leg, (0.6 - y) / 0.2 * 0.8)
    under = torso & (y < 0.86) & (y > 0.66) & (np.abs(x) < 0.105)
    blend(pale, np.where(under, (0.86 - y) / 0.08, 0))
    blend(pale, np.where((z < -0.6) & (y > 0.78) & (y < 1.06) & (np.abs(x) < 0.09), 0.9, 0))
    from_head = p - HEAD
    front = from_head[:, 2]
    throat = (front > -0.13) & (from_head[:, 1] < -0.02) & (y > 1.28)
    blend(pale, np.where(throat & (front < 0.12) & (from_head[:, 1] < -0.045), 0.9, 0))
    muzzle = (y > 1.2) & (front > 0.19)
    blend(pale, np.where(muzzle, 0.6, 0))
    blend(dark, np.where((y > 1.2) & (front > 0.262), 1, 0))
    blend(back, np.where((y > 1.2) & (from_head[:, 1] > 0.06), 0.7, 0))
    blend(dark, (0.062 - y) / 0.008)
    return colours


def soft_weights(p, parts, soft=0.016):
    """Each point follows the bones of the shapes nearest to it."""
    bones = sorted({q.bone for q in parts})
    pull = np.zeros((len(p), len(bones)))
    for q in parts:
        pull[:, bones.index(q.bone)] += np.exp(-np.maximum(q.gap(p), -0.02) / soft)
    return bones, pull / pull.sum(1, keepdims=True)


def follow(thing, bone):
    group = thing.vertex_groups.new(name=bone)
    group.add(range(len(thing.data.vertices)), 1.0, "REPLACE")


def rig(pieces, bones, name):
    """Joins the pieces, hangs them on a skeleton and saves the model."""
    whole = join(pieces, name)
    whole.data.materials.clear()
    whole.data.materials.append(paint_material())

    frame = bpy.data.armatures.new("skeleton")
    skeleton = bpy.data.objects.new("skeleton", frame)
    bpy.context.collection.objects.link(skeleton)
    bpy.context.view_layer.objects.active = skeleton
    bpy.ops.object.mode_set(mode="EDIT")
    for joint, (at, parent) in bones.items():
        bone = frame.edit_bones.new(joint)
        head = to_blender(at)
        # Every bone points straight up, so turning it in the game is simple.
        bone.head, bone.tail, bone.roll = head, head + np.array([0, 0, 0.08]), 0
        if parent:
            bone.parent = frame.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    whole.parent = skeleton
    whole.modifiers.new("skeleton", "ARMATURE").object = skeleton
    export(name)


def build_deer():
    fresh_scene()
    parts = deer_parts()
    body = make("coat", *sculpt(parts, 0.0125))
    simplify(body, 3700)
    p = points(body)
    paint(body, coat(p))
    bones, pull = soft_weights(p, parts)
    for b, name in enumerate(bones):
        group = body.vertex_groups.new(name=name)
        for i in np.nonzero(pull[:, b] > 0.04)[0]:
            group.add([int(i)], float(pull[i, b]), "REPLACE")

    extras = []

    def extra(thing, bone, colour=None):
        if colour:
            flat(thing, colour)
        follow(thing, bone)
        extras.append(thing)
        return thing

    for side, name in ((1, "L"), (-1, "R")):
        root = BONES[f"ear{name}"][0]
        out = np.array([side * 0.8, 0.6, -0.1])
        out /= np.linalg.norm(out)
        wide = np.cross(out, [0, 0, 1])
        wide /= np.linalg.norm(wide)
        cup = np.array([0, 0, 1.0])
        shape = [(0, 0.012), (0.05, 0.042), (0.1, 0.046), (0.15, 0.026), (0.185, 0.0)]
        verts, faces = [], []
        for along, half in shape:
            c = root + out * along
            verts += [c - wide * half + cup * 0.012, c - cup * 0.018, c + wide * half + cup * 0.012]
        for i in range(len(shape) - 1):
            for s in range(2):
                a = i * 3 + s
                faces += [[a, a + 1, a + 4], [a, a + 4, a + 3]]
        n = len(verts)
        verts += [v - cup * 0.007 for v in verts]
        faces += [[f[2] + n, f[1] + n, f[0] + n] for f in faces]
        ear = make(f"ear{name}", np.array(verts), faces)
        paint(ear, [linear("#cdbba0")] * n + [linear("#6b5038")] * n)
        extra(ear, f"ear{name}")

        extra(ball(f"eye{name}", HEAD + [side * 0.058, 0.042, 0.085], (0.012, 0.017, 0.02)), "head", "#17120e")

        def antler(path, thick):
            path = HEAD + np.array(path) * [side, 1, 1]
            radii = np.linspace(thick, 0.0035, len(path))
            extra(tube(f"antler{name}", path, radii), "head", "#a08a69")

        antler([(0.032, 0.1, 0.01), (0.06, 0.19, -0.04), (0.13, 0.29, -0.07), (0.19, 0.38, -0.03), (0.2, 0.45, 0.05), (0.17, 0.49, 0.13)], 0.015)
        antler([(0.045, 0.14, -0.01), (0.04, 0.19, 0.04), (0.035, 0.24, 0.06)], 0.009)
        antler([(0.125, 0.285, -0.07), (0.115, 0.38, -0.03), (0.105, 0.45, -0.01)], 0.01)
        antler([(0.185, 0.375, -0.035), (0.175, 0.46, -0.005), (0.165, 0.52, 0.015)], 0.009)

    hang = BONES["tail"][0]
    top = ball("tail", np.array(hang) + [0, -0.12, -0.035], (0.045, 0.14, 0.022))
    paint(top, [linear("#6b5038")] * len(top.data.vertices))
    extra(top, "tail")
    # White underneath, which only shows when the tail goes up.
    extra(ball("flag", np.array(hang) + [0, -0.125, -0.014], (0.062, 0.145, 0.016)), "tail", "#efe8d8")

    rig([body, *extras], BONES, "deer")


# --- The rabbit ---------------------------------------------------------------

R_NECK = np.array([0, 0.17, 0.11])
R_HEAD = R_NECK + 0.11 * np.array([0, math.cos(0.6), math.sin(0.6)])
RABBIT_BONES = {
    # The body turns about the hips, so the rabbit can sit up.
    "body": ((0, 0.12, -0.09), None), "head": (R_NECK, "body"), "tail": ((0, 0.16, -0.18), "body"),
}
for side, name in ((1, "L"), (-1, "R")):
    RABBIT_BONES[f"ear{name}"] = (R_HEAD + [side * 0.02, 0.036, -0.012], "head")
    RABBIT_BONES[f"front{name}"] = ((side * 0.038, 0.14, 0.095), "body")
    RABBIT_BONES[f"back{name}"] = ((side * 0.05, 0.13, -0.09), "body")
    RABBIT_BONES[f"foot{name}"] = ((side * 0.06, 0.035, -0.125), f"back{name}")


def rabbit_parts():
    parts = [
        Part((0, 0.155, 0.075), 0.07, (0, 0.165, -0.05), 0.088, "body", 0.84, 0.05),
        Part((0, 0.165, -0.05), 0.09, (0, 0.135, -0.13), 0.082, "body", 0.88, 0.05),
        Part((0, 0.17, 0.09), 0.058, R_HEAD - [0, 0.02, 0.012], 0.043, "head", 0.88, 0.035),
        Part(R_HEAD, 0.043, R_HEAD + [0, -0.012, 0.055], 0.028, "head", 0.86, 0.025),
        Part(R_HEAD + [0, -0.018, 0.02], 0.034, R_HEAD + [0, -0.022, 0.05], 0.024, "head", 0.95, 0.02),
    ]
    for x, name in ((1, "L"), (-1, "R")):
        parts += [
            Part((x * 0.036, 0.125, 0.085), 0.032, (x * 0.036, 0.05, 0.11), 0.017, f"front{name}", 0.85, 0.02),
            Part((x * 0.036, 0.05, 0.11), 0.016, (x * 0.036, 0.014, 0.135), 0.015, f"front{name}", 1, 0.01),
            Part((x * 0.05, 0.12, -0.1), 0.066, (x * 0.062, 0.07, -0.05), 0.043, f"back{name}", 0.66, 0.025),
            Part((x * 0.06, 0.035, -0.12), 0.022, (x * 0.062, 0.017, -0.01), 0.017, f"foot{name}", 0.95, 0.012),
        ]
    return parts


def rabbit_coat(p):
    brown, back, pale = linear("#94795a"), linear("#6a543f"), linear("#e4d9c3")
    rust, dark = linear("#a5673c"), linear("#2b221c")
    colours = np.tile(brown, (len(p), 1))

    def blend(to, amount):
        nonlocal colours
        a = np.clip(amount, 0, 1)[:, None]
        colours = colours * (1 - a) + to * a

    x, y, z = p.T
    ahead = z - R_HEAD[2]
    blend(back, (y - 0.2) / 0.05 * (z < 0.1) * 0.85)
    blend(pale, np.where((z < 0.1) & (np.abs(x) < 0.05), (0.095 - y) / 0.03, 0))
    blend(rust, np.where((z > 0.06) & (z < 0.15) & (y > 0.2), 0.75, 0))
    blend(pale, np.where((ahead > -0.05) & (y < R_HEAD[1] - 0.03) & (y > 0.13) & (z > 0.13), 0.85, 0))
    blend(pale, np.where((ahead > 0.055) & (y < R_HEAD[1] - 0.008), 0.6, 0))
    blend(dark, np.where((ahead > 0.076) & (y > R_HEAD[1] - 0.02), 0.8, 0))
    blend(pale, np.where(y < 0.03, 0.45, 0))
    return colours


def build_rabbit():
    fresh_scene()
    parts = rabbit_parts()
    body = make("coat", *sculpt(parts, 0.006))
    simplify(body, 1000)
    p = points(body)
    paint(body, rabbit_coat(p))
    bones, pull = soft_weights(p, parts, 0.007)
    for b, name in enumerate(bones):
        group = body.vertex_groups.new(name=name)
        for i in np.nonzero(pull[:, b] > 0.04)[0]:
            group.add([int(i)], float(pull[i, b]), "REPLACE")

    extras = []
    for side, name in ((1, "L"), (-1, "R")):
        root = RABBIT_BONES[f"ear{name}"][0]
        out = np.array([side * 0.2, 1, -0.16])
        out /= np.linalg.norm(out)
        wide = np.array([math.cos(0.5), 0, -side * math.sin(0.5)])
        cup = np.cross(wide, out)
        cup *= np.sign(cup[2])
        verts, faces = [], []
        shape = [(-0.01, 0.011), (0.035, 0.021), (0.085, 0.024), (0.125, 0.016), (0.15, 0.001)]
        for along, half in shape:
            c = root + out * along
            verts += [c - wide * half + cup * 0.008, c - cup * 0.007, c + wide * half + cup * 0.008]
        for i in range(len(shape) - 1):
            for s in range(2):
                a = i * 3 + s
                faces += [[a, a + 1, a + 4], [a, a + 4, a + 3]]
        n = len(verts)
        verts += [v - cup * 0.006 for v in verts]
        faces += [[f[2] + n, f[1] + n, f[0] + n] for f in faces]
        ear = make(f"ear{name}", np.array(verts), faces)
        inner, outer, tip = linear("#c99a86"), linear("#7a614a"), linear("#33291f")
        paint(ear, [inner] * n + [tip if i // 3 >= 3 else outer for i in range(n)])
        follow(ear, f"ear{name}")
        extras.append(ear)

        eye = ball(f"eye{name}", R_HEAD + [side * 0.034, 0.01, 0.022], (0.007, 0.0115, 0.012))
        flat(eye, "#15100c")
        follow(eye, "head")
        extras.append(eye)

    tail = ball("tail", np.array(RABBIT_BONES["tail"][0]) + [0, 0.008, -0.04], (0.031, 0.033, 0.03))
    flat(tail, "#f3ede0")
    follow(tail, "tail")
    extras.append(tail)
    rig([body, *extras], RABBIT_BONES, "rabbit")


# --- The squirrel -------------------------------------------------------------

S_NECK = np.array([0, 0.1, 0.08])
S_HEAD = S_NECK + 0.055 * np.array([0, math.cos(0.7), math.sin(0.7)])
SQUIRREL_BONES = {
    "body": ((0, 0.065, -0.055), None), "head": (S_NECK, "body"),
    "tail": ((0, 0.075, -0.1), "body"), "brush": ((0, 0.135, -0.16), "tail"),
}
for side, name in ((1, "L"), (-1, "R")):
    SQUIRREL_BONES[f"front{name}"] = ((side * 0.026, 0.07, 0.055), "body")
    SQUIRREL_BONES[f"back{name}"] = ((side * 0.032, 0.065, -0.055), "body")


def squirrel_parts():
    parts = [
        Part((0, 0.08, 0.055), 0.042, (0, 0.083, -0.03), 0.047, "body", 0.88, 0.03),
        Part((0, 0.083, -0.03), 0.049, (0, 0.074, -0.085), 0.036, "body", 0.9, 0.03),
        Part((0, 0.09, 0.06), 0.034, S_HEAD - [0, 0.008, 0.008], 0.028, "head", 0.9, 0.022),
        Part(S_HEAD, 0.031, S_HEAD + [0, -0.008, 0.032], 0.018, "head", 0.9, 0.015),
        Part((0, 0.075, -0.1), 0.02, (0, 0.13, -0.155), 0.036, "tail", 0.8, 0.02),
        Part((0, 0.13, -0.155), 0.038, (0, 0.215, -0.14), 0.044, "brush", 0.75, 0.025),
        Part((0, 0.215, -0.14), 0.043, (0, 0.255, -0.185), 0.022, "brush", 0.75, 0.02),
    ]
    for x, name in ((1, "L"), (-1, "R")):
        parts += [
            Part((x * 0.024, 0.066, 0.056), 0.019, (x * 0.028, 0.022, 0.072), 0.0105, f"front{name}", 0.95, 0.01),
            Part((x * 0.028, 0.014, 0.072), 0.0105, (x * 0.03, 0.01, 0.094), 0.009, f"front{name}", 1, 0.006),
            Part((x * 0.03, 0.062, -0.055), 0.038, (x * 0.038, 0.032, -0.022), 0.02, f"back{name}", 0.75, 0.015),
            Part((x * 0.038, 0.014, -0.055), 0.0125, (x * 0.04, 0.01, 0.012), 0.0105, f"back{name}", 1, 0.008),
        ]
    return parts


def squirrel_coat(p):
    russet, back, cream = linear("#a35a2c"), linear("#7d4526"), linear("#efe2c8")
    tail, tip, dark = linear("#a8602f"), linear("#e0ae74"), linear("#1f1713")
    colours = np.tile(russet, (len(p), 1))

    def blend(to, amount):
        nonlocal colours
        a = np.clip(amount, 0, 1)[:, None]
        colours = colours * (1 - a) + to * a

    x, y, z = p.T
    blend(back, (y - 0.105) / 0.02 * (z > -0.1) * (z < 0.06) * 0.8)
    blend(cream, np.where((z > -0.08) & (z < 0.09) & (np.abs(x) < 0.03), (0.062 - y) / 0.012, 0))
    blend(cream, np.where((z > 0.09) & (y < S_HEAD[1] - 0.008) & (y > 0.07), 0.9, 0))
    behind = (z < -0.115) & (y > 0.08)
    blend(tail, np.where(behind, 1, 0))
    blend(tip, np.where(behind, (y - 0.2) / 0.05, 0))
    blend(dark, np.where(z > S_HEAD[2] + 0.044, 0.9, 0))
    return colours


def build_squirrel():
    fresh_scene()
    parts = squirrel_parts()
    body = make("coat", *sculpt(parts, 0.0045))
    simplify(body, 860)
    p = points(body)
    paint(body, squirrel_coat(p))
    bones, pull = soft_weights(p, parts, 0.005)
    for b, name in enumerate(bones):
        group = body.vertex_groups.new(name=name)
        for i in np.nonzero(pull[:, b] > 0.04)[0]:
            group.add([int(i)], float(pull[i, b]), "REPLACE")
    extras = []
    for side in (1, -1):
        ear = ball(f"ear{side}", S_HEAD + [side * 0.018, 0.034, -0.008], (0.008, 0.017, 0.006))
        flat(ear, "#7d4526")
        eye = ball(f"eye{side}", S_HEAD + [side * 0.024, 0.007, 0.014], (0.005, 0.0085, 0.0085))
        flat(eye, "#120d0a")
        for thing in (ear, eye):
            follow(thing, "head")
            extras.append(thing)
    rig([body, *extras], SQUIRREL_BONES, "squirrel")


# --- The skunk ----------------------------------------------------------------

K_NECK = np.array([0, 0.19, 0.14])
K_HEAD = K_NECK + 0.11 * np.array([0, math.cos(1.35), math.sin(1.35)])
SKUNK_BONES = {
    "body": ((0, 0.17, -0.08), None), "head": (K_NECK, "body"),
    "tail": ((0, 0.2, -0.2), "body"), "brush": ((0, 0.215, -0.32), "tail"),
}
for side, name in ((1, "L"), (-1, "R")):
    SKUNK_BONES[f"front{name}"] = ((side * 0.055, 0.14, 0.11), "body")
    SKUNK_BONES[f"back{name}"] = ((side * 0.06, 0.14, -0.12), "body")


def skunk_parts():
    parts = [
        Part((0, 0.165, 0.12), 0.075, (0, 0.18, -0.03), 0.1, "body", 0.95, 0.05),
        Part((0, 0.18, -0.03), 0.102, (0, 0.175, -0.15), 0.092, "body", 1, 0.05),
        Part((0, 0.18, 0.13), 0.062, K_HEAD - [0, 0, 0.01], 0.052, "head", 0.95, 0.035),
        Part(K_HEAD, 0.05, K_HEAD + [0, -0.022, 0.075], 0.024, "head", 0.9, 0.025),
        Part((0, 0.195, -0.19), 0.036, (0, 0.215, -0.32), 0.062, "tail", 0.8, 0.035),
        Part((0, 0.215, -0.32), 0.066, (0, 0.21, -0.47), 0.06, "brush", 0.8, 0.03),
        Part((0, 0.21, -0.47), 0.056, (0, 0.2, -0.54), 0.02, "brush", 0.8, 0.02),
    ]
    for x, name in ((1, "L"), (-1, "R")):
        parts += [
            Part((x * 0.052, 0.13, 0.105), 0.04, (x * 0.06, 0.04, 0.115), 0.022, f"front{name}", 1, 0.02),
            Part((x * 0.06, 0.02, 0.115), 0.021, (x * 0.062, 0.014, 0.15), 0.016, f"front{name}", 1, 0.01),
            Part((x * 0.058, 0.13, -0.12), 0.058, (x * 0.068, 0.045, -0.13), 0.026, f"back{name}", 0.9, 0.025),
            Part((x * 0.068, 0.02, -0.14), 0.021, (x * 0.07, 0.014, -0.085), 0.017, f"back{name}", 1, 0.01),
        ]
    return parts


def skunk_coat(p):
    black, sheen, white, pink = linear("#242228"), linear("#3d3a42"), linear("#f2efe6"), linear("#8d5f57")
    colours = np.tile(black, (len(p), 1))

    def blend(to, amount):
        nonlocal colours
        a = np.clip(amount, 0, 1)[:, None]
        colours = colours * (1 - a) + to * a

    x, y, z = p.T
    blend(sheen, (y - 0.12) / 0.12 * 0.8)
    # A white cap that splits into two stripes along the back, and joins again at the tail.
    apart = 0.07 * np.clip((0.1 - z) / 0.12, 0, 1) * np.clip((z + 0.24) / 0.07, 0, 1)
    top = np.where(z > 0.12, 0.195, 0.185)
    stripe = (np.abs(np.abs(x) - apart) < 0.031) & (y > top) & (z < 0.225)
    blend(white, stripe * 1.0)
    blend(white, np.where((np.abs(x) < 0.008) & (z > 0.225) & (y > K_HEAD[1] - 0.005), 1, 0))
    blend(white, np.where(z < -0.44, 1, 0))
    blend(white, np.where((z < -0.24) & (np.abs(x) > 0.03) & (y > 0.2), 0.75, 0))
    blend(pink, np.where(z > K_HEAD[2] + 0.092, 1, 0))
    return colours


def build_skunk():
    fresh_scene()
    parts = skunk_parts()
    body = make("coat", *sculpt(parts, 0.007))
    simplify(body, 1250)
    p = points(body)
    paint(body, skunk_coat(p))
    bones, pull = soft_weights(p, parts, 0.008)
    for b, name in enumerate(bones):
        group = body.vertex_groups.new(name=name)
        for i in np.nonzero(pull[:, b] > 0.04)[0]:
            group.add([int(i)], float(pull[i, b]), "REPLACE")
    extras = []
    for side in (1, -1):
        ear = ball(f"ear{side}", K_HEAD + [side * 0.038, 0.034, -0.008], (0.013, 0.014, 0.008))
        flat(ear, "#1b1a1e")
        eye = ball(f"eye{side}", K_HEAD + [side * 0.033, 0.008, 0.034], (0.006, 0.0085, 0.0085))
        flat(eye, "#4a3a2c")
        for thing in (ear, eye):
            follow(thing, "head")
            extras.append(thing)
    rig([body, *extras], SKUNK_BONES, "skunk")


# --- The black bear -----------------------------------------------------------

B_NECK = np.array([0, 0.72, 0.42])
B_HEAD = B_NECK + 0.34 * np.array([0, math.cos(1.3), math.sin(1.3)])
BEAR_BONES = {
    # The body turns about the hips, so the bear can stand up.
    "body": ((0, 0.5, -0.4), None), "head": (B_NECK, "body"), "jaw": (B_HEAD + [0, -0.06, 0.03], "head"),
}
for side, name in ((1, "L"), (-1, "R")):
    BEAR_BONES[f"front{name}"] = ((side * 0.17, 0.62, 0.38), "body")
    BEAR_BONES[f"paw{name}"] = ((side * 0.19, 0.3, 0.41), f"front{name}")
    BEAR_BONES[f"back{name}"] = ((side * 0.15, 0.58, -0.4), "body")
    BEAR_BONES[f"foot{name}"] = ((side * 0.18, 0.28, -0.45), f"back{name}")


def bear_parts():
    parts = [
        Part((0, 0.64, 0.34), 0.255, (0, 0.62, -0.02), 0.28, "body", 0.88, 0.1),
        Part((0, 0.62, -0.02), 0.285, (0, 0.65, -0.4), 0.27, "body", 0.9, 0.1),
        Part((0, 0.8, 0.3), 0.14, (0, 0.76, 0.1), 0.13, "body", 1, 0.09),
        Part((0, 0.7, 0.4), 0.215, B_HEAD - [0, 0.02, 0.08], 0.15, "head", 0.9, 0.09),
        Part(B_HEAD, 0.142, B_HEAD + [0, -0.02, 0.07], 0.115, "head", 1, 0.05),
        Part(B_HEAD + [0, -0.035, 0.1], 0.075, B_HEAD + [0, -0.05, 0.235], 0.05, "head", 0.95, 0.045),
        Part(B_HEAD + [0, -0.085, 0.06], 0.045, B_HEAD + [0, -0.1, 0.19], 0.03, "jaw", 1, 0.02),
        Part((0, 0.72, -0.64), 0.05, (0, 0.67, -0.7), 0.035, "body", 1, 0.04),
    ]
    for x, name in ((1, "L"), (-1, "R")):
        parts += [
            Part((x * 0.15, 0.66, 0.36), 0.15, (x * 0.185, 0.32, 0.41), 0.095, f"front{name}", 0.85, 0.06),
            Part((x * 0.185, 0.32, 0.41), 0.093, (x * 0.19, 0.1, 0.42), 0.075, f"paw{name}", 1, 0.03),
            Part((x * 0.19, 0.055, 0.42), 0.075, (x * 0.19, 0.045, 0.54), 0.055, f"paw{name}", 1.15, 0.03),
            Part((x * 0.13, 0.6, -0.42), 0.19, (x * 0.18, 0.32, -0.41), 0.115, f"back{name}", 0.8, 0.07),
            Part((x * 0.18, 0.3, -0.43), 0.1, (x * 0.185, 0.1, -0.5), 0.075, f"foot{name}", 1, 0.04),
            Part((x * 0.185, 0.055, -0.5), 0.07, (x * 0.19, 0.045, -0.35), 0.055, f"foot{name}", 1.15, 0.03),
        ]
    return parts


def bear_coat(p):
    black, sheen, brown = linear("#443a35"), linear("#6d5d53"), linear("#574538")
    tan, dark, cream = linear("#a87f56"), linear("#15110f"), linear("#c9b08a")
    colours = np.tile(black, (len(p), 1))

    def blend(to, amount):
        nonlocal colours
        a = np.clip(amount, 0, 1)[:, None]
        colours = colours * (1 - a) + to * a

    x, y, z = p.T
    blend(sheen, (y - 0.55) / 0.35 * 0.75)
    blend(brown, (0.3 - y) / 0.3 * 0.7)
    ahead = z - B_HEAD[2]
    blend(tan, np.where((ahead > 0.1) & (y > 0.6), (ahead - 0.1) / 0.03, 0))
    blend(dark, np.where((ahead > 0.255) & (y > B_HEAD[1] - 0.075), 1, 0))
    # A pale patch on the chest, seen when it stands up.
    blend(cream, np.where((z > 0.5) & (y > 0.44) & (y < 0.56) & (np.abs(x) < 0.09), 0.85, 0))
    blend(dark, np.where(y < 0.03, 0.8, 0))
    return colours


def build_bear():
    fresh_scene()
    parts = bear_parts()
    body = make("coat", *sculpt(parts, 0.018))
    simplify(body, 3900)
    p = points(body)
    paint(body, bear_coat(p))
    bones, pull = soft_weights(p, parts, 0.022)
    for b, name in enumerate(bones):
        group = body.vertex_groups.new(name=name)
        for i in np.nonzero(pull[:, b] > 0.04)[0]:
            group.add([int(i)], float(pull[i, b]), "REPLACE")
    extras = []
    for side, name in ((1, "L"), (-1, "R")):
        ear = ball(f"ear{name}", B_HEAD + [side * 0.112, 0.125, -0.02], (0.048, 0.055, 0.026))
        flat(ear, "#3a312c")
        eye = ball(f"eye{name}", B_HEAD + [side * 0.062, 0.03, 0.128], (0.014, 0.015, 0.012))
        flat(eye, "#6b4a2a")
        for thing in (ear, eye):
            follow(thing, "head")
            extras.append(thing)
        for at, bone in (((side * 0.19, 0.03, 0.595), f"paw{name}"), ((side * 0.19, 0.03, -0.298), f"foot{name}")):
            for i in range(5):
                x = at[0] + (i - 2) * 0.026
                claw = tube(f"claw{name}{i}{bone}", [(x, at[1] + 0.012, at[2] - 0.02), (x, at[1], at[2] + 0.018), (x, at[1] - 0.022, at[2] + 0.034)], [0.009, 0.007, 0.001], 4)
                flat(claw, "#8c8070")
                follow(claw, bone)
                extras.append(claw)
    rig([body, *extras], BEAR_BONES, "bear")


# --- The bow, an arrow and gloved hands ----------------------------------------
# Here z points back towards the archer, as it does for the game's camera.

TIP_REST, TIP_DRAWN = (0.72, 0.15), (0.6, 0.4)


def stave(tip):
    """The bow's curve, from its lower tip to its upper one."""
    up, back = tip
    return [(0, up * t, back * abs(t) ** 2.1) for t in np.linspace(-1, 1, 17)]


def glove(parts, name, triangles):
    hand = make(name, *sculpt(parts, 0.0042))
    simplify(hand, triangles)
    p = points(hand)
    leather, sleeve, cuff = linear("#6f5238"), linear("#4a5148"), linear("#8a7f68")
    # The sleeve begins behind the wrist.
    colours = [sleeve if q[2] > 0.17 else cuff if q[2] > 0.135 else leather for q in p]
    paint(hand, colours)
    return hand


def build_hunter():
    fresh_scene()
    thick = [0.0065 + 0.011 * (1 - abs(t)) ** 0.7 for t in np.linspace(-1, 1, 17)]
    bow = tube("bow", stave(TIP_REST), thick, 6)
    p = points(bow)
    wood, wrap = linear("#6a4c35"), linear("#33291f")
    paint(bow, [wrap if abs(q[1]) < 0.065 else wood for q in p])
    drawn = tube("drawn", stave(TIP_DRAWN), thick, 6)
    bow.shape_key_add(name="rest")
    key = bow.shape_key_add(name="draw")
    for v, target in zip(key.data, drawn.data.vertices):
        v.co = target.co
    bpy.data.objects.remove(drawn)

    # Left hand: a fist around the grip, forearm running back and down.
    grip = [Part((-0.03, -0.012, 0.03), 0.034, (-0.024, 0.0, 0.055), 0.034, "", 0.8, 0.02)]
    for i in range(4):
        y = 0.03 - i * 0.023
        grip += [Part((-0.034, y, 0.022), 0.0125, (-0.022, y, -0.022), 0.0125, "", 1, 0.008),
                 Part((-0.022, y, -0.022), 0.0125, (0.022, y - 0.002, -0.02), 0.0115, "", 1, 0.008),
                 Part((0.022, y - 0.002, -0.02), 0.0115, (0.026, y - 0.003, 0.012), 0.0105, "", 1, 0.006)]
    grip += [Part((-0.02, 0.018, 0.045), 0.0165, (0.018, 0.035, 0.022), 0.0135, "", 1, 0.012),
             Part((-0.025, -0.01, 0.055), 0.03, (-0.035, -0.04, 0.14), 0.031, "", 0.9, 0.02),
             Part((-0.035, -0.04, 0.14), 0.04, (-0.075, -0.17, 0.52), 0.056, "", 1, 0.008)]
    left = glove(grip, "leftHand", 900)

    # Right hand: three fingers hooked over the string.
    hook = [Part((0.045, -0.014, 0.058), 0.033, (0.052, -0.02, 0.085), 0.033, "", 0.8, 0.02)]
    for i, y in enumerate((0.016, -0.014, -0.037)):
        hook += [Part((0.05, y, 0.045), 0.0125, (0.026, y, 0.006), 0.0115, "", 1, 0.008),
                 Part((0.026, y, 0.006), 0.0115, (0.0, y, 0.0), 0.0105, "", 1, 0.006),
                 Part((0.0, y, 0.0), 0.0105, (0.0, y, 0.022), 0.0095, "", 1, 0.005)]
    hook += [Part((0.055, -0.045, 0.06), 0.0125, (0.028, -0.052, 0.03), 0.011, "", 1, 0.008),
             Part((0.045, 0.012, 0.075), 0.015, (0.018, 0.026, 0.045), 0.012, "", 1, 0.01),
             Part((0.052, -0.02, 0.085), 0.03, (0.066, -0.032, 0.15), 0.031, "", 0.9, 0.02),
             Part((0.066, -0.032, 0.145), 0.04, (0.16, -0.14, 0.5), 0.056, "", 1, 0.008)]
    right = glove(hook, "rightHand", 900)

    # The arrow points away from the archer, with its nock at the origin.
    pieces = [tube("shaft", [(0, 0, 0), (0, 0, -0.4), (0, 0, -0.78)], [0.0042] * 3, 5)]
    flat(pieces[0], "#b89a6a")
    point = make("point", np.array([(0, 0, -0.86), (-0.013, 0, -0.785), (0.013, 0, -0.785), (0, 0.004, -0.79), (0, -0.004, -0.79), (0, 0, -0.77)]),
                 [[0, 1, 3], [0, 3, 2], [0, 4, 1], [0, 2, 4], [5, 3, 1], [5, 2, 3], [5, 1, 4], [5, 4, 2]])
    flat(point, "#5a5f61")
    pieces.append(point)
    for i in range(3):
        a = i / 3 * math.tau + 0.5
        out = np.array([math.cos(a), math.sin(a), 0])
        side = np.array([-math.sin(a), math.cos(a), 0]) * 0.0008
        rim = [out * 0.004 + [0, 0, -0.03], out * 0.019 + [0, 0, -0.045], out * 0.016 + [0, 0, -0.085], out * 0.004 + [0, 0, -0.13]]
        vane = make("vane", np.array([r + side for r in rim] + [r - side for r in rim]),
                    [[0, 1, 2], [0, 2, 3], [6, 5, 4], [7, 6, 4]])
        flat(vane, "#e6dcc6" if i else "#b2512f")
        pieces.append(vane)
    arrow = join(pieces, "arrow")

    material = paint_material()
    for thing in (bow, left, right, arrow):
        thing.data.materials.clear()
        thing.data.materials.append(material)
    export("hunter")


# --- The rifle ----------------------------------------------------------------
# The trigger is at the origin. The barrel points away from the shooter.

def build_rifle():
    fresh_scene()
    steel, dark, brass = "#4a4e52", "#2b2e31", "#a98848"

    def wood(name, sections):
        """A stock shaped from rounded slices: [z, middle y, half width, half height]."""
        ring = 8
        verts, faces = [], []
        for z, y, w, h in sections:
            for i in range(ring):
                a = i / ring * math.tau + math.pi / 8
                verts.append((math.cos(a) * w, y + math.sin(a) * h, z))
        for r in range(len(sections) - 1):
            for i in range(ring):
                a, b = r * ring + i, r * ring + (i + 1) % ring
                faces += [[a, b, b + ring], [a, b + ring, a + ring]]
        last = (len(sections) - 1) * ring
        faces += [[0, i + 1, i] for i in range(1, ring - 1)] + [[last, last + i, last + i + 1] for i in range(1, ring - 1)]
        thing = make(name, np.array(verts), faces)
        lift = points(thing)
        paint(thing, [linear("#7a5030") if q[1] > 0.0 else linear("#653f26") for q in lift])
        return thing

    pieces = [wood("stock", [(0.36, -0.055, 0.021, 0.064), (0.33, -0.05, 0.022, 0.062), (0.2, -0.032, 0.021, 0.045), (0.09, -0.022, 0.018, 0.026),
                             (0.04, -0.004, 0.019, 0.024), (0.0, 0.008, 0.022, 0.024), (-0.18, 0.012, 0.022, 0.024), (-0.36, 0.018, 0.018, 0.019), (-0.46, 0.022, 0.012, 0.012)])]

    def rod(name, path, radii, colour, sides=8):
        thing = tube(name, path, radii, sides)
        flat(thing, colour)
        pieces.append(thing)

    rod("butt", [(0, -0.055, 0.358), (0, -0.055, 0.372)], [0.034, 0.034], dark, 6)
    rod("barrel", [(0, 0.04, 0.02), (0, 0.04, -0.2), (0, 0.04, -0.4), (0, 0.04, -0.82)], [0.0155, 0.0145, 0.0095, 0.0075], steel)
    rod("muzzle", [(0, 0.04, -0.815), (0, 0.04, -0.835)], [0.0095, 0.0095], dark)
    rod("receiver", [(0, 0.041, 0.07), (0, 0.041, -0.13)], [0.0175, 0.0175], dark)
    # The scope sits on two rings above the barrel.
    rod("scope", [(0, 0.088, 0.075), (0, 0.088, 0.03), (0, 0.088, 0.02), (0, 0.088, -0.16), (0, 0.088, -0.18), (0, 0.088, -0.245)], [0.0175, 0.0175, 0.0125, 0.0125, 0.0175, 0.0175], "#33373a", 10)
    for z in (0.0, -0.12):
        rod("mount", [(0, 0.052, z), (0, 0.09, z)], [0.008, 0.008], steel, 5)
        rod("ring", [(0, 0.088, z + 0.008), (0, 0.088, z - 0.008)], [0.0155, 0.0155], brass, 8)
    rod("knob", [(0, 0.098, -0.07), (0, 0.112, -0.07)], [0.0085, 0.0075], brass, 7)
    rod("guard", [(0, -0.01, 0.045), (0, -0.04, 0.03), (0, -0.044, 0.0), (0, -0.036, -0.03), (0, -0.01, -0.045)], [0.003] * 5, steel, 4)
    rod("trigger", [(0, -0.012, 0.004), (0, -0.032, -0.002)], [0.0028, 0.002], brass, 4)
    body = join(pieces, "rifle")

    pieces = []
    rod("rodPart", [(0, 0.041, 0.1), (0, 0.041, 0.02)], [0.0105, 0.0105], steel)
    rod("handle", [(0, 0.041, 0.055), (0.034, 0.026, 0.06), (0.05, 0.006, 0.064)], [0.0055, 0.005, 0.005], steel, 5)
    rod("ball", [(0.046, 0.012, 0.063), (0.052, 0.003, 0.0645), (0.058, -0.006, 0.066)], [0.005, 0.0115, 0.005], dark, 6)
    bolt = join(pieces, "bolt")

    # Left hand: the stock rests in the palm, with the fingers wrapped up the far side.
    palm = [Part((-0.012, -0.03, 0.02), 0.026, (-0.006, -0.03, -0.03), 0.024, "", 0.9, 0.02)]
    for i in range(4):
        z = 0.018 - i * 0.022
        palm += [Part((0.004, -0.03, z), 0.0125, (0.028, -0.012, z), 0.0118, "", 1, 0.008), Part((0.028, -0.012, z), 0.0118, (0.026, 0.012, z), 0.0098, "", 1, 0.006)]
    palm += [Part((-0.018, -0.024, 0.015), 0.0145, (-0.028, 0.012, -0.01), 0.0115, "", 1, 0.01),
             Part((-0.014, -0.036, 0.03), 0.029, (-0.03, -0.075, 0.115), 0.03, "", 0.9, 0.02),
             Part((-0.03, -0.075, 0.115), 0.04, (-0.1, -0.25, 0.46), 0.056, "", 1, 0.008)]
    left = glove(palm, "rifleLeft", 900)
    left.location = [float(c) for c in to_blender(np.array([[0, 0.012, -0.27]]))[0]]

    # Right hand: round the wrist of the stock, with one finger at the trigger.
    grasp = [Part((0.026, -0.018, 0.05), 0.026, (0.024, -0.042, 0.062), 0.026, "", 0.85, 0.02)]
    for i in range(3):
        y = -0.03 - i * 0.017
        grasp += [Part((0.026, y, 0.035), 0.0118, (0.006, y - 0.004, 0.014 + i * 0.006), 0.0112, "", 1, 0.008), Part((0.006, y - 0.004, 0.014 + i * 0.006), 0.0112, (-0.018, y, 0.03 + i * 0.006), 0.0098, "", 1, 0.006)]
    grasp += [Part((0.026, -0.016, 0.03), 0.011, (0.018, -0.02, -0.004), 0.0095, "", 1, 0.006), Part((0.018, -0.02, -0.004), 0.0095, (0.004, -0.024, -0.007), 0.0085, "", 1, 0.005),
              Part((0.024, -0.008, 0.058), 0.0135, (-0.008, 0.012, 0.05), 0.0115, "", 1, 0.01),
              Part((0.026, -0.036, 0.066), 0.028, (0.045, -0.07, 0.15), 0.031, "", 0.9, 0.02),
              Part((0.045, -0.07, 0.145), 0.04, (0.14, -0.22, 0.48), 0.056, "", 1, 0.008)]
    right = glove(grasp, "rifleRight", 900)

    material = paint_material()
    for thing in (body, bolt, left, right):
        thing.data.materials.clear()
        thing.data.materials.append(material)
    export("rifle")


if __name__ == "__main__":
    builders = {"deer": build_deer, "rabbit": build_rabbit, "squirrel": build_squirrel, "skunk": build_skunk, "bear": build_bear, "hunter": build_hunter, "rifle": build_rifle}
    for model in sys.argv[1:] or builders:
        builders[model]()
