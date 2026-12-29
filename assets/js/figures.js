// Comparisons and method figures share the same click-to-dismiss viewer.
const openImage = (() => {
  const viewer = byId('image-dialog');
  const stage = byId('enlarged');
  const nav = byId('image-nav');
  const plus = byId('zoom-in');
  const minus = byId('zoom-out');
  const fit = byId('zoom-fit');
  let slides;
  let index;
  let image;
  let fitWidth;
  let drag;
  let moved = false;

  // Keep the center of the current view when using the toolbar.
  function zoom(width) {
    if (!image?.naturalWidth) return;
    const next = Math.max(fitWidth, Math.min(Math.round(width), image.naturalWidth));
    const enlarged = next > fitWidth;
    const x = (stage.scrollLeft + stage.clientWidth / 2) / Math.max(image.clientWidth, stage.clientWidth);
    const y = (stage.scrollTop + stage.clientHeight / 2) / Math.max(image.clientHeight, stage.clientHeight);
    image.style.width = next + 'px';
    stage.scrollLeft = enlarged ? x * image.clientWidth - stage.clientWidth / 2 : 0;
    stage.scrollTop = enlarged ? y * image.clientHeight - stage.clientHeight / 2 : 0;
    stage.classList.toggle('zoomed', enlarged);
    minus.disabled = fit.disabled = !enlarged;
    plus.disabled = next >= image.naturalWidth;
  }

  function fitImage() {
    if (!image?.naturalWidth || !viewer.open) return;
    const ratio = image.naturalHeight / image.naturalWidth;
    // Keep fractional viewport dimensions until the final rounding step.
    const { width, height } = stage.getBoundingClientRect();
    fitWidth = Math.floor(Math.min(width, height / ratio));
    zoom(fitWidth);
  }

  function show(i) {
    index = wrap(i, slides.length);
    const item = slides[index];
    byId('image-label').textContent = [item.label, item.score].filter(Boolean).join(' · ');
    stage.classList.remove('zoomed', 'dragging');
    drag = null;
    moved = false;
    plus.disabled = minus.disabled = fit.disabled = true;
    const preview = item.image.cloneNode();
    image = preview;
    image.loading = 'eager';
    image.draggable = false;
    image.onload = () => {
      if (image !== preview || !viewer.open) return;
      if (!stage.classList.contains('zoomed')) fitImage();
      else zoom(image.clientWidth);
    };
    stage.replaceChildren(image);
    if (!viewer.open) viewer.showModal();
    fitImage();
    // Diagrams can use their cached preview until the larger WebP arrives.
    if (item.full) {
      const full = new Image();
      full.onload = () => { if (preview.isConnected) preview.src = full.src; };
      full.src = item.full;
    }
  }

  function open(title, items, start = 0) {
    slides = items;
    nav.hidden = slides.length === 1;
    byId('image-title').textContent = title;
    show(start);
    syncVideos();
  }

  document.querySelectorAll('.method-figure').forEach(figure => {
    figure.querySelectorAll('button').forEach(button => {
      button.onclick = () => open(figure.querySelector('h3').textContent, [
        { image: figure.querySelector('img'), full: figure.dataset.full }
      ]);
    });
  });
  new ResizeObserver(fitImage).observe(stage);
  plus.onclick = () => zoom(image.clientWidth * 1.5);
  minus.onclick = () => zoom(image.clientWidth / 1.5);
  fit.onclick = fitImage;
  byId('prev-image').onclick = () => show(index - 1);
  byId('next-image').onclick = () => show(index + 1);
  byId('close-image').onclick = () => viewer.close();
  viewer.onclose = () => {
    if (viewer.open) return;
    stage.replaceChildren();
    stage.classList.remove('dragging', 'zoomed');
    slides = image = drag = null;
    syncVideos();
  };
  viewer.onkeydown = event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (!nav.hidden && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      show(index + (event.key === 'ArrowLeft' ? -1 : 1));
    }
    if (event.key === '+' || event.key === '=') plus.click();
    if (event.key === '-') minus.click();
    if (event.key === '0') fitImage();
  };

  // Touch and trackpad users pan with native scrolling. Mouse users can drag.
  viewer.onpointerdown = event => {
    moved = false;
    if (event.pointerType !== 'mouse' || event.button !== 0 || event.target !== image || fit.disabled) return;
    image.setPointerCapture(event.pointerId);
    drag = { x: event.clientX, y: event.clientY, left: stage.scrollLeft, top: stage.scrollTop };
  };
  stage.onpointermove = event => {
    if (!drag) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!moved && Math.hypot(dx, dy) < 4) return;
    moved = true;
    stage.classList.add('dragging');
    stage.scrollTo(drag.left - dx, drag.top - dy);
  };
  stage.onpointerup = stage.onpointercancel = () => {
    drag = null;
    stage.classList.remove('dragging');
  };
  viewer.onclick = event => {
    if (event.target.closest('.figure-controls') || moved) return;
    viewer.close();
  };
  return open;
})();
