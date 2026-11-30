import {
  Box3, BufferGeometry, Float32BufferAttribute, Group, Matrix3, Matrix4, Mesh, MeshPhysicalMaterial,
  MeshStandardMaterial, Sphere, Vector3,
} from 'three';
import { basePath } from '../components/content';
import { livingHelix, satin, translucent, type HelixMotion } from './materials';
import type { Spectrum } from './spectrum';
import { yieldPreparation } from './prewarm';

export type OpeningQuality = 'studio' | 'compact';

export async function readModel(name: string, folder: 'opening' | 'universe' = 'opening') {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/libs/meshopt_decoder.module.js'),
  ]);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const directory = `${basePath}/cgi/${folder}/`;
  const url = `${directory}${name}.glb`;
  let scene: Group;
  if (folder==='universe') {
    const response=await fetch(url);
    if (!response.ok) throw new Error(`BFit asset ${name} returned ${response.status}`);
    const data=await response.arrayBuffer();
    const start=performance.now();
    ({scene}=await loader.parseAsync(data,directory));
    performance.measure(`bfit:${name}:parse-and-meshopt`,{start,end:performance.now()});
  } else ({scene}=await loader.loadAsync(url));
  scene.updateMatrixWorld(true);
  const meshes: Mesh[] = [];
  scene.traverse((object) => {
    if (object instanceof Mesh) meshes.push(object);
  });
  return meshes;
}

// The decode transform belongs in the vertices so projection and deformation use scene units.
export async function stageGeometry(mesh: Mesh) {
  const geometry = mesh.geometry;
  const point = new Vector3();
  const direction = new Matrix3().getNormalMatrix(mesh.matrixWorld);
  const vectorBasis = new Matrix3().setFromMatrix4(mesh.matrixWorld);
  const normalRotation = new Matrix3().setFromMatrix4(new Matrix4().extractRotation(mesh.matrixWorld));
  const positions = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  const position = new Float32Array(positions.count * 3);
  const normal = new Float32Array(normals.count * 3);
  let slice = performance.now();
  for (let i = 0; i < positions.count; i++) {
    if (i && (i & 4095) === 0 && performance.now() - slice > 3.5) {
      await yieldPreparation();
      slice = performance.now();
    }
    point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld).toArray(position, i * 3);
    point.fromBufferAttribute(normals, i).applyMatrix3(direction).normalize().toArray(normal, i * 3);
  }
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  for (const type of ['position', 'normal'] as const) {
    const morphs = geometry.morphAttributes[type];
    if (!morphs) continue;
    for (const [index,attribute] of morphs.entries()) {
      const values = new Float32Array(attribute.count * 3);
      for (let i = 0; i < attribute.count; i++) {
        if (i && (i & 4095) === 0 && performance.now() - slice > 3.5) {
          await yieldPreparation();
          slice = performance.now();
        }
        point.fromBufferAttribute(attribute, i).applyMatrix3(type === 'position' ? vectorBasis : normalRotation);
        point.toArray(values, i * 3);
      }
      const morph = new Float32BufferAttribute(values, 3);
      morph.name = attribute.name;
      morphs[index] = morph;
    }
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export async function loadOpeningLogo(quality: OpeningQuality) {
  const meshes = await readModel(`logo-${quality}`);
  const ordered = ['Crown', 'Heel'].map((name) => meshes.find((mesh) => mesh.name === name));
  const materials = new Set(meshes.flatMap((mesh) => mesh.material));
  materials.forEach((material) => material.dispose());
  if (!ordered.every((mesh) => mesh?.geometry.morphAttributes.position?.length === 1)) {
    meshes.forEach((mesh) => mesh.geometry.dispose());
    throw new Error('The opening mesh must have both foil bands and their Aperture pose.');
  }
  const geometry: BufferGeometry[] = [];
  for (const mesh of ordered) geometry.push(await stageGeometry(mesh!));
  return geometry;
}

function depthSlabs(source: BufferGeometry) {
  const index = source.getIndex();
  if (!index) return [source];
  const position = source.getAttribute('position');
  const triangles = new Map<number, number[]>();
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
    const slab = Math.floor(-(position.getZ(a) + position.getZ(b) + position.getZ(c)) / 15.6);
    let faces = triangles.get(slab);
    if (!faces) triangles.set(slab, faces = []);
    faces.push(a, b, c);
  }
  const slabs = [];
  const point = new Vector3();
  for (const faces of triangles.values()) {
    const geometry = new BufferGeometry();
    const bounds = new Box3();
    for (const name of Object.keys(source.attributes)) geometry.setAttribute(name, source.getAttribute(name));
    geometry.setIndex(faces);
    for (const id of faces) bounds.expandByPoint(point.fromBufferAttribute(position, id));
    geometry.boundingBox = bounds.expandByScalar(.32);
    geometry.boundingSphere = bounds.getBoundingSphere(new Sphere());
    slabs.push(geometry);
  }
  source.dispose();
  return slabs;
}

export async function loadOpeningDNA(motion: HelixMotion, spectrum: Spectrum) {
  const meshes = await readModel('body','universe');
  const originals = new Set(meshes.flatMap((mesh) => mesh.material));
  const group = new Group();
  const parts: { mesh: Mesh<BufferGeometry, MeshPhysicalMaterial>; start: number; reach: { value: number } }[] = [];
  const finishes = new Map<MeshPhysicalMaterial, number>();
  const light = { value: .50 };
  const growth = { value: 0 };
  const ligatureGrowth = { value: -5 };
  for (const mesh of meshes) {
    if (!(mesh.material instanceof MeshStandardMaterial)) {
      mesh.geometry.dispose();
      continue;
    }
    const veil = mesh.material.name === 'Helix silk';
    const foil = mesh.material.name === 'Helix membrane';
    const ligature = mesh.material.name === 'Molecular links';
    const geometry = await stageGeometry(mesh);
    const material = livingHelix(translucent(satin(new MeshPhysicalMaterial({
      color: mesh.material.color, emissive: mesh.material.emissive, emissiveIntensity: mesh.material.emissiveIntensity,
      metalness: foil ? .15 : .073,
      roughness: foil ? .29 : .32,
      clearcoat: foil ? .33 : .21,
      clearcoatRoughness: .35,
      envMapIntensity: foil ? .91 : .56,
    }))), motion, foil ? .62 : .44, spectrum, light, ligature ? ligatureGrowth : growth, !!geometry.getAttribute('_dna_center'));
    finishes.set(material, veil ? .66 : foil ? .86 : .72);
    for (const slab of depthSlabs(geometry)) {
      const part = new Mesh(slab, material);
      part.renderOrder = foil ? 3 : veil ? 4 : 2;
      parts.push({ mesh: part, start: -(slab.boundingBox?.max.z ?? 0), reach: ligature ? ligatureGrowth : growth });
      group.add(part);
    }
  }
  originals.forEach((material) => material.dispose());
  return {
    group, light, growth, ligatureGrowth,
    updateVisibility(presence: number) {
      for (const { mesh, start, reach } of parts) mesh.visible = reach.value + .07 >= start;
      for (const [material, weight] of finishes) material.opacity = weight * presence;
    },
    dispose() {
      for (const { mesh } of parts) mesh.geometry.dispose();
      for (const material of finishes.keys()) material.dispose();
    },
  };
}
