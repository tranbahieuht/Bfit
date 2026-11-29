"""Measured-scale surfaces and area lighting for the graphite and silver palette."""

import math

import bpy
from mathutils import Vector


def surface(name, value, roughness, metallic=0, transmission=0, subsurface=0, brushed=False):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.diffuse_color = (value, value, value, 1)
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (value, value, value, 1)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Transmission Weight"].default_value = transmission
    bsdf.inputs["Subsurface Weight"].default_value = subsurface
    bsdf.inputs["Subsurface Radius"].default_value = (.30, .30, .30)
    bsdf.inputs["Subsurface Scale"].default_value = .082

    coordinates = nodes.new('ShaderNodeTexCoord')
    noise = nodes.new('ShaderNodeTexNoise')
    noise.inputs["Scale"].default_value = 1
    noise.inputs["Detail"].default_value = 2
    scale = nodes.new('ShaderNodeVectorMath')
    scale.operation = 'MULTIPLY'
    if brushed:
        scale.inputs[1].default_value = (22, 580, 1)
        links.new(coordinates.outputs["UV"], scale.inputs[0])
        tangent = nodes.new('ShaderNodeTangent')
        tangent.direction_type = 'UV_MAP'
        tangent.uv_map = "Surface"
        bsdf.inputs["Anisotropic"].default_value = .48
        links.new(tangent.outputs[0], bsdf.inputs["Tangent"])
    else:
        scale.inputs[1].default_value = (88, 88, 88)
        links.new(coordinates.outputs["Object"], scale.inputs[0])
    links.new(scale.outputs["Vector"], noise.inputs["Vector"])
    ramp = nodes.new('ShaderNodeMapRange')
    ramp.inputs["To Min"].default_value = max(.07, roughness - .038)
    ramp.inputs["To Max"].default_value = min(.95, roughness + .05)
    links.new(noise.outputs["Fac"], ramp.inputs["Value"])
    links.new(ramp.outputs["Result"], bsdf.inputs["Roughness"])
    bump = nodes.new('ShaderNodeBump')
    bump.inputs["Strength"].default_value = .15 if brushed else .22
    bump.inputs["Distance"].default_value = .0028 if brushed else .008
    links.new(noise.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return material


def aim(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat('-Z', 'Y').to_euler()


def area(name, position, target, power, size, height=None):
    light = bpy.data.lights.new(name, 'AREA')
    light.energy = power
    if height is not None:
        light.shape = 'RECTANGLE'
        light.size_y = height
    else:
        light.shape = 'DISK'
    light.size = size
    obj = bpy.data.objects.new(name, light)
    bpy.context.collection.objects.link(obj)
    obj.location = position
    aim(obj, target)
    return obj


def camera(eye, target, lens, focus=None, aperture=None):
    bpy.ops.object.camera_add(location=eye)
    obj = bpy.context.object
    obj.name = "Plate camera"
    aim(obj, target)
    obj.data.lens = lens
    obj.data.clip_start = .025
    if aperture is not None:
        obj.data.dof.use_dof = True
        obj.data.dof.focus_distance = (Vector(focus or target) - obj.location).dot(
            obj.rotation_euler.to_matrix() @ Vector((0, 0, -1)))
        obj.data.dof.aperture_fstop = aperture
        obj.data.dof.aperture_blades = 9
    bpy.context.scene.camera = obj
    return obj


def background(distance=3, level=.011, floor=None):
    if floor is not None:
        graphite = bpy.data.materials.new("Graphite cyclorama")
        graphite.use_nodes = True
        shader = graphite.node_tree.nodes.get("Principled BSDF")
        shader.inputs["Base Color"].default_value = (.0055, .0055, .0055, 1)
        shader.inputs["Specular IOR Level"].default_value = .12
        shader.inputs["Roughness"].default_value = .78
        radius = 3.7
        profile = [(-30, floor)]
        for i in range(49):
            angle = math.pi * .5 * i / 48
            profile.append((distance - radius + radius * math.sin(angle), floor + radius * (1-math.cos(angle))))
        profile.append((distance, 16))
        vertices = [(x,y,z) for y,z in profile for x in (-24,24)]
        faces = [(i, i+1, i+3, i+2) for i in range(0,len(vertices)-2,2)]
        mesh = bpy.data.meshes.new("Seamless studio sweep")
        mesh.from_pydata(vertices, [], faces)
        for face in mesh.polygons:
            face.use_smooth = True
        obj = bpy.data.objects.new(mesh.name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.data.materials.append(graphite)
        return

    backdrop = bpy.data.materials.new("Graphite photographic backdrop")
    backdrop.use_nodes = True
    nodes, links = backdrop.node_tree.nodes, backdrop.node_tree.links
    nodes.remove(nodes.get("Principled BSDF"))
    emission = nodes.new('ShaderNodeEmission')
    position = nodes.new('ShaderNodeNewGeometry')
    distance_to_pool = nodes.new('ShaderNodeVectorMath')
    distance_to_pool.operation = 'DISTANCE'
    distance_to_pool.inputs[1].default_value = (-.86, distance, .78)
    links.new(position.outputs["Position"], distance_to_pool.inputs[0])
    gradient = nodes.new('ShaderNodeMapRange')
    gradient.interpolation_type = 'SMOOTHERSTEP'
    gradient.inputs["From Max"].default_value = 5.2
    gradient.inputs["To Min"].default_value = level
    gradient.inputs["To Max"].default_value = .0015
    links.new(distance_to_pool.outputs["Value"], gradient.inputs["Value"])
    links.new(gradient.outputs["Result"], emission.inputs["Color"])
    links.new(emission.outputs[0], nodes.get("Material Output").inputs["Surface"])
    bpy.ops.mesh.primitive_plane_add(size=30, location=(0, distance, 0), rotation=(math.pi/2, 0, 0))
    wall = bpy.context.object
    wall.name = "Graphite sweep wall"
    wall.data.materials.append(backdrop)


def initialize(width, height, samples, threads, exposure):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = .017
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 9
    scene.cycles.glossy_bounces = 5
    scene.cycles.transmission_bounces = 6
    scene.cycles.sample_clamp_indirect = 5
    scene.cycles.blur_glossy = .8
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = threads
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.image_settings.color_depth = '8'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = exposure
    world = bpy.data.worlds.new("Quiet ambient")
    scene.world = world
    world.use_nodes = True
    ambient = world.node_tree.nodes.get("Background")
    ambient.inputs["Color"].default_value = (.11, .11, .11, 1)
    ambient.inputs["Strength"].default_value = .26
    return scene
