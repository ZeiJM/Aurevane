"""Render Aurevane's reference World scout from a single articulated model.

Usage: blender --background --factory-startup --threads 4 --python render_scout.py -- OUTPUT
Add --study for the four idle facings at review resolution.
"""

import argparse
from math import cos, pi, sin, sqrt, tau
from pathlib import Path
import random
import sys

import bpy
from mathutils import Vector


FACINGS = {
    "south": (0, -1),
    "east": (-1, 0),
    "north": (0, 1),
    "west": (1, 0),
}
FRAMES = 8
WIDTH, HEIGHT = 96, 128
PITCH = 24 * pi / 180
FOOT_ANCHOR = 113


def material(label, dark, light, roughness, metal=0.0, texture=13):
    surface = bpy.data.materials.new(label)
    surface.diffuse_color = (*light, 1)
    surface.use_nodes = True
    nodes = surface.node_tree.nodes
    links = surface.node_tree.links
    shader = nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metal
    coordinates = nodes.new("ShaderNodeTexCoord")
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = texture
    noise.inputs["Detail"].default_value = 2.25
    links.new(coordinates.outputs["Generated"], noise.inputs["Vector"])
    tones = nodes.new("ShaderNodeValToRGB")
    tones.color_ramp.elements[0].position = 0.18
    tones.color_ramp.elements[0].color = (*dark, 1)
    tones.color_ramp.elements[1].position = 0.83
    tones.color_ramp.elements[1].color = (*light, 1)
    links.new(noise.outputs["Fac"], tones.inputs["Fac"])
    links.new(tones.outputs["Color"], shader.inputs["Base Color"])
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.12
    bump.inputs["Distance"].default_value = 0.018
    links.new(noise.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], shader.inputs["Normal"])
    return surface


def palette():
    return {
        "navy": material("Dyed navy wool", (0.006, 0.012, 0.036), (0.022, 0.040, 0.106), 0.84),
        "lining": material("Indigo cloak lining", (0.021, 0.020, 0.041), (0.057, 0.054, 0.093), 0.91),
        "tunic": material("Charcoal scout tunic", (0.017, 0.018, 0.023), (0.045, 0.051, 0.064), 0.86),
        "trousers": material("Slate twill", (0.017, 0.021, 0.027), (0.041, 0.051, 0.069), 0.94),
        "leather": material("Oiled walnut leather", (0.047, 0.021, 0.012), (0.177, 0.081, 0.033), 0.74),
        "boot": material("Worn boot leather", (0.046, 0.023, 0.014), (0.135, 0.071, 0.035), 0.77),
        "edge": material("Stitched leather edges", (0.115, 0.064, 0.029), (0.249, 0.141, 0.066), 0.82),
        "gold": material("Aurevane clasp gold", (0.287, 0.128, 0.030), (0.696, 0.462, 0.172), 0.49, 0.55),
        "silver": material("Aurevane clasp silver", (0.25, 0.27, 0.30), (0.68, 0.72, 0.75), 0.38, 0.52),
        "skin": material("Warm fair skin", (0.270, 0.128, 0.079), (0.507, 0.295, 0.187), 0.75, texture=7),
        "hair": material("Platinum hair", (0.265, 0.238, 0.213), (0.713, 0.681, 0.607), 0.68, texture=10),
        "hairlight": material("Lit platinum strands", (0.425, 0.396, 0.352), (0.880, 0.844, 0.758), 0.64),
        "detail": material("Eyes and shadow", (0.025, 0.017, 0.014), (0.058, 0.046, 0.037), 0.88),
    }


def smooth(obj, surface):
    obj.data.materials.append(surface)
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj


def oval(label, at, scale, surface, rotation=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, location=at)
    obj = bpy.context.object
    obj.name = label
    obj.scale = scale
    obj.rotation_euler.x = rotation
    return smooth(obj, surface)


def shell(label, vertices, faces, surface):
    mesh = bpy.data.meshes.new(label)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(label, mesh)
    bpy.context.collection.objects.link(obj)
    return smooth(obj, surface)


def rings(label, slices, surface, sides=24):
    """Construct fabric and anatomy with continuous oval sections."""
    vertices = []
    for z, x, y, width, depth in slices:
        vertices.extend(
            (x + width * cos(angle), y + depth * sin(angle), z)
            for angle in (tau * i / sides for i in range(sides))
        )
    faces = [tuple(reversed(range(sides)))]
    for ring in range(len(slices) - 1):
        base = ring * sides
        for step in range(sides):
            a, b = base + step, base + (step + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    faces.append(tuple(range(len(vertices) - sides, len(vertices))))
    return shell(label, vertices, faces, surface)


def limb(label, origin, endpoint, profiles, surface):
    """Orient a tapered surface along a joint chain."""
    start, end = Vector(origin), Vector(endpoint)
    direction = end - start
    obj = rings(label, [(t * direction.length, 0, 0, x, y) for t, x, y in profiles], surface, 16)
    obj.location = start
    obj.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
    return obj


def piping(label, points, radius, surface):
    curve = bpy.data.curves.new(label, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = 2
    spline = curve.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for point, coordinate in zip(spline.points, points):
        point.co = (*coordinate, 1)
    obj = bpy.data.objects.new(label, curve)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(surface)
    return obj


def knee_at(hip, ankle):
    hip, ankle = Vector(hip), Vector(ankle)
    direction = ankle - hip
    axis = direction.normalized()
    forward = Vector((0, -1, 0))
    bend = (forward - axis * forward.dot(axis)).normalized()
    half = direction.length / 2
    return hip + direction / 2 + bend * sqrt(max(0, 0.469**2 - half**2))


def leg(p, side, step, bob):
    phase = (step / FRAMES + (0.5 if side > 0 else 0)) % 1 if step is not None else 0.125
    swing = phase >= 0.5
    spring = sin((phase - 0.5) * tau) if swing else 0
    # Stance traverses one stride at constant speed while the other foot swings.
    front = 0.235
    y = (-front + 4 * front * phase) if not swing else front * cos((phase - 0.5) * tau)
    y = y if step is not None else -side * 0.034
    floor = 0.092 * spring
    x = side * 0.135
    hip = (x, 0.018, 1.060 + bob if step is not None else 1.080)
    ankle = (x, y, 0.154 + floor)
    knee = knee_at(hip, ankle)
    limb("Fitted trouser thigh", hip, knee, [(0, .119, .106), (.47, .103, .098), (1, .079, .078)], p["trousers"])
    limb("Lower trouser", knee, ankle, [(0, .080, .077), (.49, .077, .068), (1, .060, .057)], p["trousers"])
    boot = Vector(knee).lerp(Vector(ankle), 0.32)
    limb("Leather boot shaft", ankle, boot, [(0, .069, .063), (.54, .078, .073), (1, .086, .077)], p["boot"])
    for t in (0.54, 0.89):
        lower = Vector(ankle).lerp(boot, t)
        upper = Vector(ankle).lerp(boot, t + .046)
        limb("Boot strap", lower, upper, [(0, .081 + t * .008, .076), (1, .082 + t * .008, .076)], p["edge"])
    oval("Boot toe", (x, y - .074, .081 + floor), (.081, .150, .073), p["boot"], 0.08 * spring)
    oval("Boot sole", (x, y - .071, .020 + floor), (.087, .154, .020), p["leather"])


def arm(p, side, swing, bob):
    shoulder = Vector((side * .279, .005, 1.607 + bob))
    elbow = Vector((side * .326, .01 + swing, 1.360 + bob))
    wrist = Vector((side * .318, -.051 + swing * 1.65, 1.120 + bob))
    limb("Upper sleeve", shoulder, elbow, [(0, .106, .095), (.42, .092, .083), (1, .068, .063)], p["tunic"])
    limb("Forearm sleeve", elbow, wrist, [(0, .071, .064), (.37, .063, .054), (1, .051, .045)], p["tunic"])
    bracer = elbow.lerp(wrist, .49)
    limb("Leather bracer", bracer, wrist, [(0, .066, .058), (.9, .054, .050), (1, .058, .052)], p["leather"])
    oval("Gloved hand", (wrist.x, wrist.y - .014, wrist.z - .054), (.052, .044, .080), p["leather"])
    oval("Gloved thumb", (wrist.x - side * .043, wrist.y - .025, wrist.z - .038), (.020, .028, .044), p["boot"])


def cloak(p, step, bob):
    time = step * tau / FRAMES if step is not None else 0
    for side in (-1, 1):
        vertices = []
        columns, levels = 21, 15
        for row in range(levels):
            t = row / (levels - 1)
            for column in range(columns):
                u = column / (columns - 1)
                theta = .013 + .125 * t**2 + (2.33 - .82 * t + side * .12 * t) * u
                fold = sin(u * 3.46 * pi + t * 1.1) * (.009 + .031 * t)
                lateral = (.28 + t * .086 + fold) * sin(theta)
                depth = (.143 + t * .146 + fold) * cos(theta) + .043
                sway = .044 * sin(time - 2 * t + side * .52) * t**2 if step is not None else 0
                z = 1.633 + bob - t * (1.005 - .220 * u) + .036 * cos(theta * 3.1)
                z += .051 * t * sin(u * 4.8 + side * .6)
                vertices.append((side * lateral + sway, depth + .044 * t**2 * cos(time), z))
        faces = [
            (i, i + 1, i + columns + 1, i + columns)
            for i in range(len(vertices) - columns)
            if i % columns != columns - 1
        ]
        panel = shell("Split cloak panel", vertices, faces, p["navy"])
        panel.data.materials.append(p["lining"])
        cloth = panel.modifiers.new("Cloak lining and thickness", "SOLIDIFY")
        cloth.thickness = .008
        cloth.material_offset = 1
        piping("Gold cloak hem", vertices[-columns:], .0055, p["gold"])
        piping("Cloak side binding", vertices[columns - 1 :: columns], .005, p["gold"])
    for side in (-1, 1):
        oval("Wool shoulder mantle", (side * .192, -.010, 1.585 + bob), (.152, .152, .076), p["navy"], .17)
        piping(
            "Mantle edging",
            [(side * (.048 + .302 * t), -.133 + .019 * t, 1.570 + bob - .038 * t + .012 * sin(t * pi))
             for t in (0, .25, .5, .75, 1)],
            .007,
            p["gold"],
        )
    # Draped neckline gives a continuous mantle silhouette when viewed head-on.
    for side in (-1, 1):
        limb("Wrapped cloak neckline", (0, -.143, 1.572 + bob),
             (side * .168, -.105, 1.67 + bob),
             [(0, .039, .033), (.51, .046, .031), (1, .031, .031)], p["navy"])


def face(p, bob):
    z = 1.834 + bob
    rings(
        "Scout head and cheek planes",
        [(z + dz, 0, y, x, depth) for dz, y, x, depth in (
            (-.132, -.025, .046, .056), (-.111, -.013, .074, .083),
            (-.062, .004, .104, .098), (-.012, .010, .114, .103),
            (.051, .016, .111, .110), (.108, .021, .091, .096), (.137, .023, .039, .051),
        )],
        p["skin"],
    )
    oval("Neck", (0, .012, 1.704 + bob), (.074, .072, .115), p["skin"])
    oval("Nose bridge", (0, -.100, z - .027), (.019, .035, .044), p["skin"], -.18)
    oval("Mouth", (0, -.085, z - .090), (.028, .007, .005), p["detail"])
    for side in (-1, 1):
        oval("Ear", (side * .106, .010, z - .028), (.024, .032, .046), p["skin"], .20)
        oval("Eye", (side * .044, -.090, z + .005), (.019, .010, .006), p["detail"])
        oval("Platinum brow", (side * .045, -.095, z + .027), (.022, .011, .006), p["hair"])
    oval("Hair crown", (-.006, .022, z + .096), (.121, .109, .080), p["hair"])
    oval("Tapered nape", (0, .075, z + .008), (.108, .070, .110), p["hair"])
    hair = random.Random(49)
    for index in range(26):
        angle = -1.42 + index * (tau / 26)
        x, y = cos(angle), sin(angle)
        crown = (.050 * x - .021, .040 * y + .005, z + .145 + hair.uniform(-.009, .018))
        curve = (.109 * x + .018, .108 * y + .014, z + .108 + hair.uniform(0, .025))
        tip = (.128 * cos(angle + .28) + .014, .116 * sin(angle + .28) + .014, z + (.061 if y < 0 else -.013) + hair.uniform(-.018, .024))
        for start, end, widths in (
            (crown, curve, [(0, .027, .014), (.55, .031, .024), (1, .028, .019)]),
            (curve, tip, [(0, .027, .019), (.60, .021, .015), (1, .002, .002)]),
        ):
            limb("Swept platinum lock", start, end, widths, p["hairlight" if index % 4 == 1 else "hair"])
    for i in range(6):
        start = (-.073 + .014 * i, -.018 + .005 * i, z + .161)
        mid = (-.051 + .019 * i, -.093, z + .138 - .004 * i)
        tip = (.020 + .019 * i, -.104 + .011 * i, z + .083 - .006 * i)
        limb("Swept forelock root", start, mid, [(0, .017, .013), (.5, .021, .017), (1, .018, .014)], p["hairlight"])
        limb("Swept forelock tip", mid, tip, [(0, .019, .013), (.5, .013, .011), (1, .002, .002)], p["hairlight"])


def body(p, step):
    walk = sin(step * tau / FRAMES) if step is not None else 0
    bob = .018 * (1 - cos(2 * step * tau / FRAMES)) if step is not None else 0
    for side in (-1, 1):
        leg(p, side, step, bob)
        arm(p, side, side * walk * .073, bob)
    rings("Tailored tunic", [(h + bob, 0, 0, x, y) for h, x, y in (
        (.828, .238, .139), (.969, .218, .129), (1.136, .186, .126),
        (1.286, .204, .145), (1.478, .264, .167), (1.582, .279, .137),
        (1.652, .127, .104),
    )], p["tunic"])
    rings("Scout belt", [(h + bob, 0, 0, x, y) for h, x, y in (
        (1.098, .202, .143), (1.153, .198, .139)
    )], p["boot"])
    oval("Worn belt buckle", (0, -.144, 1.126 + bob), (.042, .012, .025), p["gold"])
    strap = [(-.200 + .40 * t, -.137 - .039 * sin(pi * t), 1.588 - .52 * t + bob) for t in (0, .18, .4, .62, .82, 1)]
    piping("Cross-body leather strap", strap, .020, p["leather"])
    oval("Right utility satchel", (.225, -.012, 1.002 + bob), (.113, .108, .139), p["leather"], .21)
    oval("Satchel flap", (.226, -.082, 1.065 + bob), (.108, .051, .082), p["edge"], .15)
    oval("Satchel brass stud", (.231, -.132, 1.044 + bob), (.013, .011, .014), p["gold"])
    cloak(p, step, bob)
    clasp_z = 1.584 + bob
    oval("Gold clasp base", (-.069, -.163, clasp_z), (.054, .013, .061), p["gold"])
    piping("Silver Aurevane A", [(-.099, -.178, clasp_z - .031), (-.069, -.182, clasp_z + .036), (-.040, -.178, clasp_z - .031)], .007, p["silver"])
    piping("Aurevane crossbar", [(-.088, -.179, clasp_z - .007), (-.050, -.179, clasp_z - .007)], .006, p["silver"])
    face(p, bob)


def configure():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = False
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "AgX"
    scene.world.color = (.26, .28, .32)
    camera = bpy.data.objects.new("World orthographic camera", bpy.data.cameras.new("World camera"))
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 2.51
    return scene, camera


def light(scene, name, position, power, size, color):
    source = bpy.data.lights.new(name, "AREA")
    source.energy, source.shape, source.size, source.color = power, "DISK", size, color
    obj = bpy.data.objects.new(name, source)
    scene.collection.objects.link(obj)
    obj.location = position
    obj.rotation_euler = (Vector((0, 0, 1)) - obj.location).to_track_quat("-Z", "Y").to_euler()
    return obj


def render_facing(scene, camera, facing, output):
    x, y = FACINGS[facing]
    center = Vector((0, 0, (FOOT_ANCHOR / HEIGHT - .5) * camera.data.ortho_scale / cos(PITCH)))
    camera.location = center + Vector((x * cos(PITCH), y * cos(PITCH), sin(PITCH))) * 6
    camera.rotation_euler = (center - camera.location).to_track_quat("-Z", "Y").to_euler()
    right, forward = Vector((-y, x, 0)), Vector((x, y, 0))
    sources = [
        light(scene, "Warm overhead key", forward * 3 - right * 3 + Vector((0, 0, 5)), 410, 3.6, (1, .90, .75)),
        light(scene, "Cool fill", forward * 2 + right * 2 + Vector((0, 0, 2)), 190, 3.4, (.69, .81, 1)),
        light(scene, "Cloak rim", -forward * 2 + Vector((0, 0, 3.2)), 280, 2.6, (.78, .87, 1)),
    ]
    scene.render.filepath = str(output)
    bpy.ops.render.render(write_still=True)
    for source in sources:
        bpy.data.objects.remove(source, do_unlink=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--study", action="store_true")
    options = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    options.output = options.output.resolve()
    options.output.mkdir(parents=True, exist_ok=True)
    scene, camera = configure()
    scene.render.resolution_x = WIDTH * (3 if options.study else 1)
    scene.render.resolution_y = HEIGHT * (3 if options.study else 1)
    scene.render.resolution_percentage = 100
    materials = palette()
    for step in (None,) if options.study else (None, *range(FRAMES)):
        body(materials, step)
        for facing in FACINGS:
            name = f"{facing}-{step if step is not None else 'idle'}.png"
            render_facing(scene, camera, facing, options.output / name)
        for obj in list(scene.objects):
            if obj != camera:
                bpy.data.objects.remove(obj, do_unlink=True)


if __name__ == "__main__":
    main()
