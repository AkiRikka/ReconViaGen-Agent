// The four edits use bits 1 (kettle), 2 (finish), 4 (lighting) and 8 (doors).
(() => {
  const form = byId('kitchen-edits');
  const preview = byId('edit-preview');
  const badge = byId('edit-badge');
  const status = byId('edit-status');
  const compare = byId('edit-compare');
  const reset = byId('edit-reset');
  const enlarge = byId('edit-enlarge');
  const { kettle, doors, lamps, opening, angle } = form.elements;
  const fields = [kettle, doors, lamps, opening];
  let displayed = { view: 'front', edits: 0, original: false };
  let comparing = false;
  let request = 0;

  const mask = () => fields.reduce((n, field) => n | Number(field.value), 0);
  const viewName = view => view === 'front' ? 'Front view' : 'Side view';
  function describe(edits) {
    return [
      edits & 1 ? 'kettle on the counter' : 'kettle by the sink',
      (edits & 8 ? 'open ' : 'closed ') + (edits & 2 ? 'painted' : 'maple') + ' doors above the sink',
      edits & 4 ? 'neutral lighting' : 'warm lighting'
    ].join(', ');
  }
  function file(view, edits, suffix = '') {
    return 'assets/media/edits/' + view + '-' + edits + suffix + '.webp';
  }
  function render(view, edits) {
    const image = new Image();
    image.alt = viewName(view) + ' of the kitchen with ' + describe(edits) + '.';
    image.src = file(view, edits);
    return image;
  }

  function select(edits) {
    fields.forEach((field, i) => { field.value = String(edits & (1 << i)); });
  }
  function updateControls({ view, edits, original }) {
    comparing = original;
    angle.value = view;
    select(edits);
    compare.textContent = !edits ? 'Try all edits' : original ? 'Show edits' : 'Show original';
    reset.disabled = !edits;
  }

  // Keep the current frame visible until the latest requested render is decoded.
  async function change(original = false) {
    const ticket = ++request;
    const next = { view: angle.value, edits: mask(), original };
    updateControls(next);
    const image = render(next.view, original ? 0 : next.edits);
    preview.setAttribute('aria-busy', 'true');
    try {
      await image.decode();
      if (ticket !== request) return;
      displayed = next;
      preview.querySelector('img').replaceWith(image);
      badge.hidden = !original;
      status.className = 'sr-only';
      status.textContent = (original ? 'Original. ' : '') + image.alt;
    } catch {
      if (ticket !== request) return;
      updateControls(displayed);
      status.className = 'note';
      status.textContent = 'The new view could not load. Please try again.';
    } finally {
      if (ticket === request) preview.removeAttribute('aria-busy');
    }
  }
  form.addEventListener('change', event => {
    change(event.target.name === 'angle' && comparing);
  });
  reset.onclick = () => { select(0); change(); };
  compare.onclick = () => {
    if (!mask()) {
      select((1 << fields.length) - 1);
      change();
    } else {
      change(!comparing);
    }
  };

  function fullSize() {
    const { view, edits, original } = displayed;
    const current = preview.querySelector('img');
    const slide = (mask, label) => ({
      label,
      image: mask === (original ? 0 : edits) ? current : render(view, mask),
      full: file(view, mask, '-full')
    });
    const images = [slide(0, 'Original')];
    if (edits) images.push(slide(edits, 'Edited · ' + describe(edits)));
    openImage('Kitchen · ' + viewName(view), images, edits && !original ? 1 : 0);
  }
  preview.onclick = enlarge.onclick = fullSize;
  updateControls(displayed);
})();
