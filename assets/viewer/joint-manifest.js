import * as THREE from 'three';
import { prepareJointGeometry } from './joint-geometry.js?v=e7040e57ca3a';

const showcase = new Set(['3864514494','acd95847c5','8133208cb6','a8bf42d646',
  '3ce88cdad2','1fb6538f81','d755b3d9d8']);

// The authoring manifest records Blender world coordinates (Z up). Curated
// web manifests and the Three scene use glTF coordinates (Y up).
function blenderVector(v) {
  return [v[0],v[2],-v[1]];
}

function declaredJoint(joint) {
  if (!joint.joint_type) return joint;
  const name = joint.object_name || joint.part_object || joint.name;
  const entry = {label:joint.label || name,parts:[name,...(joint.attachments || [])]};
  const axis=new THREE.Vector3(...blenderVector(joint.axis || [0,0,1])).normalize();
  if (joint.anchor_world) entry.anchor=blenderVector(joint.anchor_world);
  if (joint.front_normal) entry.normal=blenderVector(joint.front_normal);
  if (/rev|hinge/.test(joint.joint_type)) {
    entry.hinge=joint.pivot_world ? blenderVector(joint.pivot_world) : undefined;
    entry.axis=axis.toArray();
    entry.angle=joint.open_delta_deg ?? joint.open_delta;
  } else if (/pris|slid/.test(joint.joint_type)) {
    entry.slide=axis.multiplyScalar(joint.open_delta_m ?? joint.open_delta).toArray();
  } else {
    throw new Error('Unknown joint type for '+name);
  }
  return entry;
}

export async function loadJointManifest(gltf, modelUrl, sidecarUrl) {
  const filename=new URL(modelUrl,location.href).pathname.split('/').pop();
  const sceneId=filename.match(/^([a-f0-9]+)_usd1\.glb$/i)?.[1];
  let url=sidecarUrl;
  if (!url && showcase.has(sceneId)) {
    url=new URL('./joints/'+sceneId+'.json',import.meta.url);
    url.search=new URL(import.meta.url).search;
  }
  let manifest={};
  if (url) {
    const response=await fetch(url);
    if (!response.ok) throw new Error('Could not load articulated parts ('+response.status+')');
    manifest=await response.json();
    if (Array.isArray(manifest)) manifest={joints:manifest};
  }
  const embedded=gltf.scene.userData.articulated_joints || gltf.parser.json.asset.extras?.articulated_joints || [];
  const entries=[...(manifest.joints || []),...(embedded.joints || embedded)];
  prepareJointGeometry(gltf.scene,manifest);
  return entries.map(declaredJoint);
}
