import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial,
  Points, ShaderMaterial, Vector4, type PerspectiveCamera, type Scene, type WebGLRenderer,
} from 'three';
import { basePath } from '../components/content';
import { ease } from './camera';
import { bendMaterial } from './kinetic-material';
import { spectralCoat, translucent } from './materials';
import { readModel, stageGeometry } from './opening-assets';
import { spectralUniforms, type Spectrum } from './spectrum';

const cues = [
  { name: 'mind', prepare: .065, start: .216, end: .546, family: 'neural', focal: 30.1, speed: .44 },
  { name: 'time', prepare: .214, start: .364, end: .656, family: 'time', focal: 45.7, speed: .64 },
  { name: 'bana', prepare: .361, start: .528, end: .804, family: 'core', focal: 58.6, speed: 1.8 },
] as const;
type Cue = typeof cues[number];
type Name = Cue['name'];
type Tracks = [number, number, number][][];

function photons(tracks: Tracks, spectrum: Spectrum) {
  const positions = new Float32BufferAttribute(new Float32Array(tracks.length*3),3);
  const exposure = new Float32BufferAttribute(new Float32Array(tracks.length),1);
  const geometry = new BufferGeometry().setAttribute('position',positions).setAttribute('exposure',exposure);
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {...spectrum, ratio: {value:1}},
    vertexShader: /* glsl */`
      uniform float ratio;
      attribute float exposure;
      varying float signal;
      void main() {
        vec4 eye=modelViewMatrix*vec4(position,1.0);
        float depth=-eye.z;
        signal=exposure*smoothstep(.18,1.1,depth)*(1.0-smoothstep(13.,23.,depth));
        gl_PointSize=ratio*clamp(32./max(1.,depth),1.4,6.3);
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
    points,
    update(time: number, rate: number, amplitude: number, growth: number, cue: Cue, detail: number, ratio: number) {
      const count = Math.ceil(tracks.length*detail);
      material.uniforms.ratio.value=ratio;
      geometry.setDrawRange(0,count);
      for(let i=0;i<count;i++) {
        const path=tracks[i];
        const pulse=(time*(rate+.005*(i%5))+.236*i)%1;
        const index=pulse*(path.length-1);
        const a=path[Math.floor(index)], b=path[Math.ceil(index)];
        const blend=index%1;
        let x=a[0]+(b[0]-a[0])*blend, y=a[1]+(b[1]-a[1])*blend;
        let z=a[2]+(b[2]-a[2])*blend;
        if(cue.name==='bana') {
          x=1.12+(x-1.12)*growth;
          z=-58.6+(z+58.6)*growth;
        }
        const phase=z*cue.speed-time*.57;
        x+=amplitude*.68*Math.sin(phase);
        y+=amplitude*.49*Math.cos(phase*1.37+.8);
        positions.setXYZ(i,x,y,z);
        exposure.setX(i,Math.sin(pulse*Math.PI)**2);
      }
      positions.needsUpdate=exposure.needsUpdate=true;
    },
    dispose() {geometry.dispose(); material.dispose();},
  };
}

async function loadSubject(cue: Cue, spectrum: Spectrum) {
  const [meshes, tracks] = await Promise.all([
    readModel(cue.name,'universe'),
    fetch(`${basePath}/cgi/universe/${cue.name}-tracks.json`).then(async (response) => {
      if (!response.ok) return [];
      return await response.json() as Tracks;
    }).catch(()=>[] as Tracks),
  ]);
  const group = new Group();
  group.name = `Rebirth / ${cue.name}`;
  const originals = new Set(meshes.flatMap((mesh)=>mesh.material));
  const motion = {value:new Vector4()};
  const growth = {value:1};
  const glow = photons(tracks,spectrum);
  const surfaces: { mesh: Mesh; material: MeshPhysicalMaterial; opacity: number; detail: boolean }[]=[];
  for(const source of meshes) {
    if (!(source.material instanceof MeshStandardMaterial)
      || /excitation|pulse|axon light|aperture reflections|quiet signal/i.test(source.material.name)) {
      source.geometry.dispose();
      continue;
    }
    const authored = source.material;
    const detail = /branching filaments|luminous silk|Drawn platinum edge/i.test(authored.name);
    const inner = /cell interior|guiding spine/i.test(authored.name);
    const shape = stageGeometry(source);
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
          diffuseColor.a*=.59+.41*rim;
          #include <opaque_fragment>`);
      };
    }
    const mesh=new Mesh(shape,material);
    mesh.renderOrder=inner ? 2 : detail ? 5 : 3;
    surfaces.push({mesh,material,opacity:inner ? .85 : detail ? .86 : cue.name==='bana' ? .79 : .88,detail});
    group.add(mesh);
  }
  group.add(glow.points);
  for(const material of originals)material.dispose();
  return {
    group,
    update(time: number, progress: number, detail: number, ratio: number) {
      const reveal=ease(cue.start,cue.start+.042,progress)*(1-ease(cue.end-.075,cue.end,progress));
      const amplitude=cue.name==='bana' ? .062 : cue.name==='time' ? .020 : .047;
      growth.value=.45+.55*ease(.531,.633,progress);
      motion.value.set(time,cue.focal+1.25*Math.sin(time*.48),.94,amplitude);
      for(const node of surfaces) {
        node.material.opacity=node.opacity*reveal*(node.detail ? .48+.52*detail : 1);
        node.mesh.visible=node.material.opacity>.005;
      }
      glow.update(time,.121,amplitude,growth.value,cue,detail,ratio);
    },
    dispose() {
      group.removeFromParent();
      for(const entry of surfaces) {entry.mesh.geometry.dispose(); entry.material.dispose();}
      glow.dispose();
    },
  };
}

export function spatialAssets(renderer: WebGLRenderer, camera: PerspectiveCamera, scene: Scene,
  spectrum: Spectrum, invalidate: () => void) {
  type Subject=Awaited<ReturnType<typeof loadSubject>>;
  const subjects: Partial<Record<Name,Subject>> = {};
  const started=new Set<Name>();
  const live={mind:false,time:false,bana:false};
  let disposed=false;
  return {
    update(time: number, progress: number, detail: number, ratio: number) {
      for(const cue of cues) {
        if (!started.has(cue.name) && progress>=cue.prepare && progress<cue.end+.07) {
          started.add(cue.name);
          const start=performance.now();
          void loadSubject(cue,spectrum).then(async (subject)=>{
            if (disposed) {subject.dispose();return;}
            performance.measure(`bfit:${cue.name}:load-and-decode`,{start,end:performance.now()});
            const linked=performance.now();
            try {
              await renderer.compileAsync(subject.group,camera,scene);
              if (disposed) {subject.dispose();return;}
              performance.measure(`bfit:${cue.name}:compile`,{start:linked,end:performance.now()});
              subject.group.visible=false;
              subjects[cue.name]=subject;
              scene.add(subject.group);
              invalidate();
            } catch {subject.dispose();}
          }).catch(()=>{});
        }
        const subject=subjects[cue.name];
        const visible=progress>cue.start && progress<cue.end;
        live[cue.name]=Boolean(subject && visible);
        if(subject) {
          subject.group.visible=visible;
          if(visible)subject.update(time,progress,detail,ratio);
        }
      }
      return live;
    },
    dispose(){disposed=true; for(const subject of Object.values(subjects))subject.dispose();},
  };
}
