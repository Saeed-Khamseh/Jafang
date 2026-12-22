// Build an immutable, versioned shell cache from actual Vite output.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
const root = 'dist';
async function files(dir) {
  const entries = await readdir(join(root,dir),{withFileTypes:true});
  return (await Promise.all(entries.map(e=>e.isDirectory()?files(join(dir,e.name)):join(dir,e.name)))).flat();
}
const assets = ['index.html','manifest.webmanifest',...(await files('assets')),...(await files('icons')),...(await files('licenses'))].sort();
const hash = createHash('sha256');
for(const asset of assets) hash.update(asset).update(await readFile(join(root,asset)));
const source = await readFile('src/service-worker.js','utf8');
const version = hash.update(source).digest('hex').slice(0,16);
await writeFile(join(root,'sw.js'),source.replace('__SHELL_VERSION__',version).replace('__SHELL_ASSETS__',JSON.stringify(assets)));
