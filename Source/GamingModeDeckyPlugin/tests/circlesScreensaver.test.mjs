import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const L=(()=>{const c={};c.globalThis=c;vm.createContext(c);vm.runInContext(fs.readFileSync(new URL('../screensaver/logic.js',import.meta.url),'utf8'),c);return c.CoreSaverLogic;})();
// A Math whose random() is seeded, so a page test never meets a chance wall hit.
const seededMath=seed=>{let x=seed;const m=Object.create(Math);m.random=()=>{x=(x*16807)%2147483647;return(x-1)/2147483646;};return m;};
const read=name=>fs.readFileSync(new URL('../screensaver/'+name,import.meta.url),'utf8');

// Core Starfield (Mark IV form, 3.4.6: Gemini's page): the page's three scripts (logic.js, marks.js, main.js) in a vm with a fake canvas,
// fake DOM nodes for the text, and a clock the test drives.
function load({mode='bounce',reduced=false,seed=0,store:shared}={}){
 const events={},docEvents={},log={fills:0,images:[],arcs:0,made:[],decoded:0,formatters:0,clears:0,rotations:[],strokes:[],gradients:0,composites:new Set()};let off=[0,0,0];const stack=[];let frame,cancelled=false,clock=0;
 // The fake canvas: every call the page makes must exist here (a missing one throws), and values a real canvas refuses
 // (a negative radius, a NaN alpha) fail the test.
 let strokeStyle='',lineWidth=1;const finite=(...v)=>{for(const x of v)if(!Number.isFinite(x))throw new Error('non-finite canvas value '+v.join(','));};
 const gradient=()=>{log.gradients++;return{addColorStop(o,c){finite(o);if(o<0||o>1)throw new Error('stop '+o);}};};
 const ctx={setTransform(){},clearRect(){log.fills=0;log.images.length=0;log.arcs=0;log.strokes.length=0;log.clears++},beginPath(){},closePath(){},arc(x,y,r){finite(x,y,r);if(r<0)throw new Error('negative radius');log.arcs++},fill(){log.fills++},stroke(){log.strokes.push({style:strokeStyle,width:lineWidth})},moveTo(x,y){finite(x,y)},lineTo(x,y){finite(x,y)},quadraticCurveTo(){},fillRect(x,y,w,h){finite(x,y,w,h);log.fills++},
  save(){stack.push([...off])},restore(){off=stack.pop()||[0,0,0]},translate(x,y){finite(x,y);off=[off[0]+x,off[1]+y,off[2]]},rotate(a){finite(a);log.rotations.push(a);off=[off[0],off[1],off[2]+a]},scale(x,y){finite(x,y);if(!(x>0&&y>0))throw new Error('scale '+x+','+y)},
  drawImage(img,x,y,w,h){finite(x,y,w,h);log.images.push({src:img.src,x:x+off[0],y:y+off[1],w,h,rot:off[2]})},createRadialGradient:gradient,createLinearGradient:gradient,
  set fillStyle(v){},set strokeStyle(v){strokeStyle=v},set lineWidth(v){finite(v);lineWidth=v},set globalAlpha(v){finite(v)},set globalCompositeOperation(v){log.composites.add(v)}};
 const canvas={getContext:()=>ctx};const nodes={};
 const node=id=>nodes[id]??=({id,textContent:'',style:{},attrs:{},getAttribute(k){return this.attrs[k]??null},setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]}});
 const window={addEventListener:(name,fn)=>events[name]=fn};
 class Image{constructor(){this.complete=true;this.naturalWidth=10;log.made.push(this);}decode(){log.decoded++;return Promise.resolve();}}
 const doc={getElementById:id=>id==='circles'?canvas:node(id),addEventListener:(name,fn)=>docEvents[name]=fn,hidden:false};
 const IntlCounted={...Intl,DateTimeFormat:function(...args){log.formatters++;return new Intl.DateTimeFormat(...args);}};
 const store=shared??new Map();
 const context={document:doc,window,navigator:{language:'en-US'},innerWidth:1280,innerHeight:720,devicePixelRatio:2,
  performance:{now:()=>clock},matchMedia:()=>({matches:reduced}),requestAnimationFrame:fn=>{frame=fn;return 1},cancelAnimationFrame:()=>{cancelled=true;frame=undefined},Intl:IntlCounted,Date,Math:seed?seededMath(seed):Math,Image,
  localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v))},encodeURIComponent,Number,String,Array,Map,Object,JSON};
 context.globalThis=context;
 vm.createContext(context);
 for(const name of ['logic.js','marks.js','main.js'])vm.runInContext(read(name),context);
 window.__playhubCircles.update({mode});
 return{log,events,docEvents,doc,nodes,api:window.__playhubCircles,step:ms=>{clock+=ms;const f=frame;frame=undefined;f?.(clock);},frameQueued:()=>!!frame,cancelled:()=>cancelled,store};
}

// Mark V: Core's hero orb (its ids core-saver-) and Eternal's keyhole hero, both 256 x 256.
const EMBLEM='core-saver-',LOCK='eternal-keyhole-hero-';
const worldOf=src=>/<stop offset="65%" stop-color="(#[0-9A-F]{6})"\/><stop offset="100%" stop-color="#[0-9A-F]{6}"\/><\/radialGradient>/.exec(src)?.[1];
test('Core Starfield draws stars and Core\'s emblem, and the emblem moves',()=>{
 const s=load();
 s.step(16);s.step(16);
 assert.ok(s.log.fills>100,'stars are drawn');
 const emblem=s.log.images.find(i=>decodeURIComponent(i.src).includes(EMBLEM));
 assert.ok(emblem,'the emblem is drawn from the brand master');
 assert.match(decodeURIComponent(emblem.src),/<circle cx="128" cy="128" r="70" fill="none" stroke="url\(#core-saver-outer\)"/,'the chrome bezel');
 s.step(16);
 const next=s.log.images.find(i=>decodeURIComponent(i.src).includes(EMBLEM));
 assert.notDeepEqual([next.x,next.y],[emblem.x,emblem.y],'it moves between frames');
});

test('the emblem stays on screen, and each wall gives its world the next family colour',()=>{
 const s=load();const seen=new Set();
 for(let i=0;i<3000;i++){s.step(33);
  const img=s.log.images.at(-1);if(!img)continue;
  assert.ok(img.x+img.w*0.06>=0&&img.x+img.w*0.94<=1280&&img.y+img.h*0.19>=0&&img.y+img.h*0.81<=720,`off screen at ${img.x},${img.y}`);
  const world=worldOf(decodeURIComponent(img.src));if(world)seen.add(world);}
 assert.deepEqual([...seen].sort(),['#22B8FF','#2EA043','#B44CFF','#D9F23A','#E0314A','#FF7A1A'],'every family colour in turn (brand master v6.3)');
});

test('3.4.8: the emblem turns slowly in zero-G; each wall flips the turn with a small kick; still when motion is reduced',()=>{
 const s=load();const turns=[];
 for(let i=0;i<1500;i++){s.step(33);const img=s.log.images.find(i=>decodeURIComponent(i.src).includes(EMBLEM));if(img)turns.push(img.rot);}
 assert.ok(turns.length>1000,'a turn every frame');
 const steps=turns.slice(1).map((a,i)=>{let d=a-turns[i];if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;return d;}).filter(d=>Math.abs(d)>1e-9);
 const calm=Math.min(...steps.map(Math.abs));
 assert.ok(Math.abs(calm-0.42*0.033)<0.002,'calm speed ~0.42 rad/s (one turn in ~15 s)');
 assert.ok(steps.some(d=>d>0)&&steps.some(d=>d<0),'walls flip the direction');
 assert.ok(Math.max(...steps.map(Math.abs))>calm*1.5,'a hit adds a decaying kick');
 const r=load({reduced:true});r.step(16);r.step(16);r.step(16);
 assert.equal(r.log.rotations.length,0,'no spin with reduced motion');
});

test('Orbit draws Eternal\'s keyhole and six worlds; the mode follows the plugin',()=>{
 const s=load({mode:'orbit'});s.step(40);s.step(40);
 const lock=s.log.images.find(i=>decodeURIComponent(i.src).includes(LOCK));
 assert.ok(lock,'Eternal\'s keyhole family mark');assert.match(decodeURIComponent(lock.src),/<g id="keyhole-frame">/,'the open platinum keyhole');
 assert.ok(Math.abs(lock.w/lock.h-1)<0.01,'drawn at its own shape (square)');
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
 for(const hex of ['#E0314A','#B44CFF','#FF7A1A','#D9F23A','#22B8FF','#2EA043'])assert.ok(srcs.some(src=>worldOf(src)===hex),`the ${hex} emblem is decoded before any wall hit`);
 assert.ok(srcs.some(src=>src.includes(LOCK)),'and Eternal\'s keyhole for Orbit');assert.ok(s.log.decoded>=7);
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
 assert.ok(longest<=16,`no path longer than 16 commands (${longest})`);assert.match(marks,/A 110 34 0 0 1/);assert.match(marks,/A 112\.65 45\.86 -26\.76 0 1/);assert.ok(marks.length<40000,`small (${marks.length} bytes)`);
});

// ---------- 3.4.8: spiced-up corner hits and the 4-corner Eternal Unlock ----------
const seeded=(seed=7)=>{let x=seed;return()=>{x=(x*16807)%2147483647;return(x-1)/2147483646;};};
const emblemOf=s=>s.log.images.find(i=>decodeURIComponent(i.src).includes(EMBLEM));
const centre=img=>[img.x+img.w/2,img.y+img.h/2];
const near=(a,b,eps=1e-6)=>Math.abs(a-b)<=eps;

test('3.4.8 logic: corners are tracked by key; only the fourth unique corner triggers, repeats never count',()=>{
 const c=L.createCorners();
 assert.deepEqual({...c},{tl:false,tr:false,br:false,bl:false});
 assert.equal(L.markCorner(c,'tl'),false);assert.equal(L.markCorner(c,'tl'),false,'a repeat');assert.equal(L.cornerCount(c),1);
 assert.equal(L.markCorner(c,'tr'),false);assert.equal(L.markCorner(c,'tr'),false);assert.equal(L.markCorner(c,'br'),false);
 assert.equal(L.markCorner(c,'nonsense'),false);assert.equal(L.cornerCount(c),3);
 assert.equal(L.markCorner(c,'bl'),true,'4/4 unique');assert.equal(L.markCorner(c,'bl'),false,'never twice');
 L.resetCorners(c);assert.equal(L.cornerCount(c),0);
 // stepBounce names the corner it hit.
 const tl={x:110,y:80,vx:-1,vy:-1,width:1000,height:800,hx:100,hy:70,colour:0,corners:0};assert.equal(L.stepBounce(tl,0.1,200).key,'tl');
 const br={x:890,y:720,vx:1,vy:1,width:1000,height:800,hx:100,hy:70,colour:0,corners:0};assert.equal(L.stepBounce(br,0.1,200).key,'br');
 const wall={x:104,y:400,vx:-1,vy:0,width:1000,height:800,hx:100,hy:70,colour:0,corners:0};assert.equal(L.stepBounce(wall,0.1,100).key,null);
 const tr={x:880,y:90,width:1000,height:800,hx:100,hy:70,colour:5,corners:0};const ev=L.previewCorner(tr);
 assert.deepEqual([ev.corner,ev.key,ev.colour,tr.colour],[true,'tr','#E0314A',0],'the preview: a corner where the emblem is');
 assert.equal(L.previewCorner(tr,'bl').key,'bl');
 assert.deepEqual({...L.beaconAt('tl',1280,720)},{x:18,y:18});assert.deepEqual({...L.beaconAt('br',1280,720)},{x:1262,y:702});
 assert.deepEqual({...L.beaconAt('tr',1280,720)},{x:1262,y:18});assert.deepEqual({...L.beaconAt('bl',1280,720)},{x:18,y:702});
});

test('3.4.8 logic: the double shockwave, the rebound spray (drag, fade), particle and ring caps',()=>{
 const [inner,outer]=L.CORNER_RINGS;
 assert.deepEqual([inner.color,inner.dur,inner.maxR,inner.width,inner.delay],['#E8EEF5',680,92,2.2,0]);
 assert.deepEqual([outer.color,outer.dur,outer.maxR,outer.width,outer.delay],[null,1120,158,2.4,90]);
 assert.equal(L.rippleAt(-1,true,outer),null,'not before it is born');assert.equal(L.rippleAt(1120,true,outer),null);
 const out={};assert.equal(L.rippleAt(560,true,outer,out),out,'fills the given object');assert.ok(out.radius>6&&out.radius<6+158&&near(out.width,2.4*0.75));
 assert.deepEqual({...L.rippleAt(260,false)},{radius:6+44*(1-Math.pow(0.5,3)),alpha:0.5*0.55,width:1.5},'a wall ring as before');
 const list=[],vx=-0.6,vy=0.8;L.cornerSpray(list,100,100,vx,vy,'#B44CFF',0,seeded());
 assert.equal(list.length,16);const dir=Math.atan2(vy,vx);
 for(const p of list){const a=Math.atan2(p.vy,p.vx),sp=Math.hypot(p.vx,p.vy);let d=a-dir;if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;
  assert.ok(Math.abs(d)<=0.72+1e-9,'inward along the rebound');assert.ok(sp>=110&&sp<=330);assert.ok(p.r>=1&&p.r<=2.35);assert.ok(p.life>=680&&p.life<=1100);}
 assert.deepEqual([...new Set(list.map(p=>p.colour))].sort(),['#B44CFF','#E0314A','#E8EEF5']);
 const p=list[0],v0=Math.hypot(p.vx,p.vy);L.stepParticles(list,1/60,16,L.SPARK.DRAG);assert.ok(near(Math.hypot(p.vx,p.vy),v0*0.94),'drag 0.94 per 60th');
 L.stepParticles(list,0.5,500,L.SPARK.DRAG);assert.ok(near(Math.hypot(p.vx,p.vy),v0*0.94*Math.pow(0.94,30)));
 assert.ok(L.particleAlpha({born:0,life:1000},500)===0.5);L.stepParticles(list,0.016,1101,0.94);assert.equal(list.length,0,'gone after their life');
 const many=[];for(let i=0;i<40;i++)L.cornerSpray(many,0,0,1,0,'#fff',i,seeded(i+1));assert.equal(many.length,L.CAPS.SPARKS,'sparks capped');assert.equal(many.at(-1).born,39,'the oldest go first');
 L.blastSparks(many,0,0,10,99,seeded());assert.equal(many.length,L.CAPS.SPARKS);
 const sh=[];L.shardBurst(sh,0,0,20,0,seeded());assert.equal(sh.length,30);L.shardBurst(sh,0,0,20,1,seeded());assert.equal(sh.length,30,'shards capped at 30');
 assert.deepEqual([...new Set(sh.map(s=>s.colour))].sort(),['#D6DCE4','#E0314A','#F1F5FB','#FF4FB4']);
 const s0=sh[0],sv=Math.hypot(s0.vx,s0.vy),r0=s0.rot;L.stepParticles(sh,1/60,2,L.SHARD.DRAG);assert.ok(near(Math.hypot(s0.vx,s0.vy),sv*0.95));assert.notEqual(s0.rot,r0,'they spin');
 assert.equal(L.BLAST_SPARKS.N,54);assert.equal(L.BLAST_RINGS.length,8);assert.deepEqual([...L.BLAST_RINGS.slice(0,6).map(r=>r.color)],[...L.FAMILY]);
 assert.deepEqual([...L.BLAST_RINGS.slice(6).map(r=>r.color)],['#FFFFFF','#FF4FB4']);assert.ok(L.BLAST_RINGS.every((r,i)=>r.delay===i*60),'staggered');
 const rings=[];for(let i=0;i<50;i++)L.pushCapped(rings,i,L.CAPS.RIPPLES);assert.equal(rings.length,32);
});

test('3.4.8 logic: the Eternal Unlock timeline (6.8 s) and its phase boundaries',()=>{
 const at=ms=>L.unlockAt(ms);
 assert.equal(L.UNLOCK.DUR,6800);
 const stages=[[0,'glide'],[1099,'glide'],[1100,'keyhole'],[1649,'keyhole'],[1650,'key'],[2549,'key'],[2550,'turn'],[3649,'turn'],[3650,'spin'],[5049,'spin'],[5050,'blast'],[5189,'blast'],[5190,'rebirth'],[6799,'rebirth'],[6800,'done']];
 for(const [ms,stage] of stages)assert.equal(at(ms).stage,stage,`${ms} ms`);
 // 0 to 1.15 s: glide (cubic ease-in-out), spin, crossfade into the lock.
 const z=at(0);assert.deepEqual([z.glide,z.spin,z.emblem,z.lock,z.beams],[0,0,1,0,0],'frame 1: exactly where the bounce left it');
 assert.ok(near(at(575).glide,0.5));assert.ok(at(100).glide<0.01,'eases in');assert.equal(at(1150).glide,1);assert.equal(at(1150).emblem,0);assert.equal(at(1150).lock,1);
 // 1.10 to 1.65 s: keyhole.
 assert.equal(at(1100).keyhole,0);assert.ok(at(1400).keyhole>0&&at(1400).keyhole<1);assert.equal(at(1650).keyhole,1);
 // 1.65 to 2.45 s: the key, 1.58x to 1x, shaft into the slot.
 assert.deepEqual([at(1650).keyScale,at(1650).keyDepth,at(1650).keyAlpha],[1.58,0,0]);
 assert.equal(at(2450).keyScale,1);assert.equal(at(2450).keyDepth,1,'collar flush');assert.equal(at(3000).keyDepth,1,'and stays seated');
 // 2.55 to 3.65 s: 90 degrees to the left, held.
 assert.ok(Object.is(at(2550).turn,-0)||at(2550).turn===0);assert.ok(near(at(3100).turn,-Math.PI/4));assert.equal(at(3650).turn,-Math.PI/2);assert.equal(at(4800).turn,-Math.PI/2);
 // 3.65 to 5.05 s: spin-up, trails, overload from 4.15 s, tremor from 4.55 s.
 assert.ok(near(at(3650).orbitPhase,3.65*1.6));assert.ok(near(at(5049.999).orbitPhase,5.05*1.6+7.2,1e-3));assert.ok(near(at(4350).orbitPhase,4.35*1.6+7.2*Math.pow(0.5,2.4)));
 assert.ok(at(4900).omega>at(4000).omega&&at(4000).omega>at(3000).omega,'accelerates');
 assert.equal(at(3649).trail,0);assert.ok(at(4200).trail>0);
 assert.equal(at(4150).overload,0);assert.ok(at(4600).overload>0&&at(4600).overload<at(5000).overload);
 assert.equal(at(4549).tremor,0);assert.ok(at(4800).tremor>0);assert.equal(at(5050).tremor,0);
 const t=L.tremorAt(4800,1,4);assert.ok(Math.abs(t.x)<=4&&Math.abs(t.y)<=4);assert.ok(L.tremorAt(4800,0,4).x===0&&L.tremorAt(4800,0,4).y===0);
 // 5.05 s: explosion and its 0.48 s flash.
 assert.equal(at(5049).exploded,false);assert.equal(at(5050).exploded,true);assert.equal(at(5050).flash,1);assert.ok(near(at(5290).flash,0.5));assert.equal(at(5530).flash,0);
 assert.equal(at(5050).trail,0);assert.equal(at(5050).overload,0);
 // 5.19 to 6.80 s: rebirth with a gentle overshoot into the exact size.
 assert.equal(at(5189).rebirthScale,0);assert.equal(at(5190).rebirthScale,0);assert.equal(at(6800).rebirthScale,1);
 const peak=Math.max(...Array.from({length:160},(_,i)=>at(5190+i*10).rebirthScale));assert.ok(peak>1&&peak<1.1,`a gentle spring (${peak})`);
 // The reborn emblem's turn ends at the bounce's own rate at spinBoost 1.4 (no jump at the handoff).
 const rate=(L.rebirthRot(1,1)-L.rebirthRot(0.999,1))/(0.001*1.61);assert.ok(Math.abs(rate-(0.42+1.4*0.65))<0.01,`rate ${rate}`);
 assert.equal(L.rebirthRot(0,1),0);assert.equal(L.rebirthRot(1,-1),-L.rebirthRot(1,1));
 const o={};assert.equal(L.unlockAt(100,o),o,'fills the given object (nothing new per frame)');
 const w=[];assert.equal(L.worldsAt(1,w),w);const w0=w[0];L.worldsAt(2,w);assert.equal(w[0],w0,'world objects reused');assert.equal(w.length,6);
 const orbit=L.orbitWorlds(0.3/(2*Math.PI)*42,42);L.worldsAt(0.3).forEach((x,i)=>{assert.ok(near(x.t,orbit[i].t,1e-9),'the same worlds as Orbit');assert.equal(x.colour,orbit[i].colour);});
});

test('3.4.8 page: a corner hit rings two staggered rings (the second not before it is born), sprays sparks, lights the halo',()=>{
 const s=load({seed:11});s.step(16);
 assert.equal(s.api.cornerHit('tl'),true);s.step(16);
 const snap=s.api.snapshot();assert.equal(snap.sparks,16);assert.equal(snap.corners,1);assert.deepEqual({...snap.cornersHit},{tl:true,tr:false,br:false,bl:false});
 assert.ok(s.log.strokes.some(x=>x.style==='#E8EEF5'),'the white-platinum ring at once');
 const family=L.FAMILY[snap.bounce.colour];assert.ok(!s.log.strokes.some(x=>x.style===family),'the family ring waits 90 ms');
 assert.ok(s.log.gradients>0,'the halo');
 s.step(16);s.step(16);s.step(16);s.step(16);s.step(16);s.step(16);
 assert.ok(s.log.strokes.some(x=>x.style===family),'then the family ring');
 assert.equal(s.api.snapshot().beacons,1,'a beacon for the hit corner');
 for(let i=0;i<80;i++)s.step(16);assert.equal(s.api.snapshot().sparks,0,'the sparks fade away');
});

test('3.4.8 page: four unique corners start the unlock (repeats do not); zero jump on frame 1; the bounce holds still',()=>{
 const s=load({seed:11});s.step(16);
 for(const key of ['tl','tl','tr','tr','br']){s.api.cornerHit(key);s.step(16);s.step(16);}
 let snap=s.api.snapshot();assert.equal(snap.corners,3,'repeats do not count');assert.equal(snap.unlock,null);assert.equal(snap.beacons,3);
 s.api.cornerHit('bl');s.step(16);
 const hit=emblemOf(s);snap=s.api.snapshot();assert.ok(snap.unlock,'4/4: the unlock is armed');assert.equal(snap.corners,4);
 assert.deepEqual([snap.unlock.fromX,snap.unlock.fromY,snap.unlock.fromRot],[snap.bounce.x,snap.bounce.y,snap.bounce.rot]);
 assert.ok(near(centre(hit)[0],snap.bounce.x,1e-9)&&near(centre(hit)[1],snap.bounce.y,1e-9));
 s.step(16);
 const first=emblemOf(s),u=s.api.snapshot().unlock;assert.equal(u.t,0);assert.equal(u.stage,'glide');
 assert.ok(near(centre(first)[0],u.fromX,1e-9)&&near(centre(first)[1],u.fromY,1e-9),'frame 1 draws the emblem at fromX/fromY');assert.equal(first.rot,u.fromRot,'and fromRot');assert.equal(first.w,hit.w,'at the same size');
 assert.equal(s.api.cornerHit('tl'),false,'no hits while it plays');
 const held=s.api.snapshot().bounce;for(let i=0;i<60;i++)s.step(16);
 const still=s.api.snapshot();assert.deepEqual([still.bounce.x,still.bounce.y],[held.x,held.y],'the bounce does not move');assert.equal(still.corners,4);
 assert.ok(s.log.images.some(i=>decodeURIComponent(i.src).includes(LOCK)),'Eternal\'s lock materialises');
});

test('3.4.8 page: the finale explodes at 5.05 s and hands off to Bounce at 6.8 s at the centre, spinBoost 1.4, 0/4, no beacons',()=>{
 const s=load({seed:11});s.step(16);
 for(const key of ['tl','tr','br','bl']){s.api.cornerHit(key);s.step(16);}
 s.step(16);const fromRot=s.api.snapshot().unlock.fromRot;
 const seen=new Set();let beaconsAfterGlide=0,blast=null,lastRot=null,handoff=null,composites;
 for(let i=0;i<500&&!handoff;i++){
  s.step(16);const snap=s.api.snapshot();
  if(snap.unlock){seen.add(snap.unlock.stage);if(snap.unlock.t>1150)beaconsAfterGlide+=snap.beacons;
   if(!blast&&snap.unlock.t>=5050)blast={...snap};const img=emblemOf(s);if(img&&snap.unlock.t>=5190)lastRot=img.rot;}
  else handoff={snap,img:emblemOf(s)};
 }
 assert.deepEqual([...seen],['glide','keyhole','key','turn','spin','blast','rebirth']);
 assert.equal(beaconsAfterGlide,0,'the beacons dissolve into the beams');
 assert.equal(blast.shards,30,'30 shards');assert.ok(blast.sparks>=54&&blast.sparks<=L.CAPS.SPARKS,'54 stardust sparks (capped)');assert.ok(blast.ripples>=7);
 assert.ok(handoff,'it ends');const {snap,img}=handoff;
 assert.deepEqual([snap.bounce.x,snap.bounce.y],[640,720*0.48],'at (cx, cy)');assert.equal(snap.bounce.spinBoost,1.4);
 assert.equal(snap.corners,0,'cornersHit reset');assert.deepEqual({...snap.cornersHit},{tl:false,tr:false,br:false,bl:false});assert.equal(snap.beacons,0,'no beacon stays');
 assert.ok(near(centre(img)[0],640,1e-9)&&near(centre(img)[1],345.6,1e-9),'drawn there');assert.ok(Math.abs(img.rot-lastRot)<0.06,'the turn carries on without a jump');
 assert.equal(worldOf(decodeURIComponent(img.src)),'#E0314A','Core reborn in crimson');
 assert.notEqual(img.rot,fromRot);
 s.step(16);const next=s.api.snapshot().bounce;assert.ok(Math.hypot(next.x-640,next.y-345.6)>0,'and bounces on');assert.ok(next.spinBoost<1.4);
 // After the handoff the corners count again from zero.
 s.api.cornerHit('tl');s.step(16);assert.equal(s.api.snapshot().corners,1);
});

test('3.4.8 page: mode change, hiding, dimming and leaving cancel the unlock and reset the corners',()=>{
 const arm=s=>{s.step(16);for(const key of ['tl','tr','br','bl']){s.api.cornerHit(key);s.step(16);}for(let i=0;i<40;i++)s.step(16);assert.ok(s.api.snapshot().unlock);};
 let s=load({seed:11});arm(s);s.api.update({mode:'orbit'});s.step(16);assert.equal(s.api.snapshot().unlock,null);assert.equal(s.api.snapshot().corners,0);
 assert.equal(s.api.cornerHit('tl'),false,'no corners in Orbit');
 s=load({seed:11});arm(s);s.doc.hidden=true;s.docEvents.visibilitychange();assert.equal(s.api.snapshot().unlock,null);assert.equal(s.api.snapshot().corners,0);
 s.doc.hidden=false;s.docEvents.visibilitychange();s.step(16);assert.ok(emblemOf(s),'back to Bounce');
 s=load({seed:11});s.step(16);s.api.cornerHit('tl');s.step(16);s.api.cornerHit('tr');s.step(16);assert.equal(s.api.snapshot().corners,2);
 // 3.4.16: dimming keeps the corners hit today (kept for the whole day); their beacons have faded by then.
 s.step(10*60e3+5000);assert.equal(s.api.snapshot().corners,2,'dimming keeps today\'s corners');assert.equal(s.api.snapshot().beacons,0);
 assert.equal(s.api.cornerHit('tl'),false,'and counts none while dimmed');
 s=load({seed:11});arm(s);s.step(10*60e3);assert.equal(s.api.snapshot().unlock,null,'dimming ends the unlock');
 s=load({seed:11});arm(s);s.events.pagehide();assert.equal(s.api.snapshot().unlock,null);assert.equal(s.api.snapshot().corners,0);
 s=load({seed:11});arm(s);s.events.resize();assert.equal(s.api.snapshot().unlock,null,'a resize too');
});

test('3.4.8 page: reduced motion skips it all (no rings, sparks, beacons, halo turn or unlock)',()=>{
 const s=load({reduced:true,seed:11});s.step(16);
 for(const key of ['tl','tr','br','bl']){s.api.cornerHit(key);s.step(16);}
 for(let i=0;i<30;i++)s.step(16);
 const snap=s.api.snapshot();assert.deepEqual([snap.corners,snap.sparks,snap.shards,snap.ripples,snap.beacons,snap.unlock],[0,0,0,0,0,null]);
 assert.equal(s.log.rotations.length,0,'nothing turns');assert.equal(s.log.composites.size,0);
});

test('3.4.8 page: nothing new per frame while the unlock plays beyond its particles; particles stay capped',()=>{
 const s=load({seed:11});s.step(16);for(const key of ['tl','tr','br','bl']){s.api.cornerHit(key);s.step(16);}
 const made=s.log.made.length;let grads=null,maxSparks=0,maxShards=0,maxRipples=0;
 for(let i=0;i<440;i++){s.step(16);const snap=s.api.snapshot();if(i===10)grads=s.log.gradients;maxSparks=Math.max(maxSparks,snap.sparks);maxShards=Math.max(maxShards,snap.shards);maxRipples=Math.max(maxRipples,snap.ripples);}
 assert.equal(s.log.made.length,made,'no new image (the lock and the crimson emblem are decoded up front)');
 assert.ok(s.log.gradients-grads<=4,`gradients are made once (${s.log.gradients-grads} more)`);
 assert.ok(maxSparks<=L.CAPS.SPARKS&&maxShards<=L.CAPS.SHARDS&&maxRipples<=L.CAPS.RIPPLES);
 assert.ok(s.log.composites.has('lighter'),'beams, trails and the overload glow add light');
 const main=read('main.js'),bounce=main.slice(main.indexOf('function drawBounce'),main.indexOf('function drawOrbit'));
 assert.doesNotMatch(bounce,/createRadialGradient\(|createLinearGradient\(/,'no gradient made in the frame paths');
});

test('3.4.8: corner beacons fade a minute after the last corner hit and come back with the next one, still counted', () => {
 const s=load();s.step(16);
 s.api.cornerHit('tl');s.step(16);s.step(16);
 assert.equal(s.api.snapshot().beacons,1,'the hit corner shows its beacon');
 for(let i=0;i<62;i++)s.step(1000);
 assert.equal(s.api.snapshot().beacons,0,'gone after a minute and the fade');
 assert.equal(s.api.snapshot().corners,1,'the corner still counts');
 s.api.cornerHit('tr');s.step(16);s.step(16);
 assert.equal(s.api.snapshot().beacons,2,'both beacons back with the next corner');
});

// 3.4.16 (owner: corner hits are saved for the whole day): recordCorner is pure; the page keeps the set in localStorage.
test('3.4.16 corners: the same day keeps them, a repeat changes nothing, the unlock and a new day start over',()=>{
 const day='2026-12-06';
 let r=L.recordCorner(null,day,'tl');assert.deepEqual([r.unlock,r.added],[false,true]);
 r=L.recordCorner(r.state,day,'tr');assert.equal(L.cornerCount(r.state.corners),2,'same-day persistence');
 const saved=L.parseCornerStore(JSON.stringify(r.state));assert.equal(L.cornerCount(L.cornersFor(saved,day)),2,'survives a restart (stored and read back)');
 const again=L.recordCorner(saved,day,'tr');assert.deepEqual([again.unlock,again.added,L.cornerCount(again.state.corners)],[false,false,2],'a duplicate hit');
 r=L.recordCorner(again.state,day,'br');r=L.recordCorner(r.state,day,'bl');
 assert.equal(r.unlock,true,'the fourth unique corner unlocks');assert.equal(L.cornerCount(r.state.corners),0,'and the set starts over');
 const kept=L.recordCorner(null,day,'tl').state;
 const tomorrow=L.recordCorner(kept,'2026-12-07','tr');assert.deepEqual({...tomorrow.state.corners},{tl:false,tr:true,br:false,bl:false},'a new day starts over');
 assert.equal(L.cornerCount(L.cornersFor(kept,'2026-12-07')),0);
 assert.equal(L.localDay(new Date(2026,11,6,23,59)),'2026-12-06');assert.equal(L.parseCornerStore('nonsense'),null);
 assert.equal(L.recordCorner(kept,day,'nonsense').added,false);
});
test('3.4.16 page: corners hit today are known when the screensaver starts again, shown briefly, then fade',()=>{
 const store=new Map();
 let s=load({seed:11,store});s.step(16);s.api.cornerHit('tl');s.step(16);s.api.cornerHit('br');s.step(16);assert.equal(s.api.snapshot().corners,2);
 s.events.pagehide();
 s=load({seed:11,store});s.step(16);
 assert.deepEqual({...s.api.snapshot().cornersHit},{tl:true,tr:false,br:true,bl:false},'known at the next start');
 assert.equal(s.api.snapshot().beacons,2,'shown at start');
 s.step(L.BEACON_START_MS+L.BEACON_FADE_MS+500);assert.equal(s.api.snapshot().beacons,0,'then faded');assert.equal(s.api.snapshot().corners,2,'still counted');
 s.api.cornerHit('tr');s.step(16);s.api.cornerHit('bl');s.step(16);for(let i=0;i<20;i++)s.step(16);assert.ok(s.api.snapshot().unlock,'the fourth corner across sessions unlocks');
 assert.equal(L.cornerCount(L.parseCornerStore(store.get(L.CORNER_STORE_KEY)).corners),0,'the stored set starts over at the unlock');
});
