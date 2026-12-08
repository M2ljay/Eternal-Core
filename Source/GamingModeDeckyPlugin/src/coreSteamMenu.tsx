// SPDX-License-Identifier: MIT. Playhub, Copyright (c) 2026 LoZazaMastro.
// Core's entries in Steam's main menu (Awesome Mix, the in-game walkthrough row, the hidden Friends & Chat).
// Until Mark IV (docs/eternal/STEAM-ONLY.md) this lived in StoreDigitalPortal.tsx beside the Digital stores route.
import {SP_REACT as React} from "./decky";
import {registerSteamMenu,reclaimSteamMenu} from "./steamMenuRegistry";
import {TbMusic} from "react-icons/tb";
import {coreSteamMenuEntries,AWESOME_MIX_PLUGIN,type CoreMenuEntry} from "./coreMenuEntries";
import {corePluginGlyph} from "./corePluginLogos";
import {coreUiSetting} from "./coreUiSetting";
import {TbBrandYoutube} from "react-icons/tb";
import {gameColumnReady,installCoreInGame} from "./coreInGameRuntime";
// Eternal Core: the Awesome Mix entry shows Core's awesome-mix mark (corePluginLogos.ts), single colour like Steam's own
// menu icons; Steam's music note only if the mark is missing.
export function AwesomeMixMenuIcon(){const glyph=corePluginGlyph(AWESOME_MIX_PLUGIN);return glyph
 ?<span aria-hidden="true" style={{display:"flex",width:"1em",height:"1em"}} dangerouslySetInnerHTML={{__html:glyph.replace("<svg ",'<svg width="100%" height="100%" ')}}/>
 :<span style={{display:"flex",width:"1em",height:"1em"}}><TbMusic style={{width:"100%",height:"100%"}}/></span>;}
// Eternal Core (Core UI phase 1, docs/eternal/CORE-UI.md): the Steam menu gets Awesome Mix, only while Decky has that
// plugin loaded; checked at start, on Decky's plugin updates and every 5 seconds.
type MenuRegistration={entry:CoreMenuEntry;remove:()=>void};
export function syncCoreSteamMenu(current:Map<string,MenuRegistration>,wanted:CoreMenuEntry[],register:(entry:CoreMenuEntry)=>()=>void){
 const ids=new Set(wanted.map(entry=>entry.id));
 for(const[id,item]of current)if(!ids.has(id)){current.delete(id);try{item.remove();}catch{}}
 for(const entry of wanted){const prior=current.get(entry.id);if(prior&&prior.entry.label===entry.label&&prior.entry.route===entry.route)continue;current.set(entry.id,{entry,remove:register(entry)});if(prior)try{prior.remove();}catch{}}
}
export function installCoreSteamMenu(locale:()=>string=()=>navigator.language){
 const menu=new Map<string,MenuRegistration>();
 // 3.3.17: the walkthrough row (only while a game runs) shows a single-colour play mark like Steam's own menu icons.
 // In-game: the navigation-column Walkthrough is only the fallback; once the game's own column carries it (coreGameColumn.ts)
 // it is left out there.
 const register=(entry:CoreMenuEntry)=>registerSteamMenu({...entry,...(entry.after?{when:()=>!gameColumnReady()}:{}),icon:entry.hide?null:entry.after?<span style={{display:"flex",width:"1em",height:"1em"}}><TbBrandYoutube style={{width:"100%",height:"100%"}}/></span>:<AwesomeMixMenuIcon/>});
 const refresh=()=>{let state:any,coreUi=false;try{state=(window as any).DeckyPluginLoader?.deckyState?.publicState?.();}catch{state=undefined;}try{coreUi=coreUiSetting.get();}catch{coreUi=false;}// 3.4.22 (Z31, Vonn's in-game video: Walkthrough showed in the left menu under Awesome Mix): the navigation column carries
 // no Walkthrough any more, fallback included; it lives only in the running game's column, under Guides (coreGameColumn.ts).
 syncCoreSteamMenu(menu,coreSteamMenuEntries(state,coreUi),register);
  // 3.3.12: Discord's copy of the menu registry cannot hide Friends & Chat; while Core hides it, Core draws the menu.
  try{reclaimSteamMenu();}catch{}};
 refresh();
 const bus=(window as any).DeckyPluginLoader?.deckyState?.eventBus;
 try{bus?.addEventListener?.("update",refresh);}catch{}
 // 3.3.11: Friends & Chat follows the Core UI switch at once.
 let unsubscribeCoreUi=()=>{};try{unsubscribeCoreUi=coreUiSetting.subscribe(refresh);}catch{}
 const timer=setInterval(refresh,5000);
 // In-game (TV test on 3.4.18): Settings from a game's overlay handed to Big Picture, Quick Access opened on its panel,
 // and Core's entries in the game's own column (coreInGame.ts, coreGameColumn.ts). Its own failure never stops the menu.
 let stopInGame=()=>{};try{stopInGame=installCoreInGame(locale);}catch(error){console.warn("[Core] in-game hooks unavailable",error);}
 return()=>{try{stopInGame();}catch{}clearInterval(timer);try{unsubscribeCoreUi();}catch{}try{bus?.removeEventListener?.("update",refresh);}catch{}syncCoreSteamMenu(menu,[],register);};
}
