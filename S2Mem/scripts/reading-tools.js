// Small reading and sharing tools; the paper figures and page composition stay intact.

(() => {
  const video = document.getElementById('hero-preview');
  const chapters = [...document.querySelectorAll('[data-inline-time]')];
  const position = document.getElementById('film-position');
  const copy = document.getElementById('film-copy-link');
  const status = document.getElementById('film-link-status');
  const stamp = value => {
    const seconds = Math.max(0, Math.floor(Number(value) || 0));
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  };
  function updatePosition() {
    const time = window.s2memFilm?.getState().time ?? video.currentTime;
    const chapter = chapters.findLast(item => Number(item.dataset.inlineTime) <= time);
    const name = chapter?.textContent.replace(/^\s*\d+:\d+\s*/, '').trim();
    const text = stamp(time) + (Number.isFinite(video.duration) ? ' / ' + stamp(video.duration) : '') + (name ? ' · ' + name : '');
    if (position.textContent !== text) position.textContent = text;
  }
  for (const event of ['timeupdate', 'loadedmetadata', 'filmqualitychange', 'seeking']) video.addEventListener(event, updatePosition);
  chapters.forEach(item => item.addEventListener('click', updatePosition));
  let feedbackTimer;
  copy.addEventListener('click', async () => {
    clearTimeout(feedbackTimer);
    const time = Number((window.s2memFilm?.getState().time ?? video.currentTime).toFixed(3));
    const url = new URL(document.querySelector('link[rel="canonical"]').href);
    url.searchParams.set('t', String(time));
    url.hash = 'project-film';
    try {
      await navigator.clipboard.writeText(url.href);
      status.textContent = 'Link copied · ' + stamp(time);
      feedbackTimer = setTimeout(() => { status.textContent = ''; }, 4500);
    } catch {
      const field = document.createElement('input');
      field.type = 'url'; field.readOnly = true; field.value = url.href;
      field.setAttribute('aria-label', 'Film link at ' + stamp(time));
      status.replaceChildren(field); field.select();
    }
  });
  const rawTime = new URLSearchParams(location.search).get('t');
  if (rawTime !== null && /^\d+(\.\d+)?$/.test(rawTime) && Number.isFinite(Number(rawTime))) {
    window.s2memFilm?.seek(Number(rawTime), {play: false});
  }
  updatePosition();
})();

(() => {
  const dialog = document.getElementById('image-dialog');
  const image = dialog.querySelector('img');
  const viewport = dialog.querySelector('.figure-viewport');
  const title = document.getElementById('figure-title');
  const size = document.getElementById('figure-size');
  const original = document.getElementById('figure-original');
  const feedback = document.createElement('div');
  feedback.className = 'figure-load-status';
  feedback.hidden = true;
  const message = document.createElement('span');
  message.setAttribute('role', 'status');
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'text-button';
  retry.textContent = 'Try again';
  retry.hidden = true;
  feedback.append(message, retry);
  viewport.before(feedback);
  let currentFigure;
  let loadGeneration = 0;
  let cleanLoad = () => {};
  function fit() {
    viewport.dataset.zoom = 'fit';
    viewport.scrollTo(0, 0);
    size.textContent = 'Zoom 100%';
    size.setAttribute('aria-pressed', 'false');
  }
  function loadFigure(source) {
    cleanLoad();
    const generation = ++loadGeneration;
    const expectedSource = new URL(source, document.baseURI).href;
    image.loading = 'eager';
    viewport.setAttribute('aria-busy', 'true');
    message.textContent = 'Loading figure…';
    retry.hidden = true;
    feedback.hidden = false;
    function loaded() {
      if (generation !== loadGeneration || !image.complete || !image.naturalWidth || (image.currentSrc || image.src) !== expectedSource) return;
      image.width = image.naturalWidth;
      image.height = image.naturalHeight;
      viewport.style.setProperty('--figure-width', image.naturalWidth + 'px');
      viewport.setAttribute('aria-busy', 'false');
      feedback.hidden = true;
    }
    function failed() {
      if (generation !== loadGeneration || image.src !== expectedSource || !image.complete || image.naturalWidth) return;
      viewport.setAttribute('aria-busy', 'false');
      message.textContent = 'This figure could not load. Try again or open the original.';
      retry.hidden = false;
      feedback.hidden = false;
    }
    image.addEventListener('load', loaded);
    image.addEventListener('error', failed);
    cleanLoad = () => {
      image.removeEventListener('load', loaded);
      image.removeEventListener('error', failed);
    };
    image.src = source;
    if (image.complete) {
      if (image.naturalWidth) loaded();
      else failed();
    }
  }
  function openFigure(source, alt, name, width, height) {
    currentFigure = {source};
    image.alt = alt;
    image.removeAttribute('srcset');
    if (width > 0 && height > 0) {
      image.width = width;
      image.height = height;
    } else {
      image.removeAttribute('height');
      image.removeAttribute('width');
    }
    viewport.style.setProperty('--figure-width', (width || 1400) + 'px');
    original.href = source; title.textContent = name;
    fit();
    if (!dialog.open) dialog.showModal();
    loadFigure(source);
  }
  retry.addEventListener('click', () => {
    if (!currentFigure) return;
    const source = new URL(currentFigure.source, document.baseURI);
    source.searchParams.set('retry', String(Date.now()));
    loadFigure(source.href);
  });
  document.getElementById('expand-architecture').onclick = () => openFigure(
    'assets/method-architecture-hd.webp', 'Full S²Mem architecture', 'S²Mem architecture', 3400, 1986);
  document.querySelector('.first-picks a').addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const target = event.currentTarget.querySelector('img');
    openFigure(event.currentTarget.href, target.alt, 'Same view, different first picks', 2400, 555);
  });
  document.querySelectorAll('[data-open-figure]').forEach(button => {
    button.addEventListener('click', () => {
      const target = document.querySelector(button.dataset.openFigure);
      openFigure(target.currentSrc || target.src, target.alt, button.dataset.figureTitle, target.naturalWidth || Number(target.width), target.naturalHeight || Number(target.height));
    });
  });
  size.addEventListener('click', () => {
    if (viewport.dataset.zoom === 'actual') fit();
    else {
      viewport.dataset.zoom = 'actual';
      size.textContent = 'Fit to window'; size.setAttribute('aria-pressed', 'true');
      viewport.focus({preventScroll: true});
    }
  });
  dialog.addEventListener('close', () => {
    loadGeneration++;
    cleanLoad();
    feedback.hidden = true;
    viewport.setAttribute('aria-busy', 'false');
    fit();
  });
})();

(() => {
  const scroller = document.querySelector('.table-scroll');
  const hint = document.querySelector('.table-scroll-hint');
  function updateTableHint() {
    const overflow = scroller.clientWidth > 0 && scroller.scrollWidth > scroller.clientWidth + 2;
    hint.hidden = !overflow;
    scroller.tabIndex = overflow ? 0 : -1;
  }
  new ResizeObserver(updateTableHint).observe(scroller);
  new MutationObserver(updateTableHint).observe(document.getElementById('benchmark-table'), {childList: true, subtree: true});
  updateTableHint();
})();
