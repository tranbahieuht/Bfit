"""Quad surfaces for the Cycles plates. Coordinates are in Blender space."""

import math
from mathutils import Vector

import bmesh
import bpy

TAU = math.tau


def mesh_object(name, vertices, faces, material, coordinates=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    if coordinates:
        uv = mesh.uv_layers.new(name="Surface")
        for face in mesh.polygons:
            values = [coordinates[index] for index in face.vertices]
            for axis in range(2):
                if max(value[axis] for value in values) - min(value[axis] for value in values) > .8:
                    values = [tuple(1.0 if i == axis and v < .1 else v for i, v in enumerate(value))
                              for value in values]
            for index, value in zip(face.loop_indices, values):
                uv.data[index].uv = value
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    for face in mesh.polygons:
        face.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    mesh.materials.append(material)
    return obj


def sweep(name, path, section, material, steps=80, sides=20, closed=False, face_axis=(0, -1, 0), guide=False):
    """Live tangent and a reference-facing transverse frame avoid frame flips at the ends."""
    fixed_axis = None if callable(face_axis) else Vector(face_axis)
    vertices, faces, uv = [], [], []
    offsets = []
    rows = steps if closed else steps + 1
    for row in range(rows):
        t = row / steps
        center = path(t)
        previous, following = t - .0002, t + .0002
        if not closed:
            previous, following = max(0, previous), min(1, following)
        tangent = (path(following) - path(previous)).normalized()
        outward = tangent.cross(face_axis(t) if fixed_axis is None else fixed_axis)
        if outward.length_squared < 1e-5:
            outward = tangent.cross(Vector((1, 0, 0)))
        side = outward.normalized()
        normal = side.cross(tangent).normalized()
        for column in range(sides):
            phi = column / sides
            x, y = section(t, TAU * phi)
            offset = x * side + y * normal
            vertices.append(center + offset)
            if guide:
                # Custom attributes are exported verbatim in Three.js axes.
                offsets.extend((-offset.x, -offset.z, offset.y))
            uv.append((t, phi))
            if row < rows - 1 or closed:
                next_row = (row + 1) % rows
                edge = (column + 1) % sides
                faces.append((row * sides + column, row * sides + edge,
                              next_row * sides + edge, next_row * sides + column))
    if not closed:
        faces.append(tuple(reversed(range(sides))))
        faces.append(tuple(range(steps * sides, rows * sides)))
    obj = mesh_object(name, vertices, faces, material, uv)
    if guide:
        attr = obj.data.attributes.new("_DNA_CENTER", "FLOAT_VECTOR", "POINT")
        attr.data.foreach_set("vector", offsets)
    return obj


def bezier(points):
    a, b, c, d = map(Vector, points)

    def sample(t):
        q = 1 - t
        return a * q**3 + b * (3 * q*q*t) + c * (3 * q*t*t) + d * t**3

    return sample


def filament(name, path, radius, material, steps=48, sides=10, axis=(0, -1, 0)):
    def section(t, angle):
        diameter = radius(t)
        flute = 1 + .035 * math.sin(3 * angle + 9 * t) + .021 * math.cos(15 * t - angle)
        return (diameter * flute * math.cos(angle), diameter * .86 * flute * math.sin(angle))

    return sweep(name, path, section, material, steps, sides, face_axis=axis)


def organic_body(name, center, scale, material, phase=0, direction=None, resolution=3):
    shell = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=resolution, radius=1)
    bm.to_mesh(shell)
    bm.free()
    obj = bpy.data.objects.new(name, shell)
    obj.location = center
    bpy.context.collection.objects.link(obj)
    if direction is not None:
        obj.rotation_mode = 'QUATERNION'
        obj.rotation_quaternion = Vector(direction).to_track_quat('Z', 'Y')
    for vertex in obj.data.vertices:
        x, y, z = vertex.co.normalized()
        contour = 1 + .067 * math.cos(4 * x + 3 * z + phase) * math.sin(4 * y - z)
        contour += .031 * math.sin(7 * z + 6 * x + phase) * math.cos(4 * y + 3 * z)
        vertex.co = (x * scale[0] * contour, y * scale[1] * contour, z * scale[2] * contour)
    for face in obj.data.polygons:
        face.use_smooth = True
    obj.data.materials.append(material)
    return obj


def union_body(body, roots, voxel_size):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in [body, *roots]:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    body.data.remesh_voxel_size = voxel_size
    bpy.ops.object.voxel_remesh()
    for face in body.data.polygons:
        face.use_smooth = True
    modifier = body.modifiers.new("Soften membrane junctions", 'SMOOTH')
    modifier.factor = 1.1
    modifier.iterations = 6
    modifier = body.modifiers.new("Continuous membrane", 'SUBSURF')
    modifier.levels = modifier.render_levels = 1
    return body


def monogram_ribbon(data, material, shape_keys=False, stride=1):
    source_sides = data["sides"]
    across_step = min(2, stride)
    sides = source_sides // across_step
    flat = data["positions"]
    rows = len(flat) // (3 * source_sides)
    vertices, pose, uv, rings = [], [], [], []
    for row in [*range(0, rows - 1, stride), rows - 1]:
        # A single point welds each zero-width terminal, keeping all interior sections as quads.
        width = 1 if row in (0, rows - 1) else sides
        ring = []
        for column in range(width):
            i = (row * source_sides + column * across_step) * 3
            ring.append(len(vertices))
            x, y, z = flat[i:i+3]
            vertices.append((x, -z, y))
            x, y, z = data["aperture"][i:i+3]
            pose.append((x, -z, y))
            uv.append((row / (rows - 1), column / sides))
        rings.append(ring)

    faces = []
    for current, following in zip(rings, rings[1:]):
        for column in range(sides):
            edge = (column + 1) % sides
            if len(current) == 1:
                faces.append((current[0], following[edge], following[column]))
            elif len(following) == 1:
                faces.append((current[column], current[edge], following[0]))
            else:
                faces.append((current[column], current[edge], following[edge], following[column]))
    obj = mesh_object(data["name"], vertices, faces, material, uv)
    if shape_keys:
        obj.shape_key_add(name="Basis")
        aperture = obj.shape_key_add(name="Aperture")
        for vertex, position in zip(aperture.data, pose):
            vertex.co = position
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    if any(not edge.is_manifold for edge in bm.edges):
        raise ValueError(obj.name + " has an open edge")
    bm.free()
    return obj
