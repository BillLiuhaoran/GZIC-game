'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

// Capture the actual WebGL vertex stream without a graphics driver.
function setup() {
  const src = path => fs.readFileSync(require.resolve('../wushan/' + path), 'utf8');
  const create = vm.runInNewContext(src('assets/scene.js') + '\n' + src('impacts.js') + '\ncreateImpacts');
  const frames = [];
  const gl = new Proxy({
    bufferSubData(_, offset, data, start, length) { frames.push(data.slice(start, start + length)); }
  }, {get: (obj, name) => obj[name] || (() => true)});
  const fx = create({clientWidth:1440, clientHeight:900, getContext:() => gl});
  return {frames, fx};
}

const eye = [0,0,1.8], dir = [0,1,0];
test('a sky release contains only a tapering energy ribbon and clears within a quarter second', () => {
  const {frames, fx} = setup();
  assert.equal(fx.active,false);
  fx.beam(eye,dir,null);
  for (let i=0;i<15;i++) fx.draw(eye,dir,1/60,21,[125,103]);
  assert.equal(fx.active,false);
  assert.equal(frames.length,14);
  for (const data of frames) {
    assert.equal(data.length,60);
    assert.ok(data.every(Number.isFinite));
    for (let j=9;j<data.length;j+=10) assert.equal(data[j],6);
  }
  assert.ok(frames.at(-1)[8] < frames[0][8]);
});

test('beam follows the animated model but its end stays on the original surface, separate from the impact', () => {
  const {frames, fx} = setup();
  const hit = {point:[0,8,1.8],normal:[0,-1,0],distance:8,kind:'solid'};
  fx.beam(eye,dir,hit);
  fx.hit(hit);
  for (const x of [120,190]) {
    const camera = [0,-.2,1.8];
    fx.draw(camera,dir,.05,21,[x,100]);
    const data = frames.at(-1);
    assert.ok(data.length>60);
    const originX = (data[0]+data[50])*.5;
    assert.ok(Math.abs(originX*840/(data[1]-camera[1])-x)<.001);
    for (let i=0;i<3;i++) assert.ok(Math.abs((data[10+i]+data[20+i])*.5-hit.point[i])<.00001);
  }
  fx.clear();
  assert.equal(fx.active,false);
});
