import * as THREE from 'three';

// Loop subdivision for a skinned mesh. Bone weights are expanded to one channel
// per bone so they are smoothed along with the surface, then reduced to the
// strongest four again.
export function subdivideSkinned(source, bones, levels) {
  const P = source.attributes.position, SI = source.attributes.skinIndex, SW = source.attributes.skinWeight;
  const stride = 3 + bones;

  // Weld vertices split by UV seams.
  const seen = new Map(), remap = [];
  let verts = [];
  for (let i = 0; i < P.count; i++) {
    const key = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => Math.round(v * 1e5)).join();
    if (!seen.has(key)) {
      const v = new Float32Array(stride);
      v[0] = P.getX(i); v[1] = P.getY(i); v[2] = P.getZ(i);
      for (let k = 0; k < 4; k++) v[3 + SI.getComponent(i, k)] += SW.getComponent(i, k);
      seen.set(key, verts.length);
      verts.push(v);
    }
    remap.push(seen.get(key));
  }
  let tris = [];
  for (let i = 0; i < source.index.count; i += 3) {
    const t = [0, 1, 2].map((k) => remap[source.index.getX(i + k)]);
    if (t[0] !== t[1] && t[1] !== t[2] && t[2] !== t[0]) tris.push(t);
  }

  const mix = (parts) => {
    const out = new Float32Array(stride);
    for (const [v, w] of parts) for (let k = 0; k < stride; k++) out[k] += v[k] * w;
    return out;
  };

  for (let level = 0; level < levels; level++) {
    const n = verts.length, edges = new Map();
    const edgeKey = (a, b) => (a < b ? a * n + b : b * n + a);
    for (const [a, b, c] of tris) {
      for (const [p, q, o] of [[a, b, c], [b, c, a], [c, a, b]]) {
        const key = edgeKey(p, q);
        if (!edges.has(key)) edges.set(key, { p, q, opp: [] });
        edges.get(key).opp.push(o);
      }
    }
    const near = verts.map(() => []), rim = verts.map(() => []);
    for (const { p, q, opp } of edges.values()) {
      near[p].push(q); near[q].push(p);
      if (opp.length === 1) { rim[p].push(q); rim[q].push(p); }
    }
    const next = verts.map((v, i) => {
      if (rim[i].length >= 2) return mix([[v, 0.75], [verts[rim[i][0]], 0.125], [verts[rim[i][1]], 0.125]]);
      const k = near[i].length;
      if (!k) return v;
      const beta = k === 3 ? 3 / 16 : 3 / (8 * k);
      return mix([[v, 1 - k * beta], ...near[i].map((j) => [verts[j], beta])]);
    });
    for (const e of edges.values()) {
      e.id = next.length;
      const a = verts[e.p], b = verts[e.q];
      next.push(e.opp.length === 2
        ? mix([[a, 0.375], [b, 0.375], [verts[e.opp[0]], 0.125], [verts[e.opp[1]], 0.125]])
        : mix([[a, 0.5], [b, 0.5]]));
    }
    tris = tris.flatMap(([a, b, c]) => {
      const ab = edges.get(edgeKey(a, b)).id, bc = edges.get(edgeKey(b, c)).id, ca = edges.get(edgeKey(c, a)).id;
      return [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]];
    });
    verts = next;
  }

  const pos = [], idx = [], wgt = [];
  for (const v of verts) {
    pos.push(v[0], v[1], v[2]);
    const top = Array.from(v.subarray(3), (w, b) => [w, b]).sort((a, b) => b[0] - a[0]).slice(0, 4);
    const sum = top.reduce((s, [w]) => s + w, 0) || 1;
    for (const [w, b] of top) { idx.push(b); wgt.push(w / sum); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wgt, 4));
  g.setIndex(tris.flat());
  g.computeVertexNormals();
  return g;
}
