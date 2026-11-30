import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, ShaderMaterial } from 'three';
import { ease } from './camera';
import { spline, v } from './geometry';
import { spectralUniforms, type Spectrum } from './spectrum';
import type { CosmicQuality } from './cosmic-controls';

const banks = [
  // Center x/y/z, size, inclination, exposure window, strength, role.
  [0,-.91,-8.5,1.20,.31,0,.014,.068,.128,.70,0],
  [-3.24,1.14,1.1,.78,-.45,0,.019,.048,.091,.45,1],
  [1.14,1.05,-13.7,.92,.47,.065,.105,.210,.274,.83,0],
  [1.35,-.03,-22.4,.76,-.20,.146,.196,.264,.329,.59,1],
  [-.81,.82,-33.4,1.04,-.29,.226,.287,.417,.481,.90,0],
  [1.84,-.71,-45.7,1.07,.17,.365,.440,.529,.614,.96,0],
  [-1.4,1.1,-39.4,.68,.59,.382,.441,.501,.561,.50,1],
  [1.14,.81,-60.2,.87,-.55,.545,.605,.704,.773,.72,0],
  [1.54,-.31,-90.5,1.02,.31,.807,.888,.953,1,.72,0],
] as const;

function veilGeometry(foreground: boolean) {
  const spine = foreground
    ? spline(v(-5,-.94,-.86),v(-3.4,.71,0),v(-1.36,1.4,-.62),v(.5,1.15,-1.40),v(3.1,2.7,-3.1))
    : spline(v(-7,1.36,-1.20),v(-3.5,-1.68,.61),v(-.40,-1.18,1.22),v(2.3,.19,.15),v(6.9,2.04,-2.4));
  const positions: number[] = [], coordinates: number[] = [], faces: number[] = [];
  const rows = 96, columns = 7;
  for (let i=0;i<=rows;i++) {
    const t=i/rows;
    const center=spine.getPointAt(t);
    const tangent=spine.getTangentAt(t);
    const width=(foreground ? 1.06 : 2.35)*(.15+.85*Math.sin(Math.PI*t)**.58);
    for(let j=0;j<=columns;j++) {
      const u=j/columns, wing=u-.5;
      positions.push(center.x-wing*width*tangent.y,center.y+wing*width*tangent.x,
        center.z+width*(.32*wing+.43*Math.cos(wing*Math.PI+t*4.83)));
      coordinates.push(t,u);
      if(i===rows||j===columns) continue;
      const index=i*(columns+1)+j;
      faces.push(index,index+columns+1,index+1,index+1,index+columns+1,index+columns+2);
    }
  }
  return new BufferGeometry().setAttribute('position',new Float32BufferAttribute(positions,3))
    .setAttribute('uv',new Float32BufferAttribute(coordinates,2)).setIndex(faces);
}

export function atmosphericBanks(spectrum: Spectrum) {
  const group = new Group();
  const shapes = [veilGeometry(false),veilGeometry(true)];
  const uniforms = {...spectrum, phase: {value:0}, strength: {value:0}, grain: {value:0}};
  const material = new ShaderMaterial({
    uniforms,side:DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,toneMapped:false,
    vertexShader: /* glsl */`
      varying vec2 ribbon;
      varying float depth;
      uniform float phase;
      void main() {
        vec3 p=position;
        ribbon=uv;
        float drift=uv.x*8.2-phase*.19;
        p.y+=.133*sin(drift)+.072*cos(uv.x*17.0+phase*.091);
        p.z+=.14*sin(drift*.69+uv.y*1.95);
        vec4 eye=modelViewMatrix*vec4(p,1.0);
        depth=-eye.z;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 ribbon;
      varying float depth;
      uniform float phase,strength,grain;
      ${spectralUniforms}
      float cloud(vec2 p) {
        return .56*sin(p.x+sin(p.y*.83))+.31*cos(p.x*1.94-p.y*.62)+.13*sin(3.16*p.x+p.y);
      }
      void main() {
        float x=ribbon.x,y=ribbon.y;
        float envelope=sin(x*3.14159) * sin(y*3.14159);
        float drift=phase*.103;
        float eddy=cloud(vec2(18.7*x-drift,7.6*y)+grain*2.3);
        float fine=cloud(vec2(30.6*x+eddy*2.1-drift*.58,15.5*y+eddy*.49));
        float current=y-(.55+.16*sin(7.7*x-drift)+.106*eddy);
        float crest=exp(-current*current*38.0);
        float shadow=smoothstep(-.59,.87,.76*eddy+.34*fine);
        float cap=smoothstep(.1,2.9,depth)*(1.0-.81*smoothstep(15.,36.,depth));
        float alpha=strength*envelope*envelope*cap*(.095+.395*shadow)*(.51+.49*crest);
        vec3 color=mix(chromaBody,chromaEdge,.25+.58*crest);
        color=mix(color,chromaLight,.17+.34*max(0.,fine)*crest);
        gl_FragColor=vec4(color,alpha);
        #include <colorspace_fragment>
      }`,
  });
  const pieces = banks.map(([x,y,z,scale,roll,start,full,after,end,strength,near],i) => {
    const mesh=new Mesh(shapes[near],material);
    mesh.position.set(x,y,z);
    mesh.scale.setScalar(scale);
    mesh.rotation.z=roll;
    mesh.visible=false;
    mesh.renderOrder=-8+i*.01;
    const bank={mesh,near,start,full,after,end,strength,envelope:0};
    mesh.onBeforeRender=()=>{
      uniforms.strength.value=bank.envelope;
      uniforms.grain.value=i*.57;
      material.uniformsNeedUpdate=true;
    };
    group.add(mesh);
    return bank;
  });
  let level = 1;
  let nearWeight = 1;
  let elapsed = -1;
  return {
    group,
    resize(mode: CosmicQuality) { level = mode.name === 'high' ? 1 : mode.name === 'balanced' ? .64 : 0; },
    update(time: number, progress: number, entrance: number) {
      nearWeight += (level-nearWeight)*-Math.expm1(-Math.min(.05,Math.max(.001,time-elapsed))/.38);
      elapsed=time;
      uniforms.phase.value=time;
      for(const bank of pieces) {
        const opening = bank.start === 0 ? .70+.30*ease(0,.02,progress) : ease(bank.start,bank.full,progress);
        bank.envelope=opening*(1-ease(bank.after,bank.end,progress))*bank.strength*entrance*(bank.near?nearWeight:1);
        bank.mesh.visible=bank.envelope>.007;
      }
    },
    dispose() { group.removeFromParent(); shapes.forEach((geometry)=>geometry.dispose()); material.dispose(); },
  };
}
