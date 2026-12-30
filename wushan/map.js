// The original Wushan plan is north-up, in the same coordinates as floorZ.
(() => {
  'use strict';
  const WEST = -1100, NORTH = 2300, WIDTH = 1800, HEIGHT = 2800;
  const primary = ['gate', 'steps', 'lake', 'tower', 'arch', 'field', 'north',
                   'twelve', 'avenue', 'hall', 'court', 'zhongshan', 'island'];

  globalThis.createAtlas = function createAtlas(visit) {
    const atlas = document.getElementById('atlas');
    const layer = document.getElementById('map-layer');
    const pin = document.getElementById('pin');
    const spots = document.getElementById('spots');
    const zoomBox = atlas.querySelector('.zoom');
    const caption = atlas.querySelector('.map-caption');
    const pointers = new Map();
    let playerX, playerY, width, height, scale, minScale, left, top, exclusions;
    const list = landmarks.map(([key, label, x, y], i) => {
      const spot = document.createElement('button');
      spot.type = 'button';
      spot.className = 'spot';
      const photo = document.createElement('img');
      photo.src = 'assets/' + key + '.webp';
      photo.alt = '';
      photo.draggable = false;
      spot.append(photo, label);
      spot.onclick = () => visit(i);
      spots.append(spot);

      const marker = document.createElement('button');
      marker.type = 'button';
      marker.className = 'marker';
      marker.textContent = label;
      marker.setAttribute('aria-label', '前往' + label);
      marker.onclick = () => visit(i);
      layer.append(marker);
      const priority = primary.indexOf(key);
      return { spot, marker, x, y, priority: priority < 0 ? primary.length + i : priority };
    });
    const ordered = [...list].sort((a, b) => a.priority - b.priority);
    // Translate the image at its scaled pixel size so labels and player stay readable.
    function draw() {
      const mapW = WIDTH * scale, mapH = HEIGHT * scale;
      left = mapW < width ? (width - mapW) / 2 : clamp(left, width - mapW, 0);
      top = mapH < height ? (height - mapH) / 2 : clamp(top, height - mapH, 0);
      layer.style.width = mapW + 'px';
      layer.style.height = mapH + 'px';
      layer.style.transform = 'translate3d(' + left + 'px,' + top + 'px,0)';
      const px = (playerX - WEST) * scale, py = (NORTH - playerY) * scale;
      pin.style.left = px + 'px';
      pin.style.top = py + 'px';
      const occupied = [...exclusions, [px + left - 19, py + top - 19, px + left + 19, py + top + 19]];
      for (const point of ordered) {
        const { x, y, marker, halfW, halfH } = point;
        const u = (x - WEST) * scale, v = (NORTH - y) * scale;
        const cx = u + left, cy = v + top;
        const box = [cx - halfW, cy - halfH, cx + halfW, cy + halfH];
        const fits = box[0] > 2 && box[1] > 2 && box[2] < width - 2 && box[3] < height - 2 &&
          !occupied.some(r => box[0] < r[2] && box[2] > r[0] && box[1] < r[3] && box[3] > r[1]);
        marker.hidden = !fits;
        if (!fits) continue;
        occupied.push(box);
        marker.style.left = u + 'px';
        marker.style.top = v + 'px';
      }
    }
    function center(x, y) {
      left = width / 2 - (x - WEST) * scale;
      top = height / 2 - (NORTH - y) * scale;
      draw();
    }
    function zoom(factor, x = width / 2, y = height / 2) {
      const next = clamp(scale * factor, minScale, Math.max(3.5, minScale * 12));
      left = x - (x - left) * next / scale;
      top = y - (y - top) * next / scale;
      scale = next;
      draw();
    }
    document.getElementById('zoom-in').onclick = () => zoom(1.45);
    document.getElementById('zoom-out').onclick = () => zoom(1 / 1.45);
    document.getElementById('locate').onclick = () => center(playerX, playerY);
    atlas.addEventListener('wheel', e => {
      e.preventDefault();
      const box = atlas.getBoundingClientRect();
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? height : 1);
      zoom(Math.exp(-clamp(delta * .002, -.5, .5)), e.clientX - box.left, e.clientY - box.top);
    }, { passive: false });

    function gesture() {
      const [a, b] = pointers.values();
      if (!b) return { x: a.x, y: a.y, distance: 1 };
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
    }
    atlas.onpointerdown = e => {
      if (e.button !== 0 || e.target.closest('button') || pointers.size >= 2) return;
      atlas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    };
    atlas.onpointermove = e => {
      if (!pointers.has(e.pointerId)) return;
      const before = gesture();
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const now = gesture();
      left += now.x - before.x;
      top += now.y - before.y;
      if (pointers.size === 1) return draw();
      const box = atlas.getBoundingClientRect();
      zoom(now.distance / before.distance, now.x - box.left, now.y - box.top);
    };
    atlas.onpointerup = atlas.onpointercancel = atlas.onlostpointercapture = e => pointers.delete(e.pointerId);

    function refresh(x, y, yaw) {
      pointers.clear();
      playerX = x;
      playerY = y;
      pin.style.setProperty('--yaw', yaw + 'rad');
      width = atlas.clientWidth;
      height = atlas.clientHeight;
      if (!width || !height) return;
      minScale = Math.min(width / WIDTH, height / HEIGHT);
      scale = Math.min(width / 1200, height / 1070);
      const box = atlas.getBoundingClientRect();
      exclusions = [caption, zoomBox].map(control => {
        const r = control.getBoundingClientRect();
        return [r.left - box.left, r.top - box.top, r.right - box.left, r.bottom - box.top];
      });
      let selected = null, nearest = 128;
      for (const p of list) {
        p.marker.hidden = false;
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < nearest) { nearest = d; selected = p; }
      }
      for (const p of list) {
        p.halfW = p.marker.offsetWidth / 2 + 5;
        p.halfH = p.marker.offsetHeight / 2 + 4;
        p.spot.classList.toggle('selected', p === selected);
        p.spot.setAttribute('aria-current', String(p === selected));
      }
      if (selected) selected.spot.scrollIntoView({ block: 'nearest' });
      // Keep the whole central campus in view unless the player is well outside it.
      if (Math.abs(x + 315) * scale > width * .42 || Math.abs(y - 323) * scale > height * .39) center(x, y);
      else center(-315, 323);
    }
    return { refresh };
  };
})();
