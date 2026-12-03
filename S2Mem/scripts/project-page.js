initializeFilmChapters();
initializeMethodEvidenceLink();

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const escapeHTML = x => String(x).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let gallery=[], simulations=[], results={}, currentSuite='robotwin', currentTask='', currentPlatform='', selected=null, details=false, currentResult='robotwin';
const taskOrder=['Press Button X Times','Reveal Blocks by Color','Find Hidden Target','Press Button Hard','Rearrange Blocks','Press Button X Times · OOD','Reveal Blocks by Color · OOD'];
const shorts = {
  'Press Button X Times': 'Button counting',
  'Reveal Blocks by Color': 'Reveal by color',
  'Find Hidden Target': 'Hidden target',
  'Press Button Hard': 'Button counting \xB7 Hard',
  'Rearrange Blocks': 'Rearrange blocks',
  'Press Button X Times \xB7 OOD': 'Buttons \xB7 OOD',
  'Reveal Blocks by Color \xB7 OOD': 'Cups \xB7 OOD'
};
const player=$('#recording-player');
const rollouts = $('#rollouts');
const evidenceLab = $('#evidence-lab');
const fullViewTasks = new Set(['Find Hidden Target','Rearrange Blocks','Reveal Blocks by Color','Reveal Blocks by Color · OOD']);
let recordingGeneration = 0;
let recordingCleanup = () => {};

bindRecordingControls();
bindTaskBreakdownControls();

const mechanisms = [
  {
    tag: 'MULTI-SCALE EVENT MEMORY',
    title: 'Keep the decisive frame.',
    desc: 'The visual\u2013motion selector scores a candidate when it leaves the recent window. Motion observed after the frame helps identify the interaction; selected events remain in a bounded keyframe bank.',
    facts: [
      [
        '16',
        'bank slots'
      ],
      [
        '31 + 1',
        'offset / no event'
      ]
    ],
    html: `<div class="memory-flow"><div class="memory-windows"><span>Recent window</span><div class="motion-frames"><i></i><i></i><i></i></div></div><div class="flow-dots"><i></i><i></i><i></i></div><div class="memory-selector">Visual + motion selector</div><div class="bank-animation"><div class="bank-grid">${ Array.from({ length: 16 }, (_, i) => `<i style="--i:${ i }"></i>`).join('') }</div><span>Keyframe bank</span></div></div>`
  },
  {
    tag: 'REPRESENTATION-PRESERVING ADAPTATION',
    title: 'Preserve historical readout.',
    desc: 'Most action supervision is about what is visible now. Rank-16 LoRA limits how much fine-tuning changes the pretrained VLM, preserving its ability to read historical evidence while the action expert learns control.',
    facts: [
      [
        '16',
        'LoRA rank'
      ],
      [
        '93.0%',
        'identity probe'
      ]
    ],
    html: `<div class="reader-animation"><div class="reader-stack">Original VLM · frozen<b>Low-rank updates</b><div class="reader-layers">${ Array.from({ length: 8 }, (_, i) => `<i style="--i:${ i }"></i>`).join('') }</div></div><div class="reader-action"><span>Layer-wise prefix KV</span><strong>Action expert</strong><span>Fully trainable</span></div></div>`
  },
  {
    tag: 'MASKED PAST-EVENT RECONSTRUCTION',
    title: 'Learn from the past event.',
    desc: 'Routine actions rarely teach a query what to remember. MPE directly supervises queries with the frozen DINOv2 features of a past interaction. The target slot is masked, other context remains accessible, and the teacher is removed at deployment.',
    facts: [
      [
        'DINOv2',
        'frozen target'
      ],
      [
        'Training',
        'only'
      ]
    ],
    html: `<div class="prediction-animation"><div class="masked-frame">Masked event</div><div class="prediction-grid">${ Array.from({ length: 16 }, (_, i) => `<i style="--i:${ i }"></i>`).join('') }</div><span class="prediction-label">Memory queries predict past-event features.</span></div>`
  }
];
const mechanismPhases = [
  [
    [
      'Recent observations',
      'The interaction appears briefly in the visual window.'
    ],
    [
      'Score at eviction',
      'The completed motion gives context to the candidate frame.'
    ],
    [
      'Retain the event',
      'A confident event enters the bounded keyframe bank.'
    ],
    [
      'Keep it accessible',
      'The bank can preserve evidence after it leaves the recent window.'
    ]
  ],
  [
    [
      'Start with a capable reader',
      'The pretrained VLM already has high-level visual semantics.'
    ],
    [
      'Constrain the adaptation',
      'LoRA limits updates to the language model during action fine-tuning.'
    ],
    [
      'Train the controller',
      'The full-capacity action expert learns from layer-wise prefix context.'
    ],
    [
      'Preserve historical readout',
      'The manuscript identity probe improves from 76.0% to 93.0%.'
    ]
  ],
  [
    [
      'Choose a past interaction',
      'An annotated event provides the feature reconstruction target.'
    ],
    [
      'Block the direct shortcut',
      'Queries cannot attend to the target recent slot or its separator.'
    ],
    [
      'Read the available history',
      'Queries aggregate evidence from the remaining accessible context.'
    ],
    [
      'Supervise the representation',
      'A frozen DINOv2 target trains the query prediction head.'
    ]
  ]
];
let mechanismIndex=0,mechanismPhase=0,mechanismPlaying=!reduceMotion,mechanismVisible=false,mechanismStarted=performance.now(),mechanismFrame=0;
initializeMethodTabs();

const filmDialog=$('#film-dialog');function openFilm(){window.s2memFilm?.expand();}$$('[data-open-film]').forEach(b=>b.onclick=openFilm);const imageDialog=$('#image-dialog');$('#expand-architecture').onclick=()=>imageDialog.showModal();imageDialog.querySelector('.dialog-close').onclick=()=>imageDialog.close();imageDialog.onclick=e=>{if(e.target===imageDialog)imageDialog.close()};
const hero=$('#hero-preview'),wall=$('#wall-video');

document.addEventListener('play', event => {
  if (!(event.target instanceof HTMLVideoElement)) return;
  if (!rollouts.open && rollouts.contains(event.target)) {
    event.target.pause();
    return;
  }
  if (event.target === hero && !player.paused && !window.s2memFilm.getState().expanded) {
    // A metadata callback can request film playback just after a fragment jump.
    const bounds = hero.getBoundingClientRect();
    if (bounds.bottom <= 0 || bounds.top >= innerHeight) return;
  }
  if ([hero, wall, player].includes(event.target)) {
    [hero, wall, player].filter(video => video !== event.target && !video.paused).forEach(video => video.pause());
  } else if (!event.target.dataset.bakedSpeed) {
    event.target.playbackRate = 1.8;
  }
}, true);
document.addEventListener('visibilitychange',()=>{if(document.hidden)$$('video').forEach(v=>v.pause())});
function addKeyboardTabs(selector, attribute) {
  const tabs = $$(selector);
  tabs.forEach(b => b.addEventListener('keydown', e => {
    if (![
        'ArrowLeft',
        'ArrowRight',
        'Home',
        'End'
      ].includes(e.key))
      return;
    e.preventDefault();
    let next = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (tabs.indexOf(b) + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    tabs[next].focus();
    tabs[next].click();
  }));
}addKeyboardTabs('[data-suite]');addKeyboardTabs('[data-mechanism]');addKeyboardTabs('[data-results]');addKeyboardTabs('[data-lab]');addKeyboardTabs('[data-leaderboard]');
if($('.token-field'))$('.token-field').innerHTML=Array.from({length:24},(_,i)=>`<i style="--i:${i}"/>`).join('');
if('IntersectionObserver'in window){document.body.classList.add('js-ready');const observer=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('visible');observer.unobserve(e.target)}}),{threshold:.08});$$('.reveal').forEach(el=>observer.observe(el));}
const paperNav = $('.nav');
const paperSections = $$('.nav-links a').map(link => ({link, target: $(link.hash)}));
let currentSection;
let scrollQueued = false;
function updateReadingPosition() {
  scrollQueued = false;
  const max = document.documentElement.scrollHeight - innerHeight;
  const readingLine = paperNav.getBoundingClientRect().bottom + innerHeight * .12;
  const atPageEnd = max > 0 && scrollY >= max - 2;
  const current = atPageEnd ? paperSections.at(-1)
    : paperSections.findLast(section => section.target.getBoundingClientRect().top <= readingLine);
  document.documentElement.style.setProperty('--scroll', (max > 0 ? Math.min(100, Math.max(0, 100 * scrollY / max)) : 0) + '%');
  if (current === currentSection) return;
  currentSection?.link.removeAttribute('aria-current');
  current?.link.setAttribute('aria-current', 'location');
  currentSection = current;
}
function queueReadingPosition() {
  if (scrollQueued) return;
  scrollQueued = true;
  requestAnimationFrame(updateReadingPosition);
}
window.addEventListener('scroll', queueReadingPosition, {passive: true});
new ResizeObserver(queueReadingPosition).observe(document.body);
queueReadingPosition();
function readJSON(url) {
  return fetch(url).then(response => {
    if (!response.ok) throw new Error(url + ': ' + response.status);
    return response.json();
  });
}

function showLoadRetry(container, message, load) {
  if (!container || container.querySelector('.section-load-retry')) return;
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'button secondary section-load-retry';
  retry.textContent = message + ' · Retry';
  retry.onclick = () => { retry.remove(); load(); };
  container.prepend(retry);
}
let recordingsRequest;
let recordingsReady = false;
let galleryInitialized = false;
let pendingGalleryLink = null;

$$('.score-card').forEach((card,i)=>card.addEventListener('click',()=>{currentResult=['robotwin','rmbench','real'][i];renderResults()}));
if ('IntersectionObserver' in window && !reduceMotion) {
  const numbers = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting)
      return;
    numbers.unobserve(e.target);
    const value = +e.target.dataset.count, start = performance.now();
    function tick(now) {
      const progress = Math.min(1, (now - start) / 1300);
      e.target.innerHTML = (value * (1 - Math.pow(1 - progress, 3))).toFixed(1) + '<small>%</small>';
      if (progress < 1)
        requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }), { threshold: 0.7 });
  $$('[data-count]').forEach(e => numbers.observe(e));
}

bindMethodControls();

function navigateResultPanels() {
  pendingGalleryLink = null;
  const url = new URL(location.href);
  let id;
  try { id = decodeURIComponent(url.hash.slice(1)); } catch { return; }
  let target = id && document.getElementById(id);
  if (id === 'analysis' && target) {
    evidenceLab.open = true;
    target.scrollIntoView();
    return;
  }
  const suite = ['real', 'rmbench', 'robotwin'].includes(id) ? id : null;
  const recording = !id || id === 'rollouts' ? url.searchParams.get('recording')
    : !target && id.startsWith('recording-') ? id.slice('recording-'.length) : null;
  if (suite || recording) target = rollouts;
  if (!target || (!rollouts.contains(target) && !evidenceLab.contains(target))) return;

  for (let fold = target.closest('details'); fold; fold = fold.parentElement.closest('details')) {
    fold.open = true;
  }
  if (recording) rollouts.scrollIntoView({behavior: 'instant'});
  if (rollouts.contains(target)) {
    pendingGalleryLink = {suite, recording, target};
    updateGallery();
  }
  if (!recording && (target === rollouts || !rollouts.contains(target))) target.scrollIntoView();
}

let lastPanelURL;
function onPanelNavigation() {
  if (lastPanelURL === location.href) return;
  lastPanelURL = location.href;
  navigateResultPanels();
}
window.addEventListener('hashchange', onPanelNavigation);
window.addEventListener('popstate', onPanelNavigation);
window.addEventListener('pageshow', event => {
  if (event.persisted) navigateResultPanels();
});
// Activating the current fragment again does not dispatch a hashchange.
document.addEventListener('click', event => {
  const link = event.target.closest('a[href]');
  if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (link.hash && link.href === location.href && (!link.target || link.target === '_self')) navigateResultPanels();
});

bindRecordingShareLink();
initializeCollectionMontage();
initializeTaskBreakdownAndAnalysis();
initializeLeaderboard();
initializeMethodDiagrams();
initializeTaskPreviews();
initializeMethodViews();
initializeMotionWindowExplorer();

(() => {
  const root = document.documentElement;
  const button = document.querySelector('#theme-toggle');
  const themeColor = document.querySelector('meta[name="theme-color"]');
  function apply(dark) {
    root.dataset.theme = dark ? 'dark' : 'light';
    button.setAttribute('aria-pressed', String(dark));
    button.querySelector('span').textContent = dark ? 'Light' : 'Dark';
    button.querySelector('path').setAttribute('d', dark
      ? 'M12 4v2m0 12v2M4 12h2m12 0h2M6.34 6.34l1.42 1.42m8.48 8.48 1.42 1.42m0-11.32-1.42 1.42m-8.48 8.48-1.42 1.42M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z'
      : 'M20.9 13.35a9 9 0 0 1-10.25-10.25 9 9 0 1 0 10.25 10.25Z');
    themeColor.content = dark ? '#161c24' : '#f8fafc';
  }
  apply(root.dataset.theme === 'dark');
  button.addEventListener('click', () => {
    const dark = root.dataset.theme !== 'dark';
    apply(dark);
    try { localStorage.setItem('s2mem-theme', dark ? 'dark' : 'light'); } catch {}
  });
})();

(() => {
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const sections = document.querySelectorAll([
    '.project-contributions', '#story', '#dual-sparsity',
    '#requirements', '#method',
    '#results', '#rollouts', '#evidence-lab', '#motion-window-explorer'
  ].join(','));
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      entry.target.classList.add('section-entered');
    }
  }, { rootMargin: '0px 0px -7% 0px', threshold: 0.025 });

  for (const section of sections) {
    const bounds = section.getBoundingClientRect();
    // Leave initially visible content and direct anchor targets immediately readable.
    if (bounds.top <= innerHeight && bounds.bottom > 0) continue;
    observer.observe(section);
  }
})();

initializeFilmCaptions();
initializeFilmRecovery();
initializeFilmBackdrop();
onPanelNavigation();
