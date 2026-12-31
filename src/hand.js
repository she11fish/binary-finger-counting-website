import * as THREE from 'three';
import { subdivideSkinned } from './subdivide.js';

export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'];
const JOINTS = {
  thumb: ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'],
};
for (const f of FINGERS.slice(1)) {
  JOINTS[f] = ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map((j) => `${f}-finger-${j}`);
}

// Flexion in radians at the knuckle, middle and end joints.
export const POSE = {
  up:   { index: [0.02, 0.06, 0.04], middle: [0.0, 0.06, 0.04], ring: [0.03, 0.07, 0.05], pinky: [0.05, 0.08, 0.06] },
  down: { index: [1.35, 1.72, 0.95], middle: [1.42, 1.72, 0.95], ring: [1.42, 1.72, 0.95], pinky: [1.38, 1.7, 0.95] },
  splay: { index: -0.05, middle: 0.0, ring: 0.06, pinky: 0.17 },
  // Thumb rotations [x, y, z] added to the rest pose, per joint. "over" is used
  // when a finger it would cross is folded, so the thumb rests on top of it.
  thumbUp:   [[0, 0, 0], [0, 0, 0], [0, 0, 0]],
  thumbIn:   [[-0.81, -0.32, 0.44], [-1.0, 0.25, -0.2], [-1.2, 0, 0]],
  thumbOver: [[-0.4, 0.06, 0.36], [-0.53, -0.11, -0.2], [-1.2, 0, 0]],
};

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

export class Hand {
  constructor(gltf, side, uniforms) {
    this.side = side; // -1 left, 1 right
    this.group = new THREE.Group();
    this.bones = {};
    this.lift = uniforms.lift.value;

    let src;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => { if (o.isSkinnedMesh) src = o; });
    const skeleton = src.skeleton;
    for (const b of skeleton.bones) this.bones[b.name] = b;

    // The file stores the joints as a flat list. Chain them so fingers can bend.
    const wrist = this.bones['wrist'];
    for (const f of FINGERS) {
      let parent = wrist;
      for (const name of JOINTS[f]) { parent.attach(this.bones[name]); parent = this.bones[name]; }
    }
    // Fingers up, palm towards the camera.
    this.group.add(wrist);
    wrist.position.set(0, 0, 0);
    wrist.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
      new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, -1, 0)));

    this.rest = {};
    for (const [name, b] of Object.entries(this.bones)) {
      this.rest[name] = new THREE.Euler().setFromQuaternion(b.quaternion, 'YZX');
      if (b !== wrist) b.rotation.copy(this.rest[name]);
    }

    const geo = subdivideSkinned(src.geometry, skeleton.bones.length, 2);
    this.#tagFingers(geo, skeleton.bones);
    this.mesh = new THREE.SkinnedMesh(geo, makeSkin(uniforms));
    this.mesh.bind(skeleton, new THREE.Matrix4());
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
  }

  // How much each vertex belongs to each finger, so a raised finger can change colour.
  #tagFingers(geo, bones) {
    const owner = bones.map((b) => FINGERS.findIndex((f) => JOINTS[f].slice(1).includes(b.name)));
    const { skinIndex, skinWeight, position } = geo.attributes;
    const four = new Float32Array(position.count * 4), thumb = new Float32Array(position.count);
    for (let i = 0; i < position.count; i++) {
      for (let k = 0; k < 4; k++) {
        const f = owner[skinIndex.getComponent(i, k)], w = skinWeight.getComponent(i, k);
        if (f === 0) thumb[i] += w;
        else if (f > 0) four[i * 4 + f - 1] += w;
      }
    }
    geo.setAttribute('aFingers', new THREE.BufferAttribute(four, 4));
    geo.setAttribute('aThumb', new THREE.BufferAttribute(thumb, 1));
  }

  // lift: five values, 0 folded to 1 raised, thumb first.
  pose(lift) {
    for (let i = 0; i < 5; i++) this.lift[i] = lift[i];
    for (let i = 1; i < 5; i++) {
      const f = FINGERS[i], t = lift[i], [mc, a, b, c] = JOINTS[f];
      // The fingertip opens slightly ahead of the knuckle, as a real finger does.
      const knuckle = ease(THREE.MathUtils.clamp(t, 0, 1)) + (t > 1 ? t - 1 : 0);
      const curl = [knuckle, t, t].map((k, j) => lerp(POSE.down[f][j], POSE.up[f][j], k));
      [a, b, c].forEach((name, j) => { this.bones[name].rotation.x = -curl[j]; });
      this.bones[a].rotation.y = lerp(0, this.rest[a].y + POSE.splay[f] * -this.side, t);
      this.bones[a].rotation.z = lerp(this.rest[a].z * 0.3, this.rest[a].z, t);
      this.bones[mc].rotation.x = this.rest[mc].x;
    }
    const covered = THREE.MathUtils.clamp(1 - Math.min(lift[1], lift[2], lift[3]), 0, 1);
    JOINTS.thumb.slice(0, 3).forEach((name, j) => {
      const r = this.rest[name], b = this.bones[name];
      const [ux, uy, uz] = POSE.thumbUp[j];
      const d = [0, 1, 2].map((k) => lerp(POSE.thumbIn[j][k], POSE.thumbOver[j][k], covered));
      // Swing out over the folded fingers on the way past, not through them.
      const arc = Math.sin(Math.PI * THREE.MathUtils.clamp(lift[0], 0, 1)) * (j === 0 ? 0.22 : 0);
      const s = -this.side;
      b.rotation.set(
        r.x + lerp(d[0], ux, lift[0]) + arc,
        r.y + s * lerp(d[1], uy, lift[0]),
        r.z + s * lerp(d[2], uz, lift[0]), 'YZX');
    });
  }
}

function makeSkin(uniforms) {
  const m = new THREE.MeshPhysicalMaterial({
    color: '#f3ede2', roughness: 0.52, clearcoat: 0.25, clearcoatRoughness: 0.45,
    sheen: 0.4, sheenRoughness: 0.6, sheenColor: '#ffd9c2',
  });
  m.onBeforeCompile = (s) => {
    s.uniforms.uLift = uniforms.lift;
    s.uniforms.uRaised = uniforms.raised;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aFingers; attribute float aThumb; uniform float uLift[5]; varying float vRaised;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vRaised = aThumb * uLift[0] + dot(aFingers, vec4(uLift[1], uLift[2], uLift[3], uLift[4]));`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vRaised; uniform vec3 uRaised;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, uRaised, smoothstep(0.35, 0.65, vRaised));`);
  };
  return m;
}
