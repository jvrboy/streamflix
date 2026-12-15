// Injects the hashed build assets into dist/sw.js so the offline shell precaches them.
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve('dist');
const assetsDir = path.join(dist, 'assets');
const swPath = path.join(dist, 'sw.js');

if (!fs.existsSync(swPath)) {
  console.log('build-sw: no dist/sw.js, skipping');
  process.exit(0);
}

const assets = fs.existsSync(assetsDir)
  ? fs.readdirSync(assetsDir)
    .filter(file => /\.(js|css)$/.test(file))
    .map(file => `/assets/${file}`)
  : [];

let sw = fs.readFileSync(swPath, 'utf8');
const assignment = `self.__PRECACHE__ = ${JSON.stringify(assets)};`;
sw = /self\.__PRECACHE__ = [^;]*;/.test(sw)
  ? sw.replace(/self\.__PRECACHE__ = [^;]*;/, assignment)
  : `${assignment}\n${sw}`;
fs.writeFileSync(swPath, sw);
console.log(`build-sw: precaching ${assets.length} asset(s)`);
