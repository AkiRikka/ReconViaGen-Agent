// All geometry, cameras and label passes come from the same two Blender scenes.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';

function createRenderer(canvas, alpha) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha, antialias:alpha });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  return renderer;
}

const clamp = THREE.MathUtils.clamp;
function keyboard(canvas, move, zoom, reset) {
  canvas.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    switch (event.key) {
      case 'ArrowLeft': move(-1, 0); break;
      case 'ArrowRight': move(1, 0); break;
      case 'ArrowUp': move(0, 1); break;
      case 'ArrowDown': move(0, -1); break;
      case '+': case '=': zoom(1); break;
      case '-': zoom(-1); break;
      case 'Home': case '0': reset(); break;
      default: return;
    }
    event.preventDefault();
  });
}

// One on-demand orthographic viewer for all six meshes. The GLBs carry vertex
// colors and world coordinates. Only the viewer translates them for inspection.
export function meshViewer(canvas) {
  const renderer = createRenderer(canvas, true);
  const world = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 60);
  const orbit = new OrbitControls(camera, canvas);
  orbit.enablePan = false;
  orbit.minZoom = .5;
  orbit.maxZoom = 3.5;
  orbit.rotateSpeed = .7;
  orbit.zoomSpeed = .72;
  const material = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.85, metalness:0, side:THREE.DoubleSide });
  const key = new THREE.DirectionalLight(0xfffaf4, 2.35);
  key.position.set(-.65, 1, .8);
  const rim = new THREE.DirectionalLight(0xeaeaff, 1.45);
  rim.position.set(1, .5, -.9);
  camera.add(key, rim);
  world.add(camera, new THREE.HemisphereLight(0xffffff, 0xddd8ea, 1.55));
  const loader = new GLTFLoader();
  const models = new Map();
  const particles = new THREE.PointsMaterial({vertexColors:true, sizeAttenuation:false});
  let mesh, points, width, height;
  function assetAt(url) {
    if (!models.has(url)) {
      models.set(url, loader.loadAsync(url).then(async file => {
        const part = file.scene.children[0];
        // The refined TV has separate glass, brushed metal and dark trim.
        // Give those surfaces a small studio environment only when requested.
        if (part.isGroup) {
          const { RoomEnvironment } = await import('../vendor/three/RoomEnvironment.js');
          const env = new RoomEnvironment();
          const generator = new THREE.PMREMGenerator(renderer);
          const studio = generator.fromScene(env, .04);
          env.dispose();
          generator.dispose();
          for (const child of part.children) {
            child.geometry.computeVertexNormals();
            child.material.envMap = studio.texture;
            child.material.envMapIntensity = .56;
          }
        } else {
          if (part.isMesh) part.geometry.computeVertexNormals();
          part.material.dispose();
          part.material = part.isPoints ? particles : material;
        }
        return part;
      }).catch(err => { models.delete(url); throw err; }));
    }
    return models.get(url);
  }
  function draw() {
    if (!mesh || canvas.hidden) return;
    particles.size = clamp(canvas.clientHeight * camera.zoom / 145, 1.4, 4);
    renderer.render(world, camera);
  }
  function resize() {
    if (!mesh) return;
    const w = canvas.parentElement.clientWidth, h = canvas.parentElement.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const unit = Math.max(width / (w * .84), height / Math.min(h * .7, h - 77));
    camera.top = unit * h / 2;
    camera.bottom = -camera.top;
    camera.right = unit * w / 2;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    draw();
  }
  new ResizeObserver(resize).observe(canvas.parentElement);
  orbit.addEventListener('change', draw);
  function reset() {
    orbit.reset();
    draw();
  }
  keyboard(canvas, (x, y) => {
    const s = new THREE.Spherical().setFromVector3(camera.position);
    s.theta += .16 * x;
    s.phi -= .16 * y;
    camera.position.setFromSpherical(s.makeSafe());
    orbit.update();
  }, z => {
    camera.zoom = clamp(camera.zoom * 1.2 ** z, orbit.minZoom, orbit.maxZoom);
    camera.updateProjectionMatrix();
    draw();
  }, reset);
  return {
    reset,
    async showDepth(url, current) {
      const data = url && await assetAt(url);
      if (!current()) return;
      if (points) world.remove(points);
      mesh.visible = !data;
      if (data) {
        // Both GLBs use the same world frame. Apply exactly the same display
        // translation, leaving the camera and its zoom untouched.
        points = data;
        points.position.copy(mesh.position);
        world.add(points);
      }
      draw();
    },
    async load(url, { direction, frame }, current) {
      const asset = await assetAt(url);
      if (!current()) return;
      if (mesh) world.remove(mesh);
      if (points) world.remove(points);
      points = null;
      mesh = asset;
      mesh.visible = true;
      world.add(mesh);
      const [x,y,z] = direction;
      camera.position.set(x,z,-y).normalize().multiplyScalar(8);
      camera.zoom = 1;
      orbit.target.set(0,0,0);
      orbit.update();
      orbit.saveState();
      // Same frame for both the complete mesh and the measurements around it.
      [width, height] = frame.size;
      mesh.position.fromArray(frame.center).negate();
      canvas.hidden = false;
      resize();
    }
  };
}

// Use the Blender camera convention (+Y forward, +Z up). Project the annotations
// with the same pinhole camera used to sample the two equirectangular passes.
function basis({yaw, pitch, fov}) {
  const s = Math.sin(yaw), c = Math.cos(yaw), p = Math.sin(pitch), q = Math.cos(pitch);
  return {
    forward:new THREE.Vector3(s*q, c*q, p),
    right:new THREE.Vector3(c, -s, 0),
    up:new THREE.Vector3(-s*p, -c*p, q),
    scale:Math.tan(fov/2)
  };
}

export function panoramaViewer(canvas, movePins) {
  const renderer = createRenderer(canvas, false);
  const uniforms = {
    rgb:{value:null}, ids:{value:null}, pick:{value:new THREE.Vector3()},
    forward:{value:null}, right:{value:null}, up:{value:null}
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader:`
      varying vec2 screen;
      void main() {
        screen = position.xy;
        gl_Position = vec4(screen, 0., 1.);
      }`,
    fragmentShader:`
      varying vec2 screen;
      uniform vec3 forward, right, up, pick;
      uniform sampler2D rgb, ids;
      // atan wraps longitude from 1 to 0 at the back of the panorama.
      // Use the shortest horizontal step for mip selection and mask outlines.
      vec2 wrappedStep(vec2 delta) {
        delta.x -= round(delta.x);
        return delta;
      }
      float selectedAt(vec2 uv, vec2 dx, vec2 dy) {
        return dot(textureGrad(ids, uv, dx, dy).rgb, pick);
      }
      void main() {
        vec3 ray = normalize(forward + screen.x * right + screen.y * up);
        vec2 st = vec2(atan(ray.x, ray.y) * 0.1591549431, asin(clamp(ray.z,-1.,1.)) * 0.3183098862) + 0.5;
        vec2 dx = wrappedStep(dFdx(st));
        vec2 dy = wrappedStep(dFdy(st));
        vec3 color = textureGrad(rgb, st, dx, dy).rgb;
        float mask = selectedAt(st, dx, dy);
        float a = selectedAt(st + 1.4*dx, dx, dy);
        float b = selectedAt(st - 1.4*dx, dx, dy);
        float c = selectedAt(st + 1.4*dy, dx, dy);
        float d = selectedAt(st - 1.4*dy, dx, dy);
        float edge = max(max(a,b),max(c,d)) - min(min(a,b),min(c,d));
        color = mix(color, vec3(.46,.31,.92), .10*mask);
        color = mix(color, vec3(1.), edge*.91);
        gl_FragColor = vec4(color, 1.);
        #include <colorspace_fragment>
      }`
  });
  const world = new THREE.Scene(), camera = new THREE.Camera();
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  plane.frustumCulled = false;
  world.add(plane);
  const loader = new THREE.TextureLoader();
  let home, view, rays, roomKey, drag;
  const min = .38, max = 1.92;
  function draw() {
    if (!view || canvas.hidden) return;
    const frame = basis(view);
    const aspect = canvas.clientWidth / canvas.clientHeight;
    uniforms.forward.value = frame.forward;
    uniforms.right.value = frame.right.clone().multiplyScalar(frame.scale);
    uniforms.up.value = frame.up.clone().multiplyScalar(frame.scale/aspect);
    renderer.render(world, camera);
    movePins(rays.map(v => {
      const depth = v.dot(frame.forward);
      if (depth <= 0) return null;
      const x = .5 + v.dot(frame.right) / (2 * frame.scale * depth);
      const y = .5 - v.dot(frame.up) * aspect / (2 * frame.scale * depth);
      return x > .015 && x < .985 && y > .025 && y < .975 ? [x,y] : null;
    }), view.fov >= max, view.fov <= min);
  }
  function resize() {
    if (canvas.hidden || !canvas.clientWidth || !canvas.clientHeight) return;
    renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
    draw();
  }
  new ResizeObserver(resize).observe(canvas);
  function zoom(step) {
    view.fov = clamp(view.fov * .79 ** step, min, max);
    draw();
  }
  function reset() {
    view = { ...home };
    draw();
  }
  keyboard(canvas,(x,y) => {
    view.yaw += .13*x;
    view.pitch = clamp(view.pitch + .13*y, -1.51, 1.51);
    draw();
  }, zoom, reset);
  canvas.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = {id:e.pointerId, x:e.clientX, y:e.clientY, ...view};
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag || drag.id !== e.pointerId) return;
    const scale = drag.fov/canvas.clientWidth;
    view.yaw = drag.yaw - (e.clientX - drag.x) * scale;
    view.pitch = clamp(drag.pitch + (e.clientY - drag.y) * scale, -1.51, 1.51);
    draw();
  });
  canvas.addEventListener('lostpointercapture', () => { drag = null; });
  canvas.addEventListener('wheel', e => {
    if (e.ctrlKey || e.metaKey || !e.deltaY) return;
    const next = clamp(view.fov * Math.exp(clamp(e.deltaY*.0015,-.25,.25)),min,max);
    if (next !== view.fov) {
      e.preventDefault();
      view.fov = next;
      draw();
    }
  }, {passive:false});
  function select(index) {
    uniforms.pick.value.set(0,0,0).setComponent(index,1);
    draw();
  }
  return {
    reset, zoom, select,
    snapshot() {
      const saved = uniforms.pick.value.clone();
      const w = uniforms.rgb.value.image.width > 4096 ? 1920 : 1280;
      const image = new Image();
      try {
        uniforms.pick.value.setScalar(0);
        renderer.setSize(w/renderer.getPixelRatio(), w/1.6/renderer.getPixelRatio(), false);
        draw();
        image.src = canvas.toDataURL('image/png');
      } finally {
        uniforms.pick.value.copy(saved);
        resize();
      }
      return image;
    },
    async load(room, roomImage, current) {
      if (roomKey !== room.key) {
        const small = renderer.capabilities.maxTextureSize < 7168 || matchMedia('(max-width: 680px)').matches;
        const [rgb, ids] = await Promise.all([
          loader.loadAsync(roomImage(small ? 'panorama-small.webp' : 'panorama.webp')),
          loader.loadAsync(roomImage('ids.png'))
        ]);
        if (!current()) { rgb.dispose(); ids.dispose(); return; }
        uniforms.rgb.value?.dispose();
        uniforms.ids.value?.dispose();
        rgb.colorSpace = THREE.SRGBColorSpace;
        rgb.wrapS = ids.wrapS = THREE.RepeatWrapping;
        rgb.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
        uniforms.rgb.value = rgb;
        uniforms.ids.value = ids;
        roomKey = room.key;
      }
      home = room.view;
      view = {...home};
      const frame = basis(home);
      rays = room.objects.map(({pin:[x,y]}) => frame.forward.clone()
        .addScaledVector(frame.right,(2*x-1)*frame.scale)
        .addScaledVector(frame.up,(1-2*y)*frame.scale/1.6));
      canvas.hidden = false;
      resize();
    }
  };
}
