function renderResults() {
  if (window.renderTaskBreakdown)
    return window.renderTaskBreakdown();
  const d = results[currentResult];
  if (!d || !$('#mean-bars'))
    return;
  document.documentElement.style.setProperty('--result-tone', d.tone);
  document.documentElement.style.setProperty('--result-tint', d.tint);
  $$('[data-results]').forEach(b => b.setAttribute('aria-pressed', b.dataset.results === currentResult));
  $('#mean-bars').innerHTML = [
    [
      'EventVLA',
      d.baseline,
      false
    ],
    [
      'S\xB2Mem',
      d.ours,
      true
    ]
  ].map(([n, v, o]) => `<div class="mean-row ${ o ? 'ours' : '' }"><span>${ n }</span><div class="mean-track"><i style="--w:${ v }%"></i></div><strong>${ v.toFixed(1) }%</strong></div>`).join('');
  $('#gain-number').innerHTML = '+' + d.gain.toFixed(1) + '<small>pp</small>';
  $('#gain-detail').textContent = `${ d.ours.toFixed(1) }% mean task success on ${ d.name }.`;
  $('#gain-label').textContent = currentResult === 'rmbench' ? 'vs. EventVLA (VA only)' : 'vs. EventVLA';
  $('#board-title').textContent = d.name + ' comparison';
  $('#board-head').innerHTML = `<tr><th>Rank</th><th>Method</th>${ d.tasks.map(t => `<th class="detail-col" ${ details ? '' : 'hidden' }>${ escapeHTML(t) }</th>`).join('') }<th style="text-align:right">Mean (%)</th></tr>`;
  $('#board-body').innerHTML = d.rows.map((m, i) => `<tr ${ m.ours ? 'class="ours"' : '' }><td><span class="rank">${ String(i + 1).padStart(2, '0') }</span></td><th scope="row">${ escapeHTML(m.name) }<span class="table-sub">${ escapeHTML(m.protocol) }</span></th>${ m.tasks.map(v => `<td class="detail-col" ${ details ? '' : 'hidden' }>${ v.toFixed(1) }</td>`).join('') }<td class="score">${ m.mean.toFixed(1) }</td></tr>`).join('');
  $('#board-note').textContent = d.note;
  $('#table-toggle').setAttribute('aria-expanded', details);
}

function bindTaskBreakdownControls() {
  $$('[data-results]').forEach(b=>b.onclick=()=>{currentResult=b.dataset.results;renderResults()});$('#table-toggle').onclick=()=>{details=!details;renderResults()};
}

let resultsRequest;
function loadResults() {
  return resultsRequest ??= readJSON('data/benchmark-results.json').catch(error => {
    resultsRequest = null;
    throw error;
  });
}

function initializeTaskBreakdownAndAnalysis() {
  const escapeHTML = s => String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    '\'': '&#39;'
  }[c]));
  window.escapeHTML = escapeHTML;
  let comparisonKey = '';
  window.renderTaskBreakdown = () => {
    const d = results[currentResult];
    if (!d)
      return;
    const candidates = d.rows.map((r, i) => ({
      ...r,
      index: i
    })).filter(r => !r.ours);
    let selected = candidates.find(r => r.name + '|' + r.protocol === comparisonKey) || candidates.find(r => r.name === 'EventVLA' && Math.abs(r.mean - d.baseline) < 0.01) || candidates[0];
    comparisonKey = selected.name + '|' + selected.protocol;
    const sel = document.querySelector('#compare-method');
    sel.innerHTML = candidates.map(r => `<option value="${ r.index }" ${ r.index === selected.index ? 'selected' : '' }>${ escapeHTML(r.name + ' \xB7 ' + r.protocol) }</option>`).join('');
    document.querySelector('#task-breakdown-body').hidden = !details;
    document.querySelector('#table-toggle').setAttribute('aria-expanded', details);
    document.querySelector('#board-title').textContent = d.name + ' \xB7 success rate (%)';
    document.querySelectorAll('[data-results]').forEach(b => b.setAttribute('aria-pressed', b.dataset.results === currentResult));
    const ours = d.rows.find(r => r.ours);
    document.querySelector('#board-head').innerHTML = `<tr><th>Task</th><th>S²Mem</th><th>${ escapeHTML(selected.name) }</th><th>Difference</th></tr>`;
    document.querySelector('#board-body').innerHTML = d.tasks.map((t, i) => {
      let delta = ours.tasks[i] - selected.tasks[i];
      return `<tr><th scope="row">${ escapeHTML(t) }</th><td class="our-task-value">${ ours.tasks[i].toFixed(1) }</td><td>${ selected.tasks[i].toFixed(1) }</td><td class="${ delta >= 0 ? 'positive' : 'negative' }">${ delta > 0 ? '+' : '' }${ delta.toFixed(1) } pp</td></tr>`;
    }).join('') + `<tr class="task-mean"><th>Unweighted task mean</th><td class="our-task-value">${ ours.mean.toFixed(1) }</td><td>${ selected.mean.toFixed(1) }</td><td>${ ours.mean - selected.mean > 0 ? '+' : '' }${ (ours.mean - selected.mean).toFixed(1) } pp</td></tr>`;
    document.querySelector('#board-note').textContent = selected.protocol + '. ' + d.note;
  };
  document.querySelector('#compare-method').onchange = e => {
    const r = results[currentResult].rows[+e.target.value];
    comparisonKey = r.name + '|' + r.protocol;
    window.renderTaskBreakdown();
  };
  function renderTaskResults() {
    loadResults().then(d => {
      results = d;
      window.renderTaskBreakdown();
    }).catch(() => showLoadRetry($('#results'), 'Results could not load', renderTaskResults));
  }
  renderTaskResults();
  const labs = [
    {
      tag: 'ACCESSIBILITY \xB7 WRITE TIMING',
      question: 'Does waiting for the interaction help choose the evidence?',
      finding: 'The candidate is scored when it leaves the recent window, after motion context has accumulated.',
      value: '90.0',
      unit: '%',
      detail: 'Cover Blocks \xB7 45 / 50 successful episodes',
      protocol: 'Cover Blocks with the same bank capacity and frozen policy. Arrival-time selection reaches 38/50; eviction-time selection reaches 45/50. The comparison tests write timing.',
      bars: [
        [
          'Arrival-time',
          76
        ],
        [
          'Eviction-time',
          90
        ]
      ],
      tone: '#54b4cc',
      foot: 'Task success (%) \xB7 same bank capacity'
    },
    {
      tag: 'DECODABILITY \xB7 ADAPTATION',
      question: 'Does the reader still recognize historical content?',
      finding: 'Rank-16 LoRA preserves stronger identity readout than full fine-tuning under the manuscript probe protocol.',
      value: '93.0',
      unit: '%',
      detail: 'Layer-averaged identity probe \xB7 Full FT: 76.0%',
      protocol: 'The layer-averaged identity probe in main-paper Table 6. These values are distinct from pooled and final-layer readout diagnostics in the supplement.',
      bars: [
        [
          'Full fine-tuning',
          76
        ],
        [
          'LoRA-16',
          93
        ]
      ],
      tone: '#b99add',
      foot: 'Layer-averaged identity accuracy (%)'
    },
    {
      tag: 'BEHAVIORAL RELIANCE \xB7 HISTORY SWAP',
      question: 'When only visual history changes, does the target change too?',
      finding: 'The visual-only intervention holds current inputs and robot-state history fixed, then changes the historical visual evidence.',
      value: '92.0',
      unit: '%',
      detail: 'Visual-only history swap \xB7 46 / 50 correct target switches',
      protocol: 'Visual-only paired history intervention from main-paper Table 7. Correct target-switch counts use 50 pairs as the denominator. The diagram illustrates the intervention; the rate is the reported experiment.',
      tone: '#db9cc9'
    }
  ];
  let currentLab = 0, swap = 0;
  function plotBars(d) {
    return `<div class="lab-chart-title">${ d.foot }</div><div class="lab-bars">${ d.bars.map(([n, v], i) => `<div class="lab-bar-row"><div class="bar-row-label"><span>${ n }</span><strong>${ v.toFixed(1) }%</strong></div><div class="lab-bar-track"><i class="${ i ? 'tested' : 'reference' }" style="--target:${ v }%"></i></div></div>`).join('') }</div><div class="lab-axis"><span>0</span><span>25</span><span>50</span><span>75</span><span>100%</span></div>`;
  }
  function swapGraphic() {
    return `<div class="swap-conditions">Current observation · state history · instruction fixed</div><div class="swap-test" data-history="${ swap }"><div class="history-pair"><div class="history-token ${ swap === 0 ? 'selected' : '' }"><i></i><i></i><i></i><b>History A</b></div><div class="history-token history-b ${ swap === 1 ? 'selected' : '' }"><i></i><i></i><i></i><b>History B</b></div></div><div class="swap-path"><i></i></div><div class="target-output"><span>Selected target</span><b>Target ${ swap ? 'B' : 'A' }</b></div></div><button id="switch-history" class="switch-history">Switch visual history</button>`;
  }
  function drawLab() {
    const motion = document.querySelector('#motion-details');
    motion.hidden = currentLab !== 0;
    if (motion.hidden)
      motion.open = false;
    const d = labs[currentLab], panel = document.querySelector('#lab-panel');
    panel.style.setProperty('--lab-tone', d.tone);
    document.querySelector('#lab-kicker').textContent = d.tag;
    document.querySelector('#lab-question').textContent = d.question;
    document.querySelector('#lab-finding').textContent = d.finding;
    document.querySelector('#lab-metric').innerHTML = `<strong>${ d.value }<small>${ d.unit }</small></strong><span>${ d.detail }</span>`;
    document.querySelector('#lab-protocol-text').textContent = d.protocol;
    document.querySelector('#lab-viz').innerHTML = d.bars ? plotBars(d) : swapGraphic();
    document.querySelectorAll('[data-lab]').forEach((b, i) => {
      b.setAttribute('aria-selected', i === currentLab);
      b.tabIndex = i === currentLab ? 0 : -1;
    });
    panel.animate([
      {
        opacity: 0.45,
        transform: 'translateY(5px)'
      },
      {
        opacity: 1,
        transform: 'translateY(0)'
      }
    ], {
      duration: 340,
      easing: 'cubic-bezier(.22,.61,.36,1)'
    });
    document.querySelectorAll('.lab-bar-track i').forEach((el, i) => el.animate([
      { width: '0%' },
      { width: el.style.getPropertyValue('--target') }
    ], {
      duration: 900,
      delay: i * 120,
      easing: 'cubic-bezier(.2,.8,.2,1)',
      fill: 'both'
    }));
    const sw = document.querySelector('#switch-history');
    if (sw)
      sw.onclick = () => {
        swap = 1 - swap;
        drawLab();
      };
  }
  document.querySelectorAll('[data-lab]').forEach(b => b.onclick = () => {
    currentLab = +b.dataset.lab;
    drawLab();
  });
  document.querySelector('#lab-replay').onclick = drawLab;
  drawLab();
  let labSeen = false;
  new IntersectionObserver(es => {
    if (es[0].isIntersecting && !labSeen) {
      labSeen = true;
      drawLab();
    }
  }, { threshold: 0.3 }).observe(document.querySelector('#lab-panel'));
}

function initializeLeaderboard() {
  let benchmark = 'robotwin', data = null;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    '\'': '&#39;'
  }[c]));
  function draw() {
    if (!data)
      return;
    currentResult = benchmark;
    renderResults();
    const d = data[benchmark], rows = [...d.rows].sort((a, b) => b.mean - a.mean);
    const box = document.querySelector('#all-benchmark-boards');
    const section = box.closest('#results');
    section.dataset.benchmark = benchmark;
    box.innerHTML = `<div class="rank-spotlight"><p class="eyebrow">S²Mem · <span>${ esc(d.name) }</span></p><strong>${ d.ours.toFixed(1) }<small>%</small></strong><span>mean task success</span><div class="rank-gain">+${ d.gain.toFixed(1) } <small>percentage points</small></div><p>over EventVLA</p><div class="rank-reference" aria-label="Mean success comparison"><div><span>EventVLA</span><b>${ d.baseline.toFixed(1) }%</b><i style="--value:${ d.baseline }%"></i></div><div><span>S²Mem</span><b>${ d.ours.toFixed(1) }%</b><i style="--value:${ d.ours }%"></i></div></div><button class="rank-detail" data-rank-detail>Per-task results</button></div><div class="rank-comparison"><div class="rank-column-head"><span>Method · manuscript protocol</span><span>Mean success (%)</span></div><ol class="rank-list">${ rows.map((r, i) => `<li class="${ r.ours ? 'is-ours' : r.name === 'EventVLA' && !/reproduced/i.test(r.protocol) ? 'is-reference' : '' }" style="--delay:${ i * 45 }ms"><span class="rank-position">${ i + 1 }</span><div class="rank-method"><strong>${ esc(r.name) }</strong><span>${ esc(r.protocol) }</span></div><div class="rank-track"><i style="--score:${ r.mean }%"></i></div><b class="rank-value">${ r.mean.toFixed(1) }<small>%</small></b></li>`).join('') }</ol><p class="rank-note">${ esc(d.note) }</p></div>`;
    document.querySelectorAll('[data-leaderboard]').forEach(b => b.setAttribute('aria-selected', b.dataset.leaderboard === benchmark));
    box.querySelector('[data-rank-detail]').onclick = () => {
      currentResult = benchmark;
      details = true;
      renderResults();
      document.querySelector('.task-breakdown').scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });
    };
    animateBars();
  }
  function animateBars() {
    if (matchMedia('(prefers-reduced-motion:reduce)').matches)
      return;
    document.querySelectorAll('.rank-track i').forEach((el, i) => el.animate([
      { width: '0%' },
      { width: el.style.getPropertyValue('--score') }
    ], {
      duration: 1000,
      delay: i * 40,
      easing: 'cubic-bezier(.2,.8,.2,1)',
      fill: 'both'
    }));
  }
  const seen = new Set();
  new IntersectionObserver(es => {
    if (es[0].isIntersecting && !seen.has(benchmark)) {
      seen.add(benchmark);
      animateBars();
    }
  }, { threshold: 0.15 }).observe(document.querySelector('#all-benchmark-boards'));
  document.querySelectorAll('[data-leaderboard]').forEach(b => b.onclick = () => {
    benchmark = b.dataset.leaderboard;
    draw();
  });
  document.querySelectorAll('[data-benchmark-jump]').forEach(b => b.onclick = () => {
    benchmark = b.dataset.benchmarkJump;
    draw();
  });
  function loadLeaderboard() {
    loadResults().then(r => {
      data = r;
      draw();
    }).catch(() => showLoadRetry($('#all-benchmark-boards'), 'Leaderboard could not load', loadLeaderboard));
  }
  loadLeaderboard();
  const gallery = document.querySelector('#gallery-panel'), screen = document.querySelector('.recording-screen'), player = document.querySelector('#recording-player');
  screen.dataset.framing = 'workspace';
  document.querySelectorAll('[data-framing]').forEach(b => b.onclick = () => {
    screen.dataset.framing = b.dataset.framing;
    document.querySelectorAll('[data-framing]').forEach(x => x.setAttribute('aria-pressed', x === b));
  });
  player.addEventListener('ratechange', syncRecordingSpeed);
  syncRecordingSpeed();
}

function initializeMotionWindowExplorer() {
  const explorer = document.querySelector('#motion-window-explorer');
  const slider = explorer.querySelector('input');
  const value = explorer.querySelector('output');
  const note = explorer.querySelector('#motion-window-note');
  const buttons = [...explorer.querySelectorAll('[data-window-index]')];
  const windows = [0, 2, 5, 10, 20];
  // Paired motion-window sweep in the supplement, 50 episodes per task.
  const sweep = [
    ['Cover Blocks', [4, 0, 40, 42, 46]],
    ['Pick the Unhidden Block', [23, 38, 48, 49, 49]],
    ['Pick Objects in Order', [37, 50, 50, 50, 50]],
    ['Reproduce Route', [24, 44, 42, 50, 50]]
  ];
  const rows = sweep.map(([task]) => {
    const row = document.createElement('div');
    row.className = 'motion-window-row';
    const label = document.createElement('span');
    label.textContent = task;
    const track = document.createElement('div');
    track.className = 'motion-window-track';
    track.setAttribute('aria-hidden', 'true');
    const fill = document.createElement('i');
    track.append(fill);
    const score = document.createElement('strong');
    row.append(label, track, score);
    return {row, fill, score};
  });
  explorer.querySelector('.motion-window-bars').replaceChildren(...rows.map(({row}) => row));
  function render() {
    const index = Number(slider.value);
    const seconds = windows[index];
    value.textContent = seconds + ' s';
    slider.setAttribute('aria-valuetext', seconds + ' seconds');
    rows.forEach(({fill, score}, i) => {
      const successes = sweep[i][1][index];
      fill.style.width = successes * 2 + '%';
      score.textContent = successes * 2 + '%';
      score.title = successes + ' out of 50 successful episodes';
    });
    note.textContent = seconds === 0
      ? 'At 0 s, the selector scores a frame on arrival.'
      : seconds === 2
        ? 'At 2 s, Cover Blocks drops to 0/50. More context helps at later settings.'
        : 'Cover Blocks succeeds in ' + sweep[0][1][index] + ' of 50 episodes at ' + seconds + ' s.';
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', i === index));
  }
  slider.addEventListener('input', render);
  buttons.forEach((button, i) => button.addEventListener('click', () => {
    slider.value = i;
    render();
  }));
  render();
}
