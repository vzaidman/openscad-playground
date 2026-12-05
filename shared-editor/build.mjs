// Run from the repository root after building the standalone Playground.
import {cp, mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';

const output = process.argv[2];
if (!output) throw new Error('Usage: node shared-editor/build.mjs NEW_OUTPUT_DIRECTORY');
const index = await readFile('dist/index.html', 'utf8');
const marker = index.match(/<div id=(?:"root"|'root'|root)><\/div>/)?.[0];
if (!marker) throw new Error('Missing Playground root element');
if (path.resolve(output).startsWith(path.resolve('dist') + path.sep)) throw new Error('Choose an output outside dist');
await mkdir(output); // Refuse to replace a previous build.
const client = path.join(output, 'dist/client'), server = path.join(output, 'dist/server');
await mkdir(server, {recursive:true});
await cp('dist', client, {recursive:true});
await cp('node_modules/monaco-editor/min/vs', path.join(client,'vs'), {recursive:true});
await cp('shared-editor/worker.mjs', path.join(server,'index.js'));
for (const file of ['studio.js', 'toolbar.css']) await cp('shared-editor/' + file, path.join(client, file));
const header = `<header id="studio">
  <div><strong>Shared OpenSCAD editor</strong> <span id="sync-status" role="status">Opening shared file…</span></div>
  <nav aria-label="File actions">
    <button id="draft-copy" disabled>Download draft</button>
    <button id="load-model">Load latest</button>
    <button id="save-model" disabled>Save</button>
    <button id="promote-slot" hidden disabled>Promote to Main</button>
  </nav>
  <nav aria-label="Design slots">
    <a data-slot="main" href="?">Main</a>
    <a data-slot="draft-1" href="?slot=draft-1">Draft 1</a>
    <a data-slot="draft-2" href="?slot=draft-2">Draft 2</a>
    <span id="slot-hint"></span>
  </nav>
</header>`;
await writeFile(path.join(client,'index.html'),index.replace('</head>', '<link rel="stylesheet" href="/toolbar.css"></head>')
  .replace(marker, header + marker + '<script src="/studio.js"></script>'));
