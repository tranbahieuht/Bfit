import { InstancedMesh, Mesh, Points, Vector4, type Camera, type Scene, type WebGLRenderer } from 'three';
import { checkPreparation } from './readiness';

export function yieldPreparation() {
  const scheduler = (globalThis as { scheduler?: { yield(): Promise<void> } }).scheduler;
  return scheduler?.yield() ?? new Promise<void>((resolve) => window.setTimeout(resolve, 0));
}

export function paintWarmup(renderer: WebGLRenderer, scene: Scene, camera: Camera, coverBuffers = false) {
  // Use the covered default framebuffer so Three uses the live tone mapping and output color space.
  const viewport = renderer.getViewport(new Vector4());
  const scissor = renderer.getScissor(new Vector4());
  const scissorTest = renderer.getScissorTest();
  const restore: (() => void)[] = [];
  if (coverBuffers) {
    const ranges = new Set<number>();
    scene.traverse((object) => {
      if (!object.visible) {
        object.visible = true;
        restore.push(() => { object.visible = false; });
      }
      if (object instanceof Mesh || object instanceof Points) {
        const { geometry, frustumCulled } = object;
        object.frustumCulled = false;
        restore.push(() => { object.frustumCulled = frustumCulled; });
        if (!ranges.has(geometry.id)) {
          ranges.add(geometry.id);
          const { start, count } = geometry.drawRange;
          geometry.setDrawRange(0, 3);
          restore.push(() => geometry.setDrawRange(start, count));
        }
        if (object instanceof InstancedMesh) {
          const count = object.count;
          object.count = Math.min(1, count);
          restore.push(() => { object.count = count; });
        }
      }
    });
  }
  try {
    renderer.setViewport(0, 0, 64, 64);
    renderer.setScissor(0, 0, 64, 64);
    renderer.setScissorTest(true);
    renderer.render(scene, camera);
  } finally {
    renderer.setViewport(viewport);
    renderer.setScissor(scissor);
    renderer.setScissorTest(scissorTest);
    for (const undo of restore) undo();
  }
}

export async function waitForGpu(gl: WebGL2RenderingContext, signal: AbortSignal) {
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!fence) throw new Error('BFit could not create a GPU readiness fence');
  gl.flush();
  try {
    for (;;) {
      checkPreparation(signal);
      const state = gl.clientWaitSync(fence, 0, 0);
      if (state === gl.ALREADY_SIGNALED || state === gl.CONDITION_SATISFIED) return;
      if (state === gl.WAIT_FAILED) throw new Error('BFit GPU readiness fence failed');
      await new Promise<void>((resolve) => setTimeout(resolve, 16));
    }
  } finally {
    gl.deleteSync(fence);
  }
}
