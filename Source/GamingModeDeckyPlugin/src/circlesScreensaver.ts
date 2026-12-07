import { DFL } from "./decky";
import { call } from "./controlBackend";
import { applyStarfieldDefault, createScreensaverControl } from "./coreScreensaverDefault";
import { saverModeSetting, saverCards, readCardSources } from "./coreSaverCards";
import { coreLookCopy } from "./coreLookLocale";
import { tourRunning, saverAction, nudgeActivity } from "./coreTourGuard";
// Core Starfield (Mark III) replaces Playhub Circles in the same uioverride folder. The
// screensaver list shows this id as its name; the old name is renamed in place.
const MODE="Core Starfield",LEGACY="Playhub Circles";
// The clock the screensaver copies. [data-core-clock] is the mark main.py's top-bar runtime puts on the clock it found,
// on either Steam client (DECKY-4.md); the hashed class is stable Steam's clock and stays as the fallback.
export const SCREENSAVER_CLOCK_SELECTOR='#header [data-decky-weather-clock], #header [data-playhub-clock-left], [data-core-clock], #header ._1HhLUvHH6BZLIOyOE80TVh';
// The top bar's date badge also holds Core's weather (.core-clock-weather) since 3.4.6, so its textContent reads
// "Sat, Dec 552°" on the screensaver. Only the date part is copied; the weather has its own line there.
export function screensaverDateText(badge:Element|null|undefined):string|undefined{
 if(!badge)return undefined;
 const part=badge.querySelector?.('.core-clock-date');
 const raw=part?part.textContent??'':[...badge.childNodes].filter(node=>node.nodeType===3).map(node=>node.textContent).join('');
 const text=raw.replace(/\s+/g,' ').trim();
 return text?text.replace(/(^|\s)(\p{L})/gu,(_,space,letter)=>space+letter.toLocaleUpperCase()):undefined;
}
// Eternal Core: the Look section's "Use Core Starfield as screensaver" switch (coreScreensaverDefault.ts).
let currentSettingsStore:any;
export const coreScreensaverControl=createScreensaverControl(()=>currentSettingsStore);
export const screensaverSettingsStore=()=>currentSettingsStore;
// 3.4.20 (X4): whether a screensaver is up now (Steam's own answer), for the UI Tour's capture probe; undefined unknown.
let currentService:any;
export async function screensaverActive():Promise<boolean|undefined>{
 try{if(!currentService)return undefined;return !!(await currentService.GetActiveState({})).Body().active();}catch{return undefined;}
}
// 3.4.21 (Y9, tour 3.4.20 39-41: "woken, still up after 2.5 s"): how Steam itself ends a screensaver. Its screensaver
// browser view blocks input (SetBlockInput) and, on blocked input, calls Screensaver.ForceScreensaver({ enabled: false })
// (steamui ui.js, the screensaver view's input-blocked handler); the Customization page's Preview calls it with true.
// A pointer nudge through SendInput is not input that view sees, so the 3.4.20 refusal (a nudge) left it up. Answers
// whether Steam took the call.
export async function dismissScreensaver():Promise<boolean>{
 try{if(typeof currentService?.ForceScreensaver!=="function")return false;await currentService.ForceScreensaver({enabled:false});return true;}catch{return false;}
}
// 3.4.21 (Y9): Steam's own client-setting writer (the function its settings hook calls: serialises { key: value } and
// hands it to SteamClient.Settings.SetSetting). The settings store has no setter method of its own, so the tour's hold
// (coreTourAwake.ts) writes through this.
let currentSettingWriter:((key:string,value:unknown)=>unknown)|undefined;
export const clientSettingWriter=()=>currentSettingWriter;
export function isSettingWriter(value:any):boolean{
 try{return typeof value==="function"&&value.length===2&&/Settings\.SetSetting\(/.test(Function.prototype.toString.call(value));}catch{return false;}
}
function documents():Document[]{
 const docs=[document];
 const add=(value:any)=>{try{if(value?.document&&!docs.includes(value.document))docs.push(value.document);}catch{}};
 const store=(DFL as any).Router?.WindowStore;
 for(const item of [store?.GamepadUIMainWindowInstance,...(store?.SteamUIWindows||[])]){
  add(item);add(item?.window);add(item?.m_Window);add(item?.BrowserWindow);add(item?.m_BrowserWindow);
 }
 return docs;
}
export function installCirclesScreensaver(locale:()=>string){
 const ui=DFL as any;
 // b3/rV are today's webpack export names (stable Steam, Decky 3). The ES-module client renames
 // everything, so the same objects are also looked up by what they do; neither found = no Starfield.
 const service=ui.findModule((m:any)=>typeof m?.b3?.GetLocalScreensavers==="function")?.b3
  ??ui.findModuleExport((v:any)=>typeof v?.GetLocalScreensavers==="function"&&typeof v?.GetActiveState==="function");
 const settingsStore=ui.findModule((m:any)=>m?.rV?.clientSettings&&typeof m?.qt==="function")?.rV
  ??ui.findModuleExport((v:any)=>v?.clientSettings&&typeof v.clientSettings==="object"&&"screensaver_current_id" in v.clientSettings);
 currentSettingsStore=settingsStore;
 currentService=service;
 // 3.4.21 (Y9): the writer beside the store (today's webpack name qt), else any export that is Steam's setting writer.
 try{const module=ui.findModule((m:any)=>m?.rV?.clientSettings&&typeof m?.qt==="function");currentSettingWriter=isSettingWriter(module?.qt)?module.qt
  :(Object.values(module??{}).find(isSettingWriter) as any)??ui.findModuleExport?.((v:any)=>isSettingWriter(v));}catch{currentSettingWriter=undefined;}
 let disposed=false,busy=false,restore=()=>{};
 async function register(){
  const result=await call<[],{ok:boolean}>("install_circles_screensaver");if(disposed||!result.ok||!service)return;
          try{
              const response=await fetch("https://steamloopback.host/custom_fonts/clientui.uifont?MotivaSans-Medium");
              if(response.ok){const bytes=new Uint8Array(await response.arrayBuffer());let binary="";for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));await call.bind(null,"cache_circles_font")(btoa(binary));}
          }catch(error){console.debug("Screensaver font",error);}

  let client:any;ui.findModule((module:any)=>{try{client=Object.values(module||{}).find((v:any)=>typeof v?.getQueryCache==="function"&&typeof v?.setQueryData==="function");}catch{}return Boolean(client);});
  if(!client)return;
  const key=["settings","getscreensavers"];
  const rename=(from:string,to:string)=>{const data=client.getQueryData(key);if(Array.isArray(data)&&data.some((entry:any)=>entry.strID===from))client.setQueryData(key,data.map((entry:any)=>entry.strID===from?{...entry,strID:to}:entry));};
  const decorate=()=>{
   const data=client.getQueryData(key);
   if(Array.isArray(data)&&data.some((entry:any)=>entry.strID==="uioverride-playhub-circles"))rename("uioverride-playhub-circles",MODE);
   else if(Array.isArray(data)&&data.some((entry:any)=>entry.strID===LEGACY))rename(LEGACY,MODE);
   else if(!Array.isArray(data)||!data.some((entry:any)=>entry.strID===MODE))client.setQueryData(key,[...(Array.isArray(data)?data:[{strID:"steam-gameslideshow",strURL:"steam-gameslideshow.steamscreensavers.host"},{strID:"steam-bouncinglogo",strURL:"steam-bouncinglogo.steamscreensavers.host"}]),{strID:MODE,strURL:"uioverride-playhub-circles.steamscreensavers.host"}]);
  };
  const unsubscribe=client.getQueryCache().subscribe((event:any)=>{if(JSON.stringify(event?.query?.queryKey)===JSON.stringify(key))decorate();});
  restore=()=>{unsubscribe();rename(MODE,"uioverride-playhub-circles");};
  decorate();void client.invalidateQueries({queryKey:key});
  // One-time default: Steam's slideshow (or no choice) becomes Core Starfield, once; never over a later choice.
  try{const result=applyStarfieldDefault(settingsStore,window.localStorage);if(result!=="already-applied")console.info(`[Core] Starfield screensaver default: ${result}`);}catch(error){console.debug("Core Starfield default",error);}
 }
 // When the saver ends, Steam's UI returns directly (no wake beat: see tick()).
 let wasActive=false;
 async function tick(){
  if(disposed||busy)return;
  // 3.4.20 (X4, tour 3.4.19: the screensaver covered every capture from 49 on): while a UI Tour runs, any screensaver
  // that comes up (Core's or Steam's) is refused: it is woken at once (real input through the agent, coreTourGuard.ts)
  // and gets no state, so Core's never draws over the page being captured.
  const touring=tourRunning(Date.now());
  if(!touring&&settingsStore?.clientSettings?.screensaver_current_id!==MODE)return;
  if(touring&&!service)return;
  busy=true;
  try{
   const active=(await service.GetActiveState({})).Body().active();
   if(saverAction(active,touring)==="refuse"){wasActive=false;console.info("[Core] Screensaver refused: a UI Tour is running");await refuse();return;}
   if(touring)return;
   if(!active){
    // 3.4.10: no wake beat after the saver. It could only start once Steam had already shown the UI (this tick
    // polls), so it played UI, logo, UI; the saver itself is the brand moment.
    if(wasActive)wasActive=false;
    return;
   }
   wasActive=true;
   let weather:any;
   for(const doc of documents()){weather=(doc.defaultView as any)?.__deckyWeatherTopbarState;if(weather)break;}
            let header:any,clockText:string|undefined,dateText:string|undefined;
            for(const doc of documents()){
                const clock=doc.querySelector<HTMLElement>(SCREENSAVER_CLOCK_SELECTOR);
                if(!clock)continue;
                const style=doc.defaultView!.getComputedStyle(clock),rect=clock.getBoundingClientRect();
                const copy=(element:Element|null|undefined,keys:string[])=>element?Object.fromEntries(keys.map(key=>[key,doc.defaultView!.getComputedStyle(element)[key as any]])):{};
                const date=doc.getElementById('playhub-topbar-date'),badge=doc.getElementById('decky-weather-topbar-badge');
                header={style:{fontFamily:style.fontFamily,fontSize:style.fontSize,fontWeight:style.fontWeight,lineHeight:style.lineHeight,letterSpacing:style.letterSpacing,padding:'0px',top:'4vh',left:'4vw'},dateStyle:copy(date,['marginLeft','marginRight','fontSize','fontWeight','lineHeight']),weatherStyle:copy(badge,['marginLeft','gap','fontSize','fontWeight','lineHeight']),iconStyle:copy(badge?.querySelector('.decky-weather-topbar-icon'),['fontSize','width','height','transform'])};
                clockText=[...clock.childNodes].filter(node=>node.nodeType===3).map(node=>node.textContent).join('').trim();
                dateText=screensaverDateText(date);break;
            }

   const look=coreLookCopy(locale());
   let cards:unknown[]=[];
   try{cards=saverCards(readCardSources(window),{nowPlaying:look.nowPlaying,jarvis:look.jarvis,recentGame:look.recentGame});}catch(error){console.debug("Core Starfield cards",error);}
   await call("sync_circles_screensaver",{locale:locale(),header,clockText,dateText,weatherIcon:weather?.enabled?weather.iconText:"",weatherTemp:weather?.enabled?weather.tempText:"",weatherText:weather?.enabled?(weather.conditionText??weather.description??""):"",
    mode:saverModeSetting.get(),cards});
  }catch(error){console.debug("Core Starfield",error);}finally{busy=false;}
 }
 // 3.4.21 (Y9): a refusal ends the screensaver the way Steam does (dismissScreensaver), then nudges real input so the
 // idle count restarts too.
 async function refuse(){await dismissScreensaver();await nudgeActivity((dx,dy,buttons)=>call("core_pointer_input",dx,dy,buttons));}
 // 3.4.21 (Y9): while a tour runs, a screensaver is refused the moment Steam says it started (its own notification),
 // not at the next 1.5 s tick, so no capture lands in between.
 let unregister=()=>{};
 try{
  const handle=service?.RegisterForNotifyActiveStateChanged?.((message:any)=>{
   try{if(message?.Body?.()?.active?.()&&tourRunning(Date.now())){console.info("[Core] Screensaver refused at start: a UI Tour is running");void refuse();}}catch{}
   return 1;
  });
  if(handle&&typeof handle.unregister==="function")unregister=()=>{try{handle.unregister();}catch{}};
 }catch{}
 void register().catch(error=>console.warn("Core Starfield registration",error));
 const timer=window.setInterval(tick,1500);
 return()=>{disposed=true;window.clearInterval(timer);unregister();restore();currentSettingsStore=undefined;currentService=undefined;currentSettingWriter=undefined;};
}
