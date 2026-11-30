import {
  BufferGeometry, type Curve, DoubleSide, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh, Mesh, MeshPhysicalMaterial, Object3D,
  Vector3, Vector4,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bezier, foilRibbon, infinityPoint, moebiusRibbon, parametric, ribbon, spline, TAU, timelinePoint, v } from './geometry';
import { bendMaterial } from './kinetic-material';
import { satin, spectralCoat, translucent, type Palette } from './materials';
import type { Spectrum } from './spectrum';
import type { Quality } from './sculptures';
import { ease } from './camera';

function combine(target: Group, geometries: BufferGeometry[], material: MeshPhysicalMaterial) {
  const mesh = new Mesh(mergeGeometries(geometries), material);
  geometries.forEach((part) => part.dispose());
  target.add(mesh);
}

export function timeArchitecture(palette: Palette, quality: Quality, spectrum: Spectrum) {
  const group = new Group();
  const wave = { value: new Vector4() };
  const band = spectralCoat(bendMaterial(translucent(satin(palette.titanium.clone())),wave,'time',spectrum), spectrum, 'time');
  band.color.setHex(0x858ec3);
  band.metalness = .28;
  band.roughness = .269;
  band.envMapIntensity = .81;
  band.clearcoat = .31;
  const edge = bendMaterial(translucent(palette.fiber.clone()),wave,'time',spectrum);
  edge.emissiveIntensity = .15;
  edge.envMapIntensity = .93;
  const exitMetal = bendMaterial(edge.clone(),wave,'time',spectrum);
  exitMetal.transparent = true;
  exitMetal.depthWrite = false;
  exitMetal.forceSinglePass = true;
  exitMetal.emissiveIntensity = .04;
  const curve = parametric(timelinePoint);
  const width = (t: number) => .36 + .45*Math.sin(TAU*t + .20)**2 + .06*Math.sin(TAU*t*2);
  const shape=moebiusRibbon(curve,quality.detail*11,quality.sides+19,width);
  const surface = new Mesh(shape,band);
  group.add(surface);

  const etched: BufferGeometry[]=[];
  const frame=curve.computeFrenetFrames(240,true);
  for (let i=0;i<(quality.detail >= 27 ? 5 : 3);i++) {
    const lane=(i-2)*.078 + .31;
    const engraved=parametric((t)=>{
      const row=Math.min(239,Math.round(t*240));
      const turn=t*Math.PI + .34*Math.sin(t*TAU);
      return curve.getPointAt(t).addScaledVector(frame.normals[row],width(t)*lane*Math.cos(turn))
        .addScaledVector(frame.binormals[row],width(t)*lane*Math.sin(turn));
    });
    const piece=ribbon(engraved,176,6,(t)=>(.003 + .0035*Math.sin(TAU*t+i*.42)**2) * Math.sin(Math.PI*t)**.54,.0035);
    etched.push(piece);
  }
  const finish = new Group();
  group.add(finish);
  combine(finish,etched,edge);
  const dust: BufferGeometry[]=[];
  for(let i=0;i<Math.round(quality.threads*.27);i++){
    const t=.476+i*.017;
    const start=timelinePoint(t);
    const q=i*.82;
    const tip=banaExit((.12+i*.171)%1,new Vector3()).add(v(1.12,.08,-58.6));
    const path=spline(start,v(.06+Math.cos(q)*.82,.38+Math.sin(q)*.56,-49.62),
      v(1.88 + Math.cos(q)*.48,.07+Math.sin(q)*.71,-53.7),tip);
    dust.push(ribbon(path,54,8,(t)=>.005 + .018*Math.sin(Math.PI*t)**1.65,.008,.4));
  }
  const exits = new Group();
  group.add(exits);
  combine(exits,dust,exitMetal);
  return {
    group,
    update(t:number,p:number,detail:number,renderPrimary:boolean) {
      wave.value.set(t,43.8+2.9*ease(.438,.571,p),1.24,.080);
      surface.visible = renderPrimary;
      band.opacity = .76;
      edge.opacity = .82;
      edge.emissive.copy(spectrum.chromaEdge.value);
      finish.visible=renderPrimary && p>.432 && p<.575 && detail > .6;
      exitMetal.opacity=(.21+.43*ease(.483,.548,p))*(1-ease(.558,.617,p));
      exits.visible=exitMetal.opacity>.002;
    },
    dispose(){band.dispose();edge.dispose();exitMetal.dispose();},
  };
}

export function banaExit(turn:number,point:Vector3) {
  return point.set(.19+.56*Math.sin(turn*Math.PI),-1.32+1.48*turn,.26*Math.sin(turn*Math.PI*1.3));
}

function sepalPoint(t: number, u: number, order: number) {
  // Keeps the open contours of the BANA shell visible during progressive loading.
  const sine = Math.sin(Math.PI*t);
  const taper = sine**.79;
  const angle = -.67 + (4.23-.28*order)*u + .61*(t-.45) + .46*order + .15*sine;
  const width = (.89-.134*order)*taper*(1+.19*Math.cos(angle*2.3+.18));
  const ridge = (.026+.012*Math.cos(8*angle+TAU*t))*taper;
  const center = (.30+.13*order)*sine*(1-t)+.32*(t-.5);
  const height = -1.47+3.01*t+.28*order*(t-.23)
    + (.13+.21*order)*Math.sin(angle-.3)*taper*t**1.3;
  return v(center+(width+ridge)*Math.cos(angle),height,-(.71*width+ridge)*Math.sin(angle)-.17*Math.sin(Math.PI*t+order));
}

function shellLayer(order: number, rows: number, columns: number) {
  const points: number[] = [], buds: number[] = [], triangles: number[] = [];
  for (let i=0;i<=rows;i++) {
    const t=.075+.874*i/rows;
    for (let j=0;j<=columns;j++) {
      const u=j/columns;
      const p=sepalPoint(t,u,order);
      points.push(p.x,p.y,p.z);
      buds.push(.39*p.x,.79*p.y,.36*p.z-.16*t);
      if(i===rows || j===columns) continue;
      const k=i*(columns+1)+j;
      triangles.push(k,k+columns+1,k+1,k+1,k+columns+1,k+columns+2);
    }
  }
  const mesh = new BufferGeometry().setAttribute('position',new Float32BufferAttribute(points,3));
  mesh.setIndex(triangles);
  mesh.computeVertexNormals();
  mesh.morphAttributes.position = [new Float32BufferAttribute(buds,3)];
  return mesh;
}

export function banaSculpture(palette: Palette, quality: Quality, spectrum: Spectrum) {
  const group = new Group();
  const wave = { value: new Vector4() };
  const surface = spectralCoat(bendMaterial(translucent(satin(new MeshPhysicalMaterial({
    color: 0x91aed7, metalness: .11, roughness: .26, envMapIntensity: .69,
    clearcoat: .43, clearcoatRoughness: .24, side: DoubleSide,
  }))),wave,'core',spectrum),spectrum,'glass');
  const veins = bendMaterial(translucent(palette.fiber.clone()),wave,'core',spectrum);
  veins.metalness = .05;
  veins.emissiveIntensity = .23;
  veins.color.setHex(0x839ecd);
  const shells: Mesh<BufferGeometry, MeshPhysicalMaterial>[] = [];
  const filaments: BufferGeometry[] = [];
  const paths: Curve<Vector3>[] = [];
  const spine = bezier(v(.09,-1.15,.06),v(.54,-.48,-.01),v(-.57,.56,.13),v(.13,1.30,.04));
  for (let layer=0;layer<3;layer++){
    const shell = new Mesh(shellLayer(layer,quality.detail*2,quality.sides*2),surface);
    shell.renderOrder = 1 + layer;
    shells.push(shell);
    group.add(shell);
    for(let j=0;j<(quality.detail>=27 ? 4 : 3);j++) {
      const lane = layer%2 ? .983-j*.067 : .017+j*.067;
      const trace = parametric((t)=>sepalPoint(.084+.859*t,lane,layer).multiplyScalar(1.004));
      paths.push(trace);
      filaments.push(ribbon(trace,104,7,(t)=>.0018+.0064*Math.sin(Math.PI*t)**1.32,.0045));
    }
  }
  for(let i=0;i<7;i++) {
    const root=spine.getPointAt(.18+.1*i);
    const end=sepalPoint(.36+.059*i,i%2 ? .07 : .86,i%3);
    const path=bezier(root,root.clone().lerp(end,.38).add(v(0,.23,.14)),root.clone().lerp(end,.72),end);
    paths.push(path);
    filaments.push(ribbon(path,35,7,(t)=>.0023+.0075*Math.sin(Math.PI*t),.0045));
  }
  filaments.push(foilRibbon(spine,quality.detail*3,quality.sides+10,
    (t)=>.04+.47*Math.sin(Math.PI*t)**1.68,1.45));
  combine(group,filaments,veins);
  const signals = new InstancedMesh(new IcosahedronGeometry(1,0),palette.synapse,paths.length);
  signals.frustumCulled = false;
  group.add(signals);
  const mover = new Object3D();
  group.position.set(1.12,.08,-58.6);
  return {
    group,
    exit(turn: number, point: Vector3) { return point.copy(sepalPoint(turn,.07,0)); },
    update(t: number,p: number,x: number,y: number,detail: number,presence: number) {
      const focus=ease(.542,.625,p)*(1-ease(.717,.784,p));
      const opening=ease(.548,.619,p);
      wave.value.set(t,Math.sin(t*.51)*.66,.82,.066*focus);
      group.rotation.set(.035+y*.04,.08+(p-.63)*.51+x*.13,.036);
      surface.opacity=(.38+.31*opening)*presence;
      veins.opacity=(.31+.54*opening)*presence;
      veins.emissive.copy(spectrum.chromaEdge.value).lerp(spectrum.chromaLight.value,.45);
      for(const shell of shells) shell.morphTargetInfluences![0]=1-opening;
      signals.count = Math.ceil(paths.length*detail*presence);
      for(let i=0;i<signals.count;i++) {
        const step = (t*(.082+(i%4)*.012)+i*.417)%1;
        paths[i].getPointAt(step,mover.position);
        const phase=mover.position.z*1.8-t*.57;
        mover.position.x+=wave.value.w*.68*Math.sin(phase);
        mover.position.y+=wave.value.w*.49*Math.cos(phase*1.37+.8);
        mover.scale.setScalar((.014+.008*(i%3))*Math.sin(Math.PI*step)**2*focus*presence);
        mover.updateMatrix();
        signals.setMatrixAt(i,mover.matrix);
      }
      signals.instanceMatrix.needsUpdate=true;
    },
    dispose() { surface.dispose(); veins.dispose(); },
  };
}

export function livingLoop(palette: Palette, quality: Quality) {
  const group = new Group();
  const reveal = { value: 0 };
  const sweep = { value: 0 };
  const material = satin(palette.titanium.clone());
  material.color.setHex(0xa3a3a3);
  material.roughness = .36;
  material.envMapIntensity = 1.62;
  material.emissive.setHex(0x878787);
  material.transparent = true;
  material.depthWrite = false;
  material.forceSinglePass = true;
  const finish = material.onBeforeCompile;
  material.customProgramCacheKey = () => 'bfit-living-loop';
  material.onBeforeCompile = (shader, renderer) => {
    finish(shader, renderer);
    shader.uniforms.loopReveal = reveal;
    shader.uniforms.loopSweep = sweep;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float routePhase; varying float route;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nroute = routePhase;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float loopReveal, loopSweep; varying float route;')
      .replace('#include <opaque_fragment>', `
        float front = 1.0 - smoothstep(loopReveal - .13, loopReveal, route);
        float gleam = .5 + .5 * cos(route * 12.5664 - loopSweep);
        outgoingLight *= 1.0 + .18 * gleam * gleam;
        diffuseColor.a *= front;
        #include <opaque_fragment>`);
  };
  const lanes: BufferGeometry[] = [];
  const segments = quality.detail * 7;
  const sides = quality.sides + 8;
  for (let i = 0; i < 3; i++) {
    const curve = parametric((t) => {
      const point = infinityPoint(t);
      const offset = (i - 1) * .10;
      return v((point.x - 1.55) * (1.12 + offset), (point.y - .08) * (1.13 - .21 * i) + offset,
        (point.z + 45.7) * (.74 + offset) + offset * 1.45);
    });
    const ribbon = foilRibbon(curve, segments, sides,
      (t) => (.026 + (i === 1 ? .22 : .052) * Math.sin(Math.PI * t + .22 * i) ** 2), TAU, true);
    const phase = new Float32Array((segments + 1) * sides);
    for (let row = 0; row <= segments; row++) {
      // Both ends grow from the crossing and resolve into a single continuous loop.
      const approach = 1 - Math.abs(2 * row / segments - 1) + .08 * i;
      phase.fill(approach, row * sides, (row + 1) * sides);
    }
    ribbon.setAttribute('routePhase', new Float32BufferAttribute(phase, 1));
    lanes.push(ribbon);
  }
  combine(group, lanes, material);
  group.position.set(1.35, -.52, -83.45);
  return {
    group,
    update(t: number, p: number, narrow: boolean) {
      const presence = ease(.791, .831, p) * (1 - ease(.852, .876, p));
      group.visible = presence > .004;
      material.opacity = .96 * presence;
      material.emissiveIntensity = .16 * presence;
      reveal.value = 1.39 * ease(.791, .840, p);
      sweep.value = t * .63 + p * 12;
      group.rotation.set(.13, -.20 + .15 * ease(.810, .851, p), -.13 + .026 * Math.sin(t * .35));
      group.scale.setScalar((.78 + .20 * ease(.805, .846, p)) * (narrow ? .89 : 1));
    },
    dispose() { material.dispose(); },
  };
}
