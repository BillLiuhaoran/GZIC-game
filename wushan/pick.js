// Center-pixel picking for Wushan's 21 mm ground camera. Mesh layout and LOD
// selection follow Geezer565 / scut-campus-walk v1.0.7 (GPL-3.0-only).
(() => {
  'use strict';
  const NEAR = 1.84 * .085, FAR = 7800;
  const BLOCK = 32 * 3 * 4; // 32 triangles, 4 words per vertex

  // Large draw ranges can contain over 250,000 triangles. A small table of
  // bounds skips whole groups of adjacent faces without reordering the mesh.
  function indexBlocks(vertices, end) {
    const bounds = new Float32Array(Math.ceil(end/BLOCK) * 6);
    for (let i = 0, b = 0; i < end; i += BLOCK, b += 6) {
      let x0 = Infinity, y0 = Infinity, z0 = Infinity;
      let x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
      const stop = Math.min(end, i + BLOCK);
      for (let j = i; j < stop; j += 4) {
        const x = vertices[j], y = vertices[j+1], z = vertices[j+2];
        x0 = Math.min(x0,x); x1 = Math.max(x1,x);
        y0 = Math.min(y0,y); y1 = Math.max(y1,y);
        z0 = Math.min(z0,z); z1 = Math.max(z1,z);
      }
      bounds[b] = x0; bounds[b+1] = x1;
      bounds[b+2] = y0; bounds[b+3] = y1;
      bounds[b+4] = z0; bounds[b+5] = z1;
    }
    return bounds;
  }

  function createPicker(buffer, meta, mobile = false) {
    // Share the decompressed scene with WebGL: xyz, then four material bytes.
    const vertices = new Float32Array(buffer, 0, Math.floor(buffer.byteLength / 4));
    const materials = new Uint8Array(buffer);
    const vertexEnd = Math.min(buffer.byteLength, ...Object.values(meta.pos).map(a => a[0]));
    const bounds = indexBlocks(vertices, vertexEnd/4);
    const batches = Object.fromEntries(Object.entries(meta.trees).map(([name, [first, count]]) =>
      [name, {first, count, limit:name.startsWith('far') ? 12000 : 3500, used:0}]));
    const groups = Object.entries(meta.pos).map(([name, [offset, count]]) => {
      const special = /^(palm|bush|flower)/.test(name);
      const seed = name.slice(-1);
      return {
        poses: new Float32Array(buffer, offset, count * 6),
        bush: name.startsWith('bush'),
        levels: (special ? [name + '1', name + '2'] :
          [`tree${seed}1`, `tree${seed}2`, `grove${seed}2`, `far${seed}`]).map(k => batches[k])
      };
    });

    // Test both faces of every triangle in this draw range. Transform the ray
    // into instance space only once, keeping its parameter in world units.
    function scan(candidate, eye, dir, best) {
      const { first, count, poses, i } = candidate;
      const c = poses ? poses[i+4] : 1, s = poses ? poses[i+5] : 0;
      const scale = poses ? poses[i+3] : 1;
      const x = eye[0] - (poses ? poses[i] : 0);
      const y = eye[1] - (poses ? poses[i+1] : 0);
      const ox = (c*x+s*y)/scale, oy = (c*y-s*x)/scale;
      const oz = (eye[2] - (poses ? poses[i+2] : 0))/scale;
      const dx = (c*dir[0]+s*dir[1])/scale, dy = (c*dir[1]-s*dir[0])/scale, dz = dir[2]/scale;
      const end = (first + count) * 4;
      const ix = 1/dx, iy = 1/dy, iz = 1/dz;
      for (let k = Math.floor(first*4/BLOCK); k*BLOCK < end; k++) {
        const b = k*6;
        const x0 = (bounds[b]-ox)*ix, x1 = (bounds[b+1]-ox)*ix;
        const y0 = (bounds[b+2]-oy)*iy, y1 = (bounds[b+3]-oy)*iy;
        const z0 = (bounds[b+4]-oz)*iz, z1 = (bounds[b+5]-oz)*iz;
        const enter = Math.max(NEAR,Math.min(x0,x1),Math.min(y0,y1),Math.min(z0,z1));
        const leave = Math.min(best.distance,Math.max(x0,x1),Math.max(y0,y1),Math.max(z0,z1));
        if (enter > leave) continue;
        faces(Math.max(first*4,k*BLOCK), Math.min(end,(k+1)*BLOCK), ox,oy,oz, dx,dy,dz, c,s,best);
      }
    }

    function faces(start, end, ox,oy,oz, dx,dy,dz, c,s,best) {
      const v = vertices;
      for (let j = start; j < end; j += 12) {
        const ax = v[j], ay = v[j+1], az = v[j+2];
        const ux = v[j+4]-ax, uy = v[j+5]-ay, uz = v[j+6]-az;
        const vx = v[j+8]-ax, vy = v[j+9]-ay, vz = v[j+10]-az;
        const px = dy*vz-dz*vy, py = dz*vx-dx*vz, pz = dx*vy-dy*vx;
        const det = ux*px + uy*py + uz*pz;
        if (Math.abs(det) < 1e-12) continue;
        const tx = ox-ax, ty = oy-ay, tz = oz-az;
        const u = (tx*px + ty*py + tz*pz)/det;
        if (u < -1e-9 || u > 1+1e-9) continue;
        const qx = ty*uz-tz*uy, qy = tz*ux-tx*uz, qz = tx*uy-ty*ux;
        const w = (dx*qx + dy*qy + dz*qz)/det;
        if (w < -1e-9 || w+u > 1+1e-9) continue;
        const distance = (vx*qx + vy*qy + vz*qz)/det;
        if (distance < NEAR || distance >= best.distance) continue;
        const nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx;
        const len = Math.sign(det)*Math.hypot(nx,ny,nz);
        best.distance = distance;
        best.normal = [(c*nx-s*ny)/len, (s*nx+c*ny)/len, nz/len];
        // Flat material attributes use the triangle's last vertex.
        const tag = materials[(j+8)*4+15];
        best.kind = tag === 1 ? 'water' : tag === 2 || tag === 11 ? 'foliage' : 'solid';
      }
    }

    return function pick(eye, dir, aspect, lens=21) {
      const f = lens/18 * Math.min(1, 1.8/aspect) * Math.max(1, 1.15/aspect);
      const candidates = [];
      const [dx,dy,dz] = dir;
      // Only visit draw ranges whose bounding sphere covers the center pixel.
      function entry(x,y,z,r) {
        const t = x*dx+y*dy+z*dz;
        if (t+r < NEAR) return Infinity;
        const gap = r*r - (x*x+y*y+z*z - t*t);
        return gap < 0 ? Infinity : t - Math.sqrt(gap);
      }
      for (const a of meta.world) {
        const x = a[2]-eye[0], y = a[3]-eye[1], z = a[4]-eye[2], r = a[5];
        const start = entry(x,y,z,r);
        if (start >= FAR) continue;
        const d = (Math.hypot(x,y,z)-r)/f;
        if (eye[2] < 20 && d > 940) continue;
        const count = d>1550 ? a[6] : d>495 ? a[7] : d>145 ? a[8] : d>50 ? a[9] : d>12 ? a[10] : a[1];
        if (count) candidates.push({start, first:a[0], count, poses:null, i:0});
      }
      // Match the main pass's frustum and shared instance limits so discarded
      // trees can't hide a surface. Reflections aren't separate geometry.
      const planar = Math.hypot(dx,dy), fy = f*aspect;
      const sx = planar ? dy/planar : 1, sy = planar ? -dx/planar : 0;
      for (const batch of Object.values(batches)) batch.used = 0;
      for (const { poses, bush, levels } of groups) {
        for (let i = 0; i < poses.length; i += 6) {
          const h = poses[i+3], x = poses[i]-eye[0], y = poses[i+1]-eye[1], z = poses[i+2]+5*h-eye[2];
          const dep = x*dx+y*dy+z*dz, r = 8*h;
          if (dep <= -r || Math.abs(x*sx+y*sy)*f >= dep+r*(1+f) ||
              Math.abs((x*sy-y*sx)*dz+z*planar)*fy >= dep+r*(1+fy)) continue;
          const d = Math.sqrt(x*x+y*y+z*z)/f/Math.max(.32,h);
          if (d > (eye[2]>325 ? 3400 : eye[2]>40 ? 1380 : 670) || (bush && d>520)) continue;
          const level = levels.length===2 ? (d<32 ? 0 : 1) :
            d<(mobile?14:25) ? 0 : d<(mobile?49:76) ? 1 : d<(mobile?110:175) ? 2 : 3;
          const batch = levels[level];
          if (batch.used++ >= batch.limit) continue;
          // The widest bush tips extend just beyond the renderer's 8-unit radius.
          const start = entry(x,y,z,bush ? 9*h : r);
          if (start < FAR) candidates.push({start, first:batch.first, count:batch.count, poses, i});
        }
      }
      candidates.sort((a,b) => a.start - b.start);
      const best = {distance:FAR};
      for (const candidate of candidates) {
        if (candidate.start >= best.distance) break;
        scan(candidate, eye, dir, best);
      }
      if (!best.normal) return null;
      best.point = eye.map((v,i) => v + dir[i]*best.distance);
      return best;
    };
  }

  globalThis.createPicker = createPicker;
  if (typeof module !== 'undefined' && module.exports) module.exports = createPicker;
})();
