import {
  BufferGeometry, type Curve, DoubleSide, Float32BufferAttribute, Group, IcosahedronGeometry,
  InstancedMesh, LineSegments, Mesh, MeshPhysicalMaterial, Object3D, ShaderMaterial, Vector3, Vector4,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { bezier, foilRibbon, helixPoint, logoPoint, parametric, randomSequence, ribbon, spline, TAU, timelinePoint, v } from './geometry';
import { bendMaterial, growthMaterial, microSurface } from './kinetic-material';
import { helixDeformation, spectralCoat, translucent, type HelixMotion, type Palette } from './materials';
import { spectralUniforms, type Spectrum } from './spectrum';
import type { Quality } from './sculptures';
import { ease } from './camera';

const station = [
  [-1.44,.31,-24.25], [1.67,1.15,-27.10], [-1.29,-.51,-29.60],
  [-.16,1.57,-32.48], [-1.53,.18,-35.42], [2.20,-.96,-36.70], [-.72,.83,-38.65],
] as const;

type Branch = { path: Curve<Vector3>; from: number; to: number; width: (t: number) => number; foil?: boolean };

function meshOf(group: Group, pieces: BufferGeometry[], material: MeshPhysicalMaterial) {
  const geometry = mergeGeometries(pieces);
  pieces.forEach((piece) => piece.dispose());
  const mesh = new Mesh(geometry, material);
  group.add(mesh);
  return mesh;
}

function growingMesh(group: Group, branches: Branch[], metal: MeshPhysicalMaterial, reach: { value: number }, detail: number) {
  const pieces = branches.map(({ path, from, to, width, foil }) => {
    const sides = foil ? 18 : 9;
    const steps = foil ? detail + 30 : detail + 14;
    const geometry = foil ? foilRibbon(path, steps, sides, width, .65)
      : ribbon(path, steps, sides, width, (t) => width(t) * .67, .42);
    const centers = new Float32Array((steps + 1) * sides * 3);
    const arrivals = new Float32Array((steps + 1) * sides);
    for (let row = 0; row <= steps; row++) {
      const t = row / steps;
      const center = path.getPointAt(t);
      for (let i = 0; i < sides; i++) {
        const vertex = row * sides + i;
        centers[vertex * 3] = center.x;
        centers[vertex * 3 + 1] = center.y;
        centers[vertex * 3 + 2] = center.z;
        arrivals[vertex] = from + (to - from) * t;
      }
    }
    geometry.setAttribute('growthCenter', new Float32BufferAttribute(centers,3));
    geometry.setAttribute('growthArrival', new Float32BufferAttribute(arrivals,1));
    return geometry;
  });
  return meshOf(group, pieces, growthMaterial(metal, reach));
}

function helixTraces(spectrum: Spectrum, helixMotion: HelixMotion) {
  const positions: number[] = [];
  const attributes: number[] = [];
  const rows = 104;
  for (let lane = 0; lane < 4; lane++) {
    const strand = lane % 2;
    for (let i = 0; i < rows; i++) {
      for (const step of [i, i+1]) {
        const t = .088 + .86*step/rows;
        const point = helixPoint(t, strand);
        const angle = t * TAU * 2.26 + Math.PI*strand + .27;
        const lift = (lane < 2 ? .047 : .159) * Math.sin(Math.PI*(step/rows))**.44;
        positions.push(point.x + lift*Math.cos(angle+.53), point.y + lift*Math.sin(angle+.53), point.z);
        attributes.push(t, .27*lane);
      }
    }
  }
  const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(positions, 3))
    .setAttribute('trace', new Float32BufferAttribute(attributes, 2));
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {...spectrum, helixMotion, reveal: {value: 0}, limit: {value: 0}},
    vertexShader: /* glsl */`
      ${helixDeformation}
      attribute vec2 trace;
      varying vec3 route;
      void main() {
        vec3 point = position;
        point.xy = helixDeflect(point);
        vec4 eye = modelViewMatrix * vec4(point, 1.0);
        route = vec3(trace, -eye.z);
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: /* glsl */`
      ${spectralUniforms}
      uniform float reveal, limit;
      varying vec3 route;
      void main() {
        float wave = fract(2.89*route.x - chromaMotion.x*.33 + route.y);
        float peak = smoothstep(.67,.919,wave) * (1.0 - smoothstep(.938,1.0,wave));
        float tail = smoothstep(.094,.159,route.x) * (1.0-smoothstep(.84,.946,route.x));
        float optical = smoothstep(1.4,3.0,route.z) * (1.0 - smoothstep(14.0,21.0,route.z));
        vec3 emission = mix(mix(chromaBody,chromaEdge,route.y),chromaLight,peak*.66);
        float growing = smoothstep(0.0, .065, limit - route.x);
        gl_FragColor = vec4(emission, (.082+.79*peak)*tail*optical*reveal*growing*min(1.18,chromaMotion.z));
        #include <colorspace_fragment>
      }`,
  });
  const lines = new LineSegments(geometry, material);
  return {
    lines,
    update(progress: number, detail: number, reach: number, light = 1) {
      lines.visible = progress > .076 && progress < .286;
      if (!lines.visible) return;
      geometry.setDrawRange(0, (detail > .68 ? 8 : 4)*rows);
      material.uniforms.limit.value = (reach-.82)/20.54;
      material.uniforms.reveal.value = ease(.076,.110,progress) * (1-ease(.239,.286,progress)) * light;
    },
    dispose() { lines.removeFromParent(); geometry.dispose(); material.dispose(); },
  };
}

export function connectivePassages(palette: Palette, quality: Quality, spectrum: Spectrum, helixMotion: HelixMotion) {
  const group = new Group();
  const aperture: Branch[] = [];
  for (let i=0;i<(quality.detail>=27?18:10);i++){
    const t=.033+i*.0042;
    const rail=helixPoint(t,i%2);
    const anchor=logoPoint(358+i*2.6,190+i*2.02,-.29-(i%4)*.039);
    const deflect=.49+(i%5)*.12;
    const path=spline(anchor,v(anchor.x+deflect,anchor.y-.19-(i%3)*.067,-.77-i*.029),
      v(rail.x+.27*Math.cos(i),rail.y-.28,-1.65-i*.022),rail);
    aperture.push({path,from:.08+i*.019,to:.68+i*.023,width:(s)=>.0008+(.004+i%4*.0017)*Math.sin(Math.PI*s)**.75});
  }
  const apertureReach={value:0};
  const apertureMetal=palette.fiber.clone();
  apertureMetal.emissiveIntensity=.11;
  const micro=growingMesh(group,aperture,apertureMetal,apertureReach,quality.detail);

  const dnaStart = helixPoint(.765, 1);
  const a = station[0];
  const entry = v(...a);
  const path = spline(dnaStart, helixPoint(.853,1), v(.16,.46,-20.55), v(-.32,.80,-22.08), entry);
  const entryBranches: Branch[] = [
    { path, from: .02, to: .83, width: (t) => .012 + .067 * (1 - t) ** 2 + .026 * t ** 5 },
  ];
  for (const [i, end] of [[-1.54,1.18,-23.34], [.66,1.32,-24.98], [-2.39,-.40,-24.64], [1.57,-.40,-25.85]].entries()) {
    const start = path.getPoint(.36 + i * .133);
    const edge = v(end[0],end[1],end[2]);
    const b = start.clone().lerp(edge,.50).add(v(-.29, .32 * Math.cos(i), -.55));
    const branch = spline(start,b,edge);
    entryBranches.push({ path: branch, from: .31 + i * .117, to: .79 + i * .055, width: (t) => .003 + .031 * (1 - t) ** 1.4 });
    const root = branch.getPoint(.56);
    entryBranches.push({
      path: spline(root, root.clone().add(v(.05,.29,-.36)), edge.clone().add(v(.31,.64,-.48))),
      from: .63 + i * .076, to: .995 + i * .026, width: (t) => .0014 + .014 * (1 - t) ** 1.6,
    });
  }
  const neuralReach = { value: 0 };
  const neuralMetal = translucent(palette.fiber.clone());
  neuralMetal.emissiveIntensity = .13;
  const neural = growingMesh(group, entryBranches, neuralMetal, neuralReach, quality.detail);

  const exit = v(...station[4]);
  const contact = timelinePoint(.041);
  const seamGuide=timelinePoint(.011).add(v(0,0,.071));
  const central = spline(exit, v(-1.36,.43,-38.18), v(-.36,.54,-41.42), seamGuide,contact);
  const timeBranches: Branch[] = [{ path: central, from: .12, to: .965, foil: true,
    width: (t) => .003 + (.031 + .218 * ease(.38,.81,t)) * (1-ease(.84,1,t)) }];
  for (let i = 0; i < Math.round(quality.threads * .47); i++) {
    const angle = i * 2.39996;
    const r = .39 + (i % 4) * .24;
    const first = exit.clone().add(v(Math.cos(angle) * r, Math.sin(angle) * r, -.16 - i * .124));
    const mid = v(-.82 + Math.cos(angle) * .62, .62 + Math.sin(angle) * .64, -40.30 - (i % 4) * .22);
    const near = v(.57 + Math.cos(angle) * .16, .63 + Math.sin(angle) * .13, -42.78);
    const target = central.getPoint(.83 + (i % 5) * .031);
    timeBranches.push({ path:spline(first,mid,near,target), from: .02 + (i % 3) * .062, to: .80 + (i % 5) * .06,
      width: (t) => .0034 + (.021 + (i % 3) * .007) * Math.sin(Math.PI * t) ** .9 });
  }
  const timeReach = { value: 0 };
  const timeMetal = spectralCoat(translucent(palette.fiber.clone()), spectrum, 'time');
  timeMetal.metalness = .19;
  timeMetal.envMapIntensity = .90;
  const converging = growingMesh(group, timeBranches, timeMetal, timeReach, quality.detail);
  const echoes: BufferGeometry[] = [];
  const echoFinish = palette.fiber.clone();
  echoFinish.transparent = true;
  echoFinish.forceSinglePass = true;
  echoFinish.depthWrite = false;
  echoFinish.metalness = .40;
  echoFinish.envMapIntensity = .54;
  for (let strand = 0; strand < 2; strand++) {
    const helix = parametric((t) => {
      const p = helixPoint(t, strand);
      return p.set(.63*p.x - 3.45 + 1.1*t, .72*p.y + 1.68 - .32*t, -.9*p.x - 11.6 - 16.2*t);
    });
    echoes.push(foilRibbon(helix, 128, 11, (t) => .075 + .18*Math.sin(Math.PI*t)**2, 1.14));
  }
  const distantDNA = meshOf(group, echoes, echoFinish);
  const traces = helixTraces(spectrum, helixMotion);
  group.add(traces.lines);
  return {
    group,
    update(t: number, p: number, detail: number, photos: {body: number; mind: number; time: number}, dnaGrowth?: number) {
      const legacyAperture = dnaGrowth === undefined;
      micro.visible=legacyAperture && p>.029 && p<.114;
      apertureReach.value=1.18*ease(.030,.081,p);
      neural.visible = p > .208 && p < .396;
      converging.visible = p > .376 && p < .601;
      neuralReach.value = 1.17 * ease(.208,.323,p);
      timeReach.value = 1.16 * ease(.377,.490,p);
      neuralMetal.opacity = .68 * (1 - .96*photos.mind);
      timeMetal.opacity = .60 * (1 - .97*photos.time);
      traces.update(p, detail, dnaGrowth ?? 22, 1-.65*photos.body);
      distantDNA.visible = detail > .60 && p > .089 && p < .258;
      if (distantDNA.visible) {
        echoFinish.color.copy(spectrum.chromaBody.value).lerp(spectrum.chromaLight.value, .16);
        echoFinish.emissive.copy(spectrum.chromaShadow.value);
        echoFinish.opacity = .19*ease(.089,.127,p)*(1-ease(.208,.258,p)) * (1-.88*photos.body);
        distantDNA.rotation.y = .019 * Math.sin(t * .213);
      }
    },
    dispose() { apertureMetal.dispose(); neuralMetal.dispose(); timeMetal.dispose(); echoFinish.dispose(); traces.dispose(); },
  };
}

function sculptSoma(center: Vector3, size: number, orientation: Vector3[], seed: number, detail: number) {
  const shell = new IcosahedronGeometry(1, detail);
  shell.deleteAttribute('uv');
  shell.deleteAttribute('normal');
  const welded = mergeVertices(shell);
  shell.dispose();
  const position = welded.getAttribute('position');
  const direction = new Vector3();
  for (let i = 0; i < position.count; i++) {
    direction.fromBufferAttribute(position,i).normalize();
    let wells = 0;
    for (const axis of orientation) wells += Math.pow(Math.max(0,direction.dot(axis)),12);
    const { x,y,z } = direction;
    const tissue = 1 + .043 * Math.sin(9*x + 5*y + z*3.5 + seed) * Math.cos(7*y - 6*z)
      + .027 * Math.sin(14*z + 7*y) * Math.cos(8*x + z);
    const radius = size * (tissue + .23 * wells);
    position.setXYZ(i,center.x + x*radius*1.04,center.y + y*radius*.78,center.z + z*radius*.69);
  }
  welded.computeVertexNormals();
  return welded;
}

function limb(origin: Vector3, axis: Vector3, length: number, roll: number) {
  const side = v(-axis.y,axis.x,.21*Math.cos(roll));
  const curve = .40*Math.sin(roll+.94);
  const tip = origin.clone().addScaledVector(axis,length).addScaledVector(side,curve*1.2).add(v(0,0,-.24));
  return bezier(origin,origin.clone().addScaledVector(axis,length*.35).addScaledVector(side,-curve*.61),
    tip.clone().addScaledVector(axis,-length*.31).addScaledVector(side,curve*.93),tip);
}

export function neuralEnvironment(palette: Palette, quality: Quality, spectrum: Spectrum) {
  const group = new Group();
  const random = randomSequence(8441);
  const bodies: BufferGeometry[] = [];
  const roots: BufferGeometry[] = [];
  const branches: BufferGeometry[] = [];
  const tangles: BufferGeometry[] = [];
  const routes: { first: Curve<Vector3>; second?: Curve<Vector3>; portion: number; phase: number }[] = [];
  const clock = { value: new Vector4() };
  const flesh = bendMaterial(translucent(microSurface(new MeshPhysicalMaterial({
    color: 0x918cca, roughness: .32, metalness: .08, envMapIntensity: .68, side: DoubleSide,
    clearcoat: .39, clearcoatRoughness: .33, sheen: .36, sheenRoughness: .43,
  }))), clock,'neural',spectrum);
  const mantle = bendMaterial(translucent(palette.fiber.clone()),clock,'neural',spectrum);
  mantle.color.setHex(0x7c85ac);
  mantle.metalness = .03;
  mantle.envMapIntensity = .63;
  const strandMaterial = bendMaterial(translucent(palette.fiber.clone()),clock,'neural',spectrum);
  strandMaterial.color.setHex(0x8883b3);
  strandMaterial.emissiveIntensity = .14;

  for (const [i,point] of station.entries()) {
    const base = v(point[0],point[1],point[2]);
    const size = [.72,.46,.54,.47,.62,.42,.39][i];
    const axes = Array.from({length:5},(_,j)=>{
      const angle = j * TAU / 5 + .31 * i + random() * .23;
      return v(Math.cos(angle),.88 * Math.sin(angle),.42*(random()-.48)).normalize();
    });
    const sculptureDetail = i === 0 || i === 2 ? (quality.detail >= 27 ? 9 : 6) : (quality.detail >= 27 ? 6 : 4);
    bodies.push(sculptSoma(base,size,axes,1.78*i,sculptureDetail));
    for (const [j,direction] of axes.entries()) {
      const start = base.clone().addScaledVector(direction,size*.69);
      const path = limb(start,direction,.92+random()*1.35,i+j*.7);
      const r = (t: number) => .006 + (.064 + size * .14) * (1-t)**2.15;
      roots.push(ribbon(path, 35, 12, r, (t)=>r(t)*(.66 + .14*Math.sin(t*6))));
      for (let k=0;k<3;k++) {
        const portion = .44 + k*.204;
        const fork = path.getPointAt(portion);
        const angle = j * TAU/5 + (k-1)*.73 + .31*i;
        const second = limb(fork,v(Math.cos(angle),Math.sin(angle),-.67-.26*random()).normalize(),.52+random()*.95,j+k+i);
        branches.push(ribbon(second, 23, 8, (t)=>.002+.037*(1-t)**1.6, (t)=>.002+.027*(1-t)**1.5));
        if ((i+j+k)%3===0) routes.push({first:path,second,portion,phase:random()});
        for (let m=0;m<(quality.detail >=27?4:2);m++) {
          const baseTip=second.getPointAt(.56+m*.106);
          const tip=baseTip.clone().add(v(.51*Math.cos(angle+m*.62),.49*Math.sin(angle-m*.54),-.30-random()*.68));
          const tertiary = spline(baseTip,baseTip.clone().lerp(tip,.47).add(v(.07,-.10,.06)),tip);
          tangles.push(ribbon(tertiary, 12, 6,(t)=>.0007+.0080*(1-t),.0034));
        }
      }
    }
    if (i < station.length-1) {
      const [x,y,z] = station[i+1];
      const target = v(x,y,z);
      const axon = spline(base,base.clone().lerp(target,.32).add(v(i%2 ? .74 : -.66,.42,-.27)),
        base.clone().lerp(target,.68).add(v(i%2 ? -.24 : .33,-.34,-.58)),target);
      roots.push(ribbon(axon,54,9,(t)=>.012 + .052 * Math.cos(t*Math.PI)**6,(t)=>.009 + .033 * Math.cos(t*Math.PI)**6));
      routes.push({first:axon,portion:1,phase:.17 + i*.141});
    }
  }
  const fringe = new Group();
  group.add(fringe);
  meshOf(group,bodies,flesh);
  meshOf(group,roots,flesh);
  meshOf(group,branches,mantle);
  const terminals = meshOf(fringe,tangles,strandMaterial);
  terminals.frustumCulled = true;
  const sparks = new InstancedMesh(new IcosahedronGeometry(1,1),palette.synapse,routes.length);
  sparks.frustumCulled = false;
  group.add(sparks);
  const object = new Object3D();
  return {
    group,
    update(t: number, p: number, detail: number, presence: number) {
      clock.value.set(t,24.8+18.2*ease(.279,.442,p),.95,.062);
      flesh.sheenColor.copy(spectrum.chromaEdge.value);
      mantle.emissive.copy(spectrum.chromaShadow.value);
      mantle.emissiveIntensity = .16*spectrum.chromaMotion.value.z;
      strandMaterial.emissive.copy(spectrum.chromaEdge.value);
      flesh.opacity = .82 * presence;
      mantle.opacity = .76 * presence;
      strandMaterial.opacity = detail * ease(.247,.279,p)*(1-ease(.421,.472,p))*presence;
      fringe.visible = strandMaterial.opacity > .003;
      sparks.count = Math.ceil(routes.length * detail * (.3+.7*presence));
      for(let i=0;i<sparks.count;i++){
        const route=routes[i];
        const step=(t*(.118 + .027 * route.phase)+route.phase)%1;
        if(!route.second) route.first.getPointAt(step,object.position);
        else if(step<.48) route.first.getPointAt(step/.48*route.portion,object.position);
        else route.second.getPointAt((step-.48)/.52,object.position);
        const phase=object.position.z*.44-t*.57;
        object.position.x+=clock.value.w*.68*Math.sin(phase);
        object.position.y+=clock.value.w*.49*Math.cos(phase*1.37+.8);
        object.scale.setScalar((route.second ? .032 : .043)*Math.sin(step*Math.PI)**2 * (.54+.46*presence));
        object.updateMatrix();
        sparks.setMatrixAt(i,object.matrix);
      }
      sparks.instanceMatrix.needsUpdate=true;
    },
    dispose() { flesh.dispose(); mantle.dispose(); strandMaterial.dispose(); },
  };
}
