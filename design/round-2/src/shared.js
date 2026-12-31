/* Behavior shared by the three round-2 concepts: screens, the scripted call, rescue and stand-in video.
   Everything here is a scripted demo. No camera, microphone or network is used. */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion:reduce)');

  /* ---------- icons ---------- */
  const P = {
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>',
    micoff: '<path d="M9 9V6a3 3 0 0 1 6 0v5m-.6 2.2A3 3 0 0 1 9 11M5.500 11.500a6.500 6.500 0 0 0 10.800 4.900M18.500 11.500a6.400 6.400 0 0 1-.4 2.200M12 18v3M4 4l16 16"/>',
    cam: '<rect x="3" y="6.500" width="12.500" height="11" rx="3"/><path d="m15.500 11 5.500-3v8l-5.500-3"/>',
    camoff: '<path d="M8 6.500h4.500a3 3 0 0 1 3 3V11l5.500-3v8l-2-1.100M14.800 16.300a3 3 0 0 1-2.300 1.200H6a3 3 0 0 1-3-3v-5a3 3 0 0 1 2.200-2.900M4 4l16 16"/>',
    leave: '<path d="M3.500 14.500c4.700-5 12.300-5 17 0l-2.300 2.400-3.300-1.500v-2.700a10 10 0 0 0-5.800 0v2.700l-3.300 1.500z"/>',
    more: '<path d="M5.500 12h.01M12 12h.01M18.500 12h.01" stroke-width="3"/>',
    help: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.600"/><path d="m5.700 5.700 3.700 3.700m5.200 5.200 3.700 3.700m0-12.600-3.700 3.700m-5.200 5.200-3.700 3.700"/>',
    arrow: '<path d="M4.500 12h15m-6-6 6 6-6 6"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    play: '<path d="M8 5.200v13.600L19 12z" fill="currentColor"/>',
    home: '<path d="M4 11.200 12 4l8 7.200V19a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 19z"/>',
    practice: '<rect x="4" y="7.500" width="13" height="13" rx="3"/><path d="M8 4.200h9a3.500 3.500 0 0 1 3.500 3.500V16"/>',
    talks: '<path d="M4 6.500A2.500 2.500 0 0 1 6.500 4h11A2.500 2.500 0 0 1 20 6.500v7a2.500 2.500 0 0 1-2.500 2.500H11l-4.500 4v-4A2.500 2.500 0 0 1 4 13.500z"/>',
    check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
    flame: '<path d="M12 3c.6 3.500 5.500 5.300 5.500 10.500a5.500 5.500 0 0 1-11 0c0-2 .9-3.300 2-4.500.4 1.300 1 1.900 1.800 2.200C10 8 10.300 5.300 12 3z"/>',
  };
  const icon = n => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;
  $$('[data-ic]').forEach(e => e.insertAdjacentHTML('afterbegin', icon(e.dataset.ic)));

  /* ---------- stand-ins for the two webcams ---------- */
  let uid = 0;
  const PEOPLE = {
    theo: { skin: '#b9794f', shade: '#96593a', hair: '#2a1a1c', top: '#f2b632', topShade: '#cf8f17', wall: '#7fb9b4', wall2: '#5f9d9b', who: 'them',
      back: '<path d="M292 262c-20-88 34-150 110-150s132 60 108 152c-8 30-24 44-24 44H318s-18-12-26-46z"/>',
      front: '<ellipse cx="402" cy="176" rx="96" ry="46"/><path d="M300 262c-14-50 2-72 22-78-6-26 22-44 44-36 10-22 50-24 62-4 26-10 50 10 46 34 24 8 34 40 22 84-6-30-20-46-34-54-24 14-46 6-58-6-20 16-46 16-62 4-22 12-36 26-42 56z"/>', extra: '<path d="M340 352q60 66 122 0-4 74-61 78-55-4-61-78z" fill="#2a1a1c" opacity=".2"/>' },
    you: { skin: '#f0bd97', shade: '#d6936d', hair: '#6d2f22', top: '#e8553f', topShade: '#bd3b2b', wall: '#ecd8bd', wall2: '#d9bd98', who: 'you',
      back: '<path d="M276 420c-20-60-14-150 0-196 18-70 72-112 126-112s110 40 126 112c12 52 18 136-2 196-30 16-60 10-60 10H336s-34 6-60-10z"/>',
      front: '<path d="M296 286c-8-70 16-136 106-138 88 0 114 62 106 138-14-26-24-48-30-76-46 6-96-2-124-24-10 40-32 70-58 100z"/>', extra: '' },
  };
  const person = k => {
    const p = PEOPLE[k], id = 'p' + (++uid);
    return `<svg class="person" data-voice="${p.who}" viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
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
  };
  $$('[data-person]').forEach(e => e.insertAdjacentHTML('afterbegin', person(e.dataset.person)));

  /* ---------- the call ---------- */
  const SCRIPT = [
    { who: 'them', d: 3.6, es: '¿Cenamos juntos el viernes?', en: 'Shall we have dinner together on Friday?' },
    { who: 'you', d: 2.8, es: 'Sí, soy de acuerdo.', en: 'Yes, I agree.', goal: 1 },
    { who: 'them', d: 4, es: 'Perfecto. ¿Comemos adentro o afuera?', en: 'Perfect. Shall we eat inside or outside?' },
    { who: 'none', d: 8, es: '', en: '' },
    { who: 'you', d: 3.4, es: 'Prefiero sentarme afuera.', en: 'I’d rather sit outside.', goal: 2 },
    { who: 'them', d: 3.8, es: '¡Buena idea! Hay mesas en la terraza.', en: 'Good idea! There are tables on the terrace.' },
    { who: 'you', d: 3, es: '¿Qué hora nos vemos?', en: 'What time shall we meet?' },
    { who: 'them', d: 3.4, es: 'A las ocho. ¡Nos vemos!', en: 'At eight. See you there!', goal: 3 },
  ];
  const HELP = [
    { kind: 'Hint', text: 'Say which one you prefer.', more: 'Give me a start' },
    { kind: 'Start with', text: 'Prefiero…', more: 'Show it all', es: 1 },
    { kind: 'Full line', text: 'Prefiero sentarme afuera.', es: 1 },
  ];
  const FIXES = [
    { at: '1:48', pos: 24, tag: 'Small slip', said: 'Soy de acuerdo.', better: 'Estoy de acuerdo.', en: 'I agree.', why: 'Agreeing uses estar in Spanish.' },
    { at: '4:20', pos: 56, tag: 'You froze here', said: '6 seconds of silence', quiet: 1, better: 'Prefiero sentarme afuera.', en: 'I’d rather sit outside.', why: 'Prefiero plus a verb covers almost any “I’d rather”.' },
    { at: '6:05', pos: 79, tag: 'Missing word', said: '¿Qué hora nos vemos?', better: '¿A qué hora nos vemos?', en: 'What time shall we meet?', why: 'Asking when something happens starts with a.' },
  ];

  const S = { screen: 'home', turn: 0, t: 0, clock: 252, help: -1, muted: false, them: 0, you: 0 };
  const turnFns = [], tickFns = [], screenFns = [];
  const set = (sel, v) => $$(sel).forEach(e => { e.textContent = v; });

  function paintTurn() {
    const c = SCRIPT[S.turn];
    if (c.es) {
      set('[data-cap-es]', c.es); set('[data-cap-en]', c.en);
      set('[data-cap-who]', c.who === 'them' ? 'Theo' : 'You');
    }
    $$('[data-cap]').forEach(e => { e.dataset.cap = c.who; });
    document.body.dataset.turn = c.who;
    const done = Math.max(0, ...SCRIPT.slice(0, S.turn + 1).map(x => x.goal || 0));
    $$('[data-goal]').forEach(e => e.classList.toggle('done', +e.dataset.goal <= done));
    set('[data-goals-done]', done);
    turnFns.forEach(f => f(c, S));
  }
  function goTurn(i) { S.turn = i % SCRIPT.length; S.t = 0; paintTurn(); }

  function paintHelp() {
    const open = S.help >= 0, h = HELP[S.help];
    document.body.classList.toggle('helping', open);
    $$('[data-help]').forEach(e => { e.hidden = !open; });
    if (!open) return;
    set('[data-help-kind]', h.kind); set('[data-help-text]', h.text);
    $$('[data-help-text]').forEach(e => { e.lang = h.es ? 'es' : 'en'; });
    $$('[data-help-more]').forEach(e => { e.hidden = !h.more; e.textContent = h.more || ''; });
  }
  function rescue() { if (S.help < 0) { S.help = 0; if (SCRIPT[S.turn].who !== 'none') goTurn(3); } else if (S.help < 2) S.help++; paintHelp(); }

  /* ---------- screens ---------- */
  let matching;
  function go(name, { match = false, push = true } = {}) {
    if (!$(`[data-screen="${name}"]`)) name = 'home';
    clearTimeout(matching);
    S.screen = name; S.help = -1; paintHelp();
    document.body.dataset.at = name;
    $$('[data-screen]').forEach(e => { e.hidden = e.dataset.screen !== name; });
    $$('[data-go]').forEach(e => e.dataset.go === name ? e.setAttribute('aria-current', 'page') : e.removeAttribute('aria-current'));
    if (push) try { history.replaceState(null, '', '#' + name); } catch { /* some file viewers refuse this */ }
    scrollTo(0, 0);
    if (name === 'talk') { S.clock = 252; goTurn(0); }
    document.body.classList.toggle('matching', match);
    if (match) matching = setTimeout(() => { document.body.classList.remove('matching'); goTurn(0); }, 2200);
    screenFns.forEach(f => f(name));
  }

  const dlg = document.createElement('dialog');
  dlg.className = 'safety';
  dlg.innerHTML = `<form method="dialog"><h2>Is something wrong?</h2><p>Theo won’t be told what you choose.</p>
<button value="report">Report Theo</button><button value="block">Block Theo</button><button value="leave">Leave the call</button><button value="stay" class="quiet">Go back</button><small>Prototype: nothing is sent.</small></form>`;
  document.body.append(dlg);
  dlg.addEventListener('close', () => { if (dlg.returnValue && dlg.returnValue !== 'stay') go(dlg.returnValue === 'leave' ? 'recap' : 'home'); });

  document.addEventListener('click', e => {
    const b = e.target.closest('button,a'); if (!b) return;
    if ('go' in b.dataset) { e.preventDefault(); go(b.dataset.go, { match: 'match' in b.dataset }); }
    else if ('rescue' in b.dataset || 'helpMore' in b.dataset) rescue();
    else if ('helpDone' in b.dataset) { S.help = -1; paintHelp(); if (SCRIPT[S.turn].who === 'none') goTurn(4); }
    else if ('more' in b.dataset) { dlg.returnValue = ''; dlg.showModal(); }
    else if ('mute' in b.dataset || 'cam' in b.dataset) {
      const mic = 'mute' in b.dataset, off = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', off);
      $('.ic', b).outerHTML = icon(mic ? (off ? 'micoff' : 'mic') : (off ? 'camoff' : 'cam'));
      if (mic) S.muted = off; else document.body.classList.toggle('camoff', off);
    }
  });
  addEventListener('hashchange', () => go(location.hash.slice(1), { push: false }));

  /* ---------- clock and voices ---------- */
  let last = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    if (S.screen !== 'talk' || document.body.classList.contains('matching')) return;
    S.t += dt; S.clock += dt;
    const c = SCRIPT[S.turn], held = S.help >= 0 && c.who === 'none';
    if (S.t > c.d && !held) goTurn(S.turn + 1);
    const wob = calm.matches ? .5 : Math.abs(Math.sin(now / 95) * Math.sin(now / 230 + 1) * .7 + Math.sin(now / 57) * .3);
    const env = Math.min(1, S.t * 5, Math.max(0, (c.d - S.t) * 5));
    S.them += ((c.who === 'them' ? wob * env : 0) - S.them) * .3;
    S.you += ((c.who === 'you' && !S.muted ? wob * env : 0) - S.you) * .3;
    document.body.style.setProperty('--them', S.them.toFixed(3));
    document.body.style.setProperty('--you', S.you.toFixed(3));
    document.body.classList.toggle('stuck', c.who === 'none' && S.t > 2.5);
    const s = Math.floor(S.clock) % 600;
    set('[data-clock]', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
    tickFns.forEach(f => f(now, S, dt));
  }

  window.Tong = {
    $, $$, S, FIXES, SCRIPT, icon, person, go, calm,
    onTurn: f => turnFns.push(f), onTick: f => tickFns.push(f), onScreen: f => screenFns.push(f),
    start() { go(location.hash.slice(1) || 'home', { push: false }); requestAnimationFrame(frame); },
  };
})();
