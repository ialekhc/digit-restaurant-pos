import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const srcRoot = path.dirname(__filename);
const modulesRoot = path.join(srcRoot, 'modules');

const getModuleNames = () =>
  fs
    .readdirSync(modulesRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

const extractRelativeImports = (filePath) => {
  const content = fs.readFileSync(filePath, 'utf8');
  return [...content.matchAll(/from\s+['"](\.[^'"]+)['"]/g)].map((match) => match[1]);
};

test('every bounded module exposes a public index.js entrypoint', () => {
  const modules = getModuleNames();
  assert.ok(modules.length >= 11, 'Expected at least 11 bounded modules');

  for (const mod of modules) {
    const entryPath = path.join(modulesRoot, mod, 'index.js');
    assert.equal(fs.existsSync(entryPath), true, `Module "${mod}" is missing index.js`);
  }
});

test('modules only communicate through another module public index.js or shared kernel', () => {
  const modules = getModuleNames();
  const violations = [];

  for (const mod of modules) {
    const modDir = path.join(modulesRoot, mod);
    const files = fs.readdirSync(modDir).filter((file) => file.endsWith('.js'));

    for (const file of files) {
      const filePath = path.join(modDir, file);
      for (const spec of extractRelativeImports(filePath)) {
        const resolved = path.resolve(modDir, spec);
        const relFromModules = path.relative(modulesRoot, resolved);

        if (!relFromModules.startsWith('..') && !path.isAbsolute(relFromModules)) {
          const [targetMod, ...rest] = relFromModules.split(path.sep);
          if (targetMod && targetMod !== mod) {
            const targetFile = rest.join('/');
            if (targetFile !== 'index.js') {
              violations.push(`${mod}/${file} illegally imports ${spec} (must import ../${targetMod}/index.js)`);
            }
          }
        }
      }
    }
  }

  assert.deepEqual(violations, [], `Cross-module boundary violations:\n${violations.join('\n')}`);
});

test('shared kernel does not depend on any domain module', () => {
  const sharedDirs = ['config', 'database', 'middleware', 'shared', 'utils'];
  const violations = [];

  for (const dirName of sharedDirs) {
    const dirPath = path.join(srcRoot, dirName);
    if (!fs.existsSync(dirPath)) continue;

    const walk = (currentDir) => {
      for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
        const fullPath = path.join(currentDir, entry.name);
        if (entry.isDirectory()) {
          walk(fullPath);
        } else if (entry.name.endsWith('.js')) {
          for (const spec of extractRelativeImports(fullPath)) {
            const resolved = path.resolve(currentDir, spec);
            const relFromModules = path.relative(modulesRoot, resolved);
            if (!relFromModules.startsWith('..') && !path.isAbsolute(relFromModules)) {
              violations.push(`${path.relative(srcRoot, fullPath)} imports from modules (${spec})`);
            }
          }
        }
      }
    };

    walk(dirPath);
  }

  assert.deepEqual(violations, [], `Shared kernel depends on modules:\n${violations.join('\n')}`);
});

test('legacy flat controllers and routes directories have been removed', () => {
  assert.equal(fs.existsSync(path.join(srcRoot, 'controllers')), false);
  assert.equal(fs.existsSync(path.join(srcRoot, 'routes')), false);
});
