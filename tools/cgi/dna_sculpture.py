"""A titanium double helix grown from the two monogram aperture anchors."""

import argparse
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from mesh import TAU, bezier, filament, sweep
from studio import area, camera, initialize, surface
from subjects import foil_section, logo_position


def ease(a, b, x):
    t = max(0, min(1, (x-a)/(b-a)))
    return t*t*(3-2*t)


class Axis:
    def __init__(self, rows):
        self.rows = [[Vector((x, -z, y)) for x,y,z in pair] for pair in rows]
        self.resolution = len(rows) - 1
        join = .062
        self.join = join
        # These are the fully opened roots used by the monogram aperture.
        anchors = [logo_position(369,181,.099), logo_position(417,211,-.367)]
        self.roots = []
        for i, anchor in enumerate(anchors):
            tip = self.rail(join,i)
            tangent = (self.rail(join+.003,i)-self.rail(join-.003,i))/.006
            start = anchor + Vector((.07,.47,.004) if i == 0 else (-.094,.46,.21))
            self.roots.append(bezier((anchor,start,tip-tangent*join*.33,tip)))

    def rail(self, t, strand):
        at = min(self.resolution - 1e-8, max(0,t*self.resolution))
        row = int(at)
        return self.rows[row][strand].lerp(self.rows[row+1][strand],at-row)

    def path(self, t, strand):
        return self.roots[strand](t/self.join) if t < self.join else self.rail(t,strand)

    def radial(self, t, strand):
        axis = self.rail(t,strand)-self.rail(t,1-strand)
        axis.y = 0
        return axis.normalized()


def sculpture(rows, compact=False):
    axis = Axis(rows)
    titanium = surface("Satin ribbons", .385, .306, 1, brushed=True)
    connectors = surface("Fine silver ligatures", .239, .358, .84, brushed=True)
    veil = surface("Translucent filaments", .32, .31, .24, .48, .015)
    dark = surface("Graphite microstructure", .173, .39, .65, brushed=True)
    stages = [(.109,.0055),(.145,.012),(.178,.015),(.208,.019),(.243,.014),(.281,.020),
              (.322,.017),(.357,.024),(.398,.016),(.423,.013),(.462,.019),(.503,.017),
              (.545,.017),(.580,.019),(.622,.015),(.661,.024),(.700,.016),(.740,.018),
              (.771,.013),(.806,.018),(.848,.021),(.886,.013),(.923,.014)]

    for strand in range(2):
        path = lambda t: axis.path(t,strand)
        def profile(t, angle):
            grown = ease(.024,.198,t) * (1-.91*ease(.906,1,t))
            # The foil changes width as it turns, while its two bevels stay gently rounded.
            width = .0041 + grown * (.105 + .030 * math.sin(TAU*t*3.2+strand*.44)**2
                                     + .008*math.sin(TAU*t*6.4))
            bank = .27 + .47*math.sin(TAU*t*2.26+.5+strand*.19)
            return foil_section(width, .0021 + .129*width, bank, angle, .26*width)
        sweep(f"Foil strand {strand+1}",path,profile,titanium,
              276 if compact else 400,20 if compact else 30,
              face_axis=lambda t: axis.radial(t,strand), guide=True)

        for layer in range(2):
            def lip(t):
                u = .046+.929*t
                normal = axis.radial(u,strand)
                tangent = normal.cross(Vector((0,1,0)))
                spread = (.018+.107*ease(.03,.33,u))*(1-.82*ease(.90,1,u))
                return axis.path(u,strand) + tangent * spread * (1 if layer==0 else -1) + normal*.017
            filament(f"Under-surface fibre {strand+1}.{layer+1}",lip,
                     lambda t: .001 + (.0045 if layer==0 else .0058)*math.sin(math.pi*t)**.61,
                     veil if layer==0 else dark,144 if compact else 230,7 if compact else 9,
                     axis=(0,0,1))

        # A few fused ridge details follow the direction of the foil.
        for i, at in enumerate([.184,.338,.476,.644,.797,.891]):
            if compact and i==3:
                continue
            def incision(t):
                u = at-.004+t*.013
                node = axis.path(u,strand)
                return node + axis.radial(u,strand) * (.024+.011*math.sin(math.pi*t))
            filament(f"Bond ridge {strand+1}.{i+1}",incision,
                     lambda t: .0018 + .017*math.sin(math.pi*t)**.8,
                     connectors,16,9,axis=(0,0,1))

    for i,(t,width) in enumerate(stages):
        a, b = axis.path(t,0), axis.path(t+.011+ .0055*math.sin(i*2.31),1)
        chord = b-a
        bow = Vector((.061*math.sin(i*.85),.114 + .14*math.sin(i*2.13),.067*math.cos(i*1.18)))
        bridge = bezier((a,a+chord*.29+bow,b-chord*.29+bow*.79,b))
        def cross_section(u,angle):
            radius = .74*width*(.78+.22*math.sin(math.pi*u))*(.36+.64*ease(0,.10,u)*(1-ease(.91,1,u)))
            return foil_section(radius,.37*radius,.45*math.sin(TAU*u+i),angle,.065*radius)
        sweep(f"Watson–Crick ligature {i+1}",bridge,cross_section,
              connectors,18 if compact else 28,10 if compact else 14,face_axis=(0,1,0))
        if i % 4 == 1:
            trace = bezier((a.lerp(b,.031),bridge(.29)+Vector((.03,.060,-.032)),
                            bridge(.72)+Vector((-.032,.057,.040)),a.lerp(b,.97)))
            filament("Paired translucent trace",trace,lambda u: .0014+.0036*math.sin(math.pi*u)**.7,
                     veil,26 if compact else 39,7,axis=(0,1,0))

    for i in range(4 if compact else 6):
        def depth_thread(t):
            u=.31+.655*t
            base=axis.rail(u,i%2)
            spread=.35+.155*i+.14*math.sin(TAU*t+.4*i)
            angle=TAU*(u*1.7 + .163*i)
            return base+Vector((spread*math.cos(angle),0,spread*math.sin(angle)))
        filament("Receding biological fibre",depth_thread,lambda t: .0012+.0031*math.sin(math.pi*t),
                 dark,137 if compact else 205,6,axis=(0,0,1))
    return axis


def lights():
    scene = bpy.context.scene
    ambient = scene.world.node_tree.nodes.get("Background")
    ambient.inputs["Color"].default_value = (.067,.067,.067,1)
    ambient.inputs["Strength"].default_value = .16
    area("Lengthwise silver", (2.9,7.7,3.8),(1.0,8.4,0),365,11,2.1)
    area("Long opposing rim", (-3.7,9.1,1.8),(.5,8.9,.05),275,8.7,1.37)
    area("Graphite return", (2.5,5.5,-2.9),(1.2,6.3,.15),91,7.4,1.61)
    area("Far interior reflection", (.62,16.8,2.65),(1.2,13.4,.01),230,6.8,1.28)
    area("Macro highlight", (2.5,2.5,.72),(.8,4.6,.08),76,3.9,.82)


def set_view(kind, axis):
    if kind == "wide":
        view = camera((13.3,8.05,4.06),(1.16,9.92,.15),31,aperture=7.1)
        view.rotation_euler.rotate_axis('Z', -.77)
    elif kind == "macro":
        focus = axis.rail(.223,1)
        view = camera(focus+Vector((.84,-1.92,.88)),focus+Vector((-.12,.17,.038)),
                      73,focus=focus,aperture=4.25)
        view.rotation_euler.rotate_axis('Z', -.18)
    else:
        camera((-.91,4.06,.83),(1.23,9.43,-.13),39,
               focus=(.53,7.1,-.25),aperture=4.6)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--camera",type=Path,required=True)
    parser.add_argument("--out",type=Path,required=True)
    parser.add_argument("--samples",type=int,default=48)
    parser.add_argument("--scale",type=float,default=1)
    parser.add_argument("--views",nargs="+",choices=["wide","macro","flight"],
                        default=["wide","macro","flight"])
    argv=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else sys.argv[1:]
    args=parser.parse_args(argv)
    rows=json.loads(args.camera.read_text(encoding="utf-8"))["rails"]
    args.out.mkdir(parents=True,exist_ok=True)
    scene=initialize(round(1200*args.scale),round(810*args.scale),args.samples,12,.30)
    axis=sculpture(rows)
    lights()
    bpy.context.preferences.filepaths.save_version=0
    for kind in args.views:
        set_view(kind,axis)
        scene.render.filepath=str(args.out.resolve()/f"{kind}.png")
        bpy.ops.wm.save_as_mainfile(filepath=str(args.out.resolve()/f"{kind}.blend"),compress=True)
        bpy.ops.render.render(write_still=True)


if __name__=="__main__":
    main()
