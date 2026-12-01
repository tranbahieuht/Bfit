import {
  BufferGeometry, DataTexture, DoubleSide, Float32BufferAttribute, FloatType, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial,
  Points, RGBAFormat, ShaderMaterial, Vector2, Vector4, type Scene,
} from 'three';
import { ease } from './camera';
import { bendMaterial, tissueFlow, tissueRates, type MotionUniform } from './kinetic-material';
import { spectralCoat, translucent } from './materials';
import { readModel, stageGeometry } from './opening-assets';
import type { journeyAssets, SubjectName, Tracks } from './journey-assets';
import { spectralUniforms, type Spectrum } from './spectrum';

const cues = [
  { name: 'mind', start: .216, end: .510, family: 'neural', focal: 30.1, amplitude: .092, pace: .118 },
  { name: 'time', start: .364, end: .656, family: 'time', focal: 45.7, amplitude: .064, pace: .082 },
  { name: 'bana', start: .528, end: .804, family: 'core', focal: 58.6, amplitude: .092, pace: .103 },
] as const;
type Cue = typeof cues[number];

function photons(tracks: Tracks, spectrum: Spectrum, cue: Cue, surfaceMotion: MotionUniform, growth: {value:number}) {
  const width = Math.max(1, ...tracks.map((path) => path.length));
  const height = Math.max(1, tracks.length);
  const samples = new Float32Array(width * height * 4);
  const paths = new Float32Array(tracks.length * 2);
  for (const [i,path] of tracks.entries()) {
    paths.set([i,path.length-1],i*2);
    path.forEach((point,j)=>samples.set(point,(i*width+j)*4));
  }
  const table = new DataTexture(samples,width,height,RGBAFormat,FloatType);
  table.needsUpdate = true;
  const geometry = new BufferGeometry()
    .setAttribute('position',new Float32BufferAttribute(new Float32Array(tracks.length*3),3))
    .setAttribute('path',new Float32BufferAttribute(paths,2));
  const rates = tissueRates[cue.family].map((value)=>value.toFixed(2)).join(',');
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {...spectrum, ratio: {value:1}, presence: {value:0}, surfaceMotion, growth,
      paths: {value:table}, size: {value:new Vector2(width,height)}},
    vertexShader: /* glsl */`
      uniform float ratio,presence,growth;
      uniform vec4 surfaceMotion;
      uniform sampler2D paths;
      uniform vec2 size;
      attribute vec2 path;
      varying float signal;
      ${tissueFlow}
      void main() {
        float time=surfaceMotion.x;
        float row=(path.x+.5)/size.y;
        float pulse=fract(time*(${cue.pace.toFixed(3)}+.004*mod(path.x,5.0))+.236*path.x);
        float step=pulse*path.y;
        vec3 a=texture2D(paths,vec2((floor(step)+.5)/size.x,row)).xyz;
        vec3 b=texture2D(paths,vec2((ceil(step)+.5)/size.x,row)).xyz;
        vec3 point=mix(a,b,fract(step));
        ${cue.name==='bana'?'point.x=1.12+(point.x-1.12)*growth; point.z=-58.6+(point.z+58.6)*growth;':''}
        point.xy+=tissueBend(point.z,time,vec2(${rates}),surfaceMotion.w);
        vec4 eye=modelViewMatrix*vec4(point,1.0);
        float depth=-eye.z;
        float pulseLight=sin(3.14159*pulse);
        signal=presence*pulseLight*pulseLight*smoothstep(.18,1.1,depth)*(1.0-smoothstep(13.,23.,depth));
        gl_PointSize=ratio*clamp(39./max(1.,depth),1.4,6.3);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: /* glsl */`
      ${spectralUniforms}
      varying float signal;
      void main() {
        vec2 p=(gl_PointCoord-.5)*2.0;
        float field=dot(p,p);
        float fade=exp(-field*4.4)*(1.0-smoothstep(.43,1.0,field));
        gl_FragColor=vec4(mix(chromaEdge,chromaLight,.30+.52*fade),fade*signal*.83);
        #include <colorspace_fragment>
      }`,
  });
  const points = new Points(geometry,material);
  points.frustumCulled = false;
  points.renderOrder = 8;
  return {
    points, table,
    update(detail: number, ratio: number, presence: number) {
      material.uniforms.ratio.value = ratio;
      material.uniforms.presence.value = presence;
      geometry.setDrawRange(0,Math.ceil(tracks.length*detail));
    },
    dispose() {geometry.dispose(); material.dispose(); table.dispose();},
  };
}

async function stageSubject(cue: Cue, meshes: Mesh[], tracks: Tracks, spectrum: Spectrum, signal: AbortSignal) {
  const group = new Group();
  group.name = `Living Canvas / ${cue.name}`;
  const originals = new Set(meshes.flatMap((mesh)=>mesh.material));
  const motion = {value:new Vector4()};
  const growth = {value:1};
  const glow = photons(tracks,spectrum,cue,motion,growth);
  const surfaces: { mesh: Mesh; material: MeshPhysicalMaterial; opacity: number; detail: boolean }[]=[];
  try {
    for(const source of meshes) {
      if (!(source.material instanceof MeshStandardMaterial)
        || /excitation|pulse|axon light|aperture reflections|quiet signal/i.test(source.material.name)) {
        source.geometry.dispose();
        continue;
      }
      const authored = source.material;
      const detail = /branching filaments|luminous silk|Drawn platinum edge/i.test(authored.name);
      const inner = /cell interior|guiding spine/i.test(authored.name);
      const shape = await stageGeometry(source, signal);
      if (shape.boundingSphere) shape.boundingSphere.radius+=.31;
      const material = translucent(new MeshPhysicalMaterial({
        color: authored.color, emissive: authored.emissive, emissiveIntensity: authored.emissiveIntensity*(inner?3.55:1.21),
        roughness: authored.roughness+.035, metalness: cue.name==='time' && !detail ? .40 : Math.min(.31,authored.metalness),
        clearcoat: detail ? .11 : .43, clearcoatRoughness: .25, side: DoubleSide,
        envMapIntensity: detail ? .70 : 1.14, specularIntensity: .94,
      }));
      bendMaterial(material,motion,cue.family,spectrum);
      if (!detail && cue.name!=='mind') spectralCoat(material,spectrum,cue.name==='time'?'time':'glass');
      if (cue.name==='bana' || !detail && !inner) {
        const base=material.onBeforeCompile;
        const key=material.customProgramCacheKey();
        const folding = cue.name==='bana';
        material.customProgramCacheKey=()=>key+(folding?'-opening':'-membrane')+(detail||inner?'-interior':'-shell');
        material.onBeforeCompile=(shader,renderer)=>{
          base(shader,renderer);
          if(folding) {
            shader.uniforms.banaReach=growth;
            shader.vertexShader=shader.vertexShader.replace('#include <common>',
              '#include <common>\nuniform float banaReach;')
              .replace('#include <morphtarget_vertex>', `#include <morphtarget_vertex>
                transformed.x=1.12+(transformed.x-1.12)*banaReach;
                transformed.z=-58.6+(transformed.z+58.6)*banaReach;`);
          }
          if(!detail&&!inner) shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
            float viewAngle=clamp(abs(dot(normal,normalize(vViewPosition))),0.0,1.0);
            float rim=(1.0-viewAngle)*(1.0-viewAngle);
            diffuseColor.a*=${cue.name==='time'?'.74+.26*rim':'.59+.41*rim'};
            #include <opaque_fragment>`);
        };
      }
      const mesh=new Mesh(shape,material);
      mesh.renderOrder=inner ? 2 : detail ? 5 : 3;
      surfaces.push({mesh,material,opacity:inner ? .85 : detail ? .86 : cue.name==='bana' ? .79 : .88,detail});
      group.add(mesh);
    }
  } catch (error) {
    for (const source of meshes) source.geometry.dispose();
    for (const { material } of surfaces) material.dispose();
    glow.dispose();
    throw error;
  } finally {
    for (const material of originals) material.dispose();
  }
  group.add(glow.points);
  return {
    group, texture: glow.table,
    update(time: number, progress: number, detail: number, ratio: number) {
      const reveal=ease(cue.start,cue.start+.042,progress)*(1-ease(cue.end-.075,cue.end,progress));
      growth.value=.45+.55*ease(.531,.633,progress);
      const wave = 1.36*Math.sin(time*.47) + .41*Math.sin(time*.193+1.9);
      motion.value.set(time,cue.focal+wave,1.16,cue.amplitude);
      for(const node of surfaces) {
        node.material.opacity=node.opacity*reveal*(node.detail ? .48+.52*detail : 1);
        node.mesh.visible=node.material.opacity>.005;
      }
      glow.update(detail,ratio,reveal);
    },
    dispose() {
      group.removeFromParent();
      for(const entry of surfaces) {entry.mesh.geometry.dispose(); entry.material.dispose();}
      glow.dispose();
    },
  };
}

export function spatialAssets(scene: Scene, spectrum: Spectrum) {
  type Subject = Awaited<ReturnType<typeof stageSubject>>;
  const subjects: Partial<Record<SubjectName, Subject>> = {};
  const live = { mind: false, time: false, bana: false };
  const ready = { mind: false, time: false, bana: false };
  const state = { live, ready };
  return {
    async prepare(name: SubjectName, loader: ReturnType<typeof journeyAssets>, signal: AbortSignal) {
      const cue = cues.find((entry) => entry.name === name)!;
      // Fetch the mesh and signal data together. Resolve tracks before taking the mesh decode slot.
      const tracks = loader.tracks(name);
      const subject = await loader.model(name, async (data) =>
        stageSubject(cue, await readModel(name, data, loader.modules), await tracks ?? [], spectrum, signal), tracks);
      if (!subject) return;
      if (signal.aborted) return subject.dispose();
      subjects[name] = subject;
      ready[name] = true;
      subject.group.visible = false;
      scene.add(subject.group);
    },
    textures() {
      return Object.values(subjects).map(({ texture }) => texture);
    },
    update(time: number, progress: number, detail: number, ratio: number) {
      for (const cue of cues) {
        const subject = subjects[cue.name];
        const visible = Boolean(subject && progress > cue.start && progress < cue.end);
        live[cue.name] = visible;
        if (subject) {
          subject.group.visible = visible;
          if (visible) subject.update(time, progress, detail, ratio);
        }
      }
      return state;
    },
    dispose() {
      for (const subject of Object.values(subjects)) subject.dispose();
    },
  };
}
