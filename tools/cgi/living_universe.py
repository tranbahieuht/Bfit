"""Stage, photograph, and export the same spatial subjects for BFit Rebirth 2.0."""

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
from rebirth import arc_length_light, firing, light, opal, origin
from studio import camera, initialize


def v(x, y, z):
    return Vector((x, -z, y))


def view(eye, target, lens, aperture=None, focus=None):
    return camera(v(*eye), v(*target), lens, v(*focus) if focus else None, aperture)


def stage_lights(target, key, edge, low, power=1):
    center = v(*target)
    for name, offset, energy, width, height, color in [
        ("Pearl studio overcast", (-4.3, 3.1, 4.2), 465, 6.4, 3.1, key),
        ("Transmitted sky rim", (1.7, 2.3, -2.9), 507, 3.5, 1.8, edge),
        ("Long grazing card", (4.6, .3, .95), 321, 1.0, 4.3, edge),
        ("Low spectral fill", (-1.9, -1.6, 1.8), 159, 3.1, 1.5, low),
    ]:
        light(name, center+v(*offset), center, power*energy, width, height, color)


def path_samples(track, count=30):
    return [[round(p.x,4), round(p.z,4), round(-p.y,4)] for p in (track(i/count) for i in range(count+1))]


def hero(monogram, tracks):
    origin(monogram,tracks)
    for obj in bpy.context.scene.objects:
        if obj.name.startswith("Monogram junction"):
            for vertex in obj.data.vertices:
                vertex.co *= .54
        if obj.type == "LIGHT":
            obj.data.energy *= .84
    light("Long sapphire bounce",(-2.7,1.09,-.12),(0,0,.06),171,2.3,.67,(.47,.65,1))
    light("Pale champagne grazing bounce",(2.60,-1.04,.55),(.2,0,.13),107,.8,3.5,(1,.78,.66))
    view((.015,-.24,9.65),(.015,-.24,0),63)


def body(rails, tracks):
    membrane = opal("Helix membrane", (.24,.66,.61), .17, .86, 317, .04, .035)
    silk = opal("Helix silk", (.34,.73,.82), .23, .56, 297, .05, .13)
    joints = opal("Molecular links", (.23,.46,.54), .24, .71, 293, .08, .069)
    current = firing("Aquamarine pulse", (.18,.85,.73), 2.4)
    iris = firing("Nacre pulse", (.52,.80,1), 1.55)
    base = [[v(*p) for p in pair] for pair in rails]

    def at(t, k):
        t = min(len(base)-1.001,max(0,t*(len(base)-1)))
        i = int(t)
        return base[i][k].lerp(base[i+1][k],t-i)

    def rail(t,k):
        if t>.064:
            return at(t,k)
        start = v(.643,.182,.102) if not k else v(.979,-.046,-.33)
        finish = at(.064,k)
        return bezier((start,start.lerp(finish,.32)+v(.08,.06,-.03),at(.041,k),finish))(t/.064)

    for side in range(2):
        backbone = lambda t: rail(t,side)

        def section(t, theta):
            swell = math.sin(math.pi*min(1,t*7)*.5)*(1-.85*max(0,(t-.88)/.12))
            crest = .012+swell*(.13+.044*math.sin(4*t*TAU+.8*side)**2)
            turn = .65*math.sin(t*TAU*2.26+.5*side)
            foil = crest*math.cos(theta)
            bump = (.28+.065*math.sin(theta+t*47))*crest*math.sin(theta)
            return foil*math.cos(turn)-bump*math.sin(turn),foil*math.sin(turn)+bump*math.cos(turn)

        tangent_axis = lambda t: (at(t,1-side)-at(t,side)).normalized()
        sweep("Tapered living helix",backbone,section,membrane,320,20,face_axis=tangent_axis,guide=True)
        for lane in range(4):
            def strand(t):
                u = .073+.891*t
                vector = tangent_axis(u)
                vertical = Vector((-vector.z,0,vector.x)).normalized()
                angle = lane*math.pi*.5 + TAU*t*(1.5+.16*lane)
                return rail(u,side)+vector*math.cos(angle)*(.09+.038*lane)+vertical*math.sin(angle)*.084
            filament("Intertwined microscopic silk",strand,
                     lambda t:.0036+.010*math.sin(math.pi*t)**.92,silk,204,7)
            t = .11+lane*.17+.031*side
            arc_length_light("Localized optical pulse",strand,t,t+.11,.008,current if lane%2 else iris)
            if lane < 2:
                tracks.append(path_samples(strand,50))
    for i in range(39):
        t = .117+i*.0209
        a,b = rail(t,0),rail(t+.012+.004*math.sin(i*.91),1)
        bow = v(.11*math.sin(i),.14*math.cos(i*.81),-.22-.07*math.sin(i*.63))
        path = bezier((a,a.lerp(b,.24)+bow,b.lerp(a,.23)+bow*.63,b))
        filament("Curved paired membrane bridges",path,lambda u:.004+.027*math.sin(math.pi*u)**1.36,joints,29,10)
        if i%4 == 1:
            root, tip = path(.42), path(.63)
            link = bezier((root,path(.44)+v(0,.032,.025),path(.59)+v(.021,.061,-.020),tip))
            filament("Paired microfold",link,lambda u:.004+.011*math.sin(math.pi*u),silk,15,7)
            arc_length_light("Short optical bridge",path,.21,.42,.0068,iris)
    stage_lights((.8,.05,-11.7),(.61,1,.92),(.27,.86,1),(.67,.50,1),1.25)
    view((-3.02,.86,-6.8),(.71,-.19,-13.62),36,3.5,(.76,.08,-11.15))


CELLS = [
    ((-1.44,.31,-24.25),.56,.24), ((1.67,1.15,-27.10),.44,.89),
    ((-1.38,-.23,-29.60),.87,-.24), ((-.16,1.57,-32.48),.47,.43),
    ((-1.53,.18,-35.42),.62,.57), ((2.20,-.96,-36.70),.35,.24), ((-.72,.83,-38.65),.39,.78),
]


def mind(_, tracks):
    skin = opal("Violet soft membranes", (.31,.35,.63), .22, .67, 374, .06, .089)
    pale_skin = opal("Cyan soft membranes", (.24,.50,.66), .19, .79, 302, .06, .083)
    hair = opal("Lavender branching filaments", (.35,.29,.60), .27, .24, 342, .05, .22)
    lumen = opal("Soft inner cytoplasm", (.35,.37,.76), .29, .36, 380, .02, .31)
    pulse = firing("Synaptic excitation", (.62,.47,1), 1.87)
    other = firing("Cool axon light", (.22,.69,1), 1.64)
    for i,(coords,radius,phase) in enumerate(CELLS):
        center = v(*coords)
        cell_material = skin if i not in (1,3,5) else pale_skin
        soma = organic_body("Soft asymmetric soma",center,(radius*1.07,radius*.47,radius*.73),
                            cell_material,phase,Vector((.37,.14,.92)),resolution=4)
        roots = []
        rng = random.Random(800+i)
        arms = 6 if i in (0,2,4) else 5
        for arm in range(arms):
            a = phase + arm*TAU/arms + rng.uniform(-.18,.21)
            ray = v(math.cos(a),math.sin(a),rng.uniform(-.65,.51)).normalized()
            tangent = v(-math.sin(a),math.cos(a),.13)
            span = radius*rng.uniform(2.3,4.6)
            travel = tangent*radius*(-1)**arm
            start, end = center+ray*radius*.47,center+ray*span+travel*.58
            branch = bezier((start,start+ray*.47*span+travel*1.23,end-ray*.23*span-travel*.68,end))
            width = lambda t:radius*(.0026+.179*(1-t)**2.10)
            roots.append(filament("Soma welded into curved dendrites",branch,width,cell_material,59,12))
            for ordinal,t in enumerate((.24,.47,.66,.84)):
                point = branch(t)
                heading = (branch(t+.035)-branch(t-.029)).normalized()
                side = tangent*(-1)**ordinal
                length = span*rng.uniform(.34,.51)*(1-.33*t)
                finish = point+heading*.74*length+side*length*.58+v(0,0,-.12)
                fork = bezier((point,point+heading*.39*length,finish-side*.13*length,finish))
                filament("Delicate growing dendrite",fork,lambda u:.0017+.48*width(t)*(1-u)**1.8,hair,24,7)
                if (i+ordinal+arm)%4==0 and i in (0,1,2,4):
                    tracks.append(path_samples(fork,24))
                    arc_length_light("Dendrite carrying a signal",fork,.27,.48,.0045,pulse if (i%2)==0 else other)
                for split in (.51,.73):
                    root = fork(split)
                    tip = fork(split+.17)+side*(-1)**arm*.20*length+v(0,.036,-.14)
                    terminal = bezier((root,fork(split+.07),root.lerp(tip,.73),tip))
                    filament("Filament at dendrite tip",terminal,lambda u:.001+.0039*(1-u)**1.53,hair,14,6)
        union_body(soma,roots,radius*(.035 if i==2 else .052))
        if i in (1,2,4):
            organic_body("Offset luminous cell interior",center+v(-.048,.035,.012),
                         (radius*.40,radius*.19,radius*.27),lumen,phase,Vector((.73,.06,.64)),resolution=3)
    for i in range(len(CELLS)-1):
        a,b = v(*CELLS[i][0]),v(*CELLS[i+1][0])
        path = bezier((a,a.lerp(b,.30)+v((-.42 if i%2 else .43),.28,-.56),
                       a.lerp(b,.72)+v(.27,-.41,-.22),b))
        filament("Axon connecting neighboring cells",path,lambda t:.008+.027*math.cos(math.pi*t)**4,hair,76,8)
        tracks.append(path_samples(path,35))
        arc_length_light("Signal inside a connecting axon",path,.32,.47,.008,pulse if i%2 else other)
    stage_lights((-.52,.29,-29.4),(.81,.73,1),(.51,.53,1),(.64,.33,1),1.05)
    view((1.29,.25,-23.0),(-.26,.18,-30.5),40,2.7,(-1.1,-.12,-29.45))


def time_ring(_, tracks):
    nacre = opal("Iridescent flowing foil", (.32,.46,.69), .16, .74, 340, .22, .035)
    edge = opal("Drawn platinum edge", (.45,.64,.86), .205, .45, 397, .38, .062)
    glow = firing("Glancing sapphire pulse", (.29,.62,1), 1.68)
    warm = firing("Warm glancing pulse", (1,.51,.24), 1.17)

    def center(t):
        q = TAU*t
        s,c = math.sin(q),math.cos(q)
        return v(1.55+3.05*s/(1+.17*c*c),.08+2.35*s*c/(1+.52*c*c)+.31*s+.13*c,
                 -45.7+1.51*c+.37*math.sin(2*q+.17))

    # Parallel transport plus one half rotation is shared by the shell and its etched veins.
    def frame(t):
        tangent = (center(t+.0003)-center(t-.0003)).normalized()
        side = tangent.cross(v(0,0,1)).normalized()
        return side,side.cross(tangent).normalized()

    def sample(t, angle):
        u = TAU*t
        width = .32+.145*math.sin(u+.59)**2
        twist = math.pi*t + .37*math.sin(u) + .088*math.sin(3*u) - .24
        x = width*math.cos(angle)
        y = (.022+.033*math.cos(u)**2)*math.sin(angle)
        y += .041*math.sin(angle)**3*math.cos(2*u+.25)
        side,normal = frame(t)
        return center(t)+side*(x*math.cos(twist)-y*math.sin(twist))+normal*(x*math.sin(twist)+y*math.cos(twist))

    points, quads, uv = [], [], []
    rows, columns = 330, 32
    for i in range(rows):
        for j in range(columns):
            points.append(sample(i/rows,TAU*j/columns))
            uv.append((i/rows,j/columns))
            following, edge_index = (i+1)%rows, (j+1)%columns
            shift = columns//2 if following==0 else 0
            quads.append((i*columns+j,i*columns+edge_index,
                          following*columns+(edge_index+shift)%columns,following*columns+(j+shift)%columns))
    mesh_object("Continuous one-sided Möbius with a rounded seam",points,quads,nacre,uv)

    for lane in range(4):
        def trace(t):
            u = (.052+.86*t+lane*.031)%1
            p = sample(u,.31+lane*.08+.19*math.sin(u*TAU+.4*lane))
            return center(u)+(p-center(u))*1.022
        filament("Optical striation nested in the foil",trace,
                 lambda t:.0032+.0098*math.sin(math.pi*t)**1.48,edge,199,7)
        arc_length_light("Pulse following the Möbius trace",trace,.14+.132*lane,.26+.132*lane,.0062,
                         glow if lane%3 else warm)
        tracks.append(path_samples(trace,64))
    stage_lights((1.55,.12,-45.7),(.85,.84,1),(.34,.63,1),(1,.54,.31),1.40)
    view((.56,.77,-39.1),(1.45,.04,-45.70),36,5.0,(2.1,.4,-45.7))


def bana(_, tracks):
    outer = opal("BANA / sapphire nacre", (.26,.46,.67), .18, .85, 343, .10, .037)
    inner = opal("BANA / pearl inner folds", (.37,.59,.78), .19, .68, 290, .16, .11)
    silk = opal("BANA / luminous silk", (.45,.62,.83), .22, .45, 380, .16, .18)
    heart = opal("BANA / guiding spine", (.38,.65,.91), .19, .65, 322, .16, .20)
    aster = firing("BANA / quiet signal", (.44,.78,1), 2.05)
    rose = firing("BANA / aperture reflections", (.86,.41,.45), 1.35)
    anchor = v(1.12,.08,-58.6)

    def surface(t, u, lane, skin=0):
        f = math.sin(math.pi*t)**.78
        index = 1 if lane%2==0 else -1
        vein = (u-.5)*2
        helical = .69*math.sin(.38+t*2.38)+.46*lane
        spread = (.37+.47*t**1.64+.17*math.sin(t*3.5))*f
        swing = index*(.49+.34*lane)*math.sin(math.pi*t*.79)**1.17
        curl = f*(.11*vein**2+.09*math.sin(5.5*t+vein*2.8+.45*lane))
        across = (.81-.17*lane)*spread*vein
        x = swing + across*math.cos(helical) - curl*math.sin(helical)
        z = .40*math.sin(2.72*t+.78*lane)*f+across*math.sin(helical)+curl*math.cos(helical)
        y = -1.60+3.34*t - .17*lane*(1-t)+.23*index*vein*f*t
        return anchor+v(x, y, z+skin)

    for lane in range(3):
        positions,quads,uv = [],[],[]
        rows,cols = 104,38
        for i in range(rows+1):
            t = .021+.971*i/rows
            for j in range(cols+1):
                u = j/cols
                positions.append(surface(t,u,lane))
                uv.append((t,u))
                if i<rows and j<cols:
                    k=i*(cols+1)+j
                    quads.append((k,k+1,k+cols+2,k+cols+1))
        shell = mesh_object("BANA / separated open membranes",positions,quads,inner if lane==1 else outer,uv)
        thickness = shell.modifiers.new("Rolled translucent lip","SOLIDIFY")
        thickness.thickness = .017-.003*lane
        for j in range(4):
            u = (.011+j*.074) if lane%2 else (.995-j*.078)
            trace = lambda t:surface(.045+.921*t,u,lane,.009)
            filament("BANA / lines welded to the membrane",trace,lambda t:.0019+.007*math.sin(math.pi*t)**1.18,silk,112,8)
            if j<2:
                arc_length_light("BANA / excitation within a membrane",trace,.18+.39*j,.34+.38*j,.0065,
                                 aster if lane%2 else rose)
                tracks.append(path_samples(trace,36))
    spine = bezier(tuple(anchor+v(*p) for p in ((.08,-1.34,.10),(-.53,-.42,.26),(.53,.61,-.11),(.11,1.38,.24))))
    sweep("BANA / lens around a lengthwise spine",spine,
          lambda t,a: ((.018+.26*math.sin(math.pi*t)**1.95)*math.cos(a),
                       (.009+.078*math.sin(math.pi*t)**1.17)*math.sin(a)),heart,160,32)
    for i in range(6):
        root=spine(.19+.109*i)
        tip=surface(.29+.083*i,.12 if i%2 else .89,i%3)
        path=bezier((root,root.lerp(tip,.36)+v(.02,.17,.25),root.lerp(tip,.71),tip))
        filament("BANA / branch linking membrane to the spine",path,lambda t:.003+.011*math.sin(math.pi*t)**1.2,silk,50,9)
        tracks.append(path_samples(path,30))
    stage_lights((1.1,.03,-58.6),(.82,.89,1),(.42,.73,1),(.90,.41,.55),.88)
    view((.18,.29,-52.12),(1.13,.15,-58.57),41,4.9,(1.17,.16,-58.36))


SHOTS = {"origin": hero, "body": body, "mind": mind, "time": time_ring, "bana": bana}


def export_glb(path, scene, key):
    # Keep actuator masks and place small related meshes in the same draw call.
    bpy.ops.object.select_all(action="DESELECT")
    batches = {}
    lights = [obj for obj in scene.objects if obj.type != 'MESH']
    for obj in lights:
        bpy.data.objects.remove(obj,do_unlink=True)
    for obj in list(scene.objects):
        if obj.type != 'MESH':
            continue
        bpy.context.view_layer.objects.active = obj
        for modifier in list(obj.modifiers):
            bpy.ops.object.modifier_apply(modifier=modifier.name)
        batches.setdefault(obj.data.materials[0],[]).append(obj)
    for material, objects in batches.items():
        bpy.ops.object.select_all(action="DESELECT")
        for obj in objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = objects[0]
        if len(objects)>1:
            bpy.ops.object.join()
        obj=objects[0]
        obj.name=material.name
        if key == "mind" and "membranes" in material.name:
            decimation = obj.modifiers.new("Retain surface silhouette", "DECIMATE")
            decimation.ratio = .31
            bpy.ops.object.modifier_apply(modifier=decimation.name)
        for node in list(material.node_tree.nodes):
            if node.type not in {"OUTPUT_MATERIAL","BSDF_PRINCIPLED"}:
                material.node_tree.nodes.remove(node)
        shader = material.node_tree.nodes.get("Principled BSDF")
        shader.inputs["Emission Strength"].default_value *= .62
        shader.inputs["Transmission Weight"].default_value = 0
        shader.inputs["Subsurface Weight"].default_value = 0
        shader.inputs["Thin Film Thickness"].default_value = 0
    bpy.ops.export_scene.gltf(filepath=str(path.resolve()),export_format="GLB",
                             export_animations=False,export_texcoords=False,export_attributes=key=="body")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--camera", type=Path, required=True)
    parser.add_argument("--monogram", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--shots", nargs="+",choices=SHOTS,default=list(SHOTS))
    parser.add_argument("--width", type=int,default=1152)
    parser.add_argument("--samples", type=int,default=44)
    parser.add_argument("--delivery", action="store_true")
    parser.add_argument("--save-scenes", action="store_true")
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else None)
    args.out.mkdir(parents=True,exist_ok=True)
    rails = json.loads(args.camera.read_text(encoding="utf-8"))["rails"]
    monogram = json.loads(args.monogram.read_text(encoding="utf-8"))
    report = {}
    for name in args.shots:
        start = time.perf_counter()
        scene = initialize(args.width, round(args.width*.625),args.samples,12,.03)
        scene.cycles.adaptive_threshold = .041
        scene.cycles.max_bounces = 7
        scene.render.film_transparent = True
        scene.cycles.film_transparent_glass = True
        scene.cycles.film_transparent_roughness = .41
        scene.render.image_settings.color_mode = "RGBA"
        ambient=scene.world.node_tree.nodes.get("Background")
        ambient.inputs["Color"].default_value = (.18,.25,.46,1)
        ambient.inputs["Strength"].default_value = .30
        tracks=[]
        SHOTS[name](monogram if name=="origin" else rails,tracks)
        if not args.delivery:
            scene.render.filepath = str((args.out/(name+".png")).resolve())
            if args.save_scenes:
                bpy.context.preferences.filepaths.save_version=0
                bpy.ops.wm.save_as_mainfile(filepath=str((args.out/(name+".blend")).resolve()),compress=True)
            bpy.ops.render.render(write_still=True)
        elif name!="origin":
            export_glb(args.out/(name+".glb"),scene,name)
            (args.out/(name+"-tracks.json")).write_text(json.dumps(tracks,separators=(",",":")),encoding="utf-8")
        report[name]=round(time.perf_counter()-start,2)
    (args.out/("delivery-timings.json" if args.delivery else "timings.json")).write_text(json.dumps(report,indent=2),encoding="utf-8")


if __name__ == "__main__":
    main()
