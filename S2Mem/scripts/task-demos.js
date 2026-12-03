function cancelRecordingLoad() {
  recordingGeneration++;
  recordingCleanup();
  recordingCleanup = () => {};
}
function recordingURL(record) {
  const version = record.task.includes('Button') ? 'button-review-1' : fullViewTasks.has(record.task) && record.source_type === 'paced-demonstration' ? 'event-review-3' : '11.1';
  return record.video + '?v=' + version;
}
function syncRecordingSpeed() {
  const rate = player.playbackRate;
  if (!Number.isFinite(rate) || rate <= 0) return;
  player.dataset.presentationRate = String(rate);
  if (player.defaultPlaybackRate !== rate) player.defaultPlaybackRate = rate;
}
function setVideo(video, record, {immediate = false, time = 0, play = !reduceMotion} = {}) {
  const rate = Number(video.dataset.presentationRate || video.playbackRate || 1);
  const muted = video.muted;
  const volume = video.volume;
  cancelRecordingLoad();
  const generation = recordingGeneration;
  const isCurrent = () => generation === recordingGeneration;
  let loaded = false;
  let playRequested = false;
  let preloadObserver;
  let playObserver;
  let loadingTimer;
  let fallbackTimer;
  let fallbackRequest;
  let recordingObjectURL;
  let loading = $('#recording-loading');
  if (!loading) {
    loading = document.createElement('span');
    loading.id = 'recording-loading';
    loading.className = 'recording-loading';
    loading.textContent = 'Loading recording…';
    loading.setAttribute('role', 'status');
    loading.hidden = true;
    video.parentElement.append(loading);
  }
  const hideLoading = () => {
    if (!isCurrent()) return;
    clearTimeout(loadingTimer);
    clearTimeout(fallbackTimer);
    loading.hidden = true;
  };
  const restoreTime = () => {
    if (!isCurrent()) return;
    if (time > 0) video.currentTime = Number.isFinite(video.duration) ? Math.min(time, Math.max(0, video.duration - .05)) : time;
  };
  recordingCleanup = () => {
    preloadObserver?.disconnect();
    playObserver?.disconnect();
    clearTimeout(fallbackTimer);
    fallbackRequest?.abort();
    if (recordingObjectURL) URL.revokeObjectURL(recordingObjectURL);
    video.removeEventListener('loadedmetadata', restoreTime);
    for (const event of ['loadeddata', 'canplay', 'error', 'pause']) video.removeEventListener(event, hideLoading);
    clearTimeout(loadingTimer);
    loading.hidden = true;
  };
  video.pause();
  video.removeAttribute('autoplay');
  video.poster = record.poster ? record.poster + '?v=11.1' : '';
  video.dataset.recordingId = record.id;
  video.defaultPlaybackRate = rate;
  video.muted = muted;
  video.volume = volume;
  video.playbackRate = rate;
  syncRecordingSpeed();
  const requestPlay = () => {
    const bounds = video.getBoundingClientRect();
    if (!rollouts.open || !isCurrent() || !loaded || !play || playRequested || document.hidden) return;
    if (!immediate && (bounds.height <= 0 || bounds.bottom <= 0 || bounds.top >= innerHeight)) return;
    playRequested = true;
    playObserver?.disconnect();
    // A pending play() is cancelled by a user's pause; canplay never restarts it.
    video.play().catch(() => {});
  };
  const loadRecording = () => {
    if (!rollouts.open || !isCurrent() || loaded) return;
    loaded = true;
    preloadObserver?.disconnect();
    video.addEventListener('loadedmetadata', restoreTime, {once: true});
    for (const event of ['loadeddata', 'canplay', 'error', 'pause']) video.addEventListener(event, hideLoading, {once: true});
    video.preload = 'auto';
    video.src = recordingURL(record);
    video.playbackRate = Number(video.dataset.presentationRate || rate);
    loadingTimer = setTimeout(() => {
      if (isCurrent() && !video.paused && video.readyState < 2 && !video.error) loading.hidden = false;
    }, 800);
    requestPlay();
    if (currentSuite !== 'real') return;
    fallbackTimer = setTimeout(async () => {
      if (!rollouts.open || !isCurrent() || video.paused || video.readyState >= 2) return;
      fallbackRequest = new AbortController();
      try {
        const response = await fetch(recordingURL(record), {signal: fallbackRequest.signal, priority: 'high'});
        const bytes = Number(response.headers.get('content-length'));
        if (!response.ok || !bytes || bytes > 2_000_000) {
          await response.body?.cancel();
          return;
        }
        const blob = await response.blob();
        if (!rollouts.open || !isCurrent() || video.paused || video.readyState >= 2) return;
        recordingObjectURL = URL.createObjectURL(blob);
        video.src = recordingObjectURL;
        video.play().catch(() => {});
      } catch {
        // The original streaming request can still complete.
      }
    }, 1400);
  };
  if ('IntersectionObserver' in window) {
    preloadObserver = new IntersectionObserver(entries => {
      if (isCurrent() && entries.some(entry => entry.isIntersecting)) loadRecording();
    }, {rootMargin: '180px'});
    preloadObserver.observe(video);
    if (play) {
      playObserver = new IntersectionObserver(entries => {
        if (isCurrent() && entries.some(entry => entry.isIntersecting)) {
          loadRecording();
          requestPlay();
        }
      }, {threshold: .01});
      playObserver.observe(video);
    }
    if (immediate) loadRecording();
  } else {
    loadRecording();
  }
}

function suiteRecords(){return currentSuite==='real'?gallery:simulations.filter(r=>r.suite===currentSuite);}
function configRecords(){return suiteRecords().filter(r=>r.task===currentTask&&(!currentPlatform||r.platform===currentPlatform));}
function chooseSuite(suite, record) {
  currentSuite = suite;
  const panel = $('#gallery-panel');
  panel.dataset.real = suite === 'real';
  $$('[data-suite]').forEach(button => {
    const active = button.dataset.suite === suite;
    button.setAttribute('aria-selected', active);
    button.tabIndex = active ? 0 : -1;
  });
  panel.setAttribute('aria-labelledby', 'tab-' + suite);
  const records = suiteRecords();
  const names = suite === 'real'
    ? taskOrder.filter(task => records.some(item => item.task === task))
    : [...new Set(records.map(item => item.task))];
  $('#task-strip').innerHTML = names.map(task => `<button data-task="${escapeHTML(task)}" aria-pressed="false">${escapeHTML(shorts[task] || task)}</button>`).join('');
  if (record) chooseTask(record.task, record.platform, record.id);
  else if (names.length) window.showEpisodeOverview();
  else {
    $('#recording-title').textContent = 'Recordings are being prepared';
    $('#recording-setting').textContent = 'Please check back shortly.';
  }
}
function chooseTask(task, preferredPlatform, recordingId) {
  window.closeEpisodeOverview?.();
  currentTask = task;
  const recs = suiteRecords().filter(r => r.task === task);
  const platforms = [...new Set(recs.map(r => r.platform))];
  currentPlatform = platforms.includes(preferredPlatform) ? preferredPlatform : platforms.includes('DOS W1') ? 'DOS W1' : platforms.includes(currentPlatform) ? currentPlatform : platforms[0];
  $$('[data-task]').forEach(b => b.setAttribute('aria-pressed', b.dataset.task === task));
  $('#platform-switch').innerHTML = platforms.length > 1 ? platforms.map(p => `<button data-platform="${ escapeHTML(p) }" aria-pressed="${ p === currentPlatform }">${ escapeHTML(p) }</button>`).join('') : '';
  renderConfigs(recordingId);
}
function renderConfigs(recordingId) {
  const recs = configRecords();
  $('#config-count').textContent = recs.length + (recs.length === 1 ? ' recording' : ' recordings');
  const isMatrix = currentTask === 'Press Button Hard';
  $('#config-grid').classList.toggle('is-matrix', isMatrix);
  $('#config-help').textContent = isMatrix ? 'Left button \xD7 middle button \xB7 1\u20135 presses each' : currentTask.includes('OOD') ? 'Choose a recorded object / instruction setting.' : 'Choose an instruction and configuration.';
  $('#config-grid').innerHTML = recs.map((r, i) => `<button data-config="${ i }" aria-pressed="false" title="${ escapeHTML(r.label) }">${ escapeHTML(isMatrix ? r.label.replace('Left ', '').replace(' \xB7 Middle ', ' \xD7 ') : r.label) }</button>`).join('');
  if (recs.length)
    chooseRecord(Math.max(0, recs.findIndex(r => r.id === recordingId)));
}
function chooseRecord(index) {
  const recs = configRecords();
  const r = recs[index];
  if (!r)
    return;
  selected = r;
  applyRecordingFraming(r);
  $('#copy-recording').disabled = false;
  $('#copy-recording-status').textContent = '';
  setVideo(player, r, {
    immediate: true,
    play: true
  });
  $('#video-fallback').hidden = true;
  $$('[data-config]').forEach((b, i) => b.setAttribute('aria-pressed', i === index));
  $('#recording-suite').textContent = currentSuite === 'real' ? 'Real world' : currentSuite === 'rmbench' ? 'RMBench' : 'RoboTwin-MeM';
  $('#recording-platform').textContent = r.platform || '';
  $('#recording-title').textContent = r.task;
  $('#recording-setting').textContent = r.label;
  syncRecordingSpeed();
  $('#recording-note').textContent = recordingNote(r);
  $('#config-details').innerHTML = `<b>${ escapeHTML(r.platform || 'Simulator') }</b>${ currentSuite === 'real' ? 'Front camera \xB7 RGB' : 'Full task recording' }`;
  $('#gallery-summary').textContent = currentSuite === 'real' ? `${ gallery.length } recordings across seven task groups · ${ gallery.filter(x => !x.task.includes('OOD')).length } regular configurations + ${ gallery.filter(x => x.task.includes('OOD')).length } OOD recordings` : `${ new Set(suiteRecords().map(r => r.task)).size } tasks · ${ suiteRecords().length } selected recordings`;
}

function bindRecordingControls() {
  $$('[data-suite]').forEach(b => b.onclick = () => chooseSuite(b.dataset.suite));
  $('#task-strip').onclick = e => {
    const b = e.target.closest('[data-task]');
    if (b)
      chooseTask(b.dataset.task);
  };
  $('#platform-switch').onclick = e => {
    const b = e.target.closest('[data-platform]');
    if (!b)
      return;
    currentPlatform = b.dataset.platform;
    $$('[data-platform]').forEach(x => x.setAttribute('aria-pressed', x === b));
    renderConfigs();
  };
  $('#config-grid').onclick = e => {
    const b = e.target.closest('[data-config]');
    if (b)
      chooseRecord(+b.dataset.config);
  };
  $('#next-recording').onclick = () => {
    const recs = configRecords();
    if (recs.length)
      chooseRecord((recs.indexOf(selected) + 1) % recs.length);
  };
  player.addEventListener('error', () => {
    if (player.error && player.getAttribute('src'))
      $('#video-fallback').hidden = false;
  });
  $('#retry-video').onclick = () => {
    if (!selected)
      return;
    const time = Number.isFinite(player.currentTime) ? player.currentTime : 0;
    $('#video-fallback').hidden = true;
    setVideo(player, selected, {
      immediate: true,
      time,
      play: true
    });
  };
}

function updateGallery() {
  if (!rollouts.open) return;
  if (!recordingsReady) {
    loadRecordings();
    return;
  }
  const link = pendingGalleryLink;
  pendingGalleryLink = null;
  const real = link?.recording && gallery.find(item => item.id === link.recording);
  const record = real || (link?.recording && simulations.find(item => item.id === link.recording));
  const defaultSuite = galleryInitialized || simulations.length ? currentSuite : 'real';
  const suite = real ? 'real' : record?.suite || link?.suite || defaultSuite;
  const panel = $('#gallery-panel');
  const needsPlayer = link?.target && panel.contains(link.target);
  if (record || link?.suite || !galleryInitialized) {
    const first = needsPlayer && (suite === 'real' ? gallery[0] : simulations.find(item => item.suite === suite));
    chooseSuite(suite, record || first);
    galleryInitialized = true;
  }
  if (link?.target) {
    if (panel.hidden && needsPlayer) {
      const first = suiteRecords()[0];
      if (first) chooseTask(first.task, first.platform, first.id);
    } else if ($('#episode-overview').contains(link.target) && $('#episode-overview').hidden) {
      window.showEpisodeOverview();
    }
    if (link.target !== rollouts) link.target.scrollIntoView();
  }
}

function loadRecordings() {
  return recordingsRequest ??= Promise.allSettled([
    readJSON('data/real-recordings.json'), readJSON('data/simulation-recordings.json')
  ]).then(([real, sim]) => {
    if (real.status === 'fulfilled') {
      gallery = real.value.sort((a,b) => a.task === b.task && a.task === 'Press Button X Times · OOD' ? parseInt(a.label) - parseInt(b.label) : 0);
    }
    if (sim.status === 'fulfilled') simulations = sim.value;
    recordingsReady = true;
    if (real.status === 'rejected' || sim.status === 'rejected') {
      const failedLink = pendingGalleryLink;
      const failedURL = location.href;
      showLoadRetry(rollouts.querySelector('.experiment-fold-body'), 'Some recordings could not load', () => {
        recordingsRequest = null;
        recordingsReady = false;
        galleryInitialized = false;
        if (location.href === failedURL) pendingGalleryLink = failedLink;
        updateGallery();
      });
    }
    updateGallery();
  });
}

function bindRecordingShareLink() {
  $('#copy-recording').addEventListener('click', async () => {
    if (!selected) return;
    const url = new URL(location.href);
    url.searchParams.set('recording', selected.id);
    url.hash = 'rollouts';
    const status = $('#copy-recording-status');
    try {
      await navigator.clipboard.writeText(url.href);
      status.textContent = 'Link copied.';
    } catch {
      const field = document.createElement('input');
      field.type = 'url';
      field.value = url.href;
      field.readOnly = true;
      field.setAttribute('aria-label', 'Recording link');
      status.replaceChildren(field);
      field.select();
    }
  });
}

function recordingNote(record) {
  if (currentSuite !== 'real') return 'Simulator task recording';
  if (record.task === 'Press Button X Times · OOD') return 'Front camera · Recorded execution · Stationary tail trimmed.';
  switch (record.source_type) {
    case 'paced-demonstration':
      return 'Front camera · Brief pauses added for viewing.';
    case 'dataset_ground_truth_replay_with_live_model_inference':
      return 'Front camera · Action replay with live model inference.';
    default:
      return 'Front camera · Original recording timing.';
  }
}

function applyRecordingFraming(record) {
  player.loop = currentSuite !== 'real';
  const screen = $('.recording-screen');
  screen.dataset.framing = 'workspace';
  if (currentSuite !== 'real') {
    delete screen.dataset.workspaceCrop;
    return;
  }
  screen.dataset.workspaceCrop = record.task.includes('OOD')
    ? 'ood'
    : record.platform === 'DOS W1' ? 'dos' : 'aloha';
}

function initializeCollectionMontage() {
  const players = [
    [document.querySelector('#wall-video'), document.querySelector('#wall-toggle'), 'montage']
  ];
  const state = new Map();
  function sync(video, entry) {
    const expanded = rollouts.open && video.closest('.collection-wall').open;
    if (expanded && !video.hasAttribute('src') && video.dataset.src) {
      if (video.dataset.poster) video.poster = video.dataset.poster;
      video.src = video.dataset.src;
    }
    const active = expanded && entry.inView && !document.hidden && !document.querySelector('dialog[open]');
    if (active && entry.wanted && !video.ended) {
      video.play().catch(() => {});
    } else if (!active && !video.paused) {
      entry.autoPauses++;
      video.pause();
    }
  }

  const observer = new IntersectionObserver(entries => {
    for (const {target: video, isIntersecting} of entries) {
      const entry = state.get(video);
      entry.inView = isIntersecting;
      sync(video, entry);
    }
  }, {threshold: .12});

  for (const [video, button, label] of players) {
    const entry = {inView: false, wanted: !reduceMotion, autoPauses: 0};
    state.set(video, entry);
    const updateButton = () => {
      const name = (video.paused ? 'Play ' : 'Pause ') + label;
      button.textContent = name;
      button.setAttribute('aria-label', name);
    };
    video.addEventListener('play', () => { entry.wanted = true; updateButton(); });
    video.addEventListener('pause', () => {
      if (entry.autoPauses) entry.autoPauses--;
      else if (entry.inView && !document.hidden && !document.querySelector('dialog[open]')) entry.wanted = false;
      updateButton();
    });
    video.addEventListener('ended', updateButton);
    button.addEventListener('click', () => {
      if (video.paused) video.play().catch(() => {});
      else video.pause();
    });
    for (const fold of [rollouts, video.closest('.collection-wall')]) {
      fold.addEventListener('toggle', () => sync(video, entry));
    }
    observer.observe(video);
    updateButton();
  }
  document.addEventListener('visibilitychange', () => state.forEach((entry, video) => sync(video, entry)));
  document.querySelector('#film-dialog').addEventListener('close', () => state.forEach((entry, video) => sync(video, entry)));
  document.querySelectorAll('[data-method-jump]').forEach(b=>b.onclick=()=>showMechanism(+b.dataset.methodJump));
  // Enter each issue in sequence; no transparent cover rectangles.
  const narrative=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting)e.target.classList.add('narrative-active')}),{threshold:.18});document.querySelectorAll('.dual-card,.bottleneck-chain,.mechanism-scene').forEach(e=>narrative.observe(e));
}

function initializeTaskPreviews() {
  const overview = document.querySelector('#episode-overview');
  const panel = document.querySelector('#gallery-panel');
  const overviewButton = document.querySelector('#show-episode-overview');
  let builtSuite;
  const visibleMedia = new IntersectionObserver(entries => {
    entries.forEach(({target, isIntersecting}) => {
      if (!rollouts.open || !overview.contains(target) || !isIntersecting || overview.hidden || document.hidden) {
        target.pause();
        return;
      }
      if (!target.getAttribute('src')) target.src = target.dataset.source;
      if (!reduceMotion) target.play().catch(() => {});
    });
  }, {threshold: .35});

  let galleryNear = false;
  let previewsStarted = false;
  let previewRun = 0;
  let previewRequests;
  const previewObjectURLs = new Map();

  function stopPreviews() {
    previewsStarted = false;
    previewRun++;
    previewRequests?.abort();
    overview.querySelectorAll('video').forEach(video => {
      visibleMedia.unobserve(video);
      video.pause();
      if (video.hasAttribute('src')) {
        video.removeAttribute('src');
        video.load();
      }
      const url = previewObjectURLs.get(video);
      if (url) URL.revokeObjectURL(url);
      previewObjectURLs.delete(video);
    });
  }

  function startPreviews() {
    if (previewsStarted || !rollouts.open || !galleryNear || overview.hidden || document.hidden || reduceMotion) return;
    previewsStarted = true;
    const videos = [...overview.querySelectorAll('video')];
    if (currentSuite !== 'real') {
      videos.forEach(video => visibleMedia.observe(video));
      return;
    }
    // Keep the first visible row from competing with the entire gallery for startup bandwidth.
    const run = ++previewRun;
    previewRequests = new AbortController();
    const {signal} = previewRequests;
    videos.sort((a, b) => {
      const distance = video => Math.abs(video.getBoundingClientRect().top - innerHeight / 2);
      return distance(a) - distance(b);
    });
    const startNext = async () => {
      while (run === previewRun && videos.length) {
        const video = videos.shift();
        try {
          const response = await fetch(video.dataset.source, {signal});
          if (!response.ok) throw new Error('Preview unavailable');
          const blob = await response.blob();
          if (signal.aborted || !rollouts.open) return;
          const url = URL.createObjectURL(blob);
          previewObjectURLs.set(video, url);
          video.src = url;
        } catch {
          if (signal.aborted || !rollouts.open) return;
          video.src = video.dataset.source;
        }
        video.play().catch(() => {});
      }
    };
    void startNext();
    void startNext();
  }

  const galleryVisibility = new IntersectionObserver(([entry]) => {
    galleryNear = entry.isIntersecting;
    if (galleryNear) startPreviews();
    else stopPreviews();
  }, {rootMargin: '180px'});
  galleryVisibility.observe(overview);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopPreviews();
    else startPreviews();
  });

  function overviewRecords() {
    const records = suiteRecords();
    if (currentSuite !== 'real') {
      return Array.from(new Map(records.map(record => [record.task, record])).values());
    }
    return ['Mobile ALOHA', 'DOS W1'].flatMap(platform =>
      taskOrder.map(task => records.find(record => record.platform === platform && record.task === task)).filter(Boolean)
    );
  }

  window.showEpisodeOverview = () => {
    cancelRecordingLoad();
    player.pause();
    document.querySelector('#wall-video').pause();
    panel.hidden = true;
    overview.hidden = false;
    overviewButton.setAttribute('aria-pressed', 'true');
    document.querySelectorAll('#task-strip button').forEach(button => button.setAttribute('aria-pressed', 'false'));
    stopPreviews();
    if (builtSuite === currentSuite) {
      startPreviews();
      return;
    }
    const records = overviewRecords();
    overview.replaceChildren();
    overview.setAttribute('aria-label', 'Episode overview');
    const grid = document.createElement('div');
    grid.className = 'episode-grid';
    for (const record of records) {
      const card = document.createElement('article');
      const video = document.createElement('video');
      video.addEventListener('loadeddata', () => card.classList.add('media-ready'));
      card.style.setProperty('--episode-poster', `url(${JSON.stringify(new URL(record.poster, document.baseURI).href)})`);
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.poster = record.poster;
      video.dataset.source = `media/previews/${encodeURIComponent(record.id)}.mp4${currentSuite === "real" ? "?v=motion-20261203" : ""}`;
      video.dataset.bakedSpeed = 'true';
      video.preload = 'none';
      video.setAttribute('aria-label', record.task + ', ' + record.platform);
      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'episode-open';
      open.title = record.task;
      const title = document.createElement('strong');
      title.textContent = shorts[record.task] || record.task;
      open.append(title);
      if (currentSuite === 'real') {
        const platform = document.createElement('small');
        platform.textContent = record.platform;
        open.append(platform);
      }
      open.addEventListener('click', () => {
        chooseTask(record.task, record.platform, record.id);
        const heading = document.getElementById('recording-title');
        heading.focus({preventScroll: true});
        const bounds = player.getBoundingClientRect();
        if (bounds.bottom < 80 || bounds.top > innerHeight - 100) {
          panel.scrollIntoView({block: 'start', behavior: reduceMotion ? 'instant' : 'smooth'});
        }
      });
      card.append(video, open);
      grid.append(card);
    }
    overview.append(grid);
    startPreviews();
    builtSuite = currentSuite;
  };

  window.closeEpisodeOverview = () => {
    stopPreviews();
    overview.hidden = true;
    panel.hidden = false;
    overviewButton.setAttribute('aria-pressed', 'false');
  };
  overviewButton.addEventListener('click', window.showEpisodeOverview);
  // Build the default-open gallery near the viewport so its posters do not compete with the film.
  let nearRollouts = false;
  const galleryApproach = new IntersectionObserver(([entry]) => {
    nearRollouts = entry.isIntersecting;
    if (nearRollouts && rollouts.open) updateGallery();
  }, {rootMargin: '450px'});
  galleryApproach.observe(rollouts);

  let resumeRecord;
  rollouts.addEventListener('toggle', () => {
    if (!rollouts.open) {
      resumeRecord = player.paused ? null : selected;
      player.pause();
      stopPreviews();
      return;
    }
    if (nearRollouts || recordingsRequest) updateGallery();
    if (resumeRecord && resumeRecord === selected && !panel.hidden && player.paused && !document.hidden) {
      player.play().catch(() => {});
    }
    resumeRecord = null;
    startPreviews();
  });
}
