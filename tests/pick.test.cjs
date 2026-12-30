'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const createPicker = require('../wushan/pick.js');

function readCampus() {
  const text = fs.readFileSync(path.join(__dirname,'../wushan/assets/campus.js'), 'utf8');
  const meta = JSON.parse(text.slice('const areas='.length, text.indexOf(';')))[0];
  const marker = 'let wushanData="';
  const start = text.indexOf(marker) + marker.length;
  const compressed = Buffer.from(text.slice(start, text.indexOf('"',start)), 'base64');
  const raw = zlib.gunzipSync(compressed);
  return { meta, buffer: raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) };
}

const {meta,buffer} = readCampus();
const desktop = createPicker(buffer,meta,false);
const portrait = createPicker(buffer,meta,true);
function look(yaw,pitch) {
  return [Math.sin(yaw)*Math.cos(pitch),Math.cos(yaw)*Math.cos(pitch),Math.sin(pitch)];
}
function check(pick, eye, dir, kind, expected) {
  const hit = pick(eye,dir,pick === portrait ? 9/16 : 16/9);
  assert.equal(hit?.kind,kind);
  assert.ok(Math.abs(expected-hit.distance) < .02, `distance ${hit.distance}, expected ${expected}`);
  assert.ok(Math.abs(Math.hypot(...hit.normal)-1)<1e-6);
  assert.ok(hit.normal.reduce((sum,n,i)=>sum+n*dir[i],0)<0);
  hit.point.forEach((v,i)=>assert.ok(Math.abs(v-eye[i]-dir[i]*hit.distance)<1e-6));
  return hit;
}

test('the sky is empty, the road is a surface and a facade is in front of the far scenery', () => {
  for (const pick of [desktop,portrait]) {
    assert.equal(pick([-5,-49,1.84],[0,0,1],16/9),null);
    const road = check(pick,[-5,-49,1.84],[0,0,-1],'solid',1.817);
    assert.ok(road.normal[2] > .999);
    const hall = check(pick,[10,237,1.84],look(-.145,.14),'solid',53.75);
    assert.ok(hall.normal[1] < -.999);
  }
});

test('the two faces of the gate marker occlude the scenery behind them', () => {
  const front = check(desktop,[0,-39.6,1.84],look(-.013,-.064),'solid',5.931);
  const back = check(desktop,[0,-28.4,1.84],look(Math.PI,-.173),'solid',3.953);
  assert.ok(front.point[1] < back.point[1]);
  assert.ok(front.normal[1] < -.98 && back.normal[1] > .98);
});

test('the lake surface obscures reflected geometry, foliage follows instance transforms and LOD', () => {
  for (const pick of [desktop,portrait]) {
    const water = check(pick,[0,493,1.84],look(.02,-.15),'water',12.212);
    assert.ok(water.normal[2] > .999);
    check(pick,[6.6,35,1.84],look(.05,.32),'foliage',16.455);
  }
  const field = [-719,210,1.84], dir = look(-.55,.04);
  check(desktop,field,dir,'foliage',141.879);
  check(portrait,field,dir,'foliage',132.537);
});

test('choose the nearest visible triangle regardless of storage order, skipping the near plane', () => {
  const data = new ArrayBuffer(3*3*16);
  const xyz = new Float32Array(data), bytes = new Uint8Array(data);
  for (const [i,y] of [4,.1,1].entries()) {
    xyz.set([-1,y,-1,0, 1,y,-1,0, 0,y,1,0],i*12);
    bytes[i*48+47] = [2,1,0][i];
  }
  const pick = createPicker(data,{world:[[0,9,0,2,0,4]],pos:{},trees:{}});
  check(pick,[0,0,0],[0,1,0],'solid',1);
  check(pick,[0,2,0],[0,-1,0],'solid',1);
});
