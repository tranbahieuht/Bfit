"""Still subjects. These are art assets, with DNA visualized as an abstract molecular scale."""

import math
import random

from mathutils import Vector

from mesh import TAU, bezier, filament, monogram_ribbon, organic_body, sweep, union_body
from studio import area, background, camera, surface


def logo_position(x, y, z):
    return Vector(((x - 277) / 143, -z, (207 - y) / 143))


def logo(data):
    titanium = surface("Satin titanium / drawn along the foil", .41, .31, 1, brushed=True)
    graphite = surface("Palladium fibres", .38, .27, .94, brushed=True)
    bead = surface("Polished palladium", .71, .22, .77)
    ribbons = [monogram_ribbon(part, titanium, shape_keys=True) for part in data]
    junctions = [logo_position(328, 117, -.17), logo_position(254, 305, -.325), logo_position(378, 274, -.295)]
    paths = [
        (0, (295,89), (208,21), (98,68), -.28), (0, (296,88), (267,45), (217,38), -.28),
        (0, (320,145), (295,172), (235,197), -.16), (0, (355,130), (366,146), (390,154), -.20),
        (0, (345,119), (366,117), (386,105), -.31), (1, (260,271), (282,233), (321,214), -.27),
        (1, (272,342), (312,366), (389,385), -.22), (1, (222,305), (198,333), (150,336), -.36),
        (2, (361,302), (330,344), (301,357), -.25), (2, (395,257), (413,244), (454,236), -.34),
    ]
    for i, (source, a, b, end, depth) in enumerate(paths):
        point = junctions[source]
        path = bezier((point, logo_position(*a, -point.y - .02),
                       logo_position(*b, depth - .02), logo_position(*end, depth)))
        filament(f"Drawn fibre {i + 1}", path, lambda t: .00035 + .0026 * (1-t)**.9, graphite)
        if i % 3 != 1:
            start, tip = path(.23), path(.78) + Vector((.027, .019, (-1)**i * .074))
            fork = bezier((start, path(.35), start.lerp(tip, .68), tip))
            filament(f"Fine return {i + 1}", fork, lambda t: .00025 + .00085 * (1-t), graphite, 29, 7)
    filament("Lower junction ligament",
             bezier((junctions[2], logo_position(345,305,-.355), logo_position(290,337,-.387), junctions[1])),
             lambda t: .0019 + .0004 * math.sin(math.pi*t), graphite)
    for i, (point, radius) in enumerate(zip(junctions, [.050, .043, .037])):
        organic_body(f"Monogram junction {i+1}", point, (radius, radius*.80, radius), bead, i, resolution=4)

    background(3.2, .016)
    area("Crown softbox", (-1.9,-3.15,3.35), (0,0,.36), 355, 4.5, 1.32)
    area("Heel reflection card", (3.0,-2.40,-1.74), (.8,0,-.64), 173, 1.65, 3.60)
    area("Long side softbox", (-3.7,-.84,.24), (0,0,0), 160, 1.05, 3.10)
    area("Rim card", (1.9,1.4,2.1), (.5,0,.30), 165, 2.2, .76)
    area("Lower fill", (-1.22,-4.1,-2.6), (-.3,0,-.4), 44, 3.2, 1.6)
    camera((-.012,-9.6,.035), (-.012,0,.035), 80)
    return ribbons


def logo_macro(data):
    logo(data)
    camera((1.58,-3.32,.95), (1.02,.03,.34), 92, focus=(1.25,-.12,.45), aperture=3.2)


def helix(height, side, offset=0):
    angle = TAU * height / 2.42 + side * math.pi + .19 + offset
    radius = .76 + .042 * math.sin(1.1 * height)
    return Vector((.18 * math.sin(.78 * height) + radius * math.cos(angle),
                   .17 * math.sin(1.13 * height + .2) + radius * math.sin(angle), height))


def dna_meshes(lod=0):
    fascia = surface("Hydrated molecular surface", .48, .205, .05, .70, .035)
    residues = surface("Wet silver phosphate details", .59, .235, .10, .64, .045)
    deeper = surface("Graphite sugar residues", .28, .27, .09, .56, .03)
    base = surface("Base pair / nacre", .38, .21, .09, .66, .05)
    bond = surface("Bond filaments", .32, .24, .24, .46)

    for side in range(2):
        backbone = lambda t: helix(-3.75 + 7.5*t, side)
        filament(f"Polynucleotide backbone {side+1}", backbone,
                 lambda t: .050 + .012 * math.sin(82*math.pi*t)**2, fascia,
                 (560, 350, 240)[lod], (16, 12, 9)[lod], (0,0,1))
        for offset in [-.12, .13]:
            path = lambda t: helix(-3.62 + 7.24*t, side, offset)
            filament("Fine helical groove", path, lambda t: .013 + .007 * math.sin(99*t)**2,
                     bond, (430, 220, 144)[lod], (8, 7, 6)[lod], (0,0,1))
        for i in range(100):
            h = -3.68 + i * .074
            p = helix(h, side)
            tangent = helix(h+.002, side) - helix(h-.002, side)
            size = .086 + .016 * math.sin(i*1.72 + side)
            organic_body("Backbone residue", p, (size, size*.72, size*1.25),
                         residues if i % 3 != 2 else deeper, i*.72, tangent, resolution=3)
            if i % 2 == 0:
                point = helix(h+.024, side, .12*(-1)**(i//2))
                organic_body("Side residue", point, (.050,.039,.060), fascia, i, tangent,
                             resolution=(2,3,2)[lod])
    for i in range(40):
        height = -3.59 + .181*i
        first, last = helix(height, 0), helix(height+.072, 1)
        center = first.lerp(last, .47) + Vector((.008,.04,.035 * (-1)**i))
        for j, anchor in enumerate([first, last]):
            mating = anchor.lerp(center, .91)
            curve = .018 * math.sin(i*1.57+j*.6)
            path = bezier((anchor, anchor.lerp(center,.30)+Vector((0,.02,-.028-curve)),
                           anchor.lerp(center,.69)+Vector((0,.03,.030-curve)), mating))
            filament("Base pair half", path,
                     lambda t: .007 + .016 * math.sin(math.pi * (.15 + .85*t))**1.1,
                     base if (i+j)%4 else fascia, (32,18,12)[lod], (13,9,7)[lod])
            for k, ratio in enumerate([.14,.28,.42,.55,.67,.78,.86]):
                width = .034 + .017 * math.sin(i*.71+j+k*1.7)**2
                hinge = Vector((0,.021*math.cos(k*1.8+i*.4),.012*math.sin(k*1.93+j*.7)))
                pos = path(ratio) + hinge
                tangent = path(ratio+.005) - path(ratio-.005)
                organic_body("Base-pair residue", pos, (width,width*.84,.050 + .009*math.sin(k+i)),
                             base if (j+k+i)%4 else deeper,
                             i, tangent, resolution=(2,3,2)[lod])
        for k in range(2 + i%2):
            diff = Vector((0,(k-1)*.022,(k-1)*.017))
            a, b = first.lerp(center,.89)+diff, last.lerp(center,.89)+diff
            filament("Hydrogen bond ligature", bezier((a, a.lerp(b,.3), a.lerp(b,.7), b)),
                     lambda t: .008 + .004 * math.sin(math.pi*t), bond, (9,6,5)[lod], (7,6,5)[lod])


def dna():
    dna_meshes()
    background(4.2, .010)
    area("Hydrated rim", (.5,1.70,2.56), (0,0,.55), 330, 2.9, 4.0)
    area("Tall left softbox", (-2.4,-2.25,1.5), (.1,0,.2), 149, 1.35, 5.8)
    area("Lower silver fill", (2.6,-1.8,-2), (0,0,-.1), 89, 1.6, 3.85)
    cam = camera((1.44,-5.45,1.11), (.10,0,.21), 67, focus=(.31,-.56,.25), aperture=2.9)
    cam.rotation_euler.rotate_axis('Z', -.105)


def grow_arbor(name, center, size, phase, material, fine, arms, seed):
    randomizer = random.Random(seed)
    body = organic_body(name, center, (size*1.03, size*.73, size*.86), material, phase, resolution=4)
    roots = []
    for i in range(arms):
        angle = phase + i*TAU/arms + randomizer.uniform(-.14,.14)
        ray = Vector((math.cos(angle), randomizer.uniform(-.23, .33), math.sin(angle)))
        side = Vector((-math.sin(angle), 0, math.cos(angle)))
        span = randomizer.uniform(2.4, 4.3)*size
        first = center + ray * size * .48
        end = center + ray * (span + size) + side * randomizer.uniform(-.72,.72)*size
        bend = (.49 + randomizer.random() * 1.08) * size * (-1)**i
        path = bezier((first, first+ray*.88*size+side*bend*.70,
                       end-ray*1.08*size+side*bend, end))

        def main_radius(t):
            return size * (.005 + .016 * min(1, (1-t)/.095) + .317 * (1-t)**2.65)

        roots.append(filament(f"{name} / primary dendrite", path,
                              main_radius, material, 94, 17))
        for j, at in enumerate([.35, .55, .74, .88]):
            origin = path(at)
            tangent = (path(min(1, at+.02)) - path(at-.02)).normalized()
            sign = (-1)**j
            length = size * randomizer.uniform(1.55, 3.25) * (1-.35*at)
            target = origin + tangent * length + side * (sign*length*.69)
            target.y += randomizer.uniform(-1.15,1.0)*size
            secondary = bezier((origin, origin+tangent*length*.40,
                                target-tangent*length*.31+Vector((0,.13,0))*size, target))
            secondary_root = min(main_radius(at)*.81, size*.049)

            def secondary_radius(t):
                return size*.0016 + secondary_root * (1-t)**1.55

            filament(f"{name} / secondary dendrite", secondary,
                     secondary_radius, material, 36, 10)
            for k in range(3):
                split = .34 + .20 * k
                anchor = secondary(split)
                direction = (secondary(split+.02) - secondary(split-.004)).normalized()
                spread = (side * ((-1)**(k+j)*.66) + Vector((0,.16*(-1)**k,0)))
                tip = anchor + (direction*.63+spread)*length*(.62-k*.10)
                branch = bezier((anchor, anchor+direction*length*.18, anchor.lerp(tip,.64), tip))
                branch_root = min(secondary_radius(split)*.70, size*.013)
                filament(f"{name} / hair branch", branch,
                         lambda t: size*.0008 + branch_root * (1-t)**1.45, fine, 23, 7)
                for level in [.45,.72]:
                    junction = branch(level)
                    twig_tip = branch(min(.98,level+.18)) + spread*length*.11
                    twig = bezier((junction, branch(level+.09), junction.lerp(twig_tip,.60), twig_tip))
                    filament(f"{name} / terminal", twig, lambda t: size*(.0006+.004*(1-t)),
                             fine, 14, 6)
    union_body(body, roots, size*.028)


def neuron():
    membrane = surface("Translucent cellular membrane", .43, .30, .095, .52, .11)
    fibers = surface("Fine hydrated dendrites", .35, .30, .10, .37, .06)
    distant = surface("Unlit tissue", .19, .43, .05, .14, .09)
    cells = [
        ("Foreground cell", (-.95,-.25,-.42), .37, .36, membrane, 6, 42),
        ("Second focal cell", (.97,.58,.79), .24, -.24, membrane, 6, 82),
        ("Lower right cell", (1.88,1.34,-1.02), .23, -.94, distant, 5, 111),
        ("Upper left cell", (-2.05,2.18,1.48), .23, .60, distant, 5, 15),
        ("Background cell", (.06,2.58,-.12), .17, .69, distant, 5, 218),
    ]
    for name, point, size, phase, material, arms, seed in cells:
        grow_arbor(name, Vector(point), size, phase, material, fibers, arms, seed)
    paths = [
        ((-3,-.45,.78), (-2,-.22,.94), (-.35,-.20,-.13), (.62,.55,.66)),
        ((-1.95,.1,-.85), (-.79,-.13,-.16), (.23,.35,.68), (1.51,.67,1.06)),
        ((2.65,.80,1.2), (1.75,.68,1.82), (.27,.78,.49), (-.87,.87,.90)),
        ((-.8,-2.15,-1.95), (.73,-2.28,-1.35), (1.39,-1.90,-1.54), (3.1,-1.21,-.71)),
    ]
    for controls in paths:
        filament("Intercellular axon", bezier(controls),
                 lambda t: .007 + .009*math.sin(math.pi*t)**2, fibers, 100, 12)

    background(5.1, .010)
    area("Membrane key", (-2.5,-3.8,2.55), (-.4,0,0), 138, 4.25, 2.1)
    area("Soft backscatter", (.45,1.7,2.6), (.1,0,-.09), 282, 2.15, 2.7)
    area("Lower reflections", (2.1,-2.15,-1.75), (0,0,-.3), 59, 3, 1.66)
    camera((.07,-7.25,.65), (.02,.30,.11), 51, focus=(-.53,-.13,-.15), aperture=1.85)


def foil_section(width, thickness, bank, angle, camber):
    # A broad section with the thickness concentrated through the soft returns.
    transverse = width * math.cos(angle)
    thickness_at = thickness * math.copysign(abs(math.sin(angle))**.67, math.sin(angle))
    depth = thickness_at + camber * (1 - math.cos(angle)**2)
    return (transverse*math.cos(bank)-depth*math.sin(bank),
            transverse*math.sin(bank)+depth*math.cos(bank))


def infinity():
    titanium = surface("Infinity / polished satin titanium", .48, .246, 1, brushed=True)

    def path(t):
        turn = TAU*t
        return Vector((2.12*math.sin(turn), .46*math.cos(turn) + .14*math.sin(2*turn),
                       1.07*math.sin(2*turn) + .24*math.sin(turn)))

    def profile(t, angle):
        u = TAU*t
        width = .19 + .16*math.sin(u+.31)**2 + .035*math.cos(3*u)
        bank = .25 + .65*math.sin(u-.23) + .23*math.sin(2*u+.15)
        return foil_section(width, .048, bank, angle, .042)

    sweep("Continuous Infinity ribbon", path, profile, titanium, 350, 64, True)
    background(3.4, .009, floor=-1.58)
    area("Long top softbox", (-1.6,-1.7,3.85), (0,0,.1), 500, 5.8, 1.85)
    area("Side reflection", (3.35,-1.8,1.1), (1,0,.1), 245, 1.0, 4.5)
    area("Band silhouette rim", (-2,1.4,2.9), (-.5,0,0), 311, 3.9, 1.58)
    area("Low fill card", (0,-4.8,-.89), (0,0,-.4), 38, 4.8, 1.2)
    camera((.45,-9.4,1.93), (.09,0,-.1), 64, aperture=7.1)


def bana():
    outer = surface("BANA / folded satin titanium", .39, .27, 1, brushed=True)
    inner = surface("BANA / smoky polished silver", .24, .24, .91, brushed=True)
    pearl = surface("BANA / interior palladium", .50, .27, .91, brushed=True)

    def path(t):
        q = TAU*t
        x = (1.03 + .17*math.cos(3*q-.64))*math.cos(q) + .14*math.sin(2*q)
        y = .53*math.sin(2*q+.79) + .24*math.cos(3*q)
        z = (1.28 + .17*math.sin(3*q+.23))*math.sin(q)
        return Vector((x,y,z))

    def folds(t, angle):
        q = TAU*t
        width = .27 + .29*(.5+.5*math.cos(3*q-1.05))**1.32 + .056*math.cos(q+.43)
        turn = .32 + .84*math.sin(2*q-.22) + .24*math.cos(3*q+.42)
        return foil_section(width, .042 + .014*math.sin(q+.65)**2, turn, angle, .085)

    sweep("BANA / folded outer shell", path, folds, outer, 340, 72, True)

    def inner_path(t):
        q = TAU*t
        p = path(t+.125)
        p.x = p.x * .69 + .04
        p.y = p.y * -.77 + .30 + .125*math.cos(q)
        p.z = p.z * .77 - .12
        return p

    def inner_folds(t, angle):
        q = TAU*t
        return foil_section(.11+.24*math.cos(2*q-.89)**2, .028,
                            -.43+.84*math.cos(2*q+.1), angle,.034)

    sweep("BANA / facing inner fold", inner_path, inner_folds, inner, 245, 54, True)
    root = inner_path(.35)
    heart = bezier((root, (-.48,.42,.91), (.79,-.20,.17), (.09,-.30,.08)))

    def heart_section(t, angle):
        width = .007 + .315 * math.sin(math.pi*t)**.9
        return foil_section(width, .012 + .038*math.sin(math.pi*t), .5 + 1.45*t, angle, .055)

    sweep("BANA / inner folded core", heart, heart_section, pearl, 118, 36)
    background(3.1, .0085, floor=-1.57)
    area("BANA left studio wall", (-2.85,-1.7,1.5), (-.25,0,0), 270, 2.4, 4.0)
    area("BANA overhead", (1.36,-.62,3.22), (0,0,.22), 256, 3.8, 1.5)
    area("BANA outer edge", (2.1,1.65,1.55), (0,0,.25), 220, 1.35, 3.6)
    area("BANA lower reflection", (1.5,-3.4,-.77), (.3,0,-.3), 67, 2.7, .91)
    camera((.67,-8.0,1.36), (0,0,-.04), 79, focus=(-.15,-.31,.20), aperture=5.5)
