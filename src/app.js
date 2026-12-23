// Application controller for City of Towers in Blender.
// Zero innerHTML usage: all text rendered via textContent.
import { matchesPlot, mountGallery } from './gallery.js';
import { createCityViewer } from './viewer3d.js';
import { claimUrl, relativeTime, slotLabel, watchActivity } from './activity.js';
import { createPresenceController } from './presence.js';
import { makeReplay, replayFrame } from './replay.js';

const stageEl = document.getElementById('stage');
const plateLayer = document.getElementById('plate-layer');
const inspectorEl = document.getElementById('inspector');
const listEl = document.getElementById('plot-list');
const creditsEl = document.getElementById('credits-list');
const boxCreditsEl = document.getElementById('box-credits-list');
const statsEl = document.getElementById('city-stats');
const search = document.getElementById('search');
const city = document.getElementById('city-model');
const flat = document.getElementById('flat-view');
const tierFilterEl = document.getElementById('tier-filter');
const modeOrbitBtn = document.getElementById('mode-orbit');
const modeWalkBtn = document.getElementById('mode-walk');
const walkControlsEl = document.getElementById('walk-controls');
const skyBtn = document.getElementById('sky-toggle');
const liveToggle = document.getElementById('live-toggle');
const liveStatusEl = document.getElementById('live-status');
const presenceToggle = document.getElementById('presence-toggle');
const replayBarEl = document.getElementById('replay-bar');
const replayRangeEl = document.getElementById('replay-range');
const replayPlayBtn = document.getElementById('replay-play');
const replayCaptionEl = document.getElementById('replay-caption');

let indexData = null;
let liveMap = new Map();
let duskMode = false;
let replayData = null;
let replayPlaying = false;
let replayTimer = null;

function contributorHref(handle, projectSlug = 'towers-blender') {
  const h = String(handle || '').trim();
  if (h === 'WarmStart') return './MIGRATION.md';
  if (h.startsWith('@') && h.length > 1) return `https://github.com/${encodeURIComponent(h.slice(1))}`;
  if (h) return `https://loopfunder.com/help-build/${projectSlug}/by/${encodeURIComponent(h)}`;
  return `https://loopfunder.com/help-build/${projectSlug}`;
}

function makeLink(href, text, className = '', external = true) {
  const a = document.createElement('a');
  if (className) a.className = className;
  a.href = href;
  a.textContent = text;
  if (external && href.startsWith('https://')) {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
  return a;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function createViewer() {
  try {
    return createCityViewer({
      container: stageEl, plateLayer,
      onSelect: id => selectPlot(id, { push: true }),
    });
  } catch {
    // Keep the full catalogue and deep links on devices without a WebGL context.
    flat.hidden = false;
    document.getElementById('viewer-status').textContent = '3D unavailable here. Explore the model portraits below.';
    for (const control of document.querySelectorAll('.toolbar, .live-strip')) control.hidden = true;
    return null;
  }
}
const viewer = createViewer();

function choose(id) {
  if (selectPlot(id, { frame: true, push: true })) city.scrollIntoView();
}

function showMode(walk) {
  modeOrbitBtn.classList.toggle('is-active', !walk);
  modeWalkBtn.classList.toggle('is-active', walk);
  modeOrbitBtn.setAttribute('aria-pressed', String(!walk));
  modeWalkBtn.setAttribute('aria-pressed', String(walk));
  walkControlsEl.hidden = !walk;
}

function selectPlot(id, { frame = false, push = false } = {}) {
  const item = indexData?.items.find((it) => it.id === id);
  if (!item) return false;
  const hash = `#${id}`;
  if (push && window.location.hash !== hash) window.history.pushState(null, '', hash);
  if (frame && replayData) {
    stopReplay();
    replayRangeEl.value = String(replayData.events.length);
    applyReplayStep(replayData.events.length);
  }
  if (viewer) {
    viewer.selectItem(id);
    if (frame) {
      showMode(false);
      viewer.focusPlot(id, item.geometry?.height_m);
    }
  } else {
    flat.src = item.preview;
    flat.alt = item.part?.title ?? item.title;
  }
  renderInspector(item);
  return true;
}

function selectDefaultPlot() {
  const first = indexData.items.find((item) => item.built) ?? indexData.items[0];
  if (first) selectPlot(first.id);
}

function restorePlotFromHash() {
  const found = selectPlot(window.location.hash.slice(1), { frame: true });
  if (found) city.scrollIntoView();
  return found;
}

window.addEventListener('hashchange', () => {
  if (!indexData) return;
  if (window.location.hash) {
    restorePlotFromHash();
  } else {
    viewer?.focusPreset('skyline');
    showMode(false);
    selectDefaultPlot();
  }
});

function renderInspector(item) {
  inspectorEl.replaceChildren();
  const title = item.part?.title ?? item.title;

  const head = el('div', 'insp-head');
  head.append(
    el('span', 'insp-id', `${item.id.toUpperCase()} · ROW ${item.grid.row + 1} COL ${item.grid.col + 1}`),
    el('span', `badge badge-${item.tier}`, item.tier),
  );
  inspectorEl.appendChild(head);
  inspectorEl.appendChild(el('h3', 'insp-title', title));

  if (item.preview) {
    const img = document.createElement('img');
    img.className = 'insp-preview';
    img.src = item.preview;
    img.alt = `${title} preview`;
    inspectorEl.appendChild(img);
  }

  inspectorEl.appendChild(el('p', 'insp-summary', item.part?.note ?? item.detail.summary));

  const meta = el('dl', 'insp-meta');
  const addRow = (k, v) => {
    meta.append(el('dt', '', k), el('dd', '', v));
  };
  if (!item.built) addRow('Height band', `${item.height_band.min_m} to ${item.height_band.max_m} m`);
  if (!item.built) addRow('Effort', `${item.detail.effort.model} effort (~${item.detail.effort.minutes} min)`);
  if (item.built && item.geometry) {
    const maker = item.builder || '~towers-seed';
    const makerDd = el('dd', '');
    makerDd.appendChild(makeLink(contributorHref(maker, 'towers-blender'), maker, 'credit-link'));
    meta.append(el('dt', '', 'Maker'), makerDd);
    addRow('Height', `${item.geometry.height_m} m`);
    addRow('Geometry', `${item.geometry.triangles.toLocaleString()} tris · ${item.geometry.materials} PBR mats`);
    addRow('Off-axis surface', `${(item.geometry.off_axis_area_share * 100).toFixed(1)}% · ${item.geometry.distinct_normals} normals`);
    addRow('Bundle size', `${(item.part.total_bytes / 1024).toFixed(1)} KB (${item.part.licence})`);
  } else {
    const liveRow = liveMap.get(item.id);
    if (liveRow) addRow('Desk status', slotLabel(liveRow));
    addRow('Footprint', '29 × 29 m inside 30 × 30 m lot');
  }


  const actions = el('div', 'insp-actions');
  const focusBtn = el('button', 'btn btn-secondary', 'Frame plot');
  focusBtn.type = 'button';
  focusBtn.addEventListener('click', () => choose(item.id));
  if (viewer) actions.appendChild(focusBtn);
  const copy = el('button', 'btn', 'Copy plot link');
  copy.type = 'button';
  copy.addEventListener('click', async () => {
    const url = new URL(window.location.href);
    url.hash = item.id;
    try {
      await navigator.clipboard.writeText(url.href);
      copy.textContent = 'Link copied';
    } catch {
      const input = el('input', 'share-url');
      input.readOnly = true;
      input.value = url.href;
      input.setAttribute('aria-label', 'Plot URL');
      copy.replaceWith(input);
      input.select();
    }
  });
  actions.appendChild(copy);

  if (!item.built) {
    const claim = document.createElement('a');
    claim.className = 'btn btn-primary';
    claim.href = claimUrl(item.id);
    claim.target = '_blank';
    claim.rel = 'noopener noreferrer';
    claim.textContent = liveMap.has(item.id) ? 'Check ticket status' : 'Claim plot ticket';
    actions.appendChild(claim);
  }
  inspectorEl.append(actions, meta);

  const needsHead = el('summary', 'insp-sub', 'Ticket requirements');
  const ul = el('ul', 'insp-needs');
  for (const n of item.detail.needs) {
    ul.appendChild(el('li', '', n));
  }
  const details = el('details');
  details.append(needsHead, ul);
  inspectorEl.appendChild(details);
}

function renderList() {
  if (!indexData) return;
  const filter = tierFilterEl.value;
  listEl.replaceChildren();
  const results = indexData.items.filter(item => matchesPlot(item, filter || 'all', search.value));
  document.getElementById('plot-count').textContent = results.length
    ? `${results.length} of ${indexData.items.length} plots` : 'No plots found. Try another name or filter.';
  for (const item of results) {
    const card = el('button', `plot-card ${item.built ? 'is-built' : 'is-open'}`);
    card.type = 'button';
    const top = el('div', 'card-top');
    top.append(
      el('span', 'card-id', item.id.toUpperCase()),
      el('span', `badge badge-${item.tier}`, item.tier),
    );
    card.appendChild(top);
    const image = el('img');
    image.loading = 'lazy';
    image.src = item.preview;
    image.alt = '';
    card.appendChild(image);
    card.appendChild(el('div', 'card-title', item.part?.title ?? item.title));
    const subText = item.built
      ? `${item.builder} · ${item.geometry?.height_m ?? 0} m · ${(item.geometry?.triangles ?? 0).toLocaleString()} tris`
      : `${item.detail.effort.model} effort · ${item.height_band.min_m}–${item.height_band.max_m} m`;
    card.appendChild(el('div', 'card-sub', subText));
    const liveRow = liveMap.get(item.id);
    if (!item.built && liveRow) {
      card.appendChild(el('div', 'card-live', slotLabel(liveRow)));
    }
    card.addEventListener('click', () => choose(item.id));
    listEl.appendChild(card);
  }
}

function renderCredits() {
  creditsEl.replaceChildren();
  for (const entry of indexData.credits ?? []) {
    const li = el('li', 'credit-row');
    const strong = el('strong', '');
    strong.appendChild(makeLink(contributorHref(entry.handle, 'towers-blender'), entry.handle, 'credit-link'));
    li.append(strong, el('span', '', ' — '));
    (entry.towers ?? []).forEach((t, idx) => {
      if (idx > 0) li.appendChild(el('span', '', ', '));
      const a = makeLink(`#${encodeURIComponent(t.id)}`, `${t.id.toUpperCase()} ${t.title}`, 'credit-piece-link', false);
      a.addEventListener('click', (e) => {
        e.preventDefault();
        choose(t.id);
      });
      li.appendChild(a);
    });
    creditsEl.appendChild(li);
  }

  boxCreditsEl.replaceChildren();
  for (const entry of indexData.box_city_credits ?? []) {
    const li = el('li', 'credit-row');
    const strong = el('strong', '');
    strong.appendChild(makeLink(contributorHref(entry.handle, 'city-of-towers'), entry.handle, 'credit-link'));
    li.append(strong, el('span', '', ` — ${entry.role} (`));
    (entry.plots ?? []).forEach((pid, idx) => {
      if (idx > 0) li.appendChild(el('span', '', ', '));
      li.appendChild(makeLink(`https://towers.loopfunder.com/#${encodeURIComponent(pid)}`, pid, 'credit-piece-link'));
    });
    li.appendChild(el('span', '', ')'));
    boxCreditsEl.appendChild(li);
  }
}

function applyReplayStep(step) {
  if (!replayData) return;
  const frame = replayFrame(replayData, step);
  viewer.setVisibleIds(frame.ids);
  replayCaptionEl.textContent = frame.event
    ? `${step} / ${replayData.events.length} · ${frame.event.id.toUpperCase()} ${frame.event.title}`
    : `0 / ${replayData.events.length} · Empty city grid`;
}

function stopReplay() {
  replayPlaying = false;
  clearInterval(replayTimer);
  replayPlayBtn.textContent = 'Play build';
}

function setupReplay() {
  replayData = makeReplay(indexData.items);
  if (!replayData.events.length) return;
  replayBarEl.hidden = false;
  replayRangeEl.max = String(replayData.events.length);
  replayRangeEl.value = String(replayData.events.length);
  applyReplayStep(replayData.events.length);

  replayRangeEl.addEventListener('input', () => {
    stopReplay();
    applyReplayStep(Number(replayRangeEl.value));
  });

  replayPlayBtn.addEventListener('click', () => {
    if (replayPlaying) return stopReplay();
    replayPlaying = true;
    replayPlayBtn.textContent = 'Pause';
    let cur = Number(replayRangeEl.value) % replayData.events.length;
    replayRangeEl.value = String(cur);
    applyReplayStep(cur);
    replayTimer = setInterval(() => {
      cur += 1;
      replayRangeEl.value = String(cur);
      applyReplayStep(cur);
      if (cur >= replayData.events.length) stopReplay();
    }, 850);
  });
}

for (const btn of document.querySelectorAll('[data-preset]')) {
  btn.addEventListener('click', () => {
    viewer.focusPreset(btn.dataset.preset);
    showMode(false);
  });
}
modeOrbitBtn.addEventListener('click', () => {
  viewer.setMode('orbit');
  showMode(false);
});
modeWalkBtn.addEventListener('click', () => {
  viewer.setMode('walk');
  showMode(true);
});
for (const btn of document.querySelectorAll('[data-step]')) {
  btn.addEventListener('click', () => {
    const [f, s] = btn.dataset.step.split(',').map(Number);
    viewer.stepWalk(f, s);
  });
}
skyBtn.addEventListener('click', () => {
  duskMode = !duskMode;
  viewer.setLighting(duskMode);
  skyBtn.textContent = duskMode ? 'Day sky' : 'Dusk sky';
  skyBtn.setAttribute('aria-pressed', String(duskMode));
});
tierFilterEl.addEventListener('change', renderList);
search.addEventListener('input', renderList);
document.getElementById('open-plots').addEventListener('click', () => {
  search.value = '';
  tierFilterEl.value = 'open';
  renderList();
});

const activity = watchActivity({
  onUpdate(state) {
    liveMap = state.live;
    viewer.setLiveConstruction(liveMap);
    const latest = state.recent[0];
    liveStatusEl.textContent = latest
      ? `Live · ${latest.item_id.toUpperCase()} ${latest.kind} (${relativeTime(latest.at)})`
      : 'Live · connected to desk';
    renderList();
  },
  onOffline() {
    liveStatusEl.textContent = 'Live feed unavailable offline';
  },
});
liveToggle.addEventListener('change', () => {
  activity.setLive(liveToggle.checked);
  if (!liveToggle.checked) {
    liveStatusEl.textContent = 'Live activity off';
    liveMap = new Map();
    viewer.setLiveConstruction(liveMap);
    renderList();
  }
});

const presence = createPresenceController({
  onChange(_peers, count) {
    liveStatusEl.textContent = count > 0 ? `${count} exploring now` : 'Presence active';
  },
});
presenceToggle.addEventListener('change', () => presence.enable(presenceToggle.checked));

async function init() {
  const res = await fetch('./parts/index.json');
  if (!res.ok) throw new Error('Refresh to retry.');
  indexData = await res.json();
  statsEl.textContent = `${indexData.counts.built} built  ·  ${indexData.counts.open} open  ·  ${indexData.counts.city_plots_total} city plots`;
  mountGallery(indexData.items, choose);
  renderList();
  renderCredits();
  if (viewer) {
    showMode(false);
    setupReplay();
  }
  if (!restorePlotFromHash()) selectDefaultPlot();
  if (!viewer) return;
  // The portraits and plot list work without downloading every embedded model.
  if ('IntersectionObserver' in window) {
    await new Promise(resolve => {
      const observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        resolve();
      }, { rootMargin: '240px' });
      observer.observe(stageEl);
    });
  }
  const status = document.getElementById('viewer-status');
  const hint = status.textContent;
  status.textContent = 'Loading buildings…';
  const missing = await viewer.loadIndex(indexData);
  status.textContent = missing?.length ? `Unavailable in 3D: ${missing.join(', ')}` : hint;
  activity.setLive(liveToggle.checked);
}

window.addEventListener('pagehide', () => {
  activity.setLive(false);
  stopReplay();
  presence.enable(false);
});
window.addEventListener('pageshow', event => {
  if (event.persisted && viewer) {
    activity.setLive(liveToggle.checked);
    if (presenceToggle.checked) presence.enable(true);
  }
});

init().catch((err) => {
  statsEl.textContent = `Could not load city index: ${err.message}`;
});
