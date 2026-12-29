const byId = id => document.getElementById(id);
const dialog = byId('scene-dialog');
const media = room => 'assets/media/deepseek/' + room.id + '/';
const motion = byId('motion');
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
function syncVideos() {
  motion.textContent = playing ? 'Pause videos' : 'Play videos';
  const playVideos = playing && !document.querySelector('dialog[open]');
  document.querySelectorAll('video').forEach(video => {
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

function openScene(room) {
  const title = room.name + ' · DeepSeek';
  byId('viewer-title').textContent = title;
  const viewer = document.createElement('iframe');
  viewer.title = title + ' interactive 3D scene';
  const options = new URLSearchParams({
    model: '../models/' + room.id + '_deepseek_web.glb',
    title: room.name
  });
  viewer.src = 'assets/viewer/viewer.html?v=9de402472f70&' + options;
  dialog.showModal();
  byId('viewer').replaceChildren(viewer);
  syncVideos();
}
byId('close').onclick = () => dialog.close();
dialog.onclose = () => {
  byId('viewer').replaceChildren();
  syncVideos();
};

rooms.forEach(room => {
  const card = document.createElement('button');
  card.className = 'tour';
  card.setAttribute('aria-label', 'Explore ' + room.name + ' in 3D');
  card.innerHTML = `<video muted loop playsinline poster="${media(room)}poster.jpg" src="${media(room)}walkthrough.mp4"></video>
    <span class="line"><b>${room.name}</b><small>Open 3D ↗</small></span>`;
  card.onclick = () => openScene(room);
  byId('tours').append(card);
});
motion.onclick = () => { playing = !playing; syncVideos(); };
syncVideos();

const wrap = (i, count) => (i + count) % count;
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
