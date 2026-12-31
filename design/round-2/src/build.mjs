// Inlines shared.css and shared.js so each concept is one file you can open or send on its own.
// phone.html holds copies of all three, for the live phone views.
// Run from this folder: node build.mjs
import { readFileSync as r, writeFileSync as w } from 'node:fs';
const css = r('shared.css', 'utf8'), js = r('shared.js', 'utf8');
for (const f of ['1-swash', '2-combo', '3-corner-booth'])
  w(`../${f}.html`, r(`${f}.html`, 'utf8')
    .replace('<link rel="stylesheet" href="shared.css">', () => `<style>\n${css}</style>`)
    .replace('<script src="shared.js"></script>', () => `<script>\n${js}</script>`));
const pages = ['1-swash', '2-combo', '3-corner-booth'].map(f => JSON.stringify(r(`../${f}.html`, 'utf8')).replace(/</g, '\\u003c'));
w('../phone.html', r('phone.html', 'utf8').replace('/*PAGES*/', () => pages.join(',\n')));
