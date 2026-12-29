import * as THREE from 'three';

// Coordinates in the exported rooms' glTF frame (metres, Y up).
// The paper artwork is exported as separate sheets, ink, and hardware meshes.
function numberedParts(name, count) {
  return Array.from({ length: count }, (_, i) => i ? name + '.' + String(i).padStart(3, '0') : name);
}

const cabinets = {
  '3864514494': [
    {
      label: 'Checklist cupboard', view: [3.23, 1.68, -.36], look: [3.53, 1.77, -1.55],
      parts: ['Vertical-grain maple front.003', 'Bow pull • satin nickel.003', 'Ruled duty sheet',
        'Clipped pen', 'inhouse/3864514494_0018 paper', ...numberedParts('Checklist rule', 20)],
      edge: 'left', angle: -78, handle: [.73, .31], caseName: 'Maple overhead cabinet.002', backColor: 0xd0af86,
    },
    {
      label: 'Beverage guide cupboard', view: [3.96, 1.66, -.39], look: [3.72, 1.74, -1.55],
      parts: ['Vertical-grain maple front.004', 'Bow pull • satin nickel.004',
        ...numberedParts('Laminated quick reference', 2), ...numberedParts('Beverage station guide', 2),
        ...numberedParts('Step illustration', 12), ...numberedParts('Cup symbol', 12),
        ...numberedParts('Machine outline', 12), ...numberedParts('Step legend', 12)],
      edge: 'right', angle: 78, handle: [.25, .46], caseName: 'Maple overhead cabinet.002', backColor: 0xd0af86,
    },
    {
      label: 'Microwave cupboard', view: [2.51, 1.68, -.44], look: [2.83, 1.92, -1.55],
      parts: ['Vertical-grain maple front.002', 'Bow pull • satin nickel.002',
        'Microwave instructions', 'Microwave instructions | print'],
      edge: 'left', angle: -75, handle: [.79, .41], caseName: 'Maple overhead cabinet.001', backColor: 0xd0af86,
    },
  ],
  'd755b3d9d8': [
    {
      label: 'Notice cupboard', view: [1.22, 1.49, -1.82], look: [1.1, 1.34, -.54],
      parts: ['Cupboard leaf.001', 'Cylinder lock', 'Printed bulletin.017'],
      hinge: [1.367, 1.158, -.528], angle: -72, anchor: [.955, 1.26, -.549], normal: [0, 0, -1],
      backColor: 0xc1ad7e,
    },
  ],
  '8133208cb6': [
    {
      label: 'Kitchen pantry', view: [.55, 1.5, -1.12], look: [1.35, 1.03, -.985],
      parts: ['Sliding pantry panel', 'Recessed pull'],
      anchor: [1.348, 1.09, -.72], normal: [-1, 0, 0], slide: [0, 0, -.62],
      interior: [[1.354, .15, -.86], [1.797, 2.018, -.177]],
    },
    {
      label: 'Dining pantry', view: [3.45, 1.48, -1.22], look: [2.25, 1.03, -.97],
      parts: ['Sliding pantry panel.001', 'Recessed pull.001'],
      anchor: [2.258, 1.09, -.72], normal: [1, 0, 0], slide: [0, 0, -.62],
      interior: [[1.798, .15, -.86], [2.251, 2.018, -.175]],
    },
  ],
  '3ce88cdad2': [
    {
      label: 'Upper cupboard', view: [3.25, 1.71, -1.56], look: [3.92, 1.96, -2.52],
      parts: ['Upper cabinet front.002', 'Bar pull.005', 'Standoff.010', 'Standoff.011'],
      anchor: [3.79, 1.85, -2.535], normal: [0, 0, 1], hinge: [4.22, 1.65, -2.544], angle: 75,
      interior: [[3.636, 1.638, -2.93], [4.223, 2.327, -2.536]],
    },
  ],
  'a8bf42d646': [
    {
      label: 'Workbench drawer', view: [2.87, 1.48, -6.83], look: [2.56, .9, -7.83],
      parts: ['Workbench drawer.001', 'Pull.001'],
      anchor: [2.56, .903, -7.842], normal: [0, 0, 1], slide: [0, 0, .34], tray: true,
    },
  ],
};

function makeWorkbenchTray() {
  // The original drawer has a front and pull below an open timber workbench.
  // Fit a shallow box between the front and rear frame, below the fixed apron.
  const material = new THREE.MeshStandardMaterial({ color: 0x987451, roughness: .82 });
  const parts = [];
  for (const [label, x, y, z, w, h, d] of [
    ['bottom', 2.56, .83, -8.125, .55, .013, .43],
    ['left side', 2.291, .867, -8.125, .012, .064, .43],
    ['right side', 2.829, .867, -8.125, .012, .064, .43],
    ['back', 2.56, .867, -8.334, .526, .064, .012],
  ]) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.name = 'Workbench drawer ' + label;
    mesh.position.set(x, y, z);
    parts.push(mesh);
  }
  return parts;
}

// The closed-state light atlas has almost black texels inside these boxes.
// Restore diffuse fill on the revealed original panels and shelves as the door opens.
function cabinetInteriorLight(spec, names, moving) {
  const openness = { value: 0 };
  if (!spec.interior && !spec.backColor) return openness;
  const leaf = names.get(spec.parts[0]);
  const bounds = new THREE.Box3().setFromObject(leaf).expandByScalar(.01);
  const [lo, hi] = spec.interior ? spec.interior.map(v => new THREE.Vector3(...v)) : [bounds.min, bounds.max];
  const volume = new THREE.Box3(lo, hi);
  const normal = new THREE.Vector3(...spec.normal);
  const rule = spec.hinge ? /^(Kitchen wall|Plate bay back|Wall cupboard panel|Upper gable|Upper cabinet front)/
    : /^(Pantry (end plate|backing)|Folded (steel shelf|utility linen)|Sliding pantry panel|Utility pail|Amber pantry bottle)/;
  for (const [name, node] of names) {
    if (spec.backColor ? node !== leaf : !rule.test(name) || !volume.intersectsBox(new THREE.Box3().setFromObject(node))) continue;
    node.traverse(mesh => {
      if (!mesh.isMesh || !mesh.material.isMeshBasicMaterial) return;
      const mobile = moving.has(mesh);
      const color = spec.backColor || (spec.hinge ? (mobile ? 0xd5cbb8 : 0xbcaf9a)
        : name.includes('linen') ? 0x9b916e : name.includes('steel shelf') ? 0x787865 : 0x918e74);
      const mat = mesh.material.clone();
      mat.customProgramCacheKey = () => 'cabinet-interior-light';
      const closedPose = mesh.matrixWorld.clone();
      mat.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, {
          cabOpen: openness, cabPose: { value: closedPose }, cabLow: { value: lo }, cabHigh: { value: hi },
          cabOut: { value: normal }, cabSurface: { value: new THREE.Color(color) }, cabDoor: { value: Number(mobile) },
        });
        shader.vertexShader = shader.vertexShader.replace('#include <common>',
          '#include <common>\nuniform mat4 cabPose; varying vec3 cabP; varying vec3 cabN;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
           cabP = (cabPose * vec4(position, 1.)).xyz;
           cabN = normalize(mat3(cabPose) * normal);`);
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
          uniform float cabOpen, cabDoor; uniform vec3 cabLow, cabHigh, cabOut, cabSurface;
          varying vec3 cabP; varying vec3 cabN;`).replace('#include <map_fragment>', `#include <map_fragment>
          if (cabOpen > 0. && all(greaterThanEqual(cabP, cabLow)) && all(lessThanEqual(cabP, cabHigh))) {
            vec3 n = normalize(cabN), uvw = clamp((cabP-cabLow)/(cabHigh-cabLow), 0., 1.);
            float depth = dot(uvw - .5, -cabOut) + .5;
            float sky = .64 + .28 * dot(n, normalize(vec3(-.3,.8,.5)));
            float edge = min(uvw.y, 1.-uvw.y);
            float shadow = mix(.68, 1., smoothstep(0.,.13,edge) + (1.-smoothstep(0.,.13,edge))*abs(n.y));
            float fill = cabDoor > .5 ? .84 : sky * mix(1., .66, depth) * shadow;
            float mask = cabDoor > .5 ? smoothstep(.1, .55, dot(n,-cabOut)) : 1.;
            diffuseColor.rgb = mix(diffuseColor.rgb, max(diffuseColor.rgb, cabSurface*fill), cabOpen*mask);
          }`);
      };
      mesh.material = mat;
    });
  }
  return openness;
}

// The maple cases were exported as closed bevelled boxes behind the separate
// doors. Keep their textured outer faces and fit an open, lined carcass inside.
function openMapleCase(mesh) {
  const geometry = mesh.geometry.clone();
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const positions = geometry.attributes.position, index = geometry.index;
  const kept = [];
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
    if (Math.min(positions.getZ(a), positions.getZ(b), positions.getZ(c)) < max.z - .006) kept.push(a, b, c);
  }
  geometry.setIndex(kept);
  mesh.geometry = geometry;
  const w = max.x - min.x, h = max.y - min.y, d = max.z - min.z, t = .015;
  // The web scene uses display-referred baked lighting. Match the inset maple
  // sides to it, including the shadow below the shelf and at the back corners.
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const maple = new THREE.Color(0xd2b68e);
  const linings = [];
  function board(x, y, z, width, height, depth) {
    const boardGeometry = new THREE.BoxGeometry(width, height, depth,
      width > .1 ? 10 : 1, height > .1 ? 8 : 1, depth > .1 ? 8 : 1);
    const points = boardGeometry.attributes.position, normals = boardGeometry.attributes.normal;
    const colors = new Float32Array(points.count * 3);
    for (let i = 0; i < points.count; i++) {
      const px = x + points.getX(i), py = y + points.getY(i), pz = z + points.getZ(i);
      const recess = clamp((max.z - pz)/d, 0, 1);
      const wallDistance = Math.min(w/2 - Math.abs(px), h/2 - Math.abs(py));
      const contact = 1 - .25 * Math.exp(-Math.max(0,wallDistance)/.055);
      const shelfShadow = h > .5 && py < -.01 ? .16 * Math.exp((py+.01)/.07) : 0;
      const ambient = (1 - .48*recess) * (1 - recess*(1-contact+shelfShadow))
        * (.89 + .12*normals.getY(i) + .06*normals.getX(i));
      maple.clone().multiplyScalar(ambient).toArray(colors,3*i);
    }
    boardGeometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
    const panel = new THREE.Mesh(boardGeometry, material);
    panel.name = 'Cupboard lining';
    panel.position.set(x, y, z);
    mesh.add(panel);
    linings.push(panel);
  }
  const z = (max.z + min.z) / 2;
  board(0, 0, min.z + t / 2, w - .002, h - .002, t);
  for (const side of [-1, 1]) {
    board(side * (w - t) / 2, 0, z, t, h - .002, d - .002);
    board(0, side * (h - t) / 2, z, w - 2*t, t, d - .002);
  }
  if (h > .5) board(0, 0, z - .01, w - 2*t, t, d - .024);
  return linings;
}

function fitHinge(spec, leaf, root) {
  if (!spec.edge) return spec;
  leaf.geometry.computeBoundingBox();
  const { min, max } = leaf.geometry.boundingBox;
  const toRoot = (x,y,z) => root.worldToLocal(leaf.localToWorld(new THREE.Vector3(x,y,z))).toArray();
  const lerp = THREE.MathUtils.lerp;
  const normal = new THREE.Vector3(0,0,1).transformDirection(leaf.matrixWorld)
    .transformDirection(root.matrixWorld.clone().invert());
  return { ...spec, normal: normal.toArray(),
    hinge: toRoot(spec.edge === 'left' ? min.x : max.x, min.y, min.z),
    anchor: toRoot(lerp(min.x,max.x,spec.handle[0]),lerp(min.y,max.y,spec.handle[1]),max.z+.014) };
}

const up = new THREE.Vector3(0, 1, 0);
const clamp = THREE.MathUtils.clamp;

// Project the actual joint path once per gesture. For an end-on view a drawer
// travels mostly in depth, so give it a usable screen-space pull toward the viewer.
function dragPath(action, camera, host, root) {
  const { spec, anchor } = action;
  const hinge = spec.hinge && new THREE.Vector3(...spec.hinge);
  const slide = spec.slide && new THREE.Vector3(...spec.slide);
  const worldBasis=action.parentBasis ? action.pivot.parent.matrixWorld.clone().multiply(action.parentBasis) : root.matrixWorld;
  const points = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, world = anchor.clone();
    if (hinge) world.applyAxisAngle(action.axis, THREE.MathUtils.degToRad(spec.angle)*t).add(hinge);
    else world.addScaledVector(slide, t);
    world.applyMatrix4(worldBasis).project(camera);
    points.push(new THREE.Vector2((world.x + 1)*host.clientWidth/2, (1 - world.y)*host.clientHeight/2));
  }
  const origin = points[0], chord = points[24].clone().sub(origin);
  const distance = chord.length();
  const pathLength = points.slice(1).reduce((len, p, i) => len + p.distanceTo(points[i]), 0);
  const folded = points.slice(1).some((p,i) => (p.x-points[i].x)*chord.x + (p.y-points[i].y)*chord.y < -1);
  if (distance < 24 || folded || pathLength > distance*1.45 || points.some(p => !Number.isFinite(p.x + p.y))) {
    if (distance < 24 || !Number.isFinite(distance)) {
      chord.set(0,1);
      if (hinge) {
        const end = hinge.clone().applyMatrix4(worldBasis).project(camera);
        chord.set(end.x*host.clientWidth/2 + host.clientWidth/2 < origin.x ? -1 : 1, .24);
      }
    }
    chord.normalize().multiplyScalar(clamp(Number.isFinite(distance) ? distance : 0, 85, 240));
    return points.map((_,i) => chord.clone().multiplyScalar(i/24));
  }
  const scale = Math.max(1, 80 / distance);
  return points.map(p => p.clone().sub(origin).multiplyScalar(scale));
}

function atFraction(path, fraction) {
  const at = fraction * (path.length - 1), i = Math.min(Math.floor(at), path.length - 2);
  return path[i].clone().lerp(path[i + 1], at - i);
}

function nearestFraction(path, p) {
  let best = Infinity, value = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i-1], d = path[i].clone().sub(a);
    const t = clamp(p.clone().sub(a).dot(d) / Math.max(1e-9, d.lengthSq()), 0, 1);
    const error = d.multiplyScalar(t).add(a).distanceToSquared(p);
    if (error < best) { best = error; value = (i-1+t)/(path.length-1); }
  }
  return value;
}


// Supply grips for imported ArticulateGPT declarations that only carry the
// joint axis, pivot and range. Reviewed showcase grips use explicit anchors.
function completeJoint(entry, leaf, root, sceneCenter) {
  const spec={...entry};
  const bounds=new THREE.Box3().setFromObject(leaf);
  const mid=bounds.getCenter(new THREE.Vector3()), size=bounds.getSize(new THREE.Vector3());
  if (!spec.normal) {
    const ax=size.y<Math.min(size.x,size.z) ? 'y' : size.x<size.z ? 'x' : 'z';
    const n=new THREE.Vector3(); n[ax]=ax==='y' || sceneCenter[ax]>=mid[ax] ? 1 : -1;
    spec.normal=n.toArray();
  }
  if (!spec.hinge && !spec.slide) spec.hinge=root.worldToLocal(leaf.getWorldPosition(new THREE.Vector3())).toArray();
  if (spec.hinge && (!Number.isFinite(spec.angle) || !spec.angle)) throw new Error('Invalid hinge range: '+spec.label);
  if (spec.slide && (!spec.slide.every(Number.isFinite) || !new THREE.Vector3(...spec.slide).lengthSq())) throw new Error('Invalid slide: '+spec.label);
  if (!spec.anchor) {
    const normal=new THREE.Vector3(...spec.normal).normalize();
    const outward=Math.abs(normal.x)*size.x+Math.abs(normal.y)*size.y+Math.abs(normal.z)*size.z;
    const grip=mid.clone().addScaledVector(normal,outward*.5+.008);
    if (spec.hinge) {
      const fromHinge=mid.clone().sub(new THREE.Vector3(...spec.hinge));
      const axis=new THREE.Vector3(...(spec.axis || [0,1,0])).normalize();
      fromHinge.addScaledVector(axis,-fromHinge.dot(axis));
      fromHinge.addScaledVector(normal,-fromHinge.dot(normal));
      grip.addScaledVector(fromHinge,.62);
    }
    spec.anchor=root.worldToLocal(grip).toArray();
  }
  return spec;
}

// A drawer exported as just its front needs its shallow box behind the panel.
function makeDrawerTray(leaf,spec) {
  const front=new THREE.Vector3(...spec.slide).normalize(), side=up.clone().cross(front).normalize();
  const extent={lo:Infinity,hi:-Infinity,bottom:Infinity,top:-Infinity,back:Infinity};
  const p=new THREE.Vector3(), attr=leaf.geometry.attributes.position;
  for(let i=0;i<attr.count;i++) {
    p.fromBufferAttribute(attr,i).applyMatrix4(leaf.matrixWorld);
    const x=p.dot(side); extent.lo=Math.min(extent.lo,x); extent.hi=Math.max(extent.hi,x);
    extent.bottom=Math.min(extent.bottom,p.y); extent.top=Math.max(extent.top,p.y);
    extent.back=Math.min(extent.back,p.dot(front));
  }
  const w=extent.hi-extent.lo-.026, h=(extent.top-extent.bottom)*.62, d=spec.drawerDepth;
  const t=Math.min(.012,h*.13,w*.05), floor=extent.bottom+.014;
  const base=side.clone().multiplyScalar((extent.lo+extent.hi)/2).addScaledVector(front,extent.back-d/2);
  const material=new THREE.MeshStandardMaterial({color:0x94816b,roughness:.85});
  const rotation=new THREE.Matrix4().makeBasis(side,up,front);
  return [[0,floor,0,w,t,d],[-(w-t)/2,floor+h/2,0,t,h,d],[(w-t)/2,floor+h/2,0,t,h,d],[0,floor+h/2,-(d-t)/2,w,h,t]].map(([x,y,z,width,height,depth])=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(width,height,depth),material);
    mesh.name=spec.label+' tray'; mesh.position.copy(base).addScaledVector(side,x).addScaledVector(front,z);
    mesh.position.y=y; mesh.quaternion.setFromRotationMatrix(rotation);return mesh;
  });
}

export function attachCabinetControls({ modelUrl, entries, root, meshes, camera, host, controls, canvas, clearSelection, inspect, sceneCenter, shellMeshes }) {
  const filename = new URL(modelUrl, location.href).pathname.split('/').pop();
  const featured = cabinets[filename.match(/^([a-f0-9]+)_usd1\.glb$/i)?.[1]] || [];
  const specified = new Set(featured.map(s => s.parts[0]));
  const specs = [...featured];
  for (const entry of entries) {
    if (!specified.has(entry.parts[0])) { specs.push(entry); specified.add(entry.parts[0]); }
  }
  if (!specs.length) return null;

  const names = new Map();
  root.traverse(obj => { if (obj.userData.name) names.set(obj.userData.name, obj); });
  root.updateMatrixWorld(true);
  const overlay = document.createElement('div');
  overlay.className = 'cabinet-actions';
  host.append(overlay);
  const interiors=new Map();
  for (const m of meshes) {
    const label=m.userData.revealWith;
    if (!label) continue;
    if (!interiors.has(label)) interiors.set(label,[]);
    interiors.get(label).push(m);
  }
  const actions = [], extraMeshes = [], cases = new Set(), owners = new Map();
  const ray = new THREE.Raycaster(), hits = [];
  const view = new THREE.Matrix4(), lastView = new THREE.Matrix4();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let dirty = true, width = 0, height = 0, cutawayState = null, lastTime = performance.now();
  let gesture = null;

  function pose(a, fraction) {
    a.value = clamp(fraction, 0, 1);
    if (a.spec.hinge) {
      for (const p of a.pivots) p.quaternion.setFromAxisAngle(a.axis,THREE.MathUtils.degToRad(a.spec.angle)*a.value);
    }
    else for (const [pivot,travel] of a.travels) pivot.position.copy(a.rest.get(pivot)).addScaledVector(travel,a.value);
    for (const p of a.pivots) p.updateWorldMatrix(true,true);
    a.lighting.value = a.value;
    for (const m of a.reveal) m.visible=a.value>.001;
    if (a.tray) {
      a.tray.matrix.copy(a.pivot.matrixWorld);
      a.tray.updateWorldMatrix(false, true);
      a.tray.children.forEach(m => { m.visible = a.value > .001; });
    }
    const pct = Math.round(100*a.value);
    a.button.setAttribute('aria-valuenow', String(pct));
    a.button.setAttribute('aria-valuetext', pct === 0 ? 'Closed' : pct === 100 ? 'Open' : pct + '% open');
    a.button.firstElementChild.firstElementChild.textContent = pct===0 || pct===100 ? '→' : '↔';
    a.button.dataset.hint = a.value < .01 ? 'Drag open' : a.value > .99 ? 'Drag closed' : 'Drag to adjust';
    dirty = true;
  }

  function rememberView(a) {
    a.operatingPosition=camera.position.clone();
    a.operatingDirection=camera.getWorldDirection(new THREE.Vector3());
  }
  function toggle(a) {
    rememberView(a);
    a.target = a.value >= .5 ? 0 : 1;
    if (reduced.matches) { pose(a, a.target); a.target = null; }
  }

  for (const entry of specs) {
    const parts = entry.parts.map(name => names.get(name));
    if (parts.some(part => !part)) throw new Error('Missing articulated part: '+entry.parts.filter((_,i) => !parts[i]).join(', '));
    const spec = completeJoint(fitHinge(entry, parts[0], root),parts[0],root,sceneCenter);
    if (spec.caseName && !cases.has(spec.caseName)) {
      extraMeshes.push(...openMapleCase(names.get(spec.caseName)));
      cases.add(spec.caseName);
    }
    const pivot = new THREE.Group();
    root.add(pivot);
    if (spec.hinge) pivot.position.fromArray(spec.hinge);
    pivot.updateWorldMatrix(true, false);
    const moving = new Set(), pivots=[pivot];
    const travels = spec.slide ? [[pivot,new THREE.Vector3(...spec.slide)]] : [];
    const ownedRoots=parts.filter(part => {
      for (let parent=part.parent; parent; parent=parent.parent) if (parts.includes(parent)) return false;
      return true;
    });
    for (const part of ownedRoots) {
      let jointPivot=pivot;
      const hinge=spec.partHinges?.[part.userData.name];
      if (hinge && !pivot.position.equals(new THREE.Vector3(...hinge))) {
        jointPivot=new THREE.Group();
        jointPivot.position.fromArray(hinge); root.add(jointPivot);
        jointPivot.updateWorldMatrix(true,false); pivots.push(jointPivot);
      }
      const travel=spec.partSlides?.[part.userData.name];
      if (travel && !travels[0][1].equals(new THREE.Vector3(...travel))) {
        jointPivot=new THREE.Group(); root.add(jointPivot);
        jointPivot.updateWorldMatrix(true,false); pivots.push(jointPivot);
        travels.push([jointPivot,new THREE.Vector3(...travel)]);
      }
      jointPivot.attach(part);
      part.traverse(o => {
        if (!o.isMesh) return;
        if (owners.has(o)) throw new Error('Part belongs to two controls: '+o.name);
        moving.add(o);
      });
    }
    let tray = null;
    if (spec.tray || spec.drawerDepth) {
      tray = new THREE.Group(); tray.matrixAutoUpdate = false; root.parent.add(tray);
      for (const mesh of spec.tray ? makeWorkbenchTray() : makeDrawerTray(parts[0],spec)) {
        tray.add(mesh); moving.add(mesh); extraMeshes.push(mesh);
      }
    }
    const button = document.createElement('button');
    button.className = 'cabinet-action';
    button.type = 'button'; button.hidden = true;
    button.innerHTML = '<span class="cabinet-grip" aria-hidden="true"><span>↔</span></span>';
    button.setAttribute('role','slider');
    button.setAttribute('aria-label',spec.label + ' opening');
    button.setAttribute('aria-valuemin','0'); button.setAttribute('aria-valuemax','100');
    const a = { spec, pivot, pivots, travels, reveal:interiors.get(spec.label) || [], rest:new Map(pivots.map(p=>[p,p.position.clone()])), axis:new THREE.Vector3(...(spec.axis || [0,1,0])).normalize(), tray, button, value: 0, target: null, leaf: parts[0],
      lighting: cabinetInteriorLight(spec,names,moving),
      anchor: new THREE.Vector3(...spec.anchor).sub(pivot.position), normal: new THREE.Vector3(...spec.normal) };
    a.structure=[...moving].filter(mesh => shellMeshes.has(mesh));
    a.members=[...moving].filter(mesh => !mesh.userData.revealWith && (!tray || mesh.parent!==tray));
    moving.forEach(mesh => owners.set(mesh, a));
    actions.push(a); overlay.append(button); pose(a,0);
    button.addEventListener('pointerdown', e => begin(e,a,button));
    button.addEventListener('click', e => { if (e.detail === 0) toggle(a); });
    button.addEventListener('keydown', e => {
      const steps = { ArrowRight: .1, ArrowUp: .1, ArrowLeft: -.1, ArrowDown: -.1, PageUp: .25, PageDown: -.25 };
      if (e.key in steps || e.key === 'Home' || e.key === 'End') {
        e.preventDefault(); clearSelection(); a.target = null; rememberView(a);
        pose(a, e.key === 'Home' ? 0 : e.key === 'End' ? 1 : a.value+steps[e.key]);
      }
    });
  }

  // Independent controls may be mounted on a moving carriage. Attach joint
  // frames at rest, preserving the original world-space calibration.
  for (const a of actions) {
    if (!a.spec.parentPart) continue;
    const mountedOn=names.get(a.spec.parentPart);
    if (!mountedOn || !owners.has(mountedOn)) throw new Error('Missing parent joint for '+a.spec.label);
    const parent=mountedOn.parent;
    a.parentBasis=parent.matrixWorld.clone().invert().multiply(root.matrixWorld);
    for (const p of a.pivots) {
      parent.attach(p);
      a.rest.set(p,p.position.clone());
    }
  }
  if (!actions.length) { overlay.remove(); return null; }
  root.updateMatrixWorld(true);
  const occluders = [...meshes,...extraMeshes].map(mesh => ({ mesh, box: new THREE.Box3().setFromObject(mesh) }));
  const tmp = new THREE.Vector3(), direction = new THREE.Vector3(), normal = new THREE.Vector3();
  const point = new THREE.Vector3(), projected = new THREE.Vector3();
  function rayHit(ownerToSkip, any=false) {
    let nearest = null;
    for (const {mesh,box} of occluders) {
      if (!mesh.visible || (ownerToSkip && owners.get(mesh) === ownerToSkip) || !ray.ray.intersectBox(box,tmp)) continue;
      const max = nearest ? nearest.distance : ray.far;
      if (!box.containsPoint(ray.ray.origin) && ray.ray.origin.distanceToSquared(tmp) > max*max) continue;
      hits.length=0; ray.intersectObject(mesh,false,hits);
      if (hits.length && (!nearest || hits[0].distance < nearest.distance)) {
        nearest = hits[0];
        if (any) break;
      }
    }
    return nearest;
  }

  function showAt(a, allowBack, force=false) {
    direction.copy(point).sub(camera.position);
    const distance=direction.length();
    direction.normalize(); projected.copy(point).project(camera);
    const x=(projected.x+1)*width/2, y=(1-projected.y)*height/2;
    if (projected.z < -1 || projected.z > 1 || x < 18 || x > width-18 || y < 18 || y > height-18) return false;
    if (!force) {
      if (!allowBack && direction.dot(normal) > -.04) return false;
      ray.set(camera.position,direction); ray.near=camera.near; ray.far=distance-.006;
      if (rayHit(a,true)) return false;
    }
    a.button.style.left=x+'px'; a.button.style.top=y+'px';
    return true;
  }

  function place(a, cameraChanged) {
    const held=gesture?.a===a;
    if (!a.leaf.visible && !held && a.value<.005) return false;
    point.copy(a.anchor).applyMatrix4(a.pivot.matrixWorld);
    normal.copy(a.normal).transformDirection(a.pivot.matrixWorld);
    let visible=showAt(a,a.value>.005,held);
    // In portrait a swinging handle can leave the screen while the open cabinet
    // is still in view. Move the grip along the leaf, then to the exposed opening.
    if (!visible && a.value>.005 && a.spec.hinge) {
      for (const t of [.6,.25]) {
        point.copy(a.anchor).lerp(tmp.copy(a.axis).multiplyScalar(a.anchor.dot(a.axis)),1-t).applyMatrix4(a.pivot.matrixWorld);
        if (showAt(a,true,held)) { visible=true; break; }
      }
    }
    if (!visible && a.value>.005) {
      point.fromArray(a.spec.anchor).applyMatrix4(root.matrixWorld);
      normal.copy(a.normal).transformDirection(root.matrixWorld);
      visible=showAt(a,false,held);
      // When the open leaf obscures its grip, keep the return handle in the
      // doorway from the same operating viewpoint. Orbiting restores occlusion.
      if (!visible && a.operatingPosition && camera.position.distanceToSquared(a.operatingPosition)<.001 &&
          camera.getWorldDirection(tmp).dot(a.operatingDirection)>.999) visible=showAt(a,true,true);
    }
    if (!visible) return held;
    if (cameraChanged || !a.path) a.path=dragPath(a,camera,host,root);
    const arrow=atFraction(a.path,Math.min(1,a.value+.04)).sub(atFraction(a.path,Math.max(0,a.value-.04)));
    a.button.style.setProperty('--axis',(Math.atan2(arrow.y,arrow.x) + (a.value > .995 ? Math.PI : 0))+'rad');
    return true;
  }

  function begin(e,a,element,mesh=null) {
    if (gesture || !e.isPrimary || e.button!==0) return;
    e.preventDefault(); e.stopImmediatePropagation();
    rememberView(a);
    const path=dragPath(a,camera,host,root);
    gesture={a,element,mesh,id:e.pointerId,x:e.clientX,y:e.clientY,path,origin:atFraction(path,a.value),
      moved:false,previousControls:controls.enabled};
    a.target=null; controls.enabled=false; clearSelection();
    a.button.classList.add('dragging'); host.classList.add('cabinet-dragging');
    if (element===a.button) element.focus({preventScroll:true});
    element.setPointerCapture(e.pointerId);
  }
  function move(e) {
    const g=gesture;
    if (!g || g.id!==e.pointerId) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const dx=e.clientX-g.x, dy=e.clientY-g.y;
    if (!g.moved && Math.hypot(dx,dy)<4) return;
    g.moved=true;
    pose(g.a,nearestFraction(g.path,new THREE.Vector2(g.origin.x+dx,g.origin.y+dy)));
  }
  function end(e, tap=false) {
    const g=gesture;
    if (!g || (e?.pointerId != null && e.pointerId!==g.id)) return;
    e?.stopImmediatePropagation();
    gesture=null; controls.enabled=g.previousControls;
    if (g.element.hasPointerCapture(g.id)) g.element.releasePointerCapture(g.id);
    g.a.button.classList.remove('dragging'); host.classList.remove('cabinet-dragging'); dirty=true;
    if (tap && !g.moved) {
      if (g.mesh) inspect(g.mesh);
      else toggle(g.a);
    }
  }

  canvas.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button!==0 || gesture) return;
    const rect=canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height),camera);
    ray.near=camera.near; ray.far=camera.far;
    const hit=rayHit(null), owner=hit && owners.get(hit.object);
    if (owner) begin(e,owner,canvas,hit.object);
  },true);
  host.addEventListener('pointermove',move,true);
  host.addEventListener('pointerup',e => { if (gesture?.id===e.pointerId && gesture.moved) move(e); end(e,true); },true);
  host.addEventListener('pointercancel',e => end(e),true);
  host.addEventListener('lostpointercapture',e => end(e),true);
  window.addEventListener('blur',() => end());
  function update(cutaway) {
    const now=performance.now(), step=Math.min(1,(now-lastTime)/270);
    lastTime=now;
    for (const a of actions) {
      if (a.target===null) continue;
      const remaining=a.target-a.value;
      pose(a, Math.abs(remaining)<=step ? a.target : a.value + Math.sign(remaining)*step);
      if (a.value===a.target) a.target=null;
    }
    camera.updateMatrixWorld(); view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const cameraChanged=!view.equals(lastView) || width!==host.clientWidth || height!==host.clientHeight;
    if (!dirty && !cameraChanged && cutaway===cutawayState) return;
    if (dirty) for (const item of occluders) {
      if (owners.has(item.mesh)) item.box.setFromObject(item.mesh);
    }
    lastView.copy(view); width=host.clientWidth; height=host.clientHeight;
    // A marker hidden behind a wall may become visible after the camera moves.
    if (cameraChanged) actions.forEach(a => { a.path=null; });
    for (const a of actions) a.button.hidden=!place(a,cameraChanged);
    dirty=false; cutawayState=cutaway;
  }
  const shellActions=actions.filter(a => a.structure.length);
  function syncShell(cutaway) {
    for (const a of shellActions) {
      point.copy(a.anchor).applyMatrix4(a.pivot.matrixWorld);
      normal.copy(a.normal).transformDirection(a.pivot.matrixWorld);
      const facing=direction.copy(camera.position).sub(point).dot(normal)>.006;
      point.fromArray(a.spec.anchor).applyMatrix4(root.matrixWorld);
      normal.copy(a.normal).transformDirection(root.matrixWorld);
      const seesOpening=direction.copy(camera.position).sub(point).dot(normal)>.006;
      const visible=!cutaway || facing || seesOpening || a.structure.some(mesh=>mesh.visible);
      for (const m of a.members) m.visible=visible;
    }
  }
  let nextCabinet=0;
  let focused=null;
  function focusAction(a,orbit) {
    end();
    if (focused) focused.button.style.zIndex='';
    focused=a; a.button.style.zIndex='1';
    if (a.spec.view && a.spec.look) {
      camera.position.fromArray(a.spec.view); orbit.target.fromArray(a.spec.look);
    } else {
      const target=a.anchor.clone().applyMatrix4(a.pivot.matrixWorld);
      const front=a.normal.clone().transformDirection(a.pivot.matrixWorld);
      const side=new THREE.Vector3().crossVectors(up,front);
      if (side.lengthSq()<.01) side.set(1,0,0); else side.normalize();
      const size=new THREE.Box3().setFromObject(a.leaf).getSize(new THREE.Vector3());
      const ideal=clamp(Math.max(size.x,size.y,size.z)*1.05,.34,1.5);
      let best=null, score=-Infinity;
      for (const turn of [.18,-.24,0,.55,-.55]) {
        const dir=front.clone().addScaledVector(side,turn);
        if (Math.abs(front.y)<.8) dir.y+=.16;
        dir.normalize();
        ray.set(target,dir); ray.near=.008; ray.far=ideal+.08;
        const block=rayHit(a);
        const free=block ? Math.max(.08,block.distance-.07) : ideal;
        const rating=free-.045*Math.abs(turn);
        if (rating>score) {score=rating; best=target.clone().addScaledVector(dir,Math.min(ideal,free));}
      }
      orbit.target.copy(target); camera.position.copy(best);
    }
    orbit.update(); rememberView(a);
    dirty=true;
  }
  return { extraMeshes, update, syncShell, labels: actions.map(a => a.spec.label),
    get dragging() { return !!gesture; },
    reset() { end(); if(focused) focused.button.style.zIndex=''; focused=null; for (const a of actions) { a.target=null; pose(a,0); } },
    focus(orbit,index=nextCabinet) {
      focusAction(actions[index],orbit); nextCabinet=(index+1)%actions.length;
      return index;
    },
  };
}
