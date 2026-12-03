// One media element owns inline, expanded, and native-fullscreen playback.
(() => {
  const video = document.getElementById('hero-preview');
  const cinema = video?.closest('.hero-cinema');
  const qualitySelect = document.getElementById('film-quality');
  const qualityStatus = document.getElementById('film-quality-status');
  const toggle = document.getElementById('hero-toggle');
  const expandButton = document.getElementById('film-fullscreen');
  const dialog = document.getElementById('film-dialog');
  const modalSlot = document.getElementById('film-modal-slot');
  if (!video || !cinema || !qualitySelect || !qualityStatus || !dialog || !modalSlot) return;

  const sources = {
    '480': 'media/v6/project-film-fast.mp4?v=method-focus-20261203',
    '720': 'media/v6/project-film-stream.mp4?v=method-focus-20261203',
    '1080': 'media/v6/project-film-full.mp4?v=method-focus-20261203'
  };
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const home = document.createComment('film player home');
  cinema.before(home);
  let selection = 'auto';
  let currentQuality = null;
  let nativeFullscreen = false;
  let playingWanted = !reduceMotion.matches;
  let inView = false;
  let automaticPauses = 0;
  let generation = 0;
  let pendingState = null;
  let pendingLoad = null;
  let loadFailed = false;
  let cancelLoad = () => {};

  function isFullscreen() {
    const element = document.fullscreenElement || document.webkitFullscreenElement;
    return nativeFullscreen || video.webkitDisplayingFullscreen ||
      !!element && (element === video || element === cinema || cinema.contains(element));
  }
  function isExpanded() { return dialog.open || isFullscreen(); }
  function resolveQuality() {
    if (selection !== 'auto') return selection;
    return '480';
  }
  function updateControls() {
    qualitySelect.value = selection;
    const label = currentQuality ? currentQuality + 'p' : '';
    const autoOption = qualitySelect.querySelector('option[value="auto"]');
    const autoLabel = selection === 'auto' && label ? 'Auto · ' + label : 'Auto';
    if (autoOption && autoOption.textContent !== autoLabel) autoOption.textContent = autoLabel;
    const statusText = loadFailed ? label + ' unavailable' : pendingState ? 'Loading ' + label + '…' :
      (selection === 'auto' ? 'Auto · ' : '') + label;
    if (qualityStatus.textContent !== statusText) qualityStatus.textContent = statusText;
    video.dataset.quality = currentQuality || '';
    video.dataset.qualitySelection = selection;
    video.dataset.sourceSwitching = String(!!pendingState && !loadFailed);
    const playLabel = playingWanted && !video.ended ? 'Pause film' : 'Play film';
    toggle.textContent = playLabel;
    toggle.setAttribute('aria-label', playLabel);
    expandButton.textContent = isExpanded() ? 'Exit full screen' : 'Full screen ↗';
    expandButton.setAttribute('aria-label', isExpanded() ? 'Exit full screen' : 'Expand film');
    expandButton.setAttribute('aria-expanded', String(isExpanded()));
  }
  function pauseAutomatically() {
    if (!video.paused) {
      automaticPauses++;
      video.pause();
    }
  }
  function canPlayHere() {
    const otherDialog = [...document.querySelectorAll('dialog[open]')].some(item => item !== dialog);
    return !document.hidden && !otherDialog && (isExpanded() || inView);
  }
  function syncPlayback() {
    if (pendingState) return;
    if (playingWanted && !video.ended && canPlayHere()) {
      const attempt = generation;
      video.play().catch(error => {
        if (attempt === generation && error.name === 'NotAllowedError') {
          playingWanted = false;
          updateControls();
        }
      });
    } else pauseAutomatically();
    updateControls();
  }
  function captureState() {
    return {
      time: pendingState?.time ?? (Number.isFinite(video.currentTime) ? video.currentTime : 0),
      muted: video.muted,
      volume: video.volume,
      rate: pendingState?.rate ?? video.playbackRate,
      defaultRate: pendingState?.defaultRate ?? video.defaultPlaybackRate,
      wanted: playingWanted
    };
  }
  function loadQuality(quality, force = false) {
    if (!sources[quality]) return Promise.resolve(false);
    if (!force && !loadFailed && currentQuality === quality && video.getAttribute('src')) {
      updateControls();
      return pendingLoad || Promise.resolve(true);
    }
    const saved = captureState();
    cancelLoad();
    const ownGeneration = ++generation;
    pendingState = saved;
    loadFailed = false;
    currentQuality = quality;
    pauseAutomatically();
    updateControls();
    const load = new Promise(resolve => {
      const cleanup = () => {
        video.removeEventListener('loadedmetadata', restore);
        video.removeEventListener('error', failed);
      };
      const restore = () => {
        if (ownGeneration !== generation) return;
        cleanup();
        if (!pendingState) return;
        const state = {...pendingState};
        automaticPauses = 0;
        video.muted = state.muted;
        video.volume = state.volume;
        video.defaultPlaybackRate = state.defaultRate;
        video.playbackRate = state.rate;
        const end = Number.isFinite(video.duration) ? Math.max(0, video.duration - 0.05) : state.time;
        if (state.time > 0) video.currentTime = Math.min(state.time, end);
        playingWanted = state.wanted;
        pendingState = null;
        pendingLoad = null;
        cancelLoad = () => {};
        updateControls();
        syncPlayback();
        video.dispatchEvent(new CustomEvent('filmqualitychange', {detail: {quality, selection}}));
        resolve(true);
      };
      const failed = () => {
        if (ownGeneration !== generation) return;
        cleanup();
        // Retain the resume position for the explicit Retry action.
        loadFailed = true;
        pendingLoad = null;
        cancelLoad = () => {};
        updateControls();
        resolve(false);
      };
      cancelLoad = () => { cleanup(); resolve(false); };
      video.addEventListener('loadedmetadata', restore);
      video.addEventListener('error', failed);
      video.preload = saved.wanted ? 'auto' : 'metadata';
      // load() resets playbackRate to defaultPlaybackRate. Keep the current rate
      // during that reset so later native speed changes are genuine user intent.
      video.defaultPlaybackRate = saved.rate;
      video.src = sources[quality];
      video.load();
    });
    pendingLoad = load;
    return load;
  }
  function chooseQuality(value) {
    if (value !== 'auto' && !sources[value]) return Promise.resolve(false);
    selection = value;
    return loadQuality(resolveQuality());
  }
  function setPlaying(wanted) {
    playingWanted = wanted;
    if (wanted) video.preload = 'auto';
    if (pendingState) pendingState.wanted = wanted;
    if (wanted && (!currentQuality || loadFailed)) loadQuality(currentQuality || resolveQuality(), loadFailed);
    else syncPlayback();
    updateControls();
    video.dispatchEvent(new CustomEvent('filmplaybackintent', {detail: {wanted}}));
  }
  function seek(time, {play = true} = {}) {
    if (!Number.isFinite(time) || time < 0) return;
    if (!currentQuality) loadQuality(resolveQuality());
    if (pendingState) pendingState.time = time;
    else video.currentTime = Math.min(time, Number.isFinite(video.duration) ? video.duration : time);
    setPlaying(play);
  }
  function fullscreenChanged() {
    updateControls();
    syncPlayback();
    video.dispatchEvent(new Event('filmviewchange'));
  }
  function openModal() {
    if (!dialog.open) {
      modalSlot.append(cinema);
      dialog.showModal();
    }
    updateControls();
    syncPlayback();
    video.dispatchEvent(new Event('filmviewchange'));
  }
  async function expand() {
    if (dialog.open) { dialog.close(); return; }
    if (isFullscreen()) {
      if (document.exitFullscreen) await document.exitFullscreen();
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      else if (video.webkitExitFullscreen) video.webkitExitFullscreen();
      return;
    }
    loadQuality(resolveQuality());
    document.querySelectorAll('video').forEach(other => { if (other !== video) other.pause(); });
    // Request synchronously from the click, before awaiting media metadata.
    const request = cinema.requestFullscreen || cinema.webkitRequestFullscreen;
    if (request) {
      try { await request.call(cinema); }
      catch { openModal(); }
    } else openModal();
  }

  qualitySelect.addEventListener('change', () => chooseQuality(qualitySelect.value));
  toggle.addEventListener('click', () => {
    if (video.ended) seek(0);
    else setPlaying(!playingWanted);
  });
  expandButton.addEventListener('click', () => expand().catch(() => {}));
  video.addEventListener('play', () => {
    automaticPauses = 0;
    playingWanted = true;
    if (pendingState) pendingState.wanted = true;
    updateControls();
  });
  video.addEventListener('pause', () => {
    if (automaticPauses) automaticPauses--;
    else if (canPlayHere()) {
      playingWanted = false;
      if (pendingState) pendingState.wanted = false;
    }
    updateControls();
  });
  video.addEventListener('ended', () => { playingWanted = false; updateControls(); });
  video.addEventListener('seeking', () => {
    if (pendingState && video.readyState > 0) pendingState.time = video.currentTime;
  });
  for (const event of ['volumechange', 'ratechange']) video.addEventListener(event, () => {
    if (!pendingState) return;
    pendingState.muted = video.muted;
    pendingState.volume = video.volume;
    if (event === 'ratechange') pendingState.rate = video.playbackRate;
    else updateControls();
  });
  document.addEventListener('fullscreenchange', fullscreenChanged);
  document.addEventListener('webkitfullscreenchange', fullscreenChanged);
  video.addEventListener('webkitbeginfullscreen', () => { nativeFullscreen = true; fullscreenChanged(); });
  video.addEventListener('webkitendfullscreen', () => { nativeFullscreen = false; fullscreenChanged(); });
  document.addEventListener('visibilitychange', syncPlayback);
  dialog.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    home.after(cinema);
    updateControls();
    syncPlayback();
    video.dispatchEvent(new Event('filmviewchange'));
  });
  const observer = new IntersectionObserver(entries => {
    inView = entries[0].isIntersecting;
    if (inView && !currentQuality) loadQuality(resolveQuality());
    syncPlayback();
  }, {threshold: 0.12});
  observer.observe(video);
  const dialogObserver = new MutationObserver(syncPlayback);
  document.querySelectorAll('dialog').forEach(item => dialogObserver.observe(item, {attributes: true, attributeFilter: ['open']}));
  reduceMotion.addEventListener?.('change', () => {
    if (!reduceMotion.matches) return;
    playingWanted = false;
    if (pendingState) pendingState.wanted = false;
    syncPlayback();
  });
  const rect = video.getBoundingClientRect();
  inView = rect.bottom > 0 && rect.top < innerHeight;
  window.s2memFilm = {
    setQuality: chooseQuality,
    seek,
    setPlaying,
    expand,
    retry: () => loadQuality(currentQuality || resolveQuality(), true),
    getState: () => ({selection, quality: currentQuality, switching: !!pendingState && !loadFailed, failed: loadFailed,
      expanded: isExpanded(), ...captureState()})
  };
  if (inView && !currentQuality) loadQuality(resolveQuality());
  else updateControls();
})();
