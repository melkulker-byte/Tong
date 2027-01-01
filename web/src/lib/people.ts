// Cutout portraits in the window seat, used only in practice and recaps.
export type Who = 'theo' | 'you';
let uid = 0;
const PEOPLE = {
  theo: { skin: '#b9794f', shade: '#96593a', hair: '#2a1a1c', top: '#f2b632', topShade: '#cf8f17', wall: '#854230', wall2: '#54241b',
    back: '<path d="M292 262c-20-88 34-150 110-150s132 60 108 152c-8 30-24 44-24 44H318s-18-12-26-46z"/>',
    front: '<ellipse cx="402" cy="176" rx="96" ry="46"/><path d="M300 262c-14-50 2-72 22-78-6-26 22-44 44-36 10-22 50-24 62-4 26-10 50 10 46 34 24 8 34 40 22 84-6-30-20-46-34-54-24 14-46 6-58-6-20 16-46 16-62 4-22 12-36 26-42 56z"/>', extra: '<path d="M340 352q60 66 122 0-4 74-61 78-55-4-61-78z" fill="#2a1a1c" opacity=".2"/>' },
  you: { skin: '#f0bd97', shade: '#d6936d', hair: '#6d2f22', top: '#e8553f', topShade: '#bd3b2b', wall: '#a84a34', wall2: '#722b1c',
    back: '<path d="M276 420c-20-60-14-150 0-196 18-70 72-112 126-112s110 40 126 112c12 52 18 136-2 196-30 16-60 10-60 10H336s-34 6-60-10z"/>',
    front: '<path d="M296 286c-8-70 16-136 106-138 88 0 114 62 106 138-14-26-24-48-30-76-46 6-96-2-124-24-10 40-32 70-58 100z"/>', extra: '' },
};
function booth(id: string, reverse: boolean) {
  return `<defs>
    <linearGradient id="${id}-sky" x2="0" y2="1">
      <stop stop-color="#181415"/><stop offset=".56" stop-color="#392821"/>
      <stop offset="1" stop-color="#b55a35"/>
    </linearGradient>
    <radialGradient id="${id}-halo">
      <stop stop-color="#fff2b9"/><stop offset=".17" stop-color="#ffbd63" stop-opacity=".62"/>
      <stop offset=".54" stop-color="#f28635" stop-opacity=".18"/><stop offset="1" stop-color="#f86020" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${id}-rail" x2="0" y2="1">
      <stop stop-color="#e8b67e"/><stop offset=".38" stop-color="#fad8ad"/>
      <stop offset=".53" stop-color="#593a2c"/><stop offset=".91" stop-color="#b68056"/><stop offset="1" stop-color="#46261d"/>
    </linearGradient>
    <linearGradient id="${id}-shade">
      <stop stop-color="#341915" stop-opacity=".4"/>
      <stop offset=".5" stop-color="#da6233" stop-opacity="0"/>
      <stop offset="1" stop-color="#271312" stop-opacity=".4"/>
    </linearGradient>
  </defs>
  <g transform="${reverse ? 'translate(800 0) scale(-1 1)' : ''}">
    <rect width="800" height="600" fill="url(#${id}-sky)"/>
    <path d="M-80 370Q150 154 750 164" fill="none" stroke="#ffdc9a" opacity=".22" stroke-width="1.4"/>
    <path d="M22 95H110L10 354H-75ZM737 92H771L671 354H636Z" fill="#ffcc8c" opacity=".055"/>
    <path d="M0 329Q460 217 800 328V386H0" fill="#301f1b" stroke="#de8a59" stroke-width="1.8"/>
    <g fill="#ffe4ac">
      ${Array.from({length:44},(_,n) => `<circle cx="${(n*53+11)%800}" cy="${(n*n*7+51)%217+71}" r="${n%9 ? .9 : 2.1}" opacity="${.27+(n%7)/12}"/>`).join('')}
      <circle cx="574" cy="191" r="29"/>
    </g>
    <g fill="#46281d"><rect x="113" width="13" height="364"/><rect x="655" width="13" height="364"/></g>
    <path d="M120 0V360M662 0V365" stroke="#d8a977" stroke-width="3"/>
    <rect width="800" height="64" fill="#29170f"/>
    <path d="M0 52H800" stroke="#ff6940" stroke-width="11"/>
    <path d="M0 52H800" stroke="#ffe9c7" stroke-width="4"/>
    <rect y="66" width="800" height="11" fill="url(#${id}-rail)"/>
    <rect y="353" width="800" height="13" fill="url(#${id}-rail)"/>
    <g transform="translate(217 145)">
      <path d="M0 -150V-30" stroke="#302019" stroke-width="4"/>
      <rect x="-9" y="-42" width="18" height="16" rx="3" fill="#be8053"/>
      <circle r="177" fill="url(#${id}-halo)"/>
      <circle r="32" fill="#fff2c7"/>
      <ellipse cx="-8" cy="-6" rx="19" ry="20" fill="#fff9d9"/>
    </g>
    <rect x="-20" y="378" width="840" height="250" rx="42" fill="url(#${id}w)" stroke="#df754c" stroke-width="4"/>
    ${Array.from({length:17},(_,i) => `<path d="M${i*49+3} 405V600" stroke="#552720" stroke-width="4"/><path d="M${i*49+6} 406V600" stroke="#c45f3e" stroke-width="2"/>`).join('')}
    <rect y="378" width="800" height="222" fill="url(#${id}-shade)"/>
  </g>`;
}
export function person(k: Who): string {
  const p = PEOPLE[k], id = 'p' + (++uid);
  return `<svg class="person" viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs><clipPath id="${id}"><path d="M306 250c0-76 40-112 96-112s96 36 96 112c0 88-44 146-96 146s-96-58-96-146z"/></clipPath><linearGradient id="${id}w" x1="0" x2="1"><stop stop-color="${p.wall}"/><stop offset="1" stop-color="${p.wall2}"/></linearGradient></defs>
${booth(id, k === 'you')}
<g class="sway"><g fill="${p.hair}">${p.back}</g>
<path fill="${p.top}" d="M130 640c4-130 70-176 176-200l96 34 96-34c110 24 168 72 176 200z"/><path fill="${p.topShade}" d="M498 440c110 24 168 72 176 200H520q30-110-22-200z"/>
<path fill="${p.shade}" d="M348 356h108v86q-54 66-108 0z"/>
<path fill="${p.skin}" d="M306 250c0-76 40-112 96-112s96 36 96 112c0 88-44 146-96 146s-96-58-96-146z"/>
<g clip-path="url(#${id})"><path fill="${p.shade}" opacity=".55" d="M452 100h90v320H420q60-90 32-320z"/></g>
<g class="eyes" fill="#25161a"><ellipse cx="364" cy="262" rx="9" ry="11"/><ellipse cx="440" cy="262" rx="9" ry="11"/></g>
<path fill="none" stroke="${p.hair}" stroke-width="8" stroke-linecap="round" d="M346 236q16-10 34-3M424 233q18-7 34 3"/>
<path fill="none" stroke="${p.shade}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" d="M404 268q-2 26-10 34 8 8 20 4"/>
${p.extra}<path fill="none" stroke="#7c2430" stroke-width="7" stroke-linecap="round" d="M364 328q38 20 76 0"/><path class="mouth" fill="#7c2430" d="M364 328q38 18 76 0-4 48-38 48t-38-48z"/>
<g fill="${p.hair}">${p.front}</g>
<path d="M289 225Q311 107 421 116" fill="none" stroke="#ffbe80" stroke-linecap="round" stroke-width="2" opacity=".45"/>
</g></svg>`;
}
