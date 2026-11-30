"""Cycles keyframes for BFit Rebirth. The monogram comes from the approved geometry export."""

import argparse
import json
import math
import random
import sys
import time
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from mesh import TAU, bezier, filament, mesh_object, organic_body, sweep, union_body
from studio import area, camera, initialize, surface
from subjects import logo


def light(name, position, target, energy, width, height, color):
    lamp = area(name, position, target, energy, width, height)
    lamp.data.color = color
    return lamp


def opal(name, tint, roughness=.19, transmission=.48, film=330, metal=.025, emission=.0):
    material = surface(name, .55, roughness, metal, transmission, .012)
    shader = material.node_tree.nodes.get("Principled BSDF")
    material.diffuse_color = (*tint, 1)
    values = {
        "Base Color": (*tint, 1), "IOR": 1.42, "Coat Weight": .32, "Coat Roughness": .17,
        "Thin Film Thickness": film, "Thin Film IOR": 1.38,
        "Emission Color": (*tint, 1), "Emission Strength": emission,
    }
    for key, value in values.items():
        shader.inputs[key].default_value = value
    material.node_tree.nodes.get("Bump").inputs["Strength"].default_value = .074
    return material


def firing(name, color, strength):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = .29
    shader.inputs["Emission Color"].default_value = (*color, 1)
    shader.inputs["Emission Strength"].default_value = strength
    return material


def arc_length_light(name, path, start, end, width, material, steps=30):
    filament(name, lambda t: path(start + (end-start)*t),
             lambda t: width*(.13+.87*math.sin(math.pi*t)**.62), material, steps, 7)


def origin(monogram, _):
    for band in logo(monogram):
        shader = band.data.materials[0].node_tree.nodes.get("Principled BSDF")
        shader.inputs["Thin Film Thickness"].default_value = 96
        shader.inputs["Thin Film IOR"].default_value = 1.38
    wall = bpy.data.objects.get("Graphite sweep wall")
    if wall:
        bpy.data.objects.remove(wall, do_unlink=True)
    for name, color in [("Rim card", (.49, .65, 1)), ("Long side softbox", (.88, .84, 1)),
                        ("Lower fill", (.73, .86, 1))]:
        bpy.data.objects[name].data.color = color
    camera((.015, -9.65, -.29), (.015, 0, -.29), 63)


def dna(_, phase):
    membrane = opal("Blue-green hydrated fascia", (.24, .67, .60), .15, .86, 284, emission=.029)
    filament_skin = opal("Pale living silk", (.40, .72, .84), .19, .65, 361, emission=.045)
    connector = opal("Pearlescent molecular bridges", (.31, .54, .77), .21, .78, 269, emission=.026)
    echo_skin = opal("Distant teal membrane", (.14,.40,.48), .31, .94, 269, emission=.012)
    pulse = firing("Aquamarine optical signal", (.20, .91, .79), 2.7)
    pearl = firing("Pale synchronized crest", (.73, .83, 1), 1.7)
    warm = firing("Trace of warm intracellular light", (1, .49, .22), 1.25)

    def rail(t, strand, slot=0, inset=0):
        angle = TAU*(2.21*t+.067) + strand*math.pi + slot
        radius = .72 + .15*math.sin(math.pi*t) + .06*math.sin(t*14)
        return Vector((-4.5+9.0*t, -.86+3.55*t + (radius+inset)*math.cos(angle),
                       -.99+2.37*t + .31*math.sin(TAU*t-.24) + (radius+inset)*math.sin(angle)))

    for strand in range(2):
        path = lambda t: rail(t, strand)

        def section(t, angle):
            broad = .085 + .050*math.sin(3*math.pi*t+.3*strand)**2
            twist = .74*math.sin(TAU*2.2*t+strand*.62)
            x = broad*math.cos(angle)
            y = (.029+.028*math.sin(t*13)**2)*math.sin(angle) + .031*math.sin(angle)**2
            return x*math.cos(twist)-y*math.sin(twist), x*math.sin(twist)+y*math.cos(twist)

        sweep("Thin translucent rail", path, section, membrane, 299, 24, face_axis=(0,-1,1))
        for lane in range(5):
            cut = (lane-2)*.051

            def fiber(t):
                lift = .029 + .082*(.5+.5*math.sin(TAU*t*(1.70+.23*lane)+lane*.83))
                return rail(t, strand, cut+.034*math.sin(t*21+lane), lift)

            filament("Twisted surface threads", fiber,
                     lambda t: .004+.010*math.sin(math.pi*t)**2, filament_skin, 238, 8)
            for gap in range(2):
                start = (.09 + lane*.14 + strand*.11 + gap*.44 + phase*.11) % .84
                arc_length_light("Signal hugging the rail", fiber, start, start+.139, .007, pulse if lane%2 else pearl)
    for i in range(34):
        t = .042 + i*.0275
        a, b = rail(t, 0), rail(t+.006+.003*math.sin(i), 1)
        c = a.lerp(b,.31) + Vector((.052,.066,.12*math.sin(i*.77)))
        d = a.lerp(b,.70) + Vector((-.038,-.065,.07))
        path = bezier((a,c,d,b))
        filament("Curved paired ligament", path,
                 lambda u: .005 + (.014+.008*math.sin(i)**2)*math.sin(math.pi*u)**1.3, connector, 23, 9)
        if i%3 == 1:
            arc_length_light("Small pulse through a coupling", path, .36, .67, .006, warm if i%5 == 1 else pearl)
        if i%5 == 2:
            p = path(.47)
            heading = path(.55) - path(.39)
            organic_body("Lenticular optical junction", p, (.022,.018,.077),
                         filament_skin, i*.83, heading, resolution=2)
        if i%4 == 0:
            middle = path(.58)
            echo = bezier((a, a.lerp(middle,.18)+Vector((.1,.04,-.04)), path(.41), middle))
            filament("Fine folded ligature", echo, lambda u:.004+.004*math.sin(math.pi*u), filament_skin, 23, 7)
    for j in range(2):
        for strand in range(2):
            def echo(t):
                p = rail(t, strand, j*.61)
                return Vector((p.x + (2.7 if j else -1.8), p.y+3.2+1.7*j, p.z+(1.66 if j else -.83)))
            filament("Distant helix", echo, lambda t:.026+.028*math.sin(math.pi*t)**2, echo_skin, 156, 11)

    light("Turquoise through-light", (-.65, 4.05, 3.40), (0,.8,0), 660, 4.6, 2.3, (.35,.94,.93))
    light("Blue rim", (4.6, .45, 2.4), (0,.7,0), 425, 1.2, 5.2, (.32,.55,1))
    light("Wide white softbox", (-3.3,-4,1.82), (0,0,.4), 460, 4.7, 2.8, (.77,1,.94))
    light("Small rosy ricochet", (.13, -.7,-2.4), (.55,.7,.14), 135, 2, 1.6, (.90,.54,.42))
    camera((.39+phase*.12,-9.5+phase*.23, 1.15), (.15,.56,.24), 49, focus=(-.48,.12,.23), aperture=3.1)


def neuron(_, phase):
    tissue = opal("Violet cell membranes", (.33,.31,.83), .19, .85, 390, emission=.095)
    cyan_skin = opal("Cyan cell membranes", (.25,.61,.82), .18, .83, 285, emission=.075)
    hairs = opal("Fine lavender dendrites", (.42,.30,.76), .235, .67, 326, emission=.105)
    far_skin = opal("Distant indigo tissues", (.10,.17,.37), .29, .90, 345, emission=.045)
    pulse = firing("Localized traveling lavender pulse", (.65,.35,1), 2.1)
    pale = firing("Pale axon light", (.30,.74,1), 2.35)
    node = opal("Internal opal nucleus", (.34,.41,.98), .26, .50, 368, emission=.26)

    cells = [((-.90,-.24,-.10), .49,.34), ((1.19,.76,.77), .35,-.19), ((1.70,1.74,-.89), .32,.22),
             ((-2.21,2.76,1.07), .41,-.07), ((.22,3.81,-.23), .29,.59), ((2.62,4.65,1.31), .31,.53)]
    for index, (center, size, turn) in enumerate(cells):
        point = Vector(center)
        rng = random.Random(470+index)
        skin = (tissue if index == 0 else cyan_skin) if index < 2 else far_skin
        soma = organic_body("Soft continuous soma", point, (size*1.04, size*.54, size*.79), skin, turn, resolution=4)
        primary = []
        arms = 6 if index < 2 else 5
        for i in range(arms):
            angle = turn + i*TAU/arms + rng.uniform(-.085,.11)
            ray = Vector((math.cos(angle), rng.uniform(-.18,.36), math.sin(angle)))
            cross = Vector((-math.sin(angle), rng.uniform(-.20,.31), math.cos(angle)))
            length = size*rng.uniform(2.7,4.55)
            start = point + ray*size*.54
            end = point + ray*(length+.44*size) + cross*rng.uniform(-.55,.67)*size
            bend = cross * ((-1)**i * size)
            spine = bezier((start, start+ray*size*.56 + bend*.99,
                            end-ray*length*.32 - bend*.65, end))
            radius = lambda t: size*(.004+.244*(1-t)**2.05)
            primary.append(filament("Membrane to dendrite", spine, radius, skin, 78, 14))
            if index < 2 and i%2 == 0:
                def inner_trace(t):
                    u = .09+.79*t
                    return spine(u) + Vector((0,-radius(u)*.64,.20*radius(u)))
                filament("Soft current beneath a primary dendrite", inner_trace,
                         lambda t:.0019+.0036*math.sin(math.pi*t), pale if index else pulse, 57, 8)
            for order, at in enumerate([.27,.49,.68,.83]):
                origin = spine(at)
                tangent = (spine(at+.027)-spine(at-.027)).normalized()
                span = length * rng.uniform(.35,.61) * (1-.38*at)
                branch_direction = (tangent*.65 + cross*(-1)**order*.67).normalized()
                tip = origin + branch_direction*span + Vector((0,.22*span,0))
                branch = bezier((origin, origin+tangent*.34*span, tip-branch_direction*.22*span, tip))
                branch_root = radius(at)*.56
                filament("Dendritic branch", branch, lambda t: .0018+branch_root*(1-t)**2.12,
                         skin if order<2 else hairs, 36, 10)
                for split in (.38,.66,.83) if index<2 else (.55,.76):
                    fork = branch(split)
                    heading = fork - branch(split-.06)
                    target = fork + (heading.normalized()*.53 + cross*(-1)**i*.63)*span*.41
                    twig = bezier((fork, fork+heading*1.7, target.lerp(fork,.22), target))
                    filament("Terminal arbor", twig, lambda t:.0011+.0055*(1-t)**1.55, hairs, 17, 7)
                if index<2 and (i+order)%4 == 0:
                    start_at = (.12 + .18*order + phase*.20) % .60
                    arc_length_light("Signal traveling through selected branches", branch, start_at, start_at+.23, .0046,
                                     pulse if index == 0 else pale)
        union_body(soma, primary, size*(.032 if index<2 else .046))
        if index<2:
            organic_body("Core visible through the membrane",point+Vector((-.03,-.019,.035)),
                         (size*.42,size*.36,size*.27),node,turn,Vector((.47,0,.83)),resolution=3)
    for i, (a, b) in enumerate([(0,1),(0,3),(1,2),(1,5),(2,4),(3,4)]):
        start, end = Vector(cells[a][0]), Vector(cells[b][0])
        path = bezier((start, start.lerp(end,.35)+Vector((-.13,.12,(-1)**i*.57)),
                       start.lerp(end,.68)+Vector((.15,-.12,(-1)**i*.39)), end))
        filament("Axon between cells", path, lambda t: .008+.012*math.sin(math.pi*t)**2, hairs, 85, 10)
        if i < 4:
            offset = (.14+i*.127+phase*.15) % .78
            arc_length_light("Axon excitation", path, offset, offset+.131, .012, pale if i%2 else pulse)

    light("Iris rim", (-2.42,1.46,2.45), (0,0,.2), 340, 3.6, 2.2, (.62,.37,1))
    light("Cyan side", (2.26,.20,2.86), (0,0,.2), 315, 2.3, 1.58, (.44,.83,1))
    light("Large asymmetrical pearl fill", (-3.30,-3.30,1.11), (-.6,0,0), 225, 3.9, 1.8, (.86,.85,1))
    light("Soft inner mauve", (.6,-.32,-1.73), (.1,0,0), 69, 2.6, 1.45, (.82,.42,.69))
    camera((.34+phase*.11,-7.0,.46), (.01,.4,.20), 48, focus=(-.7,.03,.09), aperture=2.65)


def infinity(_, phase):
    band = opal("Iridescent nacre, translucent infinity", (.23,.34,.73), .118, .91, 383, .064, .029)
    bias = opal("Fine drawn pearlescence", (.40,.57,.89), .14, .80, 281, .058, .052)
    blue = firing("Cool guided light", (.21,.53,1), 1.76)
    gold = firing("Warm caustic accent", (1,.49,.27), 1.25)

    def path(t):
        q = TAU*t
        x = 2.31*math.sin(q)
        z = 1.06*math.sin(2*q)+.27*math.sin(q)+.13*math.cos(3*q)
        twist = .33
        return Vector((x*math.cos(twist)-z*math.sin(twist), .67*math.cos(q)+.12*math.sin(3*q),
                       x*math.sin(twist)+z*math.cos(twist)))

    def profile(t, angle):
        q = TAU*t
        w = .29 + .145*math.sin(q+.73)**2
        roll = .37 + .60*math.sin(q*2-.63) + .43*math.cos(q)
        x = w*math.cos(angle)
        rim = math.sin(angle)
        y = .031*rim + (.036+.038*math.sin(q-.41)**2)*rim**2 + .018*math.sin(3*angle+.9*q)*rim**2
        return x*math.cos(roll)-y*math.sin(roll), x*math.sin(roll)+y*math.cos(roll)

    sweep("Pearlescent infinity membrane", path, profile, band, 336, 46, True)
    for lane in range(5):
        def seam(t):
            tangent = (path(t+.0004)-path(t-.0004)).normalized()
            across = tangent.cross(Vector((0,-1,0))).normalized()
            normal = across.cross(tangent)
            x,y = profile(t, .15+.083*lane+.22*math.sin(TAU*t*.95+lane*.35))
            return path(t)+across*(x*1.045)+normal*(y+.004)
        filament("Fine translucent striation", seam, lambda t:.003+.0028*math.sin(t*TAU+lane)**2,
                 bias, 232, 7)
        start = (.043 + lane*.137 + phase*.075) % .83
        arc_length_light("Iridescent optical current", seam, start, start+.133, .0068, blue if lane%3 else gold)
    light("Polar sapphire reflection", (-2.8,1.35,3.27), (0,0,0), 495, 3.2, 1.6, (.35,.66,1))
    light("Large lilac softbox", (2.85,-2.18,2.06), (0,0,0), 455, 3.3, 2.1, (.79,.66,1))
    light("Warm low edge", (.75,1.56,-2.22), (0,0,-.18), 339, 3.9, .56, (1,.43,.25))
    light("Soft pearl front", (-2.2,-4.7,-.54), (0,0,0), 250, 5.1, 2.3, (.78,.90,1))
    camera((.72+phase*.18,-8.85,1.37), (.04,0,.02), 48, aperture=5.8)


def bana(_, phase):
    outer = opal("Opal shell", (.31,.50,.87), .128, .94, 354, .029, .026)
    inner = opal("Silk inner layers", (.25,.52,.75), .145, .88, 297, .013, .052)
    vein = opal("Lenticular lacing", (.40,.53,.88), .24, .65, 268, emission=.11)
    core = opal("Quiet opal heart", (.51,.73,.97), .19, .60, 351, emission=.28)
    rays = firing("Focused light down the spine", (.53,.88,1), 1.90)
    rose = firing("Pearlescent fold accents", (.82,.41,.72), 1.06)

    def petal(t, u, order=0):
        angle = -.67 + (4.23-.28*order)*u
        taper = math.sin(math.pi*t)**.79
        center = (.30+.13*order) * math.sin(math.pi*t)*(1-t) + .32*(t-.5)
        tilt = .61*(t-.45) + .46*order + .15*math.sin(math.pi*t)
        angle += tilt
        radius = (.89-.134*order)*taper*(1+.19*math.cos(angle*2.3+.18))
        ridge = (.026 + .012*math.cos(8*angle+2*math.pi*t))*taper
        z = -1.47 + 3.01*t + .28*order*(t-.23)
        z += (.13+.21*order) * math.sin(angle-.3) * taper * t**1.3
        return Vector((center+(radius+ridge)*math.cos(angle),
                       (.71*radius+ridge)*math.sin(angle)+.17*math.sin(math.pi*t+order),
                       z))

    for order in range(3):
        positions, quads, uv = [], [], []
        rows, columns = 105, 50
        for i in range(rows+1):
            t = .075 + .874*i/rows
            for j in range(columns+1):
                u = j/columns
                positions.append(petal(t,u,order))
                uv.append((t,u))
                if i < rows and j < columns:
                    index = i*(columns+1)+j
                    quads.append((index,index+1,index+columns+2,index+columns+1))
        obj = mesh_object("Open translucent sepal", positions, quads, outer if order==0 else inner, uv)
        shell = obj.modifiers.new("Soft rolled membrane lip","SOLIDIFY")
        shell.thickness = .025-order*.004
        bevel = obj.modifiers.new("Catch light on the lip","BEVEL")
        bevel.width = .008-order*.001
        bevel.segments = 3
        for stripe in range(4):
            u = (.015 + .077*stripe) if order%2==0 else (.985-.077*stripe)
            trace = lambda t: petal(.086+.852*t,u,order)*1.006
            filament("Silken vein on a sepal",trace,lambda t:.0029+.0077*math.sin(math.pi*t)**1.3,vein,115,8)
            start = (.15 + stripe*.143 + order*.05 + phase*.15) % .74
            arc_length_light("Light follows the veins",trace,start,start+.129,.0055,rays if order != 1 else rose)
    spine = bezier(((.09,-.06,-1.15), (.54,.01,-.48), (-.57,-.13,.56), (.13,-.04,1.30)))
    sweep("Lenticular living spine", spine,
          lambda t,a: ((.016+.26*math.sin(math.pi*t)**1.80)*math.cos(a),
                       (.018+.115*math.sin(math.pi*t)**1.20)*math.sin(a)), core, 147, 36)
    for i in range(7):
        anchor = spine(.18+.104*i)
        point = petal(.35+.061*i, .07 if i%2 else .87, i%3)
        path = bezier((anchor,anchor.lerp(point,.39)+Vector((0,-.13,.21)),anchor.lerp(point,.76),point))
        filament("Branch linking the spine to a membrane",path,lambda t:.0033+.008*math.sin(math.pi*t),vein,48,9)
    light("White pearl backlight", (-.47,2.05,2.42), (0,0,.1), 328, 2.75, 4.2, (.73,.88,1))
    light("Cyan right edge", (2.48,.66,1.14), (0,0,.05), 249, .75, 3.8, (.37,.80,1))
    light("Lavender satin key", (-2.04,-2.38,1.25), (0,0,.15), 210, 1.45, 3.8, (.84,.76,1))
    light("Rose grazing edge", (-1.24,.82,-1.43), (0,0,-.1), 152, .58, 2.5, (.96,.45,.61))
    camera((.22+phase*.24,-7.55+phase*.17,.73+phase*.10),
           (.04,0,.17), 47, focus=(.08,-.13,.20), aperture=5.2)


SHOTS = {"origin": origin,"body": dna,"mind": neuron,"time": infinity,"bana": bana}


def main():
    arguments = argparse.ArgumentParser(description=__doc__)
    arguments.add_argument("--out", type=Path, required=True)
    arguments.add_argument("--monogram", type=Path, required=True)
    arguments.add_argument("--shots", nargs="+", choices=SHOTS, default=list(SHOTS))
    arguments.add_argument("--width", type=int, default=1152)
    arguments.add_argument("--samples", type=int, default=36)
    arguments.add_argument("--phase", type=float, default=0)
    arguments.add_argument("--bana-sequence", action="store_true")
    arguments.add_argument("--save-scenes", action="store_true")
    args = arguments.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else None)
    args.out.mkdir(parents=True, exist_ok=True)
    data = json.loads(args.monogram.read_text(encoding="utf-8"))
    timings = {}
    sequence = [("bana", f"bana-{i:02d}", phase) for i, phase in enumerate((-1.4,-.88,-.44,.44,.88,1.4),1)]
    frames = sequence if args.bana_sequence else [(name, name, args.phase) for name in args.shots]
    for name, filename, phase in frames:
        start = time.perf_counter()
        scene = initialize(args.width, round(args.width*.625), args.samples, 12, .06)
        scene.cycles.adaptive_threshold = .041
        scene.cycles.max_bounces = 7
        scene.view_settings.look = "AgX - Medium High Contrast"
        scene.world.node_tree.nodes.get("Background").inputs["Color"].default_value = (.24,.29,.50,1)
        scene.world.node_tree.nodes.get("Background").inputs["Strength"].default_value = .26
        scene.render.film_transparent = True
        scene.cycles.film_transparent_glass = True
        scene.cycles.film_transparent_roughness = .37
        scene.render.image_settings.color_mode = "RGBA"
        SHOTS[name](data,phase)
        scene.render.filepath = str((args.out/(filename+".png")).resolve())
        if args.save_scenes:
            bpy.context.preferences.filepaths.save_version = 0
            bpy.ops.wm.save_as_mainfile(filepath=str((args.out/(filename+".blend")).resolve()),compress=True)
        bpy.ops.render.render(write_still=True)
        timings[filename] = round(time.perf_counter()-start,2)
    report = "sequence-timings.json" if args.bana_sequence else "timings.json"
    (args.out/report).write_text(json.dumps(timings,indent=2),encoding="utf-8")


if __name__ == "__main__":
    main()
