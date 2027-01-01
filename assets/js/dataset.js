// The room illustrations, object annotations and benchmark are distinct sources.
(() => {
  const root = byId('object-explorer');
  const base = 'assets/media/dataset/';
  const loadViewer = () => import('./dataset-3d.js?v=20261231-panorama');
  // Keep the room renders and their occlusion masks on the same revision.
  const roomVersion = '?v=20261231-living';
  const rooms = [...byId('dataset-rooms').children];
  const modes = [...byId('input-mode').children];
  const photos = [...byId('input-photos').querySelectorAll('img')];
  const still = byId('room-still').querySelector('img');
  const highlight = byId('room-highlight').querySelector('path');
  const meshImage = byId('object-mesh').querySelector('img');
  const meshCanvas = byId('mesh-canvas');
  const representations = byId('mesh-mode');
  const panoCanvas = byId('room-panorama');
  const look = byId('room-look');
  const guide = byId('dataset-guide');
  const status = byId('dataset-status');
  const markers = byId('room-markers');
  const list = byId('room-objects');
  const descriptions = {
    piano:'A piano between a dark armchair and a red sofa in the piano room.',
    living:'A blue sofa facing a television, with a white cabinet between them in the living room.'
  };
  const instructions = guide.textContent;
  let scenes, room, folder, selected, photoMode = 1;
  const roomImage = name => folder + name + (room.key === 'living' ? roomVersion : '');
  let mesh, panorama, request = 0, pending = false;
  let photoRequest = 0, modelRequest = 0, depthRequest = 0, depth = false;
  const active = (buttons, i) => Array.from(buttons).forEach((b,j) => b.setAttribute('aria-pressed', String(i === j)));

  function fullRoom() {
    if (!room) return;
    if (!panoCanvas.hidden) {
      const image = panorama.snapshot();
      image.alt = room.name + ' from the current viewing direction.';
      openImage(room.name, [{ image, label:'360° view' }]);
    } else {
      openImage(room.name, [{ image:still, full:roomImage('room-full.webp'), label:'Room render' }]);
    }
  }

  // Real photos are kept intact. Both masks and mesh projections use the
  // original 512 × 384 annotation frame, exactly half the image dimensions.
  function overlay(source, paths, mode) {
    if (mode === 0) return source.src;
    const canvas = document.createElement('canvas');
    canvas.width = source.naturalWidth;
    canvas.height = source.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(source,0,0);
    ctx.scale(2,2);
    ctx.lineJoin = 'round';
    const mask = new Path2D(paths.mask);
    if (mode === 2) {
      const meshShape = new Path2D(paths.projection);
      ctx.fillStyle = 'rgba(255,133,39,.40)';
      ctx.fill(meshShape, 'evenodd');
      ctx.strokeStyle = '#ff8a33';
      ctx.lineWidth = 3.4;
      ctx.stroke(meshShape);
    } else {
      ctx.fillStyle = 'rgba(28,215,156,.32)';
      ctx.fill(mask,'evenodd');
    }
    ctx.strokeStyle = '#41ffc1';
    ctx.lineWidth = 2.5;
    ctx.stroke(mask);
    return canvas.toDataURL();
  }

  let originals;
  function setPhotos() {
    const ticket = ++photoRequest;
    const object = room.objects[selected];
    const mode = photoMode;
    active(modes, mode);
    byId('overlay-key').hidden = mode !== 2;
    const labels = ['Original RGB', 'Observed mask', 'Green mask · Orange mesh projection'];
    const slides = photos.map((image,i) => {
      const alt = object.name + ', input view ' + (i+1) + '. ' + labels[mode] + '.';
      image.alt = alt;
      const button = image.parentElement;
      button.setAttribute('aria-label', 'Enlarge ' + alt);
      button.onclick = () => openImage(room.name + ' · ' + object.name, slides, i);
      return { image, label:'View ' + (i + 1) + ' of 2 · ' + labels[mode] };
    });
    originals.forEach((source, i) => {
      source.decode().then(() => {
        if (ticket === photoRequest) photos[i].src = overlay(source, object.observations[i], mode);
      }).catch(() => {
        if (ticket === photoRequest) status.textContent = 'Could not load the input annotations. Try selecting the object again.';
      });
    });
  }

  async function chooseRepresentation(showPoints) {
    const ticket = ++depthRequest;
    const current = () => ticket === depthRequest;
    const url = showPoints && folder + room.objects[selected].key + '-depth.glb';
    status.textContent = '';
    try {
      await mesh.showDepth(url,current);
      if (!current()) return;
      depth = showPoints;
      active(representations.children, depth ? 1 : 0);
      updateGuide();
    } catch {
      if (current()) status.textContent = 'Depth points are unavailable. You can still inspect the mesh and both input views.';
    }
  }

  async function showMesh(object) {
    ++depthRequest;
    depth = false;
    representations.hidden = true;
    active(representations.children, 0);
    const ticket = ++modelRequest;
    const current = () => ticket === modelRequest;
    const reset = byId('mesh-reset');
    meshCanvas.hidden = reset.hidden = true;
    meshImage.hidden = false;
    meshImage.alt = (object.refined ? 'Mesh of the ' : 'Complete mesh of the ') + object.name.toLowerCase() + '.';
    meshImage.src = folder + object.key + '.webp';
    byId('mesh-title').textContent = object.name;
    byId('mesh-hint').textContent = 'Complete mesh';
    try {
      const api = await loadViewer();
      if (!current()) return;
      mesh ??= api.meshViewer(meshCanvas);
      await mesh.load(folder + object.key + '.glb',object,current);
      if (!current()) return;
      meshImage.hidden = true;
      reset.hidden = representations.hidden = false;
      reset.onclick = mesh.reset;
      byId('mesh-hint').textContent = 'Drag to rotate';
    } catch (error) {
      if (!current()) return;
      console.warn('Object viewer', error);
      meshCanvas.hidden = reset.hidden = true;
      meshImage.hidden = false;
      byId('mesh-hint').textContent = 'Complete mesh · Still preview';
    }
  }

  function updateGuide() {
    if (room.objects[selected]?.refined) {
      guide.textContent = depth
        ? 'Depth combines the two original RGB-D views. Switch to Mesh to compare the television from the same angle.'
        : 'The television and its curved stand come from the living room. Switch to Depth to see the measurements from both input views.';
    } else if (depth) {
      guide.textContent = 'Depth shows measurements from both masked views, including gaps and sensor noise. Switch to Mesh to compare from the same angle.';
    } else if (!panoCanvas.hidden) {
      guide.textContent = 'Drag to look around. Choose a numbered object to inspect its mesh and input views.';
    } else if (room.key === 'living' && room.objects[selected]?.key === 'sofa') {
      guide.textContent = 'The input views mainly show the backrest. Rotate the complete mesh to see the seat and arms.';
    } else {
      guide.textContent = instructions;
    }
  }

  function movePins(pins, far = false, near = false) {
    pins.forEach((point,i) => {
      const pin = markers.children[i];
      pin.hidden = !point;
      if (point) {
        pin.style.left = point[0]*100 + '%';
        pin.style.top = point[1]*100 + '%';
      }
    });
    byId('room-out').disabled = far;
    byId('room-in').disabled = near;
  }

  function choose(index) {
    status.textContent = '';
    const object = room.objects[index];
    selected = index;
    active(markers.children, index);
    active(list.children, index);
    highlight.setAttribute('d',object.contour);
    if (!panoCanvas.hidden) {
      if (markers.children[index].hidden) panorama.reset();
      panorama.select(index);
    }
    showMesh(object);
    updateGuide();
    originals = photos.map((img,i) => {
      const source = new Image();
      source.src = folder + object.key + '-' + (i+1) + '.jpg';
      img.src = source.src;
      return source;
    });
    setPhotos();
  }

  function stopPanorama() {
    ++request;
    pending = false;
    look.setAttribute('aria-pressed','false');
    look.querySelector('span').textContent = '360° view';
    panoCanvas.hidden = byId('room-zoom').hidden = true;
    byId('room-still').hidden = false;
    updateGuide();
    movePins(room.objects.map(item => item.pin));
  }

  async function togglePanorama() {
    if (!room) return;
    status.textContent = '';
    if (pending || !panoCanvas.hidden) { stopPanorama(); return; }
    const ticket = ++request;
    const current = () => ticket === request;
    pending = true;
    look.querySelector('span').textContent = 'Loading…';
    try {
      const api = await loadViewer();
      if (!current()) return;
      panorama ??= api.panoramaViewer(panoCanvas,movePins);
      await panorama.load(room,roomImage,current);
      if (!current()) return;
      pending = false;
      panorama.select(selected);
      look.setAttribute('aria-pressed','true');
      look.querySelector('span').textContent = 'Exit 360°';
      byId('room-still').hidden = true;
      byId('room-zoom').hidden = false;
      updateGuide();
      panoCanvas.focus({preventScroll:true});
    } catch (error) {
      if (!current()) return;
      console.warn('Room panorama', error);
      stopPanorama();
      status.textContent = 'The 360° view is unavailable. The room image and object annotations are still available.';
    }
  }
  function switchRoom(scene) {
    room = scene;
    folder = base + room.key + '/';
    active(rooms,rooms.findIndex(button => button.dataset.room === room.key));
    still.alt = descriptions[room.key];
    still.src = roomImage('room.webp');
    markers.replaceChildren();
    list.replaceChildren();
    room.objects.forEach((object,i) => {
      const pin = document.createElement('button');
      pin.type = 'button';
      pin.setAttribute('aria-label', 'Select ' + object.name + ' in the room');
      pin.title = object.name;
      const number = document.createElement('span');
      number.setAttribute('aria-hidden', 'true');
      number.textContent = i + 1;
      pin.append(number);
      const button = document.createElement('button');
      button.type = 'button';
      button.append(number.cloneNode(true),object.name);
      pin.onclick = button.onclick = () => choose(i);
      markers.append(pin);
      list.append(button);
    });
    stopPanorama();
    choose(0);
  }

  async function initialize() {
    try {
      const response = await fetch(base + 'scenes.json' + roomVersion);
      if (!response.ok) throw new Error('Missing room manifest');
      scenes = await response.json();
    } catch {
      status.textContent = 'The interactive examples could not load. Reload to try again.';
      return;
    }
    rooms.forEach(button => {
      button.onclick = () => switchRoom(scenes.find(item => item.key === button.dataset.room));
    });
    modes.forEach((button,i) => {
      button.onclick = () => { photoMode = i; setPhotos(); };
    });
    representations.children[0].onclick = () => chooseRepresentation(false);
    representations.children[1].onclick = () => chooseRepresentation(true);
    byId('room-still').onclick = byId('dataset-full').onclick = fullRoom;
    byId('room-home').onclick = () => panorama.reset();
    byId('room-out').onclick = () => panorama.zoom(-1);
    byId('room-in').onclick = () => panorama.zoom(1);
    look.onclick = togglePanorama;
    switchRoom(scenes[0]);
  }

  // A reader who only watches the demo never needs the Three.js module or GLBs.
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      initialize();
    }, {rootMargin:'450px 0px'});
    observer.observe(root);
  } else initialize();
})();
