'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../wushan/walkerview.js');

// Inspect the same batches passed to WebGL, without depending on GPU drivers.
function setup(){
  const saved={program:{},vao:{},buffer:{},depth:true};
  const current={...saved},draws=[];
  let data;
  const gl=new Proxy({
    ARRAY_BUFFER_BINDING:'buffer', VERTEX_ARRAY_BINDING:'vao', CURRENT_PROGRAM:'program',
    getParameter:name=>current[name],
    bindVertexArray:value=>current.vao=value,
    bindBuffer:(_,value)=>current.buffer=value,
    useProgram:value=>current.program=value,
    depthMask:value=>current.depth=value,
    getUniformLocation:(_,name)=>name,
    uniform4f:(name,...args)=>current[name]=args,
    bufferData:(_,vertices)=>data=vertices,
    drawArrays:(_,start,count)=>draws.push({start,count,...current})
  },{get:(api,name)=>api[name]||(()=>true)});
  const view=createWalkerView({getContext:()=>gl,clientWidth:1200,clientHeight:720});
  return {draws,view,saved,current,data};
}

test('all five outfits have complete articulated meshes with distinct palettes and luminous eyes',()=>{
  const {view,draws,data,saved,current}=setup();
  const actors=Array.from({length:5},(_,look)=>({x:look-2,y:4,z:0,look,yaw:Math.PI,
    moving:true,time:1,phase:.9,wind:.4,flash:.8,fall:0,strike:.2}));
  view.draw([0,0,1.8],[0,1,0],actors,21);
  assert.equal(draws.length,10);
  assert.ok(data.every(Number.isFinite));
  const palettes=new Set();
  for(const {start,count,motion,action,depth} of draws.slice(0,5)){
    assert.equal(count%3,0);
    assert.equal(depth,true);
    assert.deepEqual(motion,[Math.PI,.9,1,1]);
    assert.deepEqual(action,[.4,.8,0,.2]);
    const parts=new Set(),colors=new Set();
    let top=0,bottom=2;
    for(let v=start;v<start+count;v++){
      const i=v*7;
      top=Math.max(top,data[i+2]);bottom=Math.min(bottom,data[i+2]);
      colors.add(data.slice(i+3,i+6).join());
      parts.add(data[i+6]);
    }
    assert.deepEqual([...parts].sort(),[0,1,2,3,4,5,6,7]);
    assert.ok(top>1.77&&top<1.9&&bottom>=0&&bottom<.03);
    palettes.add([...colors].sort().join());
  }
  assert.equal(palettes.size,5);
  assert.ok(draws.slice(5).every(d=>d.count===6&&!d.depth));
  for(const key of Object.keys(saved))assert.equal(current[key],saved[key]);
});

test('fully faded, far and behind-camera actors are culled before drawing',()=>{
  const {view,draws}=setup();
  const actor={x:0,y:4,z:0,look:0};
  view.draw([0,0,1.8],[0,1,0],[{...actor,fall:1},{...actor,y:-9},{...actor,y:201}]);
  assert.equal(draws.length,0);
});
