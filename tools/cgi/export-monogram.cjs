// Sample the approved web silhouette and aperture pose for the Blender model.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const sourcePath = path.resolve(__dirname, '../../src/experience/geometry.ts');
const source = ts.transpileModule(fs.readFileSync(sourcePath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const geometryModule = { exports: {} };
new Function('require', 'module', 'exports', source)(require, geometryModule, geometryModule.exports);

const target = process.argv[2];
if (!target) {
  throw new Error('Pass an output path for the monogram JSON.');
}

const ribbons = geometryModule.exports.logoRibbons(40, true).map((mesh, i) => {
  const foil = mesh.getAttribute('foilCoordinates');
  let sides = 1;
  while (foil.getX(sides) === 0) sides++;
  return {
    name: i === 0 ? 'Crown' : 'Heel',
    sides,
    positions: Array.from(mesh.getAttribute('position').array),
    aperture: Array.from(mesh.morphAttributes.position[0].array),
  };
});
fs.mkdirSync(path.dirname(path.resolve(target)), { recursive: true });
fs.writeFileSync(target, JSON.stringify(ribbons));
