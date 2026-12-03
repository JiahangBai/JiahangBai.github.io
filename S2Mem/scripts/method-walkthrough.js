function initializeMethodEvidenceLink() {
  const scene = document.querySelector('#mechanism-scene');
  const link = document.querySelector('#mechanism-evidence-link');
  const experimentLinks = [
    'Inspect the write-timing experiment',
    'Inspect the historical identity probe',
    'Inspect the history-swap experiment'
  ];
  function updateLink() {
    link.textContent = experimentLinks[Number(scene.dataset.active)] || experimentLinks[0];
  }
  link.addEventListener('click', () => {
    document.querySelector('[data-lab="' + Number(scene.dataset.active) + '"]')?.click();
  });
  new MutationObserver(updateLink).observe(scene, { attributes: true, attributeFilter: ['data-active'] });
  updateLink();
}

function setMechanismPhase(p) {
  mechanismPhase = (p + 4) % 4;
  const [title, copy] = mechanismPhases[mechanismIndex][mechanismPhase];
  $('#mechanism-scene').dataset.phase = mechanismPhase;
  $('#mechanism-step').textContent = mechanismPhase + 1 + ' / 4';
  const caption = $('#phase-caption');
  if (caption)
    caption.innerHTML = '<b>' + title + '</b><span>' + copy + '</span>';
  mechanismStarted = performance.now();
  $('#mechanism-progress').style.width = '0%';
}
function runMechanism(now){cancelAnimationFrame(mechanismFrame);if(mechanismPlaying&&mechanismVisible){const p=Math.min(1,(now-mechanismStarted)/1800);$('#mechanism-progress').style.width=(p*100)+'%';if(p>=1)setMechanismPhase(mechanismPhase+1);mechanismFrame=requestAnimationFrame(runMechanism);}}
function showMechanism(i) {
  const m = mechanisms[i];
  $('#mechanism-scene').dataset.active = i;
  $('#mechanism-tag').textContent = m.tag;
  $('#mechanism-title').textContent = m.title;
  $('#mechanism-description').textContent = m.desc;
  $('#mechanism-facts').innerHTML = m.facts.map(([a, b]) => `<span><b>${ a }</b>${ b }</span>`).join('');
  $('#mechanism-animation').innerHTML = m.html + '<div class="phase-caption" id="phase-caption"></div>';
  mechanismIndex = i;
  setMechanismPhase(0);
  const old = $('.claim-note');
  if (old)
    old.remove();
  if (i === 1) {
    const note = document.createElement('p');
    note.className = 'claim-note';
    note.textContent = 'No auxiliary history VQA pairs or subtask text labels. Preserve the pretrained reader; train it to use the right evidence.';
    $('.mechanism-copy').append(note);
  }
  $$('[data-mechanism]').forEach((b, k) => {
    b.setAttribute('aria-selected', k === i);
    b.tabIndex = k === i ? 0 : -1;
  });
}

function initializeMethodTabs() {
  $$('[data-mechanism]').forEach(button => {
    button.onclick = () => showMechanism(Number(button.dataset.mechanism));
  });
  showMechanism(0);
}

function bindMethodControls() {
  $('#mechanism-prev').onclick = () => setMechanismPhase(mechanismPhase - 1);
  $('#mechanism-next').onclick = () => setMechanismPhase(mechanismPhase + 1);
  $('#mechanism-play').onclick = () => {
    mechanismPlaying = !mechanismPlaying;
    $('#mechanism-play').textContent = mechanismPlaying ? 'Pause walkthrough' : 'Play walkthrough';
    $('#mechanism-play').setAttribute('aria-pressed', mechanismPlaying);
    mechanismStarted = performance.now();
    if (mechanismPlaying)
      mechanismFrame = requestAnimationFrame(runMechanism);
  };
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      mechanismVisible = entries[0].isIntersecting;
      mechanismStarted = performance.now();
      if (mechanismVisible && mechanismPlaying)
        mechanismFrame = requestAnimationFrame(runMechanism);
      else
        cancelAnimationFrame(mechanismFrame);
    }, { threshold: 0.25 }).observe($('#mechanism-animation'));
  }
}

function initializeMethodDiagrams() {
  const image = (src, alt, cls = '') => `<img class="${ cls }" src="assets/${ src }" alt="${ alt }" loading="eager">`;
  const wave = '<svg viewBox="0 0 220 56" aria-label="Motion context"><path d="M2 31 L18 31 L26 28 L34 36 L42 12 L51 46 L60 21 L69 34 L79 29 L94 30 L105 19 L115 39 L124 27 L134 30 L146 30 L156 10 L166 44 L177 22 L187 32 L199 29 L218 29"/></svg>';
  const cells = () => Array.from({ length: 16 }, (_, i) => `<i style="--cell:${ i }"></i>`).join('');
  mechanisms[0].html = `<div class="method-theater mem-theater"><div class="theater-inputs"><div class="diagram-node recent-node"><span class="node-label">Recent visual window</span><div class="recent-photos">${ image('evidence-f1.png', 'Earlier observation') }${ image('evidence-f2.png', 'Candidate interaction', 'candidate-photo') }${ image('evidence-f3.png', 'Another observation') }</div></div><div class="diagram-node motion-node"><span class="node-label">Motion history</span>${ wave }<small>Context available at eviction</small></div></div><div class="diagram-route"><span></span><b>Visual + motion</b><span></span></div><div class="diagram-node selector-node"><span class="node-kicker">AT EVICTION</span><strong>Score and localize the event</strong><div class="selector-progress"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div></div><div class="diagram-arrow">↓</div><div class="diagram-node bank-node"><div class="node-heading"><strong>Keyframe bank</strong><span>16 slots · bounded memory</span></div><div class="theater-bank">${ Array.from({ length: 16 }, (_, i) => `<span>${ i === 0 ? image('evidence-f2.png', 'Retained interaction', 'retained-photo') : '' }</span>`).join('') }</div><small>The event remains after leaving the recent window.</small></div></div>`;
  mechanisms[1].html = `<div class="method-theater rpa-theater"><div class="adaptation-layout"><div class="diagram-node frozen-node"><div class="node-heading"><strong>Pretrained VLM</strong><span class="frozen-chip">Base weights frozen</span></div><div class="vlm-layers"><span></span><span></span><span></span><span></span></div><small>Keep the pretrained visual semantics.</small></div><div class="diagram-node lora-node"><strong>LoRA</strong><span>Rank 16</span><div class="lora-bars"><i></i><i></i><i></i><i></i></div><small>Trainable low-rank updates</small></div></div><div class="prefix-flow"><span></span><b>Layer-wise prefix KV</b><span></span></div><div class="diagram-node expert-node"><strong>Action expert</strong><span>Full-capacity control learning</span><b class="trainable-chip">Trainable</b></div><div class="readout-node"><span>Historical evidence</span><div class="readout-trace"><i></i><i></i><i></i><i></i><i></i></div><strong>Preserved readout</strong></div></div>`;
  mechanisms[2].html = `<div class="method-theater mpe-theater"><div class="mpe-context"><div class="recent-supervision"><span class="node-label">Recent observations</span><div class="mpe-recent">${ image('evidence-f1.png', 'Accessible recent context') }<div class="masked-slot">${ image('evidence-f2.png', 'Selected past-event target') }<span class="slot-mask">Masked<br>target slot</span></div><i class="masked-separator" title="Trailing separator"></i>${ image('evidence-f3.png', 'Remaining accessible context') }</div></div><div class="teacher-node"><span class="node-label">Training target</span>${ image('evidence-f2.png', 'Past event provided to the frozen teacher') }<strong>Frozen DINOv2</strong></div></div><div class="mpe-paths"><div><div class="bank-context">${ image('evidence-f1.png', 'Accessible bank frame') }<span>Bank + remaining recent context</span></div><span class="down-route">↓</span><div class="diagram-node query-node"><strong>Memory queries</strong><div class="query-dots"><i></i><i></i><i></i><i></i></div></div><span class="down-route">↓</span><div class="prediction-node"><span>Prediction head</span><div class="feature-grid">${ cells() }</div></div></div><div class="teacher-path"><span class="down-route">↓</span><div class="target-features"><span>Teacher features</span><div class="feature-grid">${ cells() }</div><small>Stop-gradient</small></div></div></div><div class="mpe-loss"><strong>Match predicted and teacher features</strong><span>Auxiliary supervision · training only</span></div></div>`;
  mechanisms[0].title = 'Keep the event, after the interaction.';
  mechanisms[0].desc = 'A candidate stays in the recent window while motion context accumulates. At eviction, the visual\u2013motion selector decides which interaction to retain in the 16-slot bank.';
  mechanisms[1].title = 'Preserve the reader. Train the controller.';
  mechanisms[1].desc = 'LoRA constrains updates to the pretrained VLM. The action expert learns control with full capacity, conditioned on the layer-wise prefix representations.';
  mechanisms[2].title = 'Give queries a reason to read the past.';
  mechanisms[2].desc = 'Mask a past interaction from the queries and predict its frozen DINOv2 features from the available context. This adds historical supervision beyond routine action learning.';
  mechanismPhases[0] = [
    [
      'Keep the recent context',
      'The candidate interaction is still in the recent visual window.'
    ],
    [
      'Wait for the motion context',
      'By eviction time, the relevant motion has already been observed.'
    ],
    [
      'Score the interaction',
      'Visual appearance and motion context jointly identify the event.'
    ],
    [
      'Retain the evidence',
      'The selected event enters the bounded keyframe bank.'
    ]
  ];
  mechanismPhases[1] = [
    [
      'Start with a capable reader',
      'The pretrained VLM provides visual semantics.'
    ],
    [
      'Constrain the VLM updates',
      'Rank-16 LoRA adapts the reader while keeping its base weights frozen.'
    ],
    [
      'Learn control with full capacity',
      'The action expert receives layer-wise prefix context.'
    ],
    [
      'Preserve historical readout',
      'The goal is to keep past evidence decodable during action adaptation.'
    ]
  ];
  mechanismPhases[2] = [
    [
      'Choose a past interaction',
      'The selected event supplies the reconstruction target.'
    ],
    [
      'Mask the direct shortcut',
      'The target recent slot and its trailing separator are hidden from queries.'
    ],
    [
      'Aggregate the available history',
      'Bank frames and remaining recent observations stay accessible.'
    ],
    [
      'Supervise the query representation',
      'The prediction head matches frozen teacher features; no teacher is used at deployment.'
    ]
  ];
  const basePhase = setMechanismPhase;
  setMechanismPhase = function (p) {
    basePhase(p);
    const el = document.querySelector('#phase-caption');
    if (el && !reduceMotion)
      el.animate([
        {
          opacity: 0.2,
          transform: 'translateY(5px)'
        },
        {
          opacity: 1,
          transform: 'translateY(0)'
        }
      ], {
        duration: 300,
        easing: 'cubic-bezier(.2,.8,.2,1)'
      });
  };
  showMechanism(0);
  // One family of logo colors across the benchmark, method, and video controls.
  const rank = document.querySelector('#all-benchmark-boards');
  const colorRank = () => {
    const active = document.querySelector('[data-leaderboard][aria-selected=true]');
    if (active)
      rank.dataset.palette = active.dataset.leaderboard;
  };
  new MutationObserver(colorRank).observe(rank, { childList: true });
  colorRank();
}

function initializeMethodViews() {
  const methodModes = Array.from(document.querySelectorAll('[data-method-mode]'));
  function methodMode(mode) {
    document.querySelector('#method-overview').hidden = mode !== 'overview';
    document.querySelector('#method-details').hidden = mode !== 'details';
    methodModes.forEach(button => button.setAttribute('aria-pressed', button.dataset.methodMode === mode));
  }
  methodModes.forEach(button => button.addEventListener('click', () => methodMode(button.dataset.methodMode)));
  document.querySelectorAll('[data-method-jump]').forEach(link => link.addEventListener('click', () => {
    methodMode('details');
    document.querySelector('[data-mechanism="' + link.dataset.methodJump + '"]').click();
  }));

  const cards = Array.from(document.querySelectorAll('.dual-card'));
  cards.forEach(card => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'trace-control';
    const evidence = card.classList.contains('evidence-sparse');
    button.textContent = evidence ? 'Trace the brief cue' : 'Highlight history-dependent actions';
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-controls', card.querySelector('.sparsity-visual').id);
    button.addEventListener('click', () => {
      const active = card.classList.toggle('trace-active');
      button.setAttribute('aria-pressed', active);
    });
    card.append(button);
  });
}
