function initializeFilmChapters() {
  const video = document.querySelector('#hero-preview');
  const chapters = [...document.querySelectorAll('[data-inline-time]')];
  function updateChapter() {
    const current = chapters.findLast(button => Number(button.dataset.inlineTime) <= (window.s2memFilm?.getState().time ?? video.currentTime));
    chapters.forEach(button => {
      if (button === current) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
  }
  chapters.forEach(button => {
    button.addEventListener('click', () => {
      window.s2memFilm.seek(Number(button.dataset.inlineTime), {play: true});
      updateChapter();
    });
  });
  for (const event of ['timeupdate', 'filmqualitychange', 'loadedmetadata', 'seeking']) video.addEventListener(event, updateChapter);
  updateChapter();
}

function initializeFilmCaptions() {
  const video = document.getElementById('hero-preview');
  const track = video.querySelector('track');
  const toSeconds = stamp => stamp.split(':').reduce((seconds, value) => seconds * 60 + Number(value), 0);
  let cues = [];
  let visible = true;
  let nativeFullscreen = false;
  let useNativeFallback = false;
  const expectedModes = new WeakMap();
  const rail = document.createElement('div');
  rail.className = 'film-caption-rail';
  rail.setAttribute('aria-label', 'English captions');
  video.parentElement.after(rail);
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'CC';
  button.className = 'film-caption-toggle';
  button.setAttribute('aria-label', 'English captions');
  button.setAttribute('aria-pressed', 'true');
  document.querySelector('#hero-toggle').before(button);
  function isNativeFullscreen() {
    return nativeFullscreen || video.webkitDisplayingFullscreen ||
      document.fullscreenElement === video || document.webkitFullscreenElement === video;
  }
  function render() {
    const native = Array.from(video.textTracks).some(item => item.mode === 'showing');
    const cue = visible && !native && !isNativeFullscreen() &&
      cues.find(({start, end}) => video.currentTime >= start && video.currentTime < end);
    rail.textContent = cue ? cue.text : '';
    button.setAttribute('aria-pressed', String(visible));
  }
  function syncCaptions() {
    const native = isNativeFullscreen() || useNativeFallback;
    for (const item of video.textTracks) {
      const mode = visible ? (native ? 'showing' : 'hidden') : 'disabled';
      expectedModes.set(item, mode);
      if (item.mode !== mode) item.mode = mode;
    }
    render();
  }
  button.addEventListener('click', () => { visible = !visible; syncCaptions(); });
  for (const event of ['timeupdate', 'seeking', 'seeked']) video.addEventListener(event, render);
  for (const event of ['loadedmetadata', 'filmviewchange']) video.addEventListener(event, syncCaptions);
  video.textTracks.addEventListener('change', () => {
    const tracks = Array.from(video.textTracks);
    const externalChange = tracks.some(item => expectedModes.has(item) && item.mode !== expectedModes.get(item));
    if (externalChange && isNativeFullscreen()) {
      visible = tracks.some(item => item.mode === 'showing');
      syncCaptions();
    } else render();
  });
  video.textTracks.addEventListener('addtrack', syncCaptions);
  document.addEventListener('fullscreenchange', syncCaptions);
  document.addEventListener('webkitfullscreenchange', syncCaptions);
  video.addEventListener('webkitbeginfullscreen', () => { nativeFullscreen = true; syncCaptions(); });
  video.addEventListener('webkitendfullscreen', () => { nativeFullscreen = false; syncCaptions(); });
  fetch(track.src).then(response => {
    if (!response.ok) throw new Error('Caption track unavailable');
    return response.text();
  }).then(text => {
    cues = Array.from(text.matchAll(/^(\d{2}:\d{2}:\d{2}\.\d{3}) --> (\d{2}:\d{2}:\d{2}\.\d{3})[^\n]*\n([^\n]+)/gm),
      ([, start, end, line]) => ({ start: toSeconds(start), end: toSeconds(end), text: line }));
    syncCaptions();
  }).catch(() => { useNativeFallback = true; syncCaptions(); });
}

function initializeFilmRecovery() {
  const video = document.getElementById('hero-preview');
  const status = document.getElementById('film-status');
  const message = document.getElementById('film-status-message');
  const retry = document.getElementById('film-retry');
  if (!video || !status || !message || !retry) return;
  const lowerQuality = document.createElement('button');
  lowerQuality.type = 'button';
  lowerQuality.id = 'film-low-data';
  lowerQuality.textContent = 'Use 480p';
  lowerQuality.setAttribute('aria-label', 'Switch film to 480p');
  lowerQuality.hidden = true;
  retry.after(lowerQuality);
  let waiting;
  let longWaiting;
  let waitActive = false;
  let waitSource = video.getAttribute('src');
  let firstFrameRecorded = false;
  function stopWaiting() {
    clearTimeout(waiting);
    clearTimeout(longWaiting);
    waitActive = false;
  }
  function clearStatus() {
    stopWaiting();
    lowerQuality.hidden = true;
    // Pausing must not dismiss an actual media error or its recovery controls.
    if (video.error) return;
    status.hidden = true;
    retry.disabled = false;
  }
  function showStatus(text, offerLowerQuality = false) {
    if (message.textContent !== text) message.textContent = text;
    status.hidden = false;
    lowerQuality.hidden = !offerLowerQuality;
  }
  function isWaiting() {
    const state = window.s2memFilm?.getState();
    const wanted = state ? state.wanted : !video.paused;
    return !video.error && video.readyState < 3 && wanted &&
      (!video.paused || state?.switching || video.dataset.sourceSwitching === 'true');
  }
  function noteWait() {
    if (!isWaiting() || waitActive) return;
    waitActive = true;
    waiting = setTimeout(() => {
      if (!isWaiting()) { clearStatus(); return; }
      showStatus('The film is buffering. You can keep waiting or retry.');
    }, 2000);
    longWaiting = setTimeout(() => {
      if (!isWaiting()) { clearStatus(); return; }
      const quality = window.s2memFilm?.getState().quality || video.dataset.quality;
      const canLower = quality !== '480';
      showStatus(canLower
        ? 'Still buffering? Try 480p to use less data, or keep waiting.'
        : 'The film is still buffering. You can keep waiting or retry.', canLower);
    }, 6000);
  }
  video.addEventListener('error', () => {
    stopWaiting();
    retry.disabled = false;
    showStatus('The film could not load. Please retry or open the video directly.');
  });
  for (const event of ['waiting', 'stalled', 'play']) video.addEventListener(event, noteWait);
  video.addEventListener('loadstart', () => {
    const source = video.getAttribute('src');
    if (source !== waitSource) {
      waitSource = source;
      clearStatus();
    }
    noteWait();
  });
  video.addEventListener('playing', clearStatus);
  video.addEventListener('canplay', clearStatus);
  video.addEventListener('ended', clearStatus);
  video.addEventListener('pause', () => {
    const state = window.s2memFilm?.getState();
    if (!state?.switching || !state.wanted) clearStatus();
  });
  video.addEventListener('filmplaybackintent', event => {
    if (!event.detail.wanted) clearStatus();
    else noteWait();
  });
  retry.addEventListener('click', () => {
    stopWaiting();
    showStatus('Reloading the film…');
    const reload = window.s2memFilm?.retry();
    retry.disabled = !!reload;
    if (reload) reload.then(recovered => {
      if (recovered && !window.s2memFilm.getState().wanted) clearStatus();
    }).finally(() => { retry.disabled = false; });
    else { retry.disabled = false; showStatus('Please reload the page to retry the film.'); }
  });
  lowerQuality.addEventListener('click', () => {
    stopWaiting();
    lowerQuality.disabled = true;
    const change = window.s2memFilm?.setQuality('480');
    showStatus('Switching to 480p…');
    if (change) change.finally(() => { lowerQuality.disabled = false; });
    else { lowerQuality.disabled = false; showStatus('Choose 480p from the quality menu to continue.'); }
  });
  function recordFirstFrame() {
    if (firstFrameRecorded) return;
    firstFrameRecorded = true;
    performance.mark('s2mem-film-first-frame');
    video.dataset.firstFrameMs = String(Math.round(performance.now()));
  }
  if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(recordFirstFrame);
  else video.addEventListener('playing', recordFirstFrame, {once: true});
  if (video.error) showStatus('The film could not load. Please retry or open the video directly.');
  else if (video.readyState < 3) noteWait();
}

function initializeFilmBackdrop() {
  const backdrop = document.querySelector('.memory-backdrop');
  const clip = backdrop.querySelector('video');
  const film = document.getElementById('hero-preview');
  const motion = matchMedia('(min-width: 701px) and (prefers-reduced-motion: no-preference)');
  const connection = navigator.connection;
  let inView = false;

  function syncBackdrop() {
    const saveBandwidth = connection?.saveData || ['slow-2g', '2g'].includes(connection?.effectiveType);
    if (!motion.matches || saveBandwidth || !inView || document.hidden) {
      clip.pause();
      return;
    }
    if (clip.ended || clip.error) return;
    if (!clip.hasAttribute('src')) {
      const filmOnscreen = film.getBoundingClientRect().top < innerHeight;
      if (filmOnscreen && !film.error && film.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
      clip.src = clip.dataset.src;
    }
    if (clip.paused) clip.play().catch(() => {});
  }

  clip.addEventListener('playing', () => clip.classList.add('has-frames'), {once: true});
  clip.addEventListener('error', () => clip.classList.remove('has-frames'));
  film.addEventListener('loadeddata', syncBackdrop);
  film.addEventListener('error', syncBackdrop);
  motion.addEventListener('change', syncBackdrop);
  connection?.addEventListener('change', syncBackdrop);
  document.addEventListener('visibilitychange', syncBackdrop);
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    syncBackdrop();
  }).observe(backdrop);
}
