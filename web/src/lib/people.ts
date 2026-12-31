// Stand-ins drawn in the diner's style, for moments with no video.
export type Who = 'theo' | 'you';
let uid = 0;
const PEOPLE = {
  theo: { skin: '#b9794f', shade: '#96593a', hair: '#2a1a1c', top: '#f2b632', topShade: '#cf8f17', wall: '#7fb9b4', wall2: '#5f9d9b',
    back: '<path d="M292 262c-20-88 34-150 110-150s132 60 108 152c-8 30-24 44-24 44H318s-18-12-26-46z"/>',
    front: '<ellipse cx="402" cy="176" rx="96" ry="46"/><path d="M300 262c-14-50 2-72 22-78-6-26 22-44 44-36 10-22 50-24 62-4 26-10 50 10 46 34 24 8 34 40 22 84-6-30-20-46-34-54-24 14-46 6-58-6-20 16-46 16-62 4-22 12-36 26-42 56z"/>', extra: '<path d="M340 352q60 66 122 0-4 74-61 78-55-4-61-78z" fill="#2a1a1c" opacity=".2"/>' },
  you: { skin: '#f0bd97', shade: '#d6936d', hair: '#6d2f22', top: '#e8553f', topShade: '#bd3b2b', wall: '#ecd8bd', wall2: '#d9bd98',
    back: '<path d="M276 420c-20-60-14-150 0-196 18-70 72-112 126-112s110 40 126 112c12 52 18 136-2 196-30 16-60 10-60 10H336s-34 6-60-10z"/>',
    front: '<path d="M296 286c-8-70 16-136 106-138 88 0 114 62 106 138-14-26-24-48-30-76-46 6-96-2-124-24-10 40-32 70-58 100z"/>', extra: '' },
};
export function person(k: Who): string {
  const p = PEOPLE[k], id = 'p' + (++uid);
  return `<svg class="person" viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs><clipPath id="${id}"><path d="M306 250c0-76 40-112 96-112s96 36 96 112c0 88-44 146-96 146s-96-58-96-146z"/></clipPath><linearGradient id="${id}w" x1="0" x2="1"><stop stop-color="${p.wall}"/><stop offset="1" stop-color="${p.wall2}"/></linearGradient></defs>
<path fill="url(#${id}w)" d="M-400-300h1600V900H-400z"/>
${k === 'theo'
? `<path fill="#e9f6ee" d="M40 40h190v250H40z"/><path fill="#bfe3dc" d="M40 190q60-50 110-14t80-20v134H40z"/><path fill="none" stroke="#3f7b7c" stroke-width="14" d="M40 40h190v250H40zM135 40v250"/><path fill="#3f7b7c" d="M590 214h230v14H590z"/><path fill="#ef6a4b" d="M612 138h24v76h-24z"/><path fill="#f7ecd4" d="M640 150h18v64h-18z"/><path fill="#1f5b62" d="M662 128h30v86h-30z"/><path fill="#ef6a4b" d="M724 176h56l-8 38h-40z"/><path fill="#2f7d57" d="M750 180c-44-20-40-64-34-80 26 12 36 42 36 60 2-40 24-56 46-60 4 40-18 74-48 80z"/>`
: `<path fill="#fff6e4" d="M592 60h170v190H592z"/><path fill="#f08a6a" d="M612 80h130v150H612z"/><circle cx="677" cy="146" r="38" fill="#ffd36a"/><path fill="#2f7f86" d="M612 180q64-34 130 0v50H612z"/><path fill="#b98d62" d="M30 330h170v16H30z"/><path fill="#fbf1de" d="M74 250h84l-16 80H90z"/><path fill="#e7a53b" d="M108 330h16v-90h-16z" opacity=".5"/>`}
<g class="sway"><g fill="${p.hair}">${p.back}</g>
<path fill="${p.top}" d="M130 640c4-130 70-176 176-200l96 34 96-34c110 24 168 72 176 200z"/><path fill="${p.topShade}" d="M498 440c110 24 168 72 176 200H520q30-110-22-200z"/>
<path fill="${p.shade}" d="M348 356h108v86q-54 66-108 0z"/>
<path fill="${p.skin}" d="M306 250c0-76 40-112 96-112s96 36 96 112c0 88-44 146-96 146s-96-58-96-146z"/>
<g clip-path="url(#${id})"><path fill="${p.shade}" opacity=".55" d="M452 100h90v320H420q60-90 32-320z"/></g>
<g class="eyes" fill="#25161a"><ellipse cx="364" cy="262" rx="9" ry="11"/><ellipse cx="440" cy="262" rx="9" ry="11"/></g>
<path fill="none" stroke="${p.hair}" stroke-width="8" stroke-linecap="round" d="M346 236q16-10 34-3M424 233q18-7 34 3"/>
<path fill="none" stroke="${p.shade}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" d="M404 268q-2 26-10 34 8 8 20 4"/>
${p.extra}<path fill="none" stroke="#7c2430" stroke-width="7" stroke-linecap="round" d="M364 328q38 20 76 0"/><path class="mouth" fill="#7c2430" d="M364 328q38 18 76 0-4 48-38 48t-38-48z"/>
<g fill="${p.hair}">${p.front}</g></g></svg>`;
}
