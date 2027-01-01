const byId = id => document.getElementById(id);
const dialog = byId('scene-dialog');
const media = room => 'assets/media/deepseek/' + room.id + '/';
const motion = byId('motion');
const demo = byId('demo-film');
const startDemo = byId('play-demo');
const tours = byId('tours');
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
let toursVisible = !('IntersectionObserver' in window);

function syncVideos() {
  const covered = Boolean(document.querySelector('dialog[open]')) || document.hidden;
  if (covered && !demo.paused) demo.pause();
  motion.textContent = playing && demo.paused ? 'Pause previews' : 'Play previews';
  const playVideos = playing && toursVisible && !covered && demo.paused;
  tours.querySelectorAll('video').forEach(video => {
    if (playVideos) {
      video.play().catch(error => {
        if (error.name === 'NotAllowedError') {
          playing = false;
          syncVideos();
        }
      });
    } else video.pause();
  });
}

// Only a deliberate request starts the demo with sound.
function playDemoAt(time) {
  byId('demo-status').textContent = '';
  if (time !== undefined) demo.currentTime = time;
  demo.play().then(() => {
    demo.focus({ preventScroll: true });
  }).catch(error => {
    if (error.name === 'AbortError') return;
    startDemo.hidden = true;
    demo.controls = true;
    byId('demo-status').textContent = 'Use the video controls to start playback.';
  });
}
demo.controls = false;
startDemo.hidden = false;
startDemo.onclick = () => playDemoAt(0);
document.querySelectorAll('.chapters button').forEach(button => {
  button.onclick = () => playDemoAt(Number(button.dataset.time));
});
demo.addEventListener('play', () => {
  startDemo.hidden = true;
  demo.controls = true;
  syncVideos();
});
demo.addEventListener('pause', syncVideos);
demo.addEventListener('ended', () => {
  demo.controls = false;
  startDemo.hidden = false;
  syncVideos();
});
demo.addEventListener('error', () => {
  byId('demo-status').textContent = 'The video could not load. You can still explore the three rooms below.';
});
document.addEventListener('visibilitychange', syncVideos);
if ('IntersectionObserver' in window) {
  new IntersectionObserver(([entry]) => {
    toursVisible = entry.isIntersecting;
    syncVideos();
  }).observe(tours);
}

function openScene(room) {
  const title = room.name + ' · DeepSeek';
  byId('viewer-title').textContent = title;
  const viewer = document.createElement('iframe');
  viewer.title = title + ' interactive 3D scene';
  const options = new URLSearchParams({
    model: '../models/' + room.id + '_deepseek_web.glb',
    title: room.name
  });
  viewer.src = 'assets/viewer/viewer.html?' + options;
  dialog.showModal();
  byId('viewer').replaceChildren(viewer);
  syncVideos();
}
byId('close').onclick = () => dialog.close();
byId('demo-lounge').onclick = () => openScene(rooms.find(room => room.name === 'Lounge'));
dialog.onclose = () => {
  byId('viewer').replaceChildren();
  syncVideos();
};

rooms.forEach(room => {
  const card = document.createElement('button');
  card.className = 'tour';
  card.setAttribute('aria-label', 'Explore ' + room.name + ' in 3D');
  card.innerHTML = `<video muted loop playsinline preload="none" poster="${media(room)}poster.jpg" src="${media(room)}walkthrough.mp4"></video>
    <span class="line"><b>${room.name}</b><small>Open 3D ↗</small></span>`;
  card.onclick = () => openScene(room);
  byId('tours').append(card);
});
motion.onclick = () => {
  if (!demo.paused) {
    demo.pause();
    playing = true;
  } else playing = !playing;
  syncVideos();
};
syncVideos();

// The original plate contains two rows. Switch both photo and depth views together.
const example = byId('pose-preview');
const poseButtons = [...byId('pose-choice').children];
poseButtons.forEach((button, index) => {
  button.onclick = () => {
    poseButtons.forEach((other, i) => other.setAttribute('aria-pressed', String(i === index)));
    example.classList.toggle('alternative', index === 1);
    byId('pose-score').innerHTML = index === 0
      ? 'CD<sub>90</sub> 4.46 mm · Box IoU 69.83%'
      : 'CD<sub>90</sub> 3.84 mm · Box IoU 57.40%';
  };
});
function showPoses() {
  openImage('Kettle poses', [{ image: example.querySelector('img'), label: 'Selected pose above · Alternative below' }]);
}
example.onclick = showPoses;
document.querySelector('.pose-example .full-link').onclick = showPoses;

const paperMedia = 'assets/media/paper/';
const reference = 'Held-out photograph';
const wrap = (i, count) => (i + count) % count;
function selectButton(group, index) {
  [...byId(group).children].forEach((button, i) => {
    button.setAttribute('aria-pressed', String(index === i));
  });
}

// Each comparison image uses its own file, including the five columns of Figure 1.
function photo(item) {
  const img = new Image();
  img.alt = item.label;
  img.loading = 'lazy';
  img.src = item.src;
  return img;
}

function renderImages(container, title, items) {
  const grid = byId(container);
  grid.classList.toggle('four', items.length === 4);
  const slides = items.map(item => ({ ...item, image: photo(item) }));
  grid.replaceChildren(...slides.map((item, index) => {
    const fig = document.createElement('figure');
    const caption = document.createElement('figcaption');
    caption.textContent = item.label;
    if (item.agent) fig.className = 'assisted';
    const button = document.createElement('button');
    button.setAttribute('aria-label', `Enlarge ${item.label}, ${title}`);
    button.setAttribute('aria-haspopup', 'dialog');
    button.append(item.image);
    button.onclick = () => openImage(title, slides, index);
    fig.append(caption, button);
    if (item.score) {
      const score = document.createElement('div');
      score.className = 'score';
      score.textContent = item.score;
      fig.append(score);
    }
    return fig;
  }));
}

// Keep the same camera when switching between DeepSeek and Mistral.
// The Astra comparison uses a separate set of cameras from Figure 6.
const matched = [
  ...pairedViews.map(([id, name, ...scores]) => ({ id, name, scores })),
  ...rooms.map(room => ({
    name: room.name,
    teaser: 'teaser_' + room.name.toLowerCase(),
    reference: media(room) + '0-gt.webp',
    deepseekAgent: media(room) + '0-deepseek.webp'
  }))
];
const astra = astraViews.map(([id, name, ...scores]) => ({ id, name, scores }));
let model = byId('models').querySelector('[aria-pressed="true"]').dataset.model;
const positions = { matched: 0, astra: 0 };
const group = () => model === 'astra' ? 'astra' : 'matched';
const cameras = () => model === 'astra' ? astra : matched;
function referencePhoto(view, thumbnail = false) {
  // Figure 1 shares the first photograph and DeepSeek + agent render with each tour.
  const base = paperMedia + (view.teaser || view.id + '-reference');
  return { label: reference, src: thumbnail ? base + '.jpg' : view.reference || base + '.webp' };
}

function renderThumbnails() {
  byId('thumbnails').replaceChildren(...cameras().map((view, i) => {
    const button = document.createElement('button');
    button.title = view.id ? `${view.name} · ${view.id}` : view.name;
    button.setAttribute('aria-label', button.title);
    button.append(photo(referencePhoto(view, true)));
    button.onclick = () => showCamera(i);
    return button;
  }));
}

function db(value, baseline) {
  let label = value.toFixed(2) + ' dB';
  if (baseline !== undefined) {
    const diff = value - baseline;
    label += ` (${diff < 0 ? '−' : '+'}${Math.abs(diff).toFixed(2)})`;
  }
  return label;
}

function showCamera(index) {
  const views = cameras();
  const current = wrap(index, views.length);
  positions[group()] = current;
  const view = views[current];
  const title = view.id ? `${view.name} · ${view.id}` : view.name;
  const file = suffix => `${paperMedia}${view.id || view.teaser}-${suffix}.webp`;
  const items = [referencePhoto(view)];
  let detail;

  if (model === 'astra') {
    const [gpt, deepseek, mistral] = view.scores;
    items.push(
      { label: 'GPT-6.3 Astra', src: file('astra') + '?v=20261230-fair', score: db(gpt) },
      { label: 'DeepSeek w/ Ours', src: file('deepseek-agent'), score: db(deepseek, gpt), agent: true },
      { label: 'Mistral w/ Ours', src: file('mistral-agent'), score: db(mistral, gpt), agent: true }
    );
    detail = 'Figure 6 · PSNR measured at 600 × 400 for this view. Differences are relative to Astra under a $10 budget.';
  } else {
    const mistral = model === 'mistral';
    const label = mistral ? 'Mistral' : 'DeepSeek';
    const offset = mistral ? 2 : 0;
    if (view.teaser) {
      items.push(
        { label: label + ' w/o Ours', src: file(model) },
        { label: label + ' w/ Ours', src: mistral ? file('mistral-agent') + '?v=20261230' : view.deepseekAgent, agent: true }
      );
      const mean = mistral ? '13.93 → 16.99 dB, D@5 64.2% → 85.7%' : '16.41 → 17.51 dB, D@5 75.1% → 87.5%';
      detail = `Figure 1 · ${label} · Three-room mean PSNR ${mean}. The benchmark excludes these three rooms.`;
    } else {
      const [alone, assisted] = view.scores.slice(offset);
      items.push(
        { label: label + ' w/o Ours', src: file(model), score: db(alone) },
        { label: label + ' w/ Ours', src: file(model + '-agent'), score: db(assisted, alone), agent: true }
      );
      const source = figure7Cameras.has(view.id) ? 'Figure 7 · ' : '';
      detail = `${source}PSNR measured at 600 × 400 for this view. The gain is relative to ${label} w/o Ours.`;
    }
  }

  byId('camera-count').textContent = `View ${current + 1} / ${views.length}`;
  renderImages('paper-views', title, items);
  selectButton('thumbnails', current);
  byId('camera-info').textContent = title + ' · ' + detail;
}
[...byId('models').children].forEach((button, index) => {
  button.onclick = () => {
    const previous = group();
    model = button.dataset.model;
    selectButton('models', index);
    if (previous !== group()) renderThumbnails();
    showCamera(positions[group()]);
  };
});
byId('previous-camera').onclick = () => showCamera(positions[group()] - 1);
byId('next-camera').onclick = () => showCamera(positions[group()] + 1);
if (!byId('compare').hidden) {
  renderThumbnails();
  showCamera(0);
}

const metrics = ['PSNR (dB) ↑', 'Depth within 5 cm (%) ↑', 'Depth L1 (cm) ↓', 'VLM cost per scene (USD)'];
function showMetric(metric) {
  selectButton('metrics', metric);
  byId('unit').textContent = metrics[metric];
  byId('metric-caption').textContent = 'Table 6 · ' + metrics[metric];
  const row = (name, views, values) =>
    `<tr><th scope="row">${name}</th><td>${views}</td>${values.map(v => `<td>${v}</td>`).join('')}</tr>`;
  byId('scores').innerHTML = roomScores.map(([id, views, ...groups]) => {
    // Show the two model pairs first and the Astra reference last.
    const values = [1, 2, 3, 4, 0].map(i => (metric === 3 ? '$' : '') + groups[i][metric].toFixed(2));
    return row(id, views, values);
  }).join('');
  // The published means use unrounded data. Reuse them directly from the main table.
  const means = [...byId('main-results').tBodies[0].rows].map(r => r.cells[metric + 1].textContent);
  byId('averages').innerHTML = row('Mean', '–', means);
}
[...byId('metrics').children].forEach((button, i) => {
  button.onclick = () => showMetric(i);
});
if (!byId('results').hidden) showMetric(0);

byId('copy').onclick = async event => {
  const button = event.currentTarget;
  try {
    await navigator.clipboard.writeText(byId('bib').textContent);
    button.textContent = 'Copied';
  } catch {
    const range = document.createRange();
    range.selectNodeContents(byId('bib'));
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    button.textContent = document.execCommand('copy') ? 'Copied' : 'Select and copy';
  }
  setTimeout(() => { button.textContent = 'Copy BibTeX'; }, 2000);
};
