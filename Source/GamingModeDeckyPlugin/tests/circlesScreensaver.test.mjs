import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=name=>fs.readFileSync(new URL('../screensaver/'+name,import.meta.url),'utf8');

// Core Starfield (Mark IV form): the page's three scripts (logic.js, marks.js, main.js) in a vm with a fake canvas,
// fake DOM nodes for the text, and a clock the test drives.
function load({mode='bounce',reduced=false}={}){
 const events={},log={fills:0,images:[],arcs:0};let frame,cancelled=false,clock=0;
 const ctx={setTransform(){},clearRect(){log.fills=0;log.images.length=0;log.arcs=0},beginPath(){},arc(){log.arcs++},fill(){log.fills++},stroke(){},moveTo(){},lineTo(){},save(){},restore(){},
  drawImage(img,x,y,w,h){log.images.push({src:img.src,x,y,w,h})},createRadialGradient:()=>({addColorStop(){}}),set fillStyle(v){},set strokeStyle(v){},set lineWidth(v){},set globalAlpha(v){}};
 const canvas={getContext:()=>ctx};const nodes={};
 const node=id=>nodes[id]??=({id,textContent:'',style:{},attrs:{},getAttribute(k){return this.attrs[k]??null},setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]}});
 const window={addEventListener:(name,fn)=>events[name]=fn};
 class Image{constructor(){this.complete=true;this.naturalWidth=10;}}
 const store=new Map();
 const context={document:{getElementById:id=>id==='circles'?canvas:node(id)},window,navigator:{language:'en-US'},innerWidth:1280,innerHeight:720,devicePixelRatio:2,
  performance:{now:()=>clock},matchMedia:()=>({matches:reduced}),requestAnimationFrame:fn=>{frame=fn;return 1},cancelAnimationFrame:()=>{cancelled=true},Intl,Date,Math,Image,
  localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v))},encodeURIComponent,Number,String,Array,Map,Object,JSON};
 context.globalThis=context;
 vm.createContext(context);
 for(const name of ['logic.js','marks.js','main.js'])vm.runInContext(read(name),context);
 window.__playhubCircles.update({mode});
 return{log,events,nodes,api:window.__playhubCircles,step:ms=>{clock+=ms;frame(clock)},cancelled:()=>cancelled,store};
}

test('Core Starfield draws stars and Core\'s emblem, and the emblem moves',()=>{
 const s=load();
 s.step(40);s.step(40);
 assert.ok(s.log.fills>100,'stars are drawn');
 const emblem=s.log.images.find(i=>decodeURIComponent(i.src).includes('viewBox="-6 -6 212 212"'));
 assert.ok(emblem,'the emblem is drawn from the brand master');
 s.step(40);
 const next=s.log.images.find(i=>decodeURIComponent(i.src).includes('viewBox="-6 -6 212 212"'));
 assert.notDeepEqual([next.x,next.y],[emblem.x,emblem.y],'it moves between frames');
});

test('the emblem stays on screen, and each wall gives its world the next family colour',()=>{
 const s=load();const seen=new Set();
 for(let i=0;i<3000;i++){s.step(33);
  const img=s.log.images.at(-1);if(!img)continue;
  assert.ok(img.x>=-img.w*0.05&&img.x+img.w<=1280+img.w*0.05&&img.y+img.h*0.14>=0&&img.y+img.h*0.86<=720,`off screen at ${img.x},${img.y}`);
  const world=/fill="(#[0-9A-F]{6})"\/><\/svg>/.exec(decodeURIComponent(img.src));if(world)seen.add(world[1]);}
 assert.deepEqual([...seen].sort(),['#39D0FF','#8B6CFF','#8CE43A','#E0314A','#FF8A1F'],'every family colour in turn');
});

test('Orbit draws Eternal\'s lock and five worlds; the mode follows the plugin',()=>{
 const s=load({mode:'orbit'});s.step(40);s.step(40);
 assert.ok(s.log.images.some(i=>decodeURIComponent(i.src).includes('viewBox="0 -2 200 200"')),'Eternal\'s family mark');
 assert.equal(s.nodes.corners,undefined,'3.4.5: no corner count at all');
 s.api.update({mode:'bounce'});s.step(40);
 assert.ok(s.log.images.some(i=>decodeURIComponent(i.src).includes('viewBox="-6 -6 212 212"')));
 s.api.update({mode:'nonsense'});s.step(40);
 assert.ok(s.log.images.some(i=>decodeURIComponent(i.src).includes('viewBox="-6 -6 212 212"')),'anything unknown is Bounce');
});

test('clock, date and weather in the page; the time is Steam\'s own clock; the frame is released on exit',()=>{
 const s=load();
 s.api.update({clockText:'12:55 AM',dateText:'Thursday · December 3',weatherTemp:'52°',weatherText:'Cloudy'});s.step(40);
 assert.equal(s.nodes.time.textContent,'12:55');assert.equal(s.nodes.period.textContent,'AM');
 assert.equal(s.nodes.date.textContent,'Thursday · December 3');assert.equal(s.nodes.weather.textContent,'52°  Cloudy');
 assert.equal(s.api.timeText(),'12:55');
 s.api.update({clockText:'21:07'});assert.equal(s.api.timeText(),'21:07');
 s.api.update({clockText:''});assert.match(s.api.timeText(),/^\d{1,2}:\d{2}$/);
 s.events.pagehide();assert.equal(s.cancelled(),true);
});

test('burn-in: dims after ten minutes, black after thirty (nothing drawn), cards fade in and out',()=>{
 const s=load();
 s.api.update({cards:[{kind:'Now playing',title:'Mr. Blue Sky',subtitle:'ELO'}]});
 s.step(40);assert.equal(s.nodes.dim.style.opacity,'0');
 // 3.4.5: the card takes the minute's beat: within any minute it fades in, then out again.
 let shown=0,hidden=0;for(let i=0;i<130;i++){s.step(500);const o=Number(s.nodes.card.style.opacity);if(o>0)shown++;else if(shown)hidden++;}
 assert.ok(shown>0,'the card shows');assert.ok(hidden>0,'and fades away');assert.equal(s.nodes['card-title'].textContent,'Mr. Blue Sky');
 s.step(11*60e3);assert.ok(Number(s.nodes.dim.style.opacity)>0.5,'dimmed');
 s.step(21*60e3);assert.equal(s.nodes.dim.style.opacity,'1');assert.equal(s.log.fills,0,'black: nothing drawn');
});
