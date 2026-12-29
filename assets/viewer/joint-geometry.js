import * as THREE from 'three';

function planesFor(split) {
  if (split.planes) return split.planes;
  const [lo, hi] = split.box;
  return [[-1,0,0,-lo[0]], [1,0,0,hi[0]], [0,-1,0,-lo[1]],
          [0,1,0,hi[1]], [0,0,-1,-lo[2]], [0,0,1,hi[2]]];
}

// Preserve the source mesh's local coordinates and every vertex channel,
// including its baked UVs. BufferGeometry bounds must describe the used
// vertices only so that raycasting and Cutaway work on the separated pieces.
function partition(mesh, split, sourceFaces) {
  const original = mesh.geometry;
  const attributes = Object.entries(original.attributes);
  const count = original.attributes.position.count;
  const extra = attributes.map(() => []);
  const positions = [];
  const position = new THREE.Vector3();
  function worldPoint(i) {
    if (!positions[i]) {
      position.fromBufferAttribute(original.attributes.position, i).applyMatrix4(mesh.matrixWorld);
      positions[i] = position.toArray();
    }
    return positions[i];
  }
  function value(channel, id, dim) {
    const attr = attributes[channel][1];
    return id < count ? attr.getComponent(id, dim) : extra[channel][(id-count)*attr.itemSize+dim];
  }
  const crossings = new Map();
  function cross(a, b, da, db, plane) {
    if (Math.abs(da) < 1e-8) return a;
    if (Math.abs(db) < 1e-8) return b;
    const key = plane + '/' + Math.min(a,b) + '/' + Math.max(a,b);
    if (crossings.has(key)) return crossings.get(key);
    const t = da / (da-db);
    const id = count + extra[0].length / attributes[0][1].itemSize;
    positions[id] = positions[a].map((x,k) => x+(positions[b][k]-x)*t);
    attributes.forEach(([,attr], channel) => {
      for (let k=0; k<attr.itemSize; k++) {
        const x=value(channel,a,k);
        extra[channel].push(x+(value(channel,b,k)-x)*t);
      }
    });
    crossings.set(key,id);
    return id;
  }
  const inside = { indices: [], faces: [] }, outside = { indices: [], faces: [] };
  function append(target, polygon, face) {
    for (let i=1; i+1<polygon.length; i++) {
      const a=polygon[0], b=polygon[i], c=polygon[i+1];
      if (a===b || b===c || a===c) continue;
      target.indices.push(a,b,c);
      target.faces.push(face);
    }
  }
  const ranges = split.triangles;
  const planes = ranges ? null : planesFor(split);
  const total = (original.index?.count ?? count)/3;
  let range = 0;
  for (let f=0; f<total; f++) {
    const originalFace = sourceFaces ? sourceFaces[f] : f;
    let polygon = [0,1,2].map(k => original.index ? original.index.getX(3*f+k) : 3*f+k);
    if (ranges) {
      while (range<ranges.length && originalFace>=ranges[range][0]+ranges[range][1]) range++;
      const match=range<ranges.length && originalFace>=ranges[range][0];
      append(match ? inside : outside, polygon, originalFace);
      continue;
    }
    for (let p=0; p<planes.length && polygon.length; p++) {
      const [nx,ny,nz,d] = planes[p];
      const distances = polygon.map(id => {
        const [x,y,z] = worldPoint(id);
        return nx*x+ny*y+nz*z-d;
      });
      if (distances.every(distance => distance<=1e-8)) continue;
      if (distances.every(distance => distance>1e-8)) {
        append(outside,polygon,originalFace);
        polygon=[];
        break;
      }
      const keep=[], discard=[];
      for (let i=0; i<polygon.length; i++) {
        const j=(i+1)%polygon.length, insideI=distances[i]<=1e-8, insideJ=distances[j]<=1e-8;
        (insideI ? keep : discard).push(polygon[i]);
        if (insideI!==insideJ) {
          const hit=cross(polygon[i],polygon[j],distances[i],distances[j],p);
          keep.push(hit); discard.push(hit);
        }
      }
      append(outside,discard,originalFace);
      polygon=keep;
    }
    append(inside,polygon,originalFace);
  }
  function compact(part) {
    const geometry = new THREE.BufferGeometry(), used=[], remap=new Map();
    const index=part.indices.map(id => {
      if (!remap.has(id)) { remap.set(id,used.length); used.push(id); }
      return remap.get(id);
    });
    attributes.forEach(([name,attr],channel) => {
      const array=new Float32Array(used.length*attr.itemSize);
      used.forEach((id,i) => { for (let k=0;k<attr.itemSize;k++) array[i*attr.itemSize+k]=value(channel,id,k); });
      geometry.setAttribute(name,new THREE.BufferAttribute(array,attr.itemSize));
    });
    geometry.setIndex(index);
    geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    return geometry;
  }
  if (!inside.faces.length) return null;
  return {remaining:compact(outside), remainingFaces:outside.faces,
          piece:split.part ? compact(inside) : null};
}

export function prepareJointGeometry(root, manifest) {
  const nodes = new Map(), faceIds = new Map();
  root.updateMatrixWorld(true);
  root.traverse(o => { if (o.userData.name) nodes.set(o.userData.name,o); });
  for (const split of manifest.splits || []) {
    const mesh=nodes.get(split.source);
    if (!mesh?.isMesh || (split.part && nodes.has(split.part))) {
      throw new Error('Invalid articulated mesh split: '+split.source+' / '+split.part);
    }
    const pieces=partition(mesh,split,faceIds.get(mesh));
    if (!pieces) throw new Error('Empty articulated mesh split: '+split.source+' / '+split.part);
    mesh.geometry=pieces.remaining;
    faceIds.set(mesh,pieces.remainingFaces);
    if (pieces.piece) {
      const part=mesh.clone(false);
      part.geometry=pieces.piece;
      part.name=split.part; part.userData.name=split.part;
      part.userData.sourceNode=mesh.userData.sourceNode || mesh.userData.name;
      mesh.parent.add(part); part.updateWorldMatrix(true,false);
      nodes.set(split.part,part);
    }
  }
  const materials = new Map();
  for (const p of manifest.panels || []) {
    if (nodes.has(p.name)) throw new Error('Duplicate articulated panel: '+p.name);
    if (!materials.has(p.color)) materials.set(p.color,new THREE.MeshStandardMaterial({color:p.color,roughness:.84}));
    const panel=new THREE.Mesh(new THREE.BoxGeometry(...p.size),materials.get(p.color));
    panel.name=p.name; panel.userData.name=p.name;
    if (p.revealWith) { panel.userData.revealWith=p.revealWith; panel.visible=false; }
    panel.position.fromArray(p.center);
    panel.rotation.y=p.rotationY || 0;
    root.add(panel); nodes.set(p.name,panel);
  }
  root.updateMatrixWorld(true);
}
