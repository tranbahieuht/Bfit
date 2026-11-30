import {
  type BufferGeometry, type Curve, DoubleSide, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh, Mesh, MeshPhysicalMaterial, Object3D,
  Vector3, Vector4,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bezier, foilRibbon, infinityPoint, moebiusRibbon, parametric, ribbon, spline, TAU, timelinePoint, v } from './geometry';
import { bendMaterial } from './kinetic-material';
import { livingField } from './living-field';
import { satin, spectralCoat, type Palette } from './materials';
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
  const band = spectralCoat(bendMaterial(satin(palette.titanium.clone()),wave,'time',spectrum), spectrum, 'time');
  band.color.setHex(0x9e9ea1);
  band.roughness = .284;
  band.envMapIntensity = .93;
  band.clearcoat = .16;
  const edge = bendMaterial(palette.fiber.clone(),wave,'time',spectrum);
  edge.emissiveIntensity = .15;
  edge.envMapIntensity = .93;
  const exitMetal = bendMaterial(edge.clone(),wave,'time',spectrum);
  exitMetal.transparent = true;
  exitMetal.depthWrite = false;
  exitMetal.forceSinglePass = true;
  exitMetal.emissiveIntensity = .04;
  const curve = parametric(timelinePoint);
  const width = (t: number) => .49 + .57*Math.sin(TAU*t + .20)**2 + .07*Math.sin(TAU*t*2);
  const shape=moebiusRibbon(curve,quality.detail*11,quality.sides+19,width);
  group.add(new Mesh(shape,band));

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
    const tip=petal(i % 4).getPointAt((.12 + i*.171)%1).add(v(1.12,.08,-58.6));
    const path=spline(start,v(.06+Math.cos(q)*.82,.38+Math.sin(q)*.56,-49.62),
      v(1.88 + Math.cos(q)*.48,.07+Math.sin(q)*.71,-53.7),tip);
    dust.push(ribbon(path,54,8,(t)=>.005 + .018*Math.sin(Math.PI*t)**1.65,.008,.4));
  }
  const exits = new Group();
  group.add(exits);
  combine(exits,dust,exitMetal);
  return {
    group,
    update(t:number,p:number,detail:number) {
      wave.value.set(t,43.8+2.9*ease(.438,.571,p),1.24,.080);
      edge.emissive.copy(spectrum.chromaEdge.value);
      finish.visible=p>.432 && p<.575 && detail > .6;
      exitMetal.opacity=1-ease(.558,.617,p);
      exits.visible=exitMetal.opacity>.002;
    },
    dispose(){band.dispose();edge.dispose();exitMetal.dispose();},
  };
}

function petal(order: number) {
  const pivot=(order*.76)+.27;
  return parametric((t)=>{
    const a=t*TAU;
    const x=(.82+.13*order)*Math.cos(a)+.27*Math.sin(a*2+.4*order);
    const y=(1.39-.11*order)*Math.sin(a)+.12*Math.cos(a*2+.7);
    const z=(.43+.06*order)*Math.sin(a+.86)+.21*Math.sin(a*2+.53);
    return v(x*Math.cos(pivot)-z*Math.sin(pivot),y+.06*(order-1),x*Math.sin(pivot)+z*Math.cos(pivot));
  });
}

export function banaSculpture(palette: Palette, quality: Quality, spectrum: Spectrum) {
  const group=new Group();
  const wave={value:new Vector4()};
  const surface=spectralCoat(bendMaterial(satin(new MeshPhysicalMaterial({
    color:0xcecece,metalness:.89,roughness:.30,envMapIntensity:1.26,clearcoat:.28,
    clearcoatRoughness:.30,side:DoubleSide,
  })),wave,'core',spectrum), spectrum, 'core');
  const smoked=spectralCoat(bendMaterial(new MeshPhysicalMaterial({
    color:0x5e5f61,metalness:.48,roughness:.32,envMapIntensity:.97,clearcoat:.56,
    clearcoatRoughness:.26,side:DoubleSide,transparent:true,opacity:.44,depthWrite:false,forceSinglePass:true,
  }),wave,'core',spectrum), spectrum, 'glass');
  const silver=bendMaterial(palette.fiber.clone(),wave,'core',spectrum);
  silver.emissiveIntensity=.25;
  const skins:BufferGeometry[]=[];
  const inner:BufferGeometry[]=[];
  const filaments:BufferGeometry[]=[];
  const windings: Curve<Vector3>[]=[];
  for(let i=0;i<4;i++){
    const shape=petal(i);
    windings.push(shape);
    skins.push(foilRibbon(shape,quality.detail*6,quality.sides+16,
      (t)=>.24 + .33*Math.sin(TAU*t + .29*i)**2 + .09*Math.sin(t*TAU*2+.38*i),TAU,true));
    const internal=parametric((t)=>{
      const p=shape.getPoint(t);
      return p.multiplyScalar(.62).add(v(.14*Math.cos(t*TAU*2),0,.12*Math.sin(t*TAU)));
    });
    inner.push(foilRibbon(internal,quality.detail*5,quality.sides+12,
      (t)=>.16+.16*Math.sin(t*TAU+.7)**2,TAU,true));
    for(let j=0;j<(quality.detail>=27?5:3);j++){
      // The small paths spring off one continuous petal and return to the facing one.
      const a=shape.getPoint(.115+j*.166);
      const b=shape.getPoint((.23+j*.166)%1).multiplyScalar(.50);
      const c=petal((i+1)%4).getPoint((.38+j*.166)%1).multiplyScalar(.81);
      const path=bezier(a,a.clone().lerp(b,.78).add(v(.13,-.09,.18)),b,c);
      filaments.push(ribbon(path,34,8,(t)=>.003+.015*Math.sin(Math.PI*t)**2,.008,.4));
      windings.push(path);
    }
  }
  combine(group,skins,surface);
  combine(group,inner,smoked);
  const micro=new Group();
  group.add(micro);
  combine(micro,filaments,silver);
  const field = livingField(quality.detail >= 32, false, spectrum);
  group.add(field.group);
  const signals=new InstancedMesh(new IcosahedronGeometry(1,1),palette.synapse,windings.length);
  signals.frustumCulled=false;
  group.add(signals);
  const mover=new Object3D();
  group.position.set(1.12,.08,-58.6);
  function getPointOnShell(turn:number,destination:Vector3){
    return windings[0].getPointAt(turn,destination);
  }
  return {
    group,
    exit: getPointOnShell,
    resize: field.resize,
    update(t:number,p:number,x:number,y:number,detail:number) {
      const activation=ease(.59,.63,p)*(1-ease(.716,.757,p));
      const gathering=ease(.545,.626,p);
      wave.value.set(t,Math.sin(t*.62)*.72,.76,.085 * activation);
      group.rotation.set(.04+y*.075,.19+(p-.63)*.82+x*.11+.39*(1-gathering),.10+.05*Math.sin(t*.39));
      group.scale.setScalar(.73+.26*gathering+.019*Math.sin(t*.93)*activation+.024*ease(.603,.704,p));
      surface.envMapIntensity = .74 + .50 * gathering;
      smoked.opacity = .18 + .26 * gathering;
      silver.emissive.copy(spectrum.chromaEdge.value).lerp(spectrum.chromaBody.value, .53);
      micro.visible=p>.580 && p<.74 && detail > .6;
      field.update(t, (1.38 + .25 * detail) * ease(.545,.631,p) * (1 - ease(.721,.774,p)), x, y);
      field.group.rotation.set(.10 * Math.sin(t * .21), -.14 + .12 * Math.sin(t * .17), -.10);
      signals.count = Math.ceil(windings.length * detail);
      for(let i=0;i<signals.count;i++){
        const route=windings[i];
        const ratio=(t*(.092+(i%4)*.012)+i*.3819)%1;
        route.getPointAt(ratio,mover.position);
        const phase=mover.position.z*1.8-t*.57;
        mover.position.x+=wave.value.w*.68*Math.sin(phase);
        mover.position.y+=wave.value.w*.49*Math.cos(phase*1.37+.8);
        mover.scale.setScalar(activation * (.012 + (i%3)*.005)*Math.sin(Math.PI*ratio)**2);
        mover.updateMatrix();
        signals.setMatrixAt(i,mover.matrix);
      }
      signals.instanceMatrix.needsUpdate=true;
    },
    dispose(){field.dispose();surface.dispose();smoked.dispose();silver.dispose();},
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
