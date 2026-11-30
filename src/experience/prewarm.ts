import { Mesh, Points, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';

export function yieldPreparation() {
  return new Promise<void>((resolve) => {
    if (window.requestIdleCallback) window.requestIdleCallback(() => resolve(), { timeout: 120 });
    else window.setTimeout(resolve, 0);
  });
}

export async function warmPrograms(
  renderer: WebGLRenderer, camera: PerspectiveCamera, scene: Scene, root: Object3D, stopped: () => boolean,
) {
  const variants = new Map<string, Mesh | Points>();
  root.traverse((object) => {
    if (!(object instanceof Mesh || object instanceof Points)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    const morphs = object.geometry.morphAttributes;
    const key = materials.map((material) => material.id).join(',') +
      ':' + Boolean(morphs.position) + ':' + Boolean(morphs.normal) +
      ':' + Boolean(object.geometry.getAttribute('color')) + ':' + object.type;
    if (!variants.has(key)) variants.set(key, object);
  });
  for (const mesh of variants.values()) {
    await yieldPreparation();
    if (stopped()) return;
    await renderer.compileAsync(mesh, camera, scene);
  }
}
