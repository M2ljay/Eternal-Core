import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const L=(()=>{const c={};c.globalThis=c;vm.createContext(c);vm.runInContext(fs.readFileSync(new URL('../screensaver/logic.js',import.meta.url),'utf8'),c);return c.CoreSaverLogic;})();
const read=name=>fs.readFileSync(new URL('../screensaver/'+name,import.meta.url),'utf8');

// Core Starfield (Mark IV form, 3.4.6: Gemini's page): the page's three scripts (logic.js, marks.js, main.js) in a vm with a fake canvas,
// fake DOM nodes for the text, and a clock the test drives.
function load({mode='bounce',reduced=false}={}){
 const events={},docEvents={},log={fills:0,images:[],arcs:0,made:[],decoded:0,formatters:0,clears:0,rotations:[]};let off=[0,0];const stack=[];let frame,cancelled=false,clock=0;
 const ctx={setTransform(){},clearRect(){log.fills=0;log.images.length=0;log.arcs=0;log.clears++},beginPath(){},arc(){log.arcs++},fill(){log.fills++},stroke(){},moveTo(){},lineTo(){},save(){stack.push([...off])},restore(){off=stack.pop()||[0,0]},translate(x,y){off=[off[0]+x,off[1]+y]},rotate(a){log.rotations.push(a)},
  drawImage(img,x,y,w,h){log.images.push({src:img.src,x:x+off[0],y:y+off[1],w,h})},createRadialGradient:()=>({addColorStop(){}}),set fillStyle(v){},set strokeStyle(v){},set lineWidth(v){},set globalAlpha(v){}};
 const canvas={getContext:()=>ctx};const nodes={};
 const node=id=>nodes[id]??=({id,textContent:'',style:{},attrs:{},getAttribute(k){return this.attrs[k]??null},setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]}});
 const window={addEventListener:(name,fn)=>events[name]=fn};
 class Image{constructor(){this.complete=true;this.naturalWidth=10;log.made.push(this);}decode(){log.decoded++;return Promise.resolve();}}
 const doc={getElementById:id=>id==='circles'?canvas:node(id),addEventListener:(name,fn)=>docEvents[name]=fn,hidden:false};
 const IntlCounted={...Intl,DateTimeFormat:function(...args){log.formatters++;return new Intl.DateTimeFormat(...args);}};
 const store=new Map();
 const context={document:doc,window,navigator:{language:'en-US'},innerWidth:1280,innerHeight:720,devicePixelRatio:2,
  performance:{now:()=>clock},matchMedia:()=>({matches:reduced}),requestAnimationFrame:fn=>{frame=fn;return 1},cancelAnimationFrame:()=>{cancelled=true;frame=undefined},Intl:IntlCounted,Date,Math,Image,
  localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v))},encodeURIComponent,Number,String,Array,Map,Object,JSON};
 context.globalThis=context;
 vm.createContext(context);
 for(const name of ['logic.js','marks.js','main.js'])vm.runInContext(read(name),context);
 window.__playhubCircles.update({mode});
 return{log,events,docEvents,doc,nodes,api:window.__playhubCircles,step:ms=>{clock+=ms;const f=frame;frame=undefined;f?.(clock);},frameQueued:()=>!!frame,cancelled:()=>cancelled,store};
}

const EMBLEM='viewBox="0 0 180 180"',LOCK='viewBox="0 0 320 230"';
test('Core Starfield draws stars and Core\'s emblem, and the emblem moves',()=>{
 const s=load();
 s.step(16);s.step(16);
 assert.ok(s.log.fills>100,'stars are drawn');
 const emblem=s.log.images.find(i=>decodeURIComponent(i.src).includes(EMBLEM));
 assert.ok(emblem,'the emblem is drawn from the brand master');
 assert.match(decodeURIComponent(emblem.src),/stroke="url\(#eRing-core-saver\)"/,'the 2.5D platinum bezel');
 s.step(16);
 const next=s.log.images.find(i=>decodeURIComponent(i.src).includes(EMBLEM));
 assert.notDeepEqual([next.x,next.y],[emblem.x,emblem.y],'it moves between frames');
});

test('the emblem stays on screen, and each wall gives its world the next family colour',()=>{
 const s=load();const seen=new Set();
 for(let i=0;i<3000;i++){s.step(33);
  const img=s.log.images.at(-1);if(!img)continue;
  assert.ok(img.x+img.w*0.04>=0&&img.x+img.w*0.96<=1280&&img.y+img.h*0.17>=0&&img.y+img.h*0.83<=720,`off screen at ${img.x},${img.y}`);
  const world=/<circle r="8\.6" fill="(#[0-9A-F]{6})" opacity="0\.4"/.exec(decodeURIComponent(img.src));if(world)seen.add(world[1]);}
 assert.deepEqual([...seen].sort(),['#39D0FF','#3E8BFF','#D9F23A','#E0314A','#FF8A1F'],'every family colour in turn (the locked hexes)');
});

test('3.4.8: the emblem turns slowly in zero-G; each wall flips the turn with a small kick; still when motion is reduced',()=>{
 const s=load();const turns=[];
 for(let i=0;i<1500;i++){s.log.rotations.length=0;s.step(33);if(s.log.rotations.length)turns.push(s.log.rotations.at(-1));}
 assert.ok(turns.length>1000,'a turn every frame');
 const steps=turns.slice(1).map((a,i)=>{let d=a-turns[i];if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;return d;}).filter(d=>Math.abs(d)>1e-9);
 const calm=Math.min(...steps.map(Math.abs));
 assert.ok(Math.abs(calm-0.42*0.033)<0.002,'calm speed ~0.42 rad/s (one turn in ~15 s)');
 assert.ok(steps.some(d=>d>0)&&steps.some(d=>d<0),'walls flip the direction');
 assert.ok(Math.max(...steps.map(Math.abs))>calm*1.5,'a hit adds a decaying kick');
 const r=load({reduced:true});r.step(16);r.step(16);r.step(16);
 assert.equal(r.log.rotations.length,0,'no spin with reduced motion');
});

test('Orbit draws Eternal\'s lock and five worlds; the mode follows the plugin',()=>{
 const s=load({mode:'orbit'});s.step(40);s.step(40);
 const lock=s.log.images.find(i=>decodeURIComponent(i.src).includes(LOCK));
 assert.ok(lock,'Eternal\'s 2.5D family mark');assert.match(decodeURIComponent(lock.src),/dPlatHead-eternal-lock/,'the solid platinum head');
 assert.ok(Math.abs(lock.w/lock.h-320/230)<0.01,'drawn at its own shape');
 assert.equal(s.nodes.corners,undefined,'3.4.5: no corner count at all');
 s.api.update({mode:'bounce'});s.step(40);
 assert.ok(s.log.images.some(i=>decodeURIComponent(i.src).includes(EMBLEM)));
 s.api.update({mode:'nonsense'});s.step(40);
 assert.ok(s.log.images.some(i=>decodeURIComponent(i.src).includes(EMBLEM)),'anything unknown is Bounce');
});

test('clock, date and weather in the page; the time is Steam\'s own clock; the frame is released on exit',()=>{
 const s=load();
 s.api.update({clockText:'12:55 AM',dateText:'Thursday · December 3',weatherTemp:'52°',weatherText:'Cloudy'});s.step(40);
 assert.equal(s.nodes.date.textContent,'Thursday · December 3');assert.equal(s.nodes.weather.textContent,'52°  ·  Cloudy');
 assert.equal(s.api.timeText(),'12:55');
 s.api.update({clockText:'21:07'});assert.equal(s.api.timeText(),'21:07');
 s.api.update({clockText:''});assert.match(s.api.timeText(),/^\d{1,2}:\d{2}$/);
 s.events.pagehide();assert.equal(s.cancelled(),true);
});

test('burn-in: dims after ten minutes, black after thirty (nothing drawn), the Now Playing bar fades in and out',()=>{
 const s=load();
 // Only a playing song shows: a Jarvis notice or a recent game never takes the bar.
 s.api.update({cards:[{kind:'Jarvis',title:'Door unlocked'}]});
 let any=0;for(let i=0;i<130;i++){s.step(500);if(Number(s.nodes.card.style.opacity)>0)any++;}
 assert.equal(any,0,'no song, no bar');
 s.api.update({cards:[{kind:'Now playing',title:'Sample Song',subtitle:'Sample Artist',music:true,elapsed:60,total:200,image:'https://example.com/a.jpg'}]});
 s.step(40);assert.equal(s.nodes.dim.style.opacity,'0');
 // The bar takes the minute's beat: within any minute it fades in, then out again (nothing static).
 let shown=0,hidden=0,places=new Set();for(let i=0;i<260;i++){s.step(500);const o=Number(s.nodes.card.style.opacity);if(o>0){shown++;places.add(/calc\(-50% \+ (-?\d+)/.exec(s.nodes.card.style.transform)?.[1]);}else if(shown)hidden++;}
 assert.ok(shown>0,'the bar shows');assert.ok(hidden>0,'and fades away');assert.equal(s.nodes['card-title'].textContent,'Sample Song');
 assert.equal(s.nodes['card-subtitle'].textContent,'· Sample Artist','title and artist on one line');
 assert.match(s.nodes['card-time'].textContent,/^\d:\d\d \/ 3:20$/,'elapsed / total');assert.match(s.nodes['card-fill'].style.width,/^\d+(\.\d)?%$/);
 assert.equal(s.nodes['card-art'].attrs.src,'https://example.com/a.jpg','the real album art');
 assert.ok(places.size>=2,'a different offset from one minute to the next');
 s.step(11*60e3);assert.ok(Number(s.nodes.dim.style.opacity)>0.5,'dimmed');
 s.step(21*60e3);assert.equal(s.nodes.dim.style.opacity,'1');assert.equal(s.log.fills,0,'black: nothing drawn');
});

test('performance: every mark decoded up front; 60 fps awake, 30 once dimmed; paused while hidden; words worked out once a minute',()=>{
 const s=load();
 const srcs=s.log.made.map(i=>decodeURIComponent(i.src||''));
 for(const hex of ['#E0314A','#3E8BFF','#FF8A1F','#D9F23A','#39D0FF'])assert.ok(srcs.some(src=>src.includes(`fill="${hex}" opacity="0.4"`)),`the ${hex} emblem is decoded before any wall hit`);
 assert.ok(srcs.some(src=>src.includes('viewBox="0 0 320 230"')),'and Eternal\'s lock for Orbit');assert.ok(s.log.decoded>=6);
 const made=s.log.made.length;for(let i=0;i<200;i++)s.step(16);
 assert.equal(s.log.made.length,made,'no new image while it bounces');
 const formatters=s.log.formatters;for(let i=0;i<120;i++)s.step(16);
 assert.equal(s.log.formatters,formatters,'no new formatter per frame');
 // Awake: a frame every 16 ms is drawn. Dimmed (after ten minutes): every other one.
 let drawn=s.log.clears;for(let i=0;i<30;i++)s.step(16.7);assert.ok(s.log.clears-drawn>=28,`60 fps awake (${s.log.clears-drawn})`);
 s.step(10.5*60e3);drawn=s.log.clears;for(let i=0;i<30;i++)s.step(16.7);const dimmed=s.log.clears-drawn;assert.ok(dimmed>=13&&dimmed<=17,`30 fps dimmed (${dimmed})`);
 s.doc.hidden=true;s.docEvents.visibilitychange();assert.equal(s.frameQueued(),false,'paused while hidden');
 s.doc.hidden=false;s.docEvents.visibilitychange();assert.equal(s.frameQueued(),true,'and back on return');
 assert.equal(L.fps(1),60);assert.equal(L.fps(0.7),30);
});

test('the marks are compact: native elliptical arcs, no long polylines',()=>{
 const marks=read('marks.js');const longest=Math.max(...[...marks.matchAll(/d=\\"([^"\\]+)/g)].map(m=>(m[1].match(/[MLAC]/g)||[]).length));
 assert.ok(longest<=16,`no path longer than 16 commands (${longest})`);assert.match(marks,/A 76 22 0 0 1/);assert.ok(marks.length<40000,`small (${marks.length} bytes)`);
});
