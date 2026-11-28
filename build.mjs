// Bundles src/main.js and inlines it into dist/index.html, so the game runs by double-click.
import * as esbuild from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const opts = {
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: !process.argv.includes('--dev'),
  format: 'iife',
  target: 'es2020',
  write: false,
};

async function build() {
  const out = await esbuild.build(opts);
  const js = out.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
  const html = readFileSync('index.html', 'utf8').replace('<!--BUNDLE-->', () => `<script>${js}</script>`);
  mkdirSync('dist', { recursive: true });
  writeFileSync('dist/index.html', html);
  console.log(`dist/index.html  ${(html.length / 1024).toFixed(0)} KB`);
}

await build();
