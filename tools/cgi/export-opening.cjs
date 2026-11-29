// Sample the same camera spline and aperture pose used by the live renderer.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { Group, Matrix4, PerspectiveCamera } = require('three');

const modules = new Map();
function load(name) {
  if (modules.has(name)) return modules.get(name).exports;
  const filename = path.resolve(__dirname, '../../src/experience', name + '.ts');
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const entry = { exports: {} };
  modules.set(name, entry);
  new Function('require', 'module', 'exports', code)(
    (id) => id.startsWith('./') ? load(id.slice(2)) : require(id), entry, entry.exports,
  );
  return entry.exports;
}

const { placeCamera } = load('camera');
const { openingPose } = load('opening-motion');
const { helixPoint } = load('geometry');
const aspect = 16 / 10;
const width = 960;
const height = 600;
const progress = [0, .014, .024, .031, .036, .041, .045, .049, .052, .055, .058, .062, .066, .070];
const camera = new PerspectiveCamera(32, aspect, .038, 45);
const group = new Group();
const bands = [new Group(), new Group()];
group.add(...bands);

const frames = progress.map((p, index) => {
  placeCamera(camera, p, 0, 0, false);
  camera.updateMatrixWorld(true);
  const { aperture, crownYaw, heelPitch, heelOffset, restPitch, restYaw } = openingPose(p);
  group.rotation.set(restPitch, restYaw, 0);
  bands[0].rotation.y = crownYaw;
  bands[1].rotation.x = heelPitch;
  bands[1].position.set(...heelOffset);
  group.updateMatrixWorld(true);
  const projection = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  return {
    p, index, aperture,
    camera: {
      position: camera.position.toArray(), quaternion: camera.quaternion.toArray(),
      fov: camera.fov, focalLength: camera.getFocalLength(), aspect, near: camera.near, far: camera.far,
    },
    bands: bands.map((band) => ({
      model: band.matrixWorld.toArray(),
      clip: projection.clone().multiply(band.matrixWorld).toArray(),
      eye: band.worldToLocal(camera.position.clone()).toArray(),
    })),
  };
});
const target = process.argv[2];
if (!target) throw new Error('Pass the opening camera export path.');
fs.mkdirSync(path.dirname(path.resolve(target)), { recursive: true });
const rails = Array.from({ length: 513 }, (_, i) => (
  [helixPoint(i / 512), helixPoint(i / 512, 1)].map((point) => point.toArray())
));
fs.writeFileSync(target, JSON.stringify({ width, height, frames, rails }));
