import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
const compilerOptions = {module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React};
const compile = path => ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {compilerOptions}).outputText;
const compiled = compile('../src/index.tsx');
const steamNavigationReturn = {};
vm.runInNewContext(compile('../src/steamNavigationReturn.ts'), {exports:steamNavigationReturn,performance,AbortController});
const steamFocusEvents = {};
vm.runInNewContext(compile('../src/steamFocusEvents.ts'), {exports:steamFocusEvents});
const steamModeCommands = {};
vm.runInNewContext(compile('../src/steamModeCommands.ts'), {exports:steamModeCommands});
const steamOwnedLaunch = {};
vm.runInNewContext(compile("../src/steamOwnedLaunchDispatcher.ts"),{exports:steamOwnedLaunch});
const steamConfiguratorReturn = {};
// Core UI phase 1: Jarvis's presence (self-contained) runs as is.
const jarvisPresence = {};
vm.runInNewContext(compile('../src/jarvisPresence.ts'), {exports:jarvisPresence, Date, Set});
vm.runInNewContext(compile("../src/steamConfiguratorReturn.ts"), {exports:steamConfiguratorReturn});
// 3.5.2 (speed): the real deferred start (coreDeferredStart.ts). By default its timers run at once, so every deferred
// integration is attempted inside factory() as before; `runtime.deferTimers` collects them instead (nothing runs until
// they are fired), which pins that the deferred hooks wait for Core to be ready.
const deferredStart = {};
vm.runInNewContext(compile('../src/coreDeferredStart.ts'), {exports:deferredStart, performance, Date});
const loadCost = {};
vm.runInNewContext(compile('../src/coreLoadCost.ts'), {exports:loadCost, performance, Date, globalThis:{}});
function fixture(failing, runtime = {}) {
  let factory;
  let tick;
  const calls = [], disposed = [], warnings = [];
  const install = name => () => {
    calls.push(name);
    if (failing === name) throw new Error(`Simulated unavailable Steam hook: ${name}`);
    return () => {
      disposed.push(name);
      if (runtime.failCleanup === name) throw new Error(`Simulated cleanup failure: ${name}`);
    };
  };
  const noop = () => {};
  const modules = {
    './decky': {definePlugin: value => {factory=value;return value;},DFL:{},SP_REACT:{createElement:(type,props,...children)=>({type,props,children})}, routerHook:{addRoute:noop,removeRoute:noop}},
    // 3.5.1: Eternal's plugin kit (window.__eternalKit) is an optional integration like the others.
    './eternalKitBridge':{installEternalKit:host=>{assert.equal(typeof host,'object');return install('eternal kit')();},
      // 3.5.5: version 2 beside it (message bus, whenOpened).
      installEternalKit2:host=>{assert.equal(typeof host,'object');return install('eternal kit 2')();}},
    // 3.5.5: the update check and the Steam beta check (deferred hooks).
    // 3.5.6: the performance overlay's LSFG pill (a deferred hook).
    // 3.5.7: the HDR palette's live state (a deferred hook).
    './core3507HdrRuntime':{installHdrPalette:()=>install('hdr palette')()},
    './coreQuickOverlay':{watchOverlayLsfg:deps=>{assert.equal(typeof deps.lsfg,'function');return install('overlay lsfg','hdr palette')();}},
    './Core3505Foundations':{installUpdateCheck:locale=>{assert.equal(typeof locale,'function');return install('update check')();},installSteamLab:locale=>{assert.equal(typeof locale,'function');return install('steam lab')();}},
    './coreDeferredStart':{...deferredStart,createDeferredStart:(host,options)=>deferredStart.createDeferredStart(runtime.deferTimers?{setTimeout:(callback)=>{runtime.deferTimers.push(callback);return runtime.deferTimers.length;},clearTimeout:noop}:{setTimeout:(callback)=>{callback();return 1;},clearTimeout:noop},options)},
    // 3.5.2: the load cost (coreLoadCost.ts, coreLoadClock.ts) runs as is.
    './coreLoadCost':loadCost,'./coreLoadClock':{LOADED_AT:0},
    './coreSteamMenu':{installCoreSteamMenu:locale=>{assert.equal(typeof locale,'function');return install('core steam menu')();}},
    './circlesScreensaver':{installCirclesScreensaver:install('screensaver')},
    // Mark IV form: the boot sequence's hand-off (coreBoot.ts).
    './coreBoot':{installCoreBoot:()=>()=>{}},
    './onboardingIntegration':{installPlayhubOnboarding:install('onboarding')},
    './deckyHost':{initDeckyHost:install('decky host')},
    './quickSettings':{installQuickSettings:install('quick settings'),disposeDisplayConfirmation:noop},
    './controlledQamIntegration':{installControlledQamFocus:install('qam focus')},
    './quickSettings/livePerformanceRuntime':{installLivePerformance:install('performance monitor')},
    './QamSettings':{initializeQamPreferences:()=>Promise.resolve()},
    './HomeNews':{installHomeNews:install('home news')},
    // 3.4.17 (G8): the retired Dashboard's route only redirects.
    './coreDashboardRedirect':{DASHBOARD_ROUTE:'/playhub-dashboard',DashboardRedirect:noop},
    './pluginStoreData':{preloadPluginStoreCatalog:()=>Promise.resolve()},
    './navigationHaptics':{installNavigationHaptics:install('haptics'),getNavigationHapticsRevision:()=>0,configureNavigationHaptics:noop},
    './virtualControllerName':{installVirtualControllerName:install('virtual controller name')},
    './qam':{initPlayhubQam:install('qam')},
    './powerMenuPatch':{installPowerMenuPatch:install('power menu')},
    // 3.4.10: the restart prompt's watcher (CoreRestartPrompt.tsx).
    './CoreRestartPrompt':{startRestartPrompt:()=>()=>{}},
    // 3.4.8: the sleep sequence (coreSleepPlayer.ts); its unload cleanup runs with the others.
    './coreSleepPlayer':{bigPictureDoc:()=>undefined,triggerCoreSleep:noop,stopCoreSleep:noop},
    './deckyIpcRecovery':{installDeckyIpcRecovery:install('ipc recovery')},
    './coreUpdates':{installUpdateNotice:install('update notice'),itemList:()=>'',parseCoreUpdate:()=>undefined},
    './dashboardSections':{openDashboardAt:noop,openSettingsLink:()=>true,requestHealthSubPage:noop,hubCopy:()=>({switcher:'Task manager'}),registerSectionOpener:()=>noop,registerDashboardPanes:()=>noop,registerSettingsLink:()=>noop,registerSettingsPageShown:()=>noop},
    './coreHealth':{installCoreHeartbeat:install('core heartbeat'),ensureCoreRepairTile:()=>Promise.resolve('present')},
    './streamMode':{installSteamStreamWatch:install('stream watch')},
    './autoCompleted':{installAutoCompleted:install('auto completed')},
    // Batch 2: the local input watch and swipe typing are optional integrations like the others.
    './localInput':{installLocalInputWatch:()=>({secondsAgo:()=>undefined,stop:install('local input watch')()})},
    './swipeTyping':{createSwipeTyping:()=>{const stop=install('swipe typing')();return {start:()=>Promise.resolve(),shutdown:stop};},keyboardLookups:()=>({}),vaporTypeInstalled:()=>false},
    './SwipeTypingSection':{SwipeTypingSection:noop,setSwipeTypingRuntime:noop},
    // Jarvis: the combo watch is an optional integration like the others.
    './jarvisCombos':{installJarvisCombos:()=>({stop:install('jarvis combos')(),held:()=>[]}),jarvisRelease:()=>'release'},
    // 3.3.11: the back buttons and trackpads in menus are an optional integration like the others.
    './coreMenuInput':{installMenuInput:install('menu input'),menuInputSetting:{get:()=>true,set:noop,subscribe:()=>noop}},
    // 3.3.15: gamepad navigation back after the trackpads (coreNavRestore.ts), part of the menu input hook.
    './coreNavRestore':{installNavRestore:()=>({pointerStarted:noop,restoreNavigation:noop,stop:noop})},
    // 3.3.15: the Settings update line and the toast filter.
    './coreSteamSettingsGuard':{setCoreUpdateLine:noop,setSteamSettingsSelectorRewriter:noop},
    // Eternal Core (DECKY-4.md): the pure modules' class-map selectors, set up at load.
    './classSelectors':{checkedClassSelectors:()=>selector=>selector},
    './onboardingAnchors':{setOnboardingSelectorRewriter:noop},
    './coreToastFilter':{installToastFilter:()=>noop,toastText:()=>''},
    // 3.5.5 (Mark V): error toasts and Search everything's Search page block start with the others.
    './core3505ErrorsRuntime':{installErrorToasts:()=>noop,reportError:()=>undefined,rewritePluginToast:data=>data},
    './CoreSearch3505':{installSearchEverythingPage:()=>noop},
    // 3.4.5: Core's notifications and launch screen (folded-in plugins) set up behind the same guard.
    './coreFoldRuntime':{installCoreFold:()=>noop},
    // 3.5.1 (Mark V): RetroAchievements toasts (coreRaToasts.ts) start with the others.
    './coreRaToasts':{installRaToasts:()=>({stop:noop,tick:async()=>0}),romGameRunning:()=>false},
    // 3.5.4 (Mark V): console achievements (Core3504AchieveUi.tsx) start with the others.
    './Core3504AchieveUi':{installLocalAchievements:()=>noop},
    // 3.5.5 (UI sounds): Core's UI sounds start with the others.
    './core3505SoundsRuntime':{installUiSounds:()=>noop},
    './coreGuides':{installGuidesWalkthrough:()=>noop,installWalkthroughMenu:()=>noop},
    // 3.4.26 (AN5, AN2, AM15): the downloads hub and layer, the Library Filters watch, the coverless learner.
    './coreDownloadsHub3426':{installDownloadsHub:()=>({stop:noop})},'./CoreDownloads3426':{installDownloadsLayer:()=>noop},
    './coreLibraryFilters3426':{watchLibraryFilters:()=>noop},'./coreLearnedClasses':{coverlessNameElement:()=>undefined,learnCoverlessName:()=>false},
    './coreSettingsMerge':{installSettingsMerge:()=>noop,openCoreSettings:noop},
    './coreStoreTheme':{installStoreThemeSync:()=>noop},
    './jarvisRuntime':{createJarvisRuntime:()=>({press:noop,release:noop,cancel:async()=>{},subscribe:()=>noop,snapshot:()=>({listening:null,working:false})})},
    './JarvisSection':{JarvisSection:noop,JarvisPage:noop,JarvisTab:noop,JarvisOrbIcon:noop,JarvisMark:noop,setJarvisRuntime:noop,setJarvisPresence:noop,JARVIS_ROUTE:'/core-jarvis'},
    './jarvisPresence':jarvisPresence,
    // Core UI phase 1 is an optional integration like the others.
    // 3.3.5: the game exit watch (Steam's app lifetime and Exit Game) is an optional integration like the others.
    './gameExit':{installGameExitWatch:install('game exit watch')},
    './ControlsSection':{ControlsSection:noop},
    './coreUi':{installCoreUi:install('core ui'),popupDocuments:()=>()=>[],steamUiDocuments:()=>[]},
    // UI Tour (3.3.18): the check for a tour Steam's interface reloaded on is an optional integration like the others.
    // 3.3.18: where pop-up notifications appear.
    './coreToastPosition':{TOAST_POSITION_READY:true,DEFAULT_TOAST_POSITION:'bottom-right',installToastPosition:install('toast position'),toastPositionSetting:{get:()=>'bottom-right',set:()=>{},subscribe:()=>()=>{}}},
    './CoreUiTourPanel':{installUiTourRecovery:getLocale=>{assert.equal(typeof getLocale,'function');return install('ui tour recovery')();}},
    // Mark IV safety net: the Core check after every update is an optional integration like the others.
    './CoreCheckPanel':{installCoreCheck:getLocale=>{assert.equal(typeof getLocale,'function');return install('core check')();}},
    // 3.3.12 (second pass): Core's parts of the game view are an optional integration like the others.
    './coreGamePage':{installCoreGamePage:install('game view')},
    './CoreRecovery':{withCoreRecovery:(page,node)=>node},
    // Core UI 3.3.3: the Library icons, plugin logos and Core Home's icons are set up inside the same hook.
    './coreUiSetting':{coreUiSetting:{get:()=>true,set:noop,subscribe:()=>noop},storeThemeSetting:{get:()=>false,set:noop,subscribe:()=>noop}},
    './coreLibraryIcons':{createIconStore:()=>({get:()=>undefined,refresh:async()=>{}}),createLibraryDecorator:()=>({decorate:noop,undecorate:noop})},
    './corePluginLogos':{corePluginGlyph:()=>undefined},
    './qamLayoutRuntime':{setQamPluginIconFallback:noop},
    './coreHome':{setCoreHomeIcons:noop},
    // 3.3.10: Home's Achievements tab reads Steam's progress cache, handed in inside the same hook.
    './CoreAchievementsTab':{setAchievementProgressSource:noop},
    // 3.3.15: where Options looks for Steam's game menu, and the words of Core's own menu (coreGameMenu.ts).
    './coreGameMenu':{setGameMenuDocuments:noop,setGameMenuWords:noop},
    './coreHomeLocale':{coreHomeCopy:()=>({play:'Play',openGame:'Open game page'})},
    // Core UI 3.3.4: the snapshot and the legacy CSS Loader theme guard are set up inside the same hook.
    './coreUiSnapshot':{createSnapshotProbe:()=>({tick:noop,saveNow:async()=>({ok:true})}),setCoreUiSnapshotControl:noop},
    './coreCssLoader':{createLegacyThemeGuard:()=>({disable:async()=>({}),restore:async()=>({}),report:()=>({})}),cssLoaderName:()=>undefined},
    './steamNavigationReturn':steamNavigationReturn,
    './steamFocusEvents':steamFocusEvents,
    './steamModeCommands':steamModeCommands,
    './steamConfiguratorReturn':steamConfiguratorReturn,
    // 3.3.13: back from Steam's controller configurator (coreConfiguratorReturn.ts).
    './coreConfiguratorReturn':{installConfiguratorReturn:()=>install('configurator return')(),mainPath:()=>'/library'},
    './coreAvatarRing':{installAvatarRing:()=>install('avatar ring')()},
    // 3.4.26 (AE5/AC7): the shared download source the ring and the motion events read.
    './coreDownloadSource3426':{sharedDownloadSource:()=>({source:{subscribe:()=>noop,state:()=>({source:'none',paused:false}),report:()=>({registered:false,overviews:0,firstKeys:[],combinedSeen:false,source:'none'})},release:noop})},
    // 3.4.25 (AE1, AE3, AE5, AE7): Core's motion events are an optional integration like the others.
    './coreMotion3425':{installMotion3425Events:()=>install('core motion')(),setNovaProgress3425:noop},
    // 3.4.20 (X24): the Search page's pill, strip and settle guard.
    './coreSearchPage':{installSearchPage:()=>install('search page')()},
    // 3.4.26 (AR1): Core's screenshot outside games is an optional integration like the others.
    './coreCapture3426':{installCoreCapture:()=>install('core screenshot')(),captureCopy:()=>({saved:'',where:'',failed:'',failedBody:''}),playShutter:noop},
    // 3.4.19 (W12): the cover edge guard is set up inside the Core UI hook.
    './coreCoverEdge':{installCoverEdgeGuard:()=>noop},
    // 3.4.20 (X12): the settle guard is set up inside the Core UI hook too.
    './coreSettleGuard':{installSettleGuard:()=>noop},
    './steamOwnedLaunchDispatcher':steamOwnedLaunch,
    './api':{readSettings:()=>Promise.resolve({}),writeSettings:()=>Promise.resolve(),
      acknowledgeSteamModeCommand:runtime.acknowledgeSteamModeCommand??(async()=>true),
      consumeOpenRequest:runtime.consumeOpenRequest??(async()=>({focusRecovery:0,steamForeground:false}))},
    './controlBackend':{call:runtime.call},
    './controlledQamFocus':{steamAppId:value=>Number(value) >>> 0},
  };
  const window = {setInterval:callback=>{tick=callback;return 1;},clearInterval:noop,setTimeout:()=>2,clearTimeout:noop,
    SteamUIStore:runtime.steam,SteamClient:runtime.steamClient,FocusedAppWindowStore:runtime.focusStore};
  vm.runInNewContext(compiled,{exports:{},require:name=>modules[name]??{}, window,document:{documentElement:{lang:'en'}},navigator:{language:'en'},console:{warn:(...items)=>warnings.push(items),log:noop,debug:noop},Promise,Set,performance,Date:{now:runtime.now??Date.now}});
  return {factory,calls,disposed,warnings,tick:()=>tick()};
}
const integrations = ['toast position','ui tour recovery','core check','menu input','core steam menu','eternal kit','core ui','game view','update notice','core heartbeat','auto completed','local input watch','swipe typing','jarvis combos','stream watch','ipc recovery','screensaver','onboarding','decky host','quick settings','qam focus','performance monitor','home news','haptics','virtual controller name','qam','power menu','game exit watch','configurator return','avatar ring','core motion','search page','core screenshot','eternal kit 2','update check','steam lab','overlay lsfg','hdr palette'];
for (const name of ['toast position','ui tour recovery','core check','menu input','core steam menu','eternal kit','core ui','game view','update notice','core heartbeat','auto completed','local input watch','swipe typing','jarvis combos','stream watch','ipc recovery','screensaver','onboarding','decky host','quick settings','qam focus','performance monitor','haptics','virtual controller name','power menu','game exit watch','configurator return','avatar ring','core motion','search page','core screenshot']) {
  test(`Unavailable ${name} hook does not prevent the real plugin and QAM from loading`, async () => {
    const f = fixture(name);
    const plugin = f.factory();
    await Promise.resolve();
    assert.equal(plugin.name,'Playhub');
    assert.ok(f.calls.includes('qam'));
    assert.equal(f.warnings.length,1);
    plugin.onDismount();
    assert.ok(f.disposed.includes('qam'));
    assert.ok(!f.disposed.includes(name));
    assert.deepEqual([...f.calls].sort(),[...integrations].sort(),'every independent integration was attempted');
    assert.deepEqual([...f.disposed].sort(),integrations.filter(item=>item!==name).sort(),'every successful registration is released once');
  });
}
test('Successful startup keeps all integrations and releases every hook',async()=>{
  const f=fixture();const plugin=f.factory();await Promise.resolve();plugin.onDismount();
  assert.equal(f.warnings.length,0);
  assert.deepEqual([...f.calls].sort(),[...integrations].sort());
  assert.deepEqual([...f.disposed].sort(),[...integrations].sort());
  assert.ok(f.calls.includes('update notice') && f.disposed.includes('update notice'));
});

for(const name of ['core steam menu','game view']) {
 test(`Failing ${name} cleanup cannot prevent the remaining real plugin cleanup`,async()=>{
  const f=fixture(undefined,{failCleanup:name});const plugin=f.factory();await Promise.resolve();plugin.onDismount();
  assert.deepEqual([...f.disposed].sort(),[...integrations].sort(),'each real registration is attempted exactly once');
  assert.equal(f.disposed.at(-1),'qam');
  assert.equal(f.warnings.length,1);assert.match(f.warnings[0][0],/Cleanup failed/);
 });
}

test('the production watcher acknowledges desktop only after actual Steam mode and desired-window readback',async()=>{
 const calls=[];let mode=4;
 const f=fixture(undefined,{
  steamClient:{UI:{ExitBigPictureMode(){calls.push('exit');mode=7;},GetUIMode:async()=>{calls.push('mode');return mode;},
   GetDesiredSteamUIWindows:async()=>{calls.push('desired');return[{windowType:5}];}}},
  consumeOpenRequest:async()=>({steamModeCommand:{revision:100,kind:'exit',token:'0'.repeat(31)+'1'},focusRecovery:0}),
  acknowledgeSteamModeCommand:async(cmd,complete)=>{calls.push(['ack',cmd.revision,complete]);return true;},
 });
 const plugin=f.factory();await f.tick();
 assert.deepEqual(calls,['exit','mode','desired',['ack',100,true]]);
 assert.equal(f.warnings.length,0);plugin.onDismount();
});

test('a game that gets a window after the fast arming period can still return to Big Picture',async()=>{
  let now=1000;
  let windowReady=false;
  const attempts=[];
  const f=fixture(undefined,{
    steam:{MainRunningAppID:2485417537,WindowStore:{GamepadUIMainWindowInstance:{IsGamepadUIOverlayWindow:()=>false}}},
    now:()=>now,
    call:async (method,appId)=>{if(method==='arm_big_picture_return') attempts.push([now,appId]);return {ok:windowReady};},
  });
  const plugin=f.factory();
  await f.tick();
  now+=25000;
  windowReady=true;
  await f.tick();
  now+=5000;
  await f.tick();
  assert.deepEqual(attempts,[[1000,2485417537],[26000,2485417537]]);
  plugin.onDismount();
});

test('Steam committed overlay focus wakes the real return watcher without replacing the native callback', async () => {
  let focus, unregistered = 0;
  const requests = [];
  const subscription = { unregister: () => unregistered++ };
  const signal = { focusRecovery: 0, steamForeground: false };
  const focusStore = { m_unFocusedOverlayAppID: 0, m_unFocusedOverlayPID: 0,
    OnOverlayGameWindowFocusChanged(appId, pid) { this.m_unFocusedOverlayAppID = appId; this.m_unFocusedOverlayPID = pid; } };
  // Native Steam retains the bound function object before Playhub is loaded.
  const overlayFocus = focusStore.OnOverlayGameWindowFocusChanged.bind(focusStore);
  const f = fixture(undefined, {
    focusStore,
    steam: { WindowStore: { GamepadUIMainWindowInstance: { IsGamepadUIOverlayWindow: () => false } } },
    steamClient: { System: { UI: {
      RegisterForFocusChangeEvents: callback => { focus = callback; return subscription; },
      RegisterForOverlayGameWindowFocusChanged: () => { throw new Error('Valve owns this native callback'); },
    } } },
    consumeOpenRequest: () => new Promise(resolve => requests.push(resolve)),
  });
  const plugin = f.factory();
  overlayFocus(42, 123);
  assert.equal(requests.length, 0);
  const ordinary = f.tick();
  focus();
  overlayFocus(0, 0);
  assert.equal(requests.length, 1);
  requests[0](signal);
  await ordinary;
  assert.equal(requests.length, 2);
  plugin.onDismount();
  assert.equal(unregistered, 1);
  focus();
  requests[1](signal);
  assert.equal(requests.length, 2);
});


test('actual return watcher arms exact resolved owned canonical when Steam raw app remains zero',async()=>{
 const canonical=2262950469;let context={},lookups=0;const attempts=[];
 const route={uiObservedApp:0,canonicalShortcutAppId:canonical,originalGameId:'9719298256856416256',observedSteamGameId:'480',gamePid:54572,gameBirth:'134389769499138508',wrapperPid:51052,wrapperBirth:'134389769497796417',steamPid:52872,steamBirth:'134389620696131260',observedFresh:true,routingOnly:true};
 const dispatcher=steamOwnedLaunch.createOwnedLaunchDispatcher({scope:()=>({observedApp:0,revision:1,context,disposed:false,enabled:true,runningShortcuts:[canonical]}),now:()=>1000,discover:async()=>{lookups++;return{ok:true,route};},signal:()=>assert.fail('resolution sends no input/menu request'),schedule:()=>1,cancel(){}});
 const release=steamOwnedLaunch.registerOwnedGameConsumer(dispatcher);
 const f=fixture(undefined,{steam:{MainRunningAppID:0,WindowStore:{GamepadUIMainWindowInstance:{IsGamepadUIOverlayWindow:()=>false}}},call:async(method,appId)=>{if(method==='arm_big_picture_return')attempts.push(appId);return{ok:true};}});
 const plugin=f.factory();try{
  await f.tick();await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(attempts,[canonical]);assert.equal(lookups,1);
  await f.tick();assert.deepEqual(attempts,[canonical],'same live route cannot rearm spuriously');
  context={};assert.equal(steamOwnedLaunch.readOwnedGameApp(0),0,'old cached game cannot be selected after store replacement');
 }finally{plugin.onDismount();release();dispatcher.dispose();}
});

test('3.5.2: the deferred integrations wait until Core is ready, then all of them install', async () => {
  const deferTimers = [];
  const f = fixture(undefined, { deferTimers });
  const plugin = f.factory();
  await Promise.resolve();
  for (const name of ['screensaver','ipc recovery','core heartbeat','auto completed','swipe typing','stream watch','update notice','ui tour recovery','core check','search page','game view','performance monitor','virtual controller name','configurator return','local input watch'])
    assert.ok(!f.calls.includes(name), `${name} waits for the deferred start`);
  for (const name of ['core ui','core steam menu','qam','power menu','onboarding','quick settings','qam focus','haptics','decky host','eternal kit','toast position','menu input','game exit watch','jarvis combos'])
    assert.ok(f.calls.includes(name), `${name} installs with the first screen`);
  assert.equal(deferTimers.length, 1, 'one timer: the first deferred slice');
  while (deferTimers.length) deferTimers.shift()();
  assert.deepEqual([...f.calls].sort(), [...integrations].sort(), 'every integration installed once the queue ran');
  plugin.onDismount();
  assert.deepEqual([...f.disposed].sort(), [...integrations].sort());
});

test('3.5.2: unloading before the deferred start ran cancels the waiting integrations', async () => {
  const deferTimers = [];
  const f = fixture(undefined, { deferTimers });
  const plugin = f.factory();
  plugin.onDismount();
  while (deferTimers.length) deferTimers.shift()();
  assert.ok(!f.calls.includes('screensaver') && !f.calls.includes('core heartbeat'), 'nothing installs after unload');
  assert.ok(!f.disposed.includes('screensaver'));
  assert.ok(f.disposed.includes('qam'));
});
