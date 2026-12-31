/* ==========================================================================
   FNF WEB ENGINE - INTEGRATED MOBILE & DESKTOP SYSTEM V1.0
   ========================================================================== */

   const STORAGE_KEY = "fnfwe_settings";
   const SETTINGS_VERSION = 1;
   
   if ('serviceWorker' in navigator) {
       window.addEventListener('load', () => {
           navigator.serviceWorker.register('sw.js').catch(err => console.log('SW registration skipped:', err));
       });
   }
   
   function showSafeError(msg) {
       document.getElementById('error-msg').innerText = msg || "Something went wrong loading this feature.";
       document.getElementById('error-overlay').classList.remove('hidden');
   }
   
   const defaultSettings = {
       downscroll: true,
       middlescroll: false,
       ghostTapping: true,
       botplay: false,
       noteSplashes: true,
       holdAnimation: true,
       playbackSpeed: 1.0,
       songOffset: 0,
       inputDelay: 0,
       scrollSpeed: 1.6,
       noteStyle: "arrows",
       keyLeft: "A",
       keyDown: "S",
       keyUp: "W",
       keyRight: "D",
       padLeft: 14,
       padDown: 13,
       padUp: 12,
       padRight: 15,
       masterVolume: 100,
       songVolume: 100,
       hitSoundVolume: 50,
       fpsCounter: true,
       vsync: true,
       performanceMode: false,
       startCountdown: false,
       reducedFlashing: false,
       uiScale: 1.0,
       colorLeft: "#c24b99",
       colorDown: "#00d7e8",
       colorUp: "#73e85c",
       colorRight: "#ff5264",
       backgroundMode: "Songpack Default",
       backgroundVideo: true,
       backgroundOpacity: 100,
       quality: "Balanced",
       particles: true,
       lowPower: false,
       receptorYOffset: 0,
       receptorScale: 1.0,
       uiXOffset: 0,
       uiYOffset: 0
   };
   
   let appSettings = { ...defaultSettings };
   let activeRuntimeSettings = { ...defaultSettings }; 
   let keys = ['a', 's', 'w', 'd'];
   let padBinds = [14, 13, 12, 15];
   let padState = [false, false, false, false];
   let padMenuPrevState = { up: false, down: false, confirm: false, start: false };
   let gamepadIndex = null;
   
   const BUTTON_NAMES = {
       0: "A / Cross", 1: "B / Circle", 2: "X / Square", 3: "Y / Triangle",
       4: "LB / L1", 5: "RB / R1", 6: "LT / L2", 7: "RT / R2",
       8: "Select", 9: "Start", 10: "L-Stick Press", 11: "R-Stick Press",
       12: "D-Pad Up", 13: "D-Pad Down", 14: "D-Pad Left", 15: "D-Pad Right"
   };
   
   let colors = ['#c24b99', '#00d7e8', '#73e85c', '#ff5264'];
   
   const canvas = document.getElementById('game');
   const ctx = canvas.getContext('2d');
   const startBtn = document.getElementById('start-btn');
   const mobileStartBtn = document.getElementById('mobile-start-btn');
   const startScreen = document.getElementById('start-screen');
   const pauseScreen = document.getElementById('pause-screen');
   const loadingScreen = document.getElementById('loading-screen');
   const loadingStatus = document.getElementById('loading-status');
   const pauseCountdownOverlay = document.getElementById('pause-countdown-overlay');
   
   const pauseBtns = [
       document.getElementById('pause-btn-resume'),
       document.getElementById('pause-btn-restart'),
       document.getElementById('pause-btn-end')
   ];
   
   const bgVideo = document.getElementById('bg-video');
   const bgImage = document.getElementById('bg-image');
   let currentBgType = null;
   
   let activePointers = new Map();
   
   let lastFrameTime = performance.now();
   let frameCount = 0;
   let fps = 0;
   let lastFpsUpdate = performance.now();
   let keybindListening = -1;
   let padbindListening = -1;
   
   function checkIsMobile() {
       return window.matchMedia("(max-width: 850px), (pointer: coarse)").matches || 
              ('ontouchstart' in window) || 
              (window.innerWidth <= 850);
   }
   
   let isMobileMode = checkIsMobile();
   
   const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
   const masterGain = audioCtx.createGain();
   masterGain.connect(audioCtx.destination);
   
   const musicGain = audioCtx.createGain();
   const hitGain = audioCtx.createGain();
   musicGain.connect(masterGain);
   hitGain.connect(masterGain);
   
   const BUILT_IN_PRESETS = {
       guns: {
           name: "Guns (Week 7)",
           inst: "https://codehs.com/uploads/6a1397376b9e9e043c3a06c363d43aa4",
           voc: "https://codehs.com/uploads/036b51f0e018e8a9461289c5d1f948b3",
           chart: "https://codehs.com/uploads/2a7c94ee757ab992ca21bef7dd1ff91d"
       }
   };
   
   let importedPackSongs = {};
   const HITSOUND_URL = "https://codehs.com/uploads/09743623372843dc76af5b7736be6680";
   const ARROW_PNG_URL = "https://codehs.com/uploads/18203ab3287b8e13f9dbfa755b53691e";
   
   let instBuf, vocBuf, hitSoundBuf, instSource, vocSource;
   let isPlaying = false, isPaused = false, isCountingDown = false, startTime = 0, pausedAt = 0, songTime = 0;
   
   let pauseSelectedIndex = 0;
   let notes = [], activeNotes = [];
   let currentSongBpm = 100;
   let countdownSoundBuffers = {};
   let splashes = [];
   let health = 0.5, score = 0, combo = 0, totalMisses = 0, totalHits = 0, totalNotesPassed = 0;
   
   let comboUI = { rating: "", alpha: 0, scale: 1, yOffset: 0, isFC: true };
   let arrowSheet = new Image();
   let atlasData = {};
   let tintCache = [null, null, null, null];
   let receptorCache = [null, null, null, null];
   
   let keyPressedState = [false, false, false, false];
   let opponentPressedState = [false, false, false, false];
   
   function resizeCanvas() {
       const dpr = activeRuntimeSettings.performanceMode ? 1 : (window.devicePixelRatio || 1);
       const stage = document.getElementById('main-stage');
       const width = stage ? stage.clientWidth : window.innerWidth;
       const height = stage ? stage.clientHeight : window.innerHeight;
       canvas.width = width * dpr;
       canvas.height = height * dpr;
       canvas.style.width = width + 'px';
       canvas.style.height = height + 'px';
       ctx.scale(dpr, dpr);
   }
   
   function handleViewportAndOrientationReset() {
       resizeCanvas();
       isMobileMode = checkIsMobile();
       clearAllTouchInputs();
       applySettingsToEngine();
   }
   
   window.addEventListener('resize', handleViewportAndOrientationReset);
   window.addEventListener('orientationchange', handleViewportAndOrientationReset);
   
   function clearAllTouchInputs() {
       activePointers.clear();
       keyPressedState = [false, false, false, false];
   }
   
   window.addEventListener('blur', clearAllTouchInputs);
   document.addEventListener('visibilitychange', () => {
       if (document.hidden) clearAllTouchInputs();
   });
   
   /* --- SETTINGS SYNCHRONIZATION & VERSIONING ENGINE --- */
   
   function loadSettingsFromStorage() {
       try {
           const raw = localStorage.getItem(STORAGE_KEY);
           const savedVer = localStorage.getItem("fnfwe_settings_version");
           
           if (raw) {
               let parsed = JSON.parse(raw);
               if (!savedVer || parseInt(savedVer, 10) < SETTINGS_VERSION) {
                   parsed = { ...defaultSettings, ...parsed };
                   localStorage.setItem("fnfwe_settings_version", SETTINGS_VERSION);
               }
               appSettings = { ...defaultSettings, ...parsed };
           } else {
               appSettings = { ...defaultSettings };
               localStorage.setItem("fnfwe_settings_version", SETTINGS_VERSION);
           }
       } catch (e) {
           appSettings = { ...defaultSettings };
       }
       applySettingsToEngine();
   }
   
   function saveSettingsToStorage() {
       try {
           localStorage.setItem(STORAGE_KEY, JSON.stringify(appSettings));
           localStorage.setItem("fnfwe_settings_version", SETTINGS_VERSION);
           window.dispatchEvent(new CustomEvent("fnfwe-settings-changed", { detail: appSettings }));
       } catch(e) {}
   }
   
   function applySettingsToEngine() {
       activeRuntimeSettings = { ...appSettings };
       isMobileMode = checkIsMobile();
   
       if (isMobileMode || activeRuntimeSettings.lowPower) {
           activeRuntimeSettings.downscroll = true;
           activeRuntimeSettings.noteSplashes = false;
           activeRuntimeSettings.particles = false;
           document.body.classList.add('is-mobile-active');
       } else {
           document.body.classList.remove('is-mobile-active');
       }
   
       if (activeRuntimeSettings.inputDelay === undefined) activeRuntimeSettings.inputDelay = 0;
       
       const setUI = (id, key, unit, isFloat) => {
           const el = document.getElementById(id);
           if(el) {
               el.value = activeRuntimeSettings[key];
               const tag = document.getElementById(id.replace('slider', 'val').replace('m-slider', 'm-val'));
               if(tag) tag.innerText = isFloat ? Number(activeRuntimeSettings[key]).toFixed(1) + unit : activeRuntimeSettings[key] + unit;
           }
       };
   
       setUI('slider-rec-y', 'receptorYOffset', 'px', false);
       setUI('slider-rec-size', 'receptorScale', 'x', true);
       setUI('slider-ui-x', 'uiXOffset', 'px', false);
       setUI('slider-ui-y', 'uiYOffset', 'px', false);
       setUI('slider-ui-scale', 'uiScale', 'x', true);
       setUI('m-slider-rec-y', 'receptorYOffset', 'px', false);
       setUI('m-slider-rec-size', 'receptorScale', 'x', true);
       setUI('m-slider-ui-x', 'uiXOffset', 'px', false);
       setUI('m-slider-ui-y', 'uiYOffset', 'px', false);
       setUI('m-slider-ui-scale', 'uiScale', 'x', true);
   
       keys = [
           (activeRuntimeSettings.keyLeft || "A").toLowerCase(),
           (activeRuntimeSettings.keyDown || "S").toLowerCase(),
           (activeRuntimeSettings.keyUp || "W").toLowerCase(),
           (activeRuntimeSettings.keyRight || "D").toLowerCase()
       ];
   
       padBinds = [
           activeRuntimeSettings.padLeft ?? 14,
           activeRuntimeSettings.padDown ?? 13,
           activeRuntimeSettings.padUp ?? 12,
           activeRuntimeSettings.padRight ?? 15
       ];
   
       const k0 = document.getElementById('key-0');
       if (k0) {
           document.getElementById('key-0').innerText = (activeRuntimeSettings.keyLeft || "A").toUpperCase();
           document.getElementById('key-1').innerText = (activeRuntimeSettings.keyDown || "S").toUpperCase();
           document.getElementById('key-2').innerText = (activeRuntimeSettings.keyUp || "W").toUpperCase();
           document.getElementById('key-3').innerText = (activeRuntimeSettings.keyRight || "D").toUpperCase();
       }
   
       const p0 = document.getElementById('pad-0');
       if (p0) {
           document.getElementById('pad-0').innerText = BUTTON_NAMES[padBinds[0]] || `Btn ${padBinds[0]}`;
           document.getElementById('pad-1').innerText = BUTTON_NAMES[padBinds[1]] || `Btn ${padBinds[1]}`;
           document.getElementById('pad-2').innerText = BUTTON_NAMES[padBinds[2]] || `Btn ${padBinds[2]}`;
           document.getElementById('pad-3').innerText = BUTTON_NAMES[padBinds[3]] || `Btn ${padBinds[3]}`;
       }
   
       colors = [
           activeRuntimeSettings.colorLeft || "#c24b99",
           activeRuntimeSettings.colorDown || "#00d7e8",
           activeRuntimeSettings.colorUp || "#73e85c",
           activeRuntimeSettings.colorRight || "#ff5264"
       ];
   
       const mVol = (activeRuntimeSettings.masterVolume ?? 100) / 100;
       const sVol = (activeRuntimeSettings.songVolume ?? 100) / 100;
       const hVol = (activeRuntimeSettings.hitSoundVolume ?? 50) / 100;
   
       masterGain.gain.setTargetAtTime(mVol, audioCtx.currentTime, 0.05);
       musicGain.gain.setTargetAtTime(sVol, audioCtx.currentTime, 0.05);
       hitGain.gain.setTargetAtTime(hVol, audioCtx.currentTime, 0.05);
   
       const vm = document.getElementById('vol-master');
       if (vm) {
           vm.value = mVol;
           document.getElementById('vol-song').value = sVol;
           document.getElementById('vol-hitsound').value = hVol;
           document.getElementById('vol-master-val').innerText = Math.round(mVol * 100) + '%';
           document.getElementById('vol-song-val').innerText = Math.round(sVol * 100) + '%';
           document.getElementById('vol-hitsound-val').innerText = Math.round(hVol * 100) + '%';
           document.getElementById('speed-slider').value = activeRuntimeSettings.scrollSpeed;
           document.getElementById('speed-val').innerText = Number(activeRuntimeSettings.scrollSpeed).toFixed(2) + 'x';
           document.getElementById('playspeed-slider').value = activeRuntimeSettings.playbackSpeed;
           document.getElementById('playspeed-val').innerText = Number(activeRuntimeSettings.playbackSpeed).toFixed(2) + 'x';
           document.getElementById('offset-slider').value = activeRuntimeSettings.songOffset;
           document.getElementById('offset-val').innerText = activeRuntimeSettings.songOffset + ' ms';
           
           document.getElementById('input-delay-slider').value = activeRuntimeSettings.inputDelay;
           document.getElementById('input-delay-val').innerText = activeRuntimeSettings.inputDelay + ' ms';
   
           document.getElementById('note-style-select').value = activeRuntimeSettings.noteStyle || "arrows";
       }
   
       const mStyle = document.getElementById('mobile-note-style-select');
       if (mStyle) mStyle.value = activeRuntimeSettings.noteStyle || "arrows";
   
       updateToggleBtn('scroll-toggle', 'Downscroll', activeRuntimeSettings.downscroll);
       updateToggleBtn('middle-toggle', 'Middlescroll', activeRuntimeSettings.middlescroll);
       updateToggleBtn('performance-toggle', 'Performance Mode', activeRuntimeSettings.performanceMode);
       updateToggleBtn('start-countdown-toggle', 'Start Countdown', activeRuntimeSettings.startCountdown);
       updateToggleBtn('bot-toggle', 'Botplay', activeRuntimeSettings.botplay);
       updateToggleBtn('ghost-toggle', 'Ghost Tapping', activeRuntimeSettings.ghostTapping);
       updateToggleBtn('fps-toggle', 'FPS Counter', activeRuntimeSettings.fpsCounter);
       updateToggleBtn('vsync-toggle', 'VSync', activeRuntimeSettings.vsync);
   
       const mSpeed = document.getElementById('mobile-speed-slider');
       if (mSpeed) {
           mSpeed.value = activeRuntimeSettings.scrollSpeed;
           document.getElementById('mobile-speed-val').innerText = Number(activeRuntimeSettings.scrollSpeed).toFixed(2) + 'x';
           document.getElementById('mobile-vol-slider').value = mVol;
           document.getElementById('mobile-vol-val').innerText = Math.round(mVol * 100) + '%';
           updateToggleBtn('mobile-bot-toggle', 'Botplay', activeRuntimeSettings.botplay);
           updateToggleBtn('mobile-fps-toggle', 'FPS', activeRuntimeSettings.fpsCounter);
           updateToggleBtn('mobile-vsync-toggle', 'VSync', activeRuntimeSettings.vsync);
       }
   
       const fpsDisp = document.getElementById('fps-display');
       if (fpsDisp) {
           fpsDisp.classList.toggle('hidden', !activeRuntimeSettings.fpsCounter);
       }
   
       if (arrowSheet.complete && arrowSheet.naturalWidth !== 0) {
           updateTintCache();
       }
   }
   
   function updateToggleBtn(id, label, state) {
       const btn = document.getElementById(id);
       if (!btn) return;
       btn.innerText = `${label}: ${state ? 'ON' : 'OFF'}`;
       btn.classList.toggle('active-toggle', state);
   }
   
   window.addEventListener("storage", e => {
       if (e.key === STORAGE_KEY) loadSettingsFromStorage();
   });
   
   window.addEventListener("fnfwe-settings-changed", e => {
       if (e.detail) {
           appSettings = { ...defaultSettings, ...e.detail };
           applySettingsToEngine();
       }
   });
   
   /* --- UI UTILITIES & TOAST PIPELINE --- */
   
   function showToast(message, hasProgress = false) {
       if (isPlaying) return;
       const container = document.getElementById('toast-container');
       const toast = document.createElement('div');
       toast.className = 'toast-item';
       
       let html = `<div class="toast-title"><span><span>✓</span> ${message}</span><button class="toast-close-btn" aria-label="Close notification">✕</button></div>`;
       if (hasProgress) {
           html += `<div class="toast-progress-bar"><div class="toast-progress-fill"></div></div>`;
       }
       toast.innerHTML = html;
       container.appendChild(toast);
       
       const dismissToast = () => {
           toast.classList.remove('show');
           setTimeout(() => toast.remove(), 300);
       };
   
       toast.querySelector('.toast-close-btn').onclick = (e) => {
           e.stopPropagation();
           dismissToast();
       };
   
       setTimeout(() => toast.classList.add('show'), 10);
   
       const progressBar = toast.querySelector('.toast-progress-bar');
       const progressFill = toast.querySelector('.toast-progress-fill');
   
       if (hasProgress) {
           progressBar.style.display = 'block';
       }
   
       let dismissTimeout = setTimeout(() => {
           dismissToast();
       }, 3000);
   
       return {
           updateProgress: (percent) => {
               if (progressFill) progressFill.style.width = Math.min(100, Math.max(0, percent)) + '%';
           },
           remove: (delay = 3000) => {
               clearTimeout(dismissTimeout);
               setTimeout(() => {
                   dismissToast();
               }, delay);
           }
       };
   }
   
   function updateStartBtn() {
       if (instBuf) {
           startBtn.disabled = false;
           startBtn.innerText = "START SONG";
           mobileStartBtn.disabled = false;
           mobileStartBtn.innerText = "PLAY TRACK";
       }
   }
   
   async function decodeAudio(data) {
       try {
           let buffer = data;
           if (typeof data === 'string') buffer = await fetch(data).then(r => r.arrayBuffer());
           return await audioCtx.decodeAudioData(buffer);
       } catch(e) {
           showSafeError("Audio decoding failed. Unsupported format or network issue.");
           throw e;
       }
   }
   
   /* --- STORAGE PIPELINE --- */
   
   const DB_NAME = "FNF_ENGINE_DB";
   const STORE_NAME = "songpacks";
   
   function openDB() {
       return new Promise((resolve, reject) => {
           const req = indexedDB.open(DB_NAME, 1);
           req.onupgradeneeded = (e) => {
               const db = e.target.result;
               if (!db.objectStoreNames.contains(STORE_NAME)) {
                   db.createObjectStore(STORE_NAME, { keyPath: "id" });
               }
           };
           req.onsuccess = () => resolve(req.result);
           req.onerror = () => reject(req.error);
       });
   }
   
   async function saveWemToDB(id, packName, arrayBuffer) {
       try {
           const db = await openDB();
           const tx = db.transaction(STORE_NAME, "readwrite");
           tx.objectStore(STORE_NAME).put({ id, name: packName, buffer: arrayBuffer });
           return new Promise(r => tx.oncomplete = r);
       } catch(e) {}
   }
   
   async function getStoredWemsFromDB() {
       try {
           const db = await openDB();
           const tx = db.transaction(STORE_NAME, "readonly");
           const req = tx.objectStore(STORE_NAME).getAll();
           return new Promise(r => req.onsuccess = () => r(req.result || []));
       } catch(e) { return []; }
   }
   
   /* --- AUTOMATIC SONGPACK SEARCH PIPELINE --- */
   
   async function scanAndLoadSongpacks() {
       let manifestFiles = [];
       
       try {
           const res = await fetch('https://cdn.jsdelivr.net/gh/CJTG999/FNFWE-Songpacks@latest/index.json');
           if (res.ok) {
               manifestFiles = await res.json();
           }
       } catch (e) {}
   
       if (!Array.isArray(manifestFiles) || manifestFiles.length === 0) {
           const commonPacks = [""];
           manifestFiles = [];
           for (const fileName of commonPacks) {
               try {
                   const headRes = await fetch(`https://cdn.jsdelivr.net/gh/CJTG999/FNFWE-Songpacks@latest/${fileName}`, { method: 'HEAD' });
                   if (headRes.ok) {
                       manifestFiles.push(fileName);
                   }
               } catch (err) {}
           }
       }
   
       for (const fileName of manifestFiles) {
           const packName = fileName;
           const toast = showToast(`Found songpack: ${packName}`, true);
           try {
               const response = await fetch(`https://cdn.jsdelivr.net/gh/CJTG999/FNFWE-Songpacks@latest/${fileName}`);
               if (!response.ok) {
                   if (toast) toast.remove(500);
                   continue;
               }
               const contentLength = response.headers.get('content-length');
               const totalBytes = contentLength ? parseInt(contentLength, 10) : 0;
               
               let loadedBytes = 0;
               let reader = response.body.getReader();
               let chunks = [];
               
               while (true) {
                   const { done, value } = await reader.read();
                   if (done) break;
                   chunks.push(value);
                   loadedBytes += value.length;
                   if (totalBytes > 0 && toast) {
                       toast.updateProgress((loadedBytes / totalBytes) * 100);
                   }
               }
               
               let blob = new Blob(chunks);
               let arrayBuffer = await blob.arrayBuffer();
               if (toast) toast.updateProgress(100);
   
               const packId = "auto_pack_" + fileName;
               await saveWemToDB(packId, packName, arrayBuffer);
               const addedCount = await loadSongpackArchive(arrayBuffer, packName, packId);
               
               if (addedCount > 0) {
                   if (toast) toast.remove(1500);
               } else {
                   if (toast) toast.remove(500);
               }
           } catch (err) {
               if (toast) toast.remove(500);
           }
       }
   }
   
   /* --- ASSET INITIALIZATION --- */
   
   async function initAssets() {
       try {
           loadingStatus.innerText = "Loading audio & graphics...";
           hitSoundBuf = await decodeAudio(HITSOUND_URL);
           arrowSheet.src = ARROW_PNG_URL;
           await new Promise((r, rej) => { arrowSheet.onload = r; arrowSheet.onerror = rej; });
   
           atlasData = {
               LEFT:  { x: 156, y: 237, w: 154, h: 157 },
               DOWN:  { x: 479, y: 234, w: 157, h: 154 },
               UP:    { x: 637, y: 234, w: 157, h: 154 },
               RIGHT: { x: 311, y: 237, w: 154, h: 157 }
           };
   
           loadSettingsFromStorage();
   
           const savedPacks = await getStoredWemsFromDB();
           for (const item of savedPacks) {
               await loadSongpackArchive(item.buffer, item.name, item.id);
           }
   
           startBtn.innerText = "AWAITING SONG SELECT";
           mobileStartBtn.innerText = "SELECT SONG";
           showToast("Engine Ready");
   
           scanAndLoadSongpacks();
       } catch(e) {
           showSafeError("Failed to initialize engine assets.");
       } finally {
           setTimeout(() => loadingScreen.classList.add('hidden'), 500);
       }
   }
   
   /* --- BACKGROUND MEDIA ENGINE --- */
   
   function setBackgroundMedia(fileOrUrl, type) {
       if (!fileOrUrl || isMobileMode || activeRuntimeSettings.lowPower) {
           currentBgType = null;
           bgVideo.pause();
           bgVideo.src = "";
           bgImage.src = "";
           return;
       }
   
       const src = (typeof fileOrUrl === 'string') ? fileOrUrl : URL.createObjectURL(fileOrUrl);
   
       if (type === 'video' && activeRuntimeSettings.backgroundVideo) {
           currentBgType = 'video';
           bgImage.src = "";
           bgVideo.src = src;
           bgVideo.load();
       } else if (type === 'image') {
           currentBgType = 'image';
           bgVideo.pause();
           bgVideo.src = "";
           bgImage.src = src;
       }
   }
   
   document.getElementById('bg-file-up').onchange = (e) => {
       const file = e.target.files[0];
       if (!file) return;
       if (file.type.startsWith('video/')) {
           setBackgroundMedia(file, 'video');
           showToast("Background Video Active");
       } else if (file.type.startsWith('image/')) {
           setBackgroundMedia(file, 'image');
           showToast("Background Image Active");
       }
   };
   
   document.getElementById('bg-clear-btn').onclick = () => {
       setBackgroundMedia(null, null);
       document.getElementById('bg-file-up').value = "";
       showToast("Background Cleared");
   };
   
   /* --- SONGPACK ARCHIVE PARSER --- */
   
   async function loadSongpackArchive(fileData, packName = "songpack.wem", packId = null) {
       try {
           const zip = await JSZip.loadAsync(fileData);
           const songsFound = {};
   
           for (let path in zip.files) {
               const entry = zip.files[path];
               if (entry.dir) continue;
   
               const cleanPath = path.replace(/\\/g, '/');
               const parts = cleanPath.split('/').filter(p => p.length > 0);
               let songName = parts.length > 1 ? parts[parts.length - 2] : "Root Track";
               const fileName = parts[parts.length - 1].toLowerCase();
   
               if (!songsFound[songName]) {
                   songsFound[songName] = { inst: null, voc: null, chart: null, bgMedia: null, bgType: null, name: songName };
               }
   
               if (fileName === 'audio.wav' || fileName.startsWith('audio') || fileName.includes('inst') || fileName.includes('instrumental')) {
                   songsFound[songName].inst = entry;
               } else if (fileName.includes('voc') || fileName.includes('voices') || fileName.includes('vocal')) {
                   songsFound[songName].voc = entry;
               } else if (fileName.endsWith('.json')) {
                   if (!songsFound[songName].chart || fileName.includes(songName.toLowerCase())) {
                       songsFound[songName].chart = entry;
                   }
               } else if (fileName.endsWith('.mp4') || fileName.endsWith('.webm')) {
                   songsFound[songName].bgMedia = entry;
                   songsFound[songName].bgType = 'video';
               } else if (/\.(png|jpg|jpeg|webp|gif)$/.test(fileName)) {
                   songsFound[songName].bgMedia = entry;
                   songsFound[songName].bgType = 'image';
               }
           }
   
           const selects = [document.getElementById('preset-select'), document.getElementById('mobile-preset-select')];
           let addedCount = 0;
   
           for (let songKey in songsFound) {
               const s = songsFound[songKey];
               if (s.inst && s.chart) {
                   const uniqueId = packId ? `${packId}__${songKey}` : "pack_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5);
                   s.packId = packId;
                   importedPackSongs[uniqueId] = s;
   
                   selects.forEach(select => {
                       const opt = document.createElement('option');
                       opt.value = uniqueId;
                       opt.innerText = `(${packName}) ${s.name}`;
                       select.appendChild(opt);
                   });
                   addedCount++;
               }
           }
           return addedCount;
       } catch (err) {
           showSafeError("Could not parse songpack. Archive may be corrupted.");
           return 0;
       }
   }
   
   /* --- RENDER & TINTING PIPELINE --- */
   
   function updateTintCache() {
       const lanes = ["LEFT", "DOWN", "UP", "RIGHT"];
       lanes.forEach((name, i) => {
           const data = atlasData[name];
           if (!data) return;
           [tintCache, receptorCache].forEach(cache => {
               const tempCanvas = document.createElement('canvas');
               tempCanvas.width = data.w; 
               tempCanvas.height = data.h;
               const tctx = tempCanvas.getContext('2d');
               tctx.drawImage(arrowSheet, data.x, data.y, data.w, data.h, 0, 0, data.w, data.h);
               tctx.globalCompositeOperation = 'multiply';
               tctx.fillStyle = colors[i];
               tctx.fillRect(0, 0, data.w, data.h);
               tctx.globalCompositeOperation = 'destination-in';
               tctx.drawImage(arrowSheet, data.x, data.y, data.w, data.h, 0, 0, data.w, data.h);
               cache[i] = tempCanvas;
           });
       });
   }
   
   function playHitSound() {
       if (!hitSoundBuf) return;
       const source = audioCtx.createBufferSource();
       source.buffer = hitSoundBuf;
       source.connect(hitGain);
       source.start(0);
   }
   
   function createNoteSplash(x, y, lane) {
       if (!activeRuntimeSettings.noteSplashes || isMobileMode || activeRuntimeSettings.lowPower) return;
       const particleCount = 10;
       for (let i = 0; i < particleCount; i++) {
           const angle = Math.random() * Math.PI * 2;
           const speed = Math.random() * 5 + 2;
           splashes.push({
               x: x, y: y,
               vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
               radius: Math.random() * 6 + 3, color: colors[lane],
               alpha: 1.0, life: 1.0, decay: Math.random() * 0.05 + 0.04
           });
       }
   }
   
   function triggerRating(diff, x, y, lane) {
       let r = "SH!T";
       const absDiff = Math.abs(diff);
       if (absDiff < 45) { r = "Sick"; createNoteSplash(x, y, lane); }
       else if (absDiff < 90) r = "Good";
       else if (absDiff < 135) r = "Bad";
       
       comboUI.rating = r;
       comboUI.alpha = 1.0;
       comboUI.scale = 1.4;
       comboUI.yOffset = 0;
       comboUI.isFC = (totalMisses === 0);
   }
   
   function parseChart(json) {
       try {
           const data = json.song || json;
           currentSongBpm = Number(data.bpm) > 0 ? Number(data.bpm) : 100;
           notes = [];
           const sections = data.notes || [];
           
           sections.forEach(section => {
               if (!section.sectionNotes) return;
               section.sectionNotes.forEach(n => {
                   notes.push({
                       time: n[0],
                       lane: n[1] % 4,
                       isPlayer: n[1] < 4 ? section.mustHitSection : !section.mustHitSection,
                       holdLength: n[2] || 0,
                       hit: false, missed: false, holding: false, holdEnded: false
                   });
               });
           });
           notes.sort((a,b) => a.time - b.time);
           updateStartBtn();
       } catch(e) {
           showSafeError("Failed to parse chart file format.");
       }
   }
   
   function getReceptorMetrics() {
       const stageWidth = canvas.style.width ? parseInt(canvas.style.width, 10) : window.innerWidth;
       const stageHeight = canvas.style.height ? parseInt(canvas.style.height, 10) : window.innerHeight;
   
       const scale = activeRuntimeSettings.receptorScale || 1.0;
       const yOff = activeRuntimeSettings.receptorYOffset || 0;
   
       if (isMobileMode) {
           const laneWidth = stageWidth / 4;
           const size = Math.min(laneWidth * 0.9, 110) * scale;
           const y = (activeRuntimeSettings.downscroll ? stageHeight - size - 20 : 70) + yOff;
           return {
               playerX: (lane) => (lane * laneWidth) + (laneWidth - size) / 2,
               opponentX: (lane) => -999,
               size: size,
               y: y,
               laneWidth: laneWidth
           };
       } else {
           const size = 100 * scale;
           const spacing = 110 * scale;
           const sY = (activeRuntimeSettings.downscroll ? stageHeight - size - 60 : 100) + yOff;
           const centerOffset = stageWidth / 2;
           const pXOffset = activeRuntimeSettings.middlescroll ? centerOffset - (spacing * 2) : centerOffset + 40;
           const oXOffset = centerOffset - (4.36 * spacing);
           
           return {
               playerX: (lane) => pXOffset + (lane * spacing),
               opponentX: (lane) => oXOffset + (lane * spacing),
               size: size,
               y: sY,
               laneWidth: spacing
           };
       }
   }
   
   function drawShape(ctx, style, x, y, size, lane, isPressed) {
       const cx = x + size / 2;
       const cy = y + size / 2;
       const r = size / 2;
   
       ctx.save();
       ctx.fillStyle = colors[lane];
       ctx.strokeStyle = colors[lane];
       ctx.lineWidth = isPressed ? 6 : 3;
   
       if (isPressed && !activeRuntimeSettings.lowPower) {
           ctx.shadowColor = colors[lane];
           ctx.shadowBlur = 16;
       }
   
       if (style === "triangles") {
           ctx.beginPath();
           if (lane === 0) { ctx.moveTo(cx + r * 0.6, cy - r * 0.8); ctx.lineTo(cx - r * 0.8, cy); ctx.lineTo(cx + r * 0.6, cy + r * 0.8); }
           else if (lane === 1) { ctx.moveTo(cx - r * 0.8, cy - r * 0.6); ctx.lineTo(cx + r * 0.8, cy - r * 0.6); ctx.lineTo(cx, cy + r * 0.8); }
           else if (lane === 2) { ctx.moveTo(cx - r * 0.8, cy + r * 0.6); ctx.lineTo(cx + r * 0.8, cy + r * 0.6); ctx.lineTo(cx, cy - r * 0.8); }
           else { ctx.moveTo(cx - r * 0.6, cy - r * 0.8); ctx.lineTo(cx + r * 0.8, cy); ctx.lineTo(cx - r * 0.6, cy + r * 0.8); }
           ctx.closePath();
           if (isPressed) ctx.fill(); else ctx.stroke();
       } else if (style === "circles") {
           ctx.beginPath();
           ctx.arc(cx, cy, r * 0.75, 0, Math.PI * 2);
           if (isPressed) ctx.fill(); else ctx.stroke();
       } else if (style === "squares") {
           ctx.beginPath();
           const sq = size * 0.7;
           if (isPressed) ctx.fillRect(cx - sq/2, cy - sq/2, sq, sq);
           else ctx.strokeRect(cx - sq/2, cy - sq/2, sq, sq);
       } else {
           if (receptorCache[lane]) {
               const sprite = receptorCache[lane];
               const scale = size / sprite.width;
               ctx.globalAlpha = isPressed ? 1.0 : 0.45;
               if (isPressed) {
                   ctx.save();
                   ctx.translate(cx, cy);
                   ctx.scale(1.05, 1.05);
                   ctx.drawImage(sprite, -size / 2, -size / 2, sprite.width * scale, sprite.height * scale);
                   ctx.restore();
               } else {
                   ctx.drawImage(sprite, x, y, sprite.width * scale, sprite.height * scale);
               }
           }
       }
       ctx.restore();
   }
   
   function drawReceptor(ctx, x, y, size, lane, isPressed) {
       const style = activeRuntimeSettings.noteStyle || "arrows";
       drawShape(ctx, style, x, y, size, lane, isPressed);
   }
   
   function drawNote(ctx, x, y, size, lane, isPlayer) {
       const style = activeRuntimeSettings.noteStyle || "arrows";
       if (style === "arrows") {
           if (tintCache[lane]) {
               const sprite = tintCache[lane];
               const scale = size / sprite.width;
               ctx.save();
               if (!isPlayer) ctx.filter = 'grayscale(100%) brightness(50%)';
               ctx.drawImage(sprite, x, y, sprite.width * scale, sprite.height * scale);
               ctx.restore();
           }
       } else {
           drawShape(ctx, style, x, y, size, lane, true);
       }
   }
   
   function drawHoldTail(ctx, x, yHead, yEnd, size, lane, isHolding) {
       const cx = x + size / 2;
       const width = size * 0.22;
       const startY = Math.min(yHead, yEnd);
       const endY = Math.max(yHead, yEnd);
       const height = endY - startY;
   
       if (height <= 0) return;
   
       ctx.save();
       ctx.fillStyle = colors[lane];
       ctx.globalAlpha = isHolding ? 0.85 : 0.45;
       ctx.fillRect(cx - width / 2, startY, width, height);
   
       ctx.beginPath();
       ctx.arc(cx, activeRuntimeSettings.downscroll ? startY : endY, width / 2, 0, Math.PI * 2);
       ctx.fill();
       ctx.restore();
   }
   
   /* --- DIRECT POINTER & SLIDE INPUT PIPELINE --- */
   
   function processPointerEvent(e) {
       if (!isPlaying || isPaused) return;
   
       const stage = document.getElementById('main-stage');
       const rect = stage.getBoundingClientRect();
       const metrics = getReceptorMetrics();
   
       if (e.type === "pointerdown") {
           try { stage.setPointerCapture(e.pointerId); } catch(err) {}
       }
   
       if (e.type === "pointerdown" || e.type === "pointermove") {
           const x = e.clientX - rect.left;
           let targetLane = -1;
   
           if (isMobileMode) {
               targetLane = Math.min(3, Math.max(0, Math.floor(x / metrics.laneWidth)));
           } else {
               for (let l = 0; l < 4; l++) {
                   const rx = metrics.playerX(l);
                   if (x >= rx && x <= rx + metrics.size) {
                       targetLane = l; break;
                   }
               }
           }
   
           const prevLane = activePointers.get(e.pointerId);
   
           if (prevLane !== undefined && prevLane !== targetLane) {
               releaseLaneInput(prevLane, e.pointerId);
               if (targetLane !== -1) {
                   activePointers.set(e.pointerId, targetLane);
                   pressLaneInput(targetLane, e.pointerId);
               } else {
                   activePointers.delete(e.pointerId);
               }
           } else if (prevLane === undefined && targetLane !== -1) {
               activePointers.set(e.pointerId, targetLane);
               pressLaneInput(targetLane, e.pointerId);
           }
       } else if (e.type === "pointerup" || e.type === "pointercancel") {
           try { stage.releasePointerCapture(e.pointerId); } catch(err) {}
           const prevLane = activePointers.get(e.pointerId);
           if (prevLane !== undefined) {
               releaseLaneInput(prevLane, e.pointerId);
               activePointers.delete(e.pointerId);
           }
       }
   }
   
   function pressLaneInput(lane, pointerId) {
       keyPressedState[lane] = true;
       if (isPlaying && !activeRuntimeSettings.botplay) {
           const note = activeNotes.find(n => n.isPlayer && !n.hit && !n.missed && n.lane === lane && Math.abs(n.time - songTime) < 200);
           if (note) { 
               const diff = note.time - songTime;
               note.hit = true; 
               if (note.holdLength > 0) note.holding = true;
               health = Math.min(1, health + 0.02); 
               score += 100; combo++; totalHits++;
               playHitSound();
   
               const metrics = getReceptorMetrics();
               triggerRating(diff, metrics.playerX(lane) + metrics.size / 2, metrics.y + metrics.size / 2, lane);
           } else if (!activeRuntimeSettings.ghostTapping) { 
               health -= 0.04; combo = 0; totalMisses++;
           }
       }
   }
   
   function releaseLaneInput(lane, pointerId) {
       let stillHeld = false;
       for (let [id, l] of activePointers.entries()) {
           if (id !== pointerId && l === lane) {
               stillHeld = true;
               break;
           }
       }
       if (!stillHeld) {
           keyPressedState[lane] = false;
       }
   }
   
   const mainStage = document.getElementById('main-stage');
   mainStage.addEventListener('pointerdown', processPointerEvent);
   mainStage.addEventListener('pointermove', processPointerEvent);
   mainStage.addEventListener('pointerup', processPointerEvent);
   mainStage.addEventListener('pointercancel', processPointerEvent);
   
   /* --- EVENT LISTENERS & UI BINDINGS --- */
   
   document.getElementById('vol-master').oninput = (e) => {
       appSettings.masterVolume = Math.round(parseFloat(e.target.value) * 100);
       applySettingsToEngine(); saveSettingsToStorage();
   };
   document.getElementById('vol-song').oninput = (e) => {
       appSettings.songVolume = Math.round(parseFloat(e.target.value) * 100);
       applySettingsToEngine(); saveSettingsToStorage();
   };
   document.getElementById('vol-hitsound').oninput = (e) => {
       appSettings.hitSoundVolume = Math.round(parseFloat(e.target.value) * 100);
       applySettingsToEngine(); saveSettingsToStorage();
   };
   
   document.getElementById('speed-slider').oninput = (e) => {
       appSettings.scrollSpeed = parseFloat(e.target.value);
       applySettingsToEngine(); saveSettingsToStorage();
   };
   
   document.getElementById('playspeed-slider').oninput = (e) => {
       appSettings.playbackSpeed = parseFloat(e.target.value);
       applySettingsToEngine(); saveSettingsToStorage();
   };
   
   document.getElementById('offset-slider').oninput = (e) => {
       appSettings.songOffset = parseInt(e.target.value, 10);
       applySettingsToEngine(); saveSettingsToStorage();
   };
   
   document.getElementById('input-delay-slider').oninput = (e) => {
       appSettings.inputDelay = parseInt(e.target.value, 10);
       applySettingsToEngine(); saveSettingsToStorage();
   };
   
   /* Input Delay Calculator */
   let delaySamples = [];
   let delayInterval = null;
   let delayNextPulseTime = 0;
   
   document.getElementById('open-calc-btn').onclick = () => {
       document.getElementById('delay-calc-modal').classList.remove('hidden');
       delaySamples = [];
       document.getElementById('calc-samples-count').innerText = "Samples: 0 / 10";
       document.getElementById('calc-result-val').innerText = "0 ms";
       document.getElementById('calc-apply-btn').disabled = true;
   
       delayNextPulseTime = performance.now() + 600;
       delayInterval = setInterval(() => {
           let box = document.getElementById('calc-pulse-box');
           box.style.transform = 'scale(1.2)';
           setTimeout(() => box.style.transform = 'scale(1)', 100);
           delayNextPulseTime = performance.now() + 600;
       }, 600);
   };
   
   document.getElementById('calc-close-btn').onclick = () => {
       document.getElementById('delay-calc-modal').classList.add('hidden');
       clearInterval(delayInterval);
   };
   
   const handleDelayTap = () => {
       if (delaySamples.length >= 10) return;
       let timeNow = performance.now();
       let diff = timeNow - delayNextPulseTime;
       if (Math.abs(diff) < 300) {
           delaySamples.push(diff);
           document.getElementById('calc-samples-count').innerText = `Samples: ${delaySamples.length} / 10`;
           
           let avg = delaySamples.reduce((a, b) => a + b, 0) / delaySamples.length;
           document.getElementById('calc-result-val').innerText = `${Math.round(avg)} ms`;
           
           if (delaySamples.length >= 10) {
               document.getElementById('calc-apply-btn').disabled = false;
           }
       }
   };
   
   document.getElementById('calc-tap-btn').onclick = handleDelayTap;
   
   document.getElementById('calc-apply-btn').onclick = () => {
       let avg = delaySamples.reduce((a, b) => a + b, 0) / delaySamples.length;
       appSettings.inputDelay = Math.round(avg);
       applySettingsToEngine(); saveSettingsToStorage();
       document.getElementById('delay-calc-modal').classList.add('hidden');
       clearInterval(delayInterval);
   };
   
   const handleNoteStyleChange = (val) => {
       appSettings.noteStyle = val;
       applySettingsToEngine(); saveSettingsToStorage();
   };
   
   document.getElementById('note-style-select').onchange = (e) => handleNoteStyleChange(e.target.value);
   document.getElementById('mobile-note-style-select').onchange = (e) => handleNoteStyleChange(e.target.value);
   
   document.getElementById('mobile-speed-slider').oninput = (e) => {
       appSettings.scrollSpeed = parseFloat(e.target.value);
       applySettingsToEngine(); saveSettingsToStorage();
   };
   document.getElementById('mobile-vol-slider').oninput = (e) => {
       appSettings.masterVolume = Math.round(parseFloat(e.target.value) * 100);
       applySettingsToEngine(); saveSettingsToStorage();
   };
   
   document.getElementById('mobile-bot-toggle').onclick = () => {
       appSettings.botplay = !appSettings.botplay;
       applySettingsToEngine(); saveSettingsToStorage();
   };
   
   document.getElementById('fps-toggle').onclick = () => {
       appSettings.fpsCounter = !appSettings.fpsCounter;
       applySettingsToEngine(); saveSettingsToStorage();
   };
   const mFpsBtn = document.getElementById('mobile-fps-toggle');
   if (mFpsBtn) {
       mFpsBtn.onclick = () => {
           appSettings.fpsCounter = !appSettings.fpsCounter;
           applySettingsToEngine(); saveSettingsToStorage();
       };
   }
   
   document.getElementById('vsync-toggle').onclick = () => {
       appSettings.vsync = !appSettings.vsync;
       applySettingsToEngine(); saveSettingsToStorage();
   };
   const mVsyncBtn = document.getElementById('mobile-vsync-toggle');
   if (mVsyncBtn) {
       mVsyncBtn.onclick = () => {
           appSettings.vsync = !appSettings.vsync;
           applySettingsToEngine(); saveSettingsToStorage();
       };
   }
   
   document.getElementById('scroll-toggle').onclick = () => {
       appSettings.downscroll = !appSettings.downscroll;
       applySettingsToEngine(); saveSettingsToStorage();
   };
   
   document.getElementById('middle-toggle').onclick = () => {
       appSettings.middlescroll = !appSettings.middlescroll;
       applySettingsToEngine(); saveSettingsToStorage();
   };
   
   document.getElementById('performance-toggle').onclick = () => {
       appSettings.performanceMode = !appSettings.performanceMode;
       applySettingsToEngine();
       resizeCanvas();
       saveSettingsToStorage();
   };

   document.getElementById('start-countdown-toggle').onclick = () => {
       appSettings.startCountdown = !appSettings.startCountdown;
       applySettingsToEngine(); saveSettingsToStorage();
   };
   
   document.getElementById('bot-toggle').onclick = () => {
       appSettings.botplay = !appSettings.botplay;
       applySettingsToEngine(); saveSettingsToStorage();
   };
   
   document.getElementById('ghost-toggle').onclick = () => {
       appSettings.ghostTapping = !appSettings.ghostTapping;
       applySettingsToEngine(); saveSettingsToStorage();
   };
   
   [0, 1, 2, 3].forEach(i => {
       const keyBtn = document.getElementById(`key-${i}`);
       if (keyBtn) {
           keyBtn.onclick = () => {
               keyBtn.innerText = "...";
               keybindListening = i;
           };
       }
   });
   
   [0, 1, 2, 3].forEach(i => {
       const padBtn = document.getElementById(`pad-${i}`);
       if (padBtn) {
           padBtn.onclick = () => {
               padBtn.innerText = "...";
               padbindListening = i;
           };
       }
   });
   
   ['slider-rec-y', 'm-slider-rec-y'].forEach(id => {
       const el = document.getElementById(id);
       if (el) el.oninput = (e) => { appSettings.receptorYOffset = parseInt(e.target.value, 10); applySettingsToEngine(); saveSettingsToStorage(); }
   });
   ['slider-rec-size', 'm-slider-rec-size'].forEach(id => {
       const el = document.getElementById(id);
       if (el) el.oninput = (e) => { appSettings.receptorScale = parseFloat(e.target.value); applySettingsToEngine(); saveSettingsToStorage(); }
   });
   ['slider-ui-x', 'm-slider-ui-x'].forEach(id => {
       const el = document.getElementById(id);
       if (el) el.oninput = (e) => { appSettings.uiXOffset = parseInt(e.target.value, 10); applySettingsToEngine(); saveSettingsToStorage(); }
   });
   ['slider-ui-y', 'm-slider-ui-y'].forEach(id => {
       const el = document.getElementById(id);
       if (el) el.oninput = (e) => { appSettings.uiYOffset = parseInt(e.target.value, 10); applySettingsToEngine(); saveSettingsToStorage(); }
   });
   ['slider-ui-scale', 'm-slider-ui-scale'].forEach(id => {
       const el = document.getElementById(id);
       if (el) el.oninput = (e) => { appSettings.uiScale = parseFloat(e.target.value); applySettingsToEngine(); saveSettingsToStorage(); }
   });
   
   const handlePresetChange = async (val) => {
       if (!val) return;
       document.getElementById('preset-select').value = val;
       document.getElementById('mobile-preset-select').value = val;
   
       if (BUILT_IN_PRESETS[val]) {
           showToast("Loading Track...");
           const p = BUILT_IN_PRESETS[val];
           instBuf = await decodeAudio(p.inst);
           vocBuf = p.voc ? await decodeAudio(p.voc) : null;
           parseChart(await fetch(p.chart).then(r => r.json()));
           updateStartBtn();
           showToast("Preset Loaded");
       } else if (importedPackSongs[val]) {
           showToast("Loading Track...");
           const p = importedPackSongs[val];
           instBuf = await decodeAudio(await p.inst.async("arraybuffer"));
           vocBuf = p.voc ? await decodeAudio(await p.voc.async("arraybuffer")) : null;
           parseChart(JSON.parse(await p.chart.async("string")));
           if (p.bgMedia && !isMobileMode && !activeRuntimeSettings.lowPower) {
               const blob = new Blob([await p.bgMedia.async("arraybuffer")]);
               setBackgroundMedia(blob, p.bgType);
           }
           updateStartBtn();
           showToast("Track Loaded");
       }
   };
   
   document.getElementById('preset-select').onchange = (e) => handlePresetChange(e.target.value);
   document.getElementById('mobile-preset-select').onchange = (e) => handlePresetChange(e.target.value);
   
   const handleFileUpload = async (file) => {
       if (!file) return;
       const packId = "user_pack_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5);
       loadingScreen.classList.remove('hidden');
       const arrayBuffer = await file.arrayBuffer();
       await saveWemToDB(packId, file.name, arrayBuffer);
       await loadSongpackArchive(arrayBuffer, file.name, packId);
       setTimeout(() => loadingScreen.classList.add('hidden'), 500);
   };
   
   document.getElementById('songpack-up').onchange = (e) => handleFileUpload(e.target.files[0]);
   document.getElementById('mobile-songpack-up').onchange = (e) => handleFileUpload(e.target.files[0]);
   
   /* --- ENGINE CONTROL FLOW --- */
   
   async function loadCountdownSounds() {
       for (const label of ['3', '2', '1', 'GO!']) {
           const file = label === 'GO!' ? 'go.ogg' : label + '.ogg';
           try {
               const response = await fetch('assets/' + file);
               if (!response.ok) continue;
               countdownSoundBuffers[label] = await audioCtx.decodeAudioData(await response.arrayBuffer());
           } catch (e) {
               // Countdown visuals still work if optional sound files aren't present yet.
           }
       }
   }

   function playCountdownSound(label) {
       const buffer = countdownSoundBuffers[label];
       if (!buffer) return;
       try {
           const source = audioCtx.createBufferSource();
           source.buffer = buffer;
           source.connect(hitGain);
           source.start(0);
       } catch (e) {}
   }

   async function start() {
       if (!instBuf) return;
       if (audioCtx.state === 'suspended') await audioCtx.resume();
       
       isPlaying = true; isPaused = false; isCountingDown = false;
       health = 0.5; score = 0; combo = 0; totalMisses = 0; totalHits = 0; totalNotesPassed = 0;
       splashes = [];
       clearAllTouchInputs();
   
       const toastContainer = document.getElementById('toast-container');
       if (toastContainer) toastContainer.innerHTML = '';
       
       activeNotes = notes.map(n => ({...n, hit: false, missed: false, holding: false, holdEnded: false}));
       
       instSource = audioCtx.createBufferSource(); 
       instSource.buffer = instBuf;
       instSource.playbackRate.value = activeRuntimeSettings.playbackSpeed;
       instSource.connect(musicGain);
   
       if (vocBuf) {
           vocSource = audioCtx.createBufferSource(); 
           vocSource.buffer = vocBuf;
           vocSource.playbackRate.value = activeRuntimeSettings.playbackSpeed;
           vocSource.connect(musicGain);
       }
   
       document.body.classList.add('playing-active');
       startScreen.classList.add('hidden');
       pauseScreen.classList.add('hidden');
       resizeCanvas();

       if (activeRuntimeSettings.startCountdown) {
           isCountingDown = true;
           const beatMs = 60000 / (currentSongBpm > 0 ? currentSongBpm : 100);
           const countdownLabels = ['3', '2', '1', 'GO!'];
           pauseCountdownOverlay.classList.remove('hidden');
           requestAnimationFrame(loop);
           await new Promise(resolve => {
               let beat = 0;
               const showBeat = () => {
                   pauseCountdownOverlay.innerText = countdownLabels[beat];
                   playCountdownSound(countdownLabels[beat]);
                   beat++;
                   if (beat >= countdownLabels.length) {
                       setTimeout(() => {
                           pauseCountdownOverlay.classList.add('hidden');
                           isCountingDown = false;
                           resolve();
                       }, beatMs);
                   } else {
                       setTimeout(showBeat, beatMs);
                   }
               };
               showBeat();
           });
       }

       startTime = audioCtx.currentTime;
       instSource.start(0); 
       if (vocSource) vocSource.start(0);
   
       if (currentBgType === 'video' && !isMobileMode && !activeRuntimeSettings.lowPower) {
           bgVideo.currentTime = 0;
           bgVideo.playbackRate = activeRuntimeSettings.playbackSpeed;
           bgVideo.play().catch(e => {});
       }
   
       if (!activeRuntimeSettings.startCountdown) requestAnimationFrame(loop);
   }
   
   function stop() {
       isPlaying = false; isPaused = false; isCountingDown = false;
       clearAllTouchInputs();
       document.body.classList.remove('playing-active');
       try { if(instSource) instSource.stop(); if(vocSource) vocSource.stop(); } catch(e){}
       if (currentBgType === 'video') bgVideo.pause();
       pauseScreen.classList.add('hidden');
       pauseCountdownOverlay.classList.add('hidden');
       startScreen.classList.remove('hidden');
   }
   
   function pauseGame() {
       if (!isPlaying || isPaused || isCountingDown) return;
       isPaused = true;
       clearAllTouchInputs();
       document.body.classList.remove('playing-active');
       pausedAt = (audioCtx.currentTime - startTime) * activeRuntimeSettings.playbackSpeed;
       try { if (instSource) instSource.stop(); } catch(e) {}
       try { if (vocSource) vocSource.stop(); } catch(e) {}
       if (currentBgType === 'video') bgVideo.pause();
       pauseSelectedIndex = 0;
       updatePauseMenuUI();
       pauseScreen.classList.remove('hidden');
   }
   
   async function resumeGameWithCountdown() {
       if (!isPlaying || !isPaused) return;
       if (audioCtx.state === 'suspended') await audioCtx.resume();
       pauseScreen.classList.add('hidden');
       isCountingDown = true;

       const beatMs = 60000 / (currentSongBpm > 0 ? currentSongBpm : 100);
       const countdownLabels = ['3', '2', '1', 'GO!'];
       pauseCountdownOverlay.classList.remove('hidden');

       let beat = 0;
       const showBeat = () => {
           pauseCountdownOverlay.innerText = countdownLabels[beat];
           playCountdownSound(countdownLabels[beat]);
           beat++;
           if (beat >= countdownLabels.length) {
               setTimeout(() => {
                   pauseCountdownOverlay.classList.add('hidden');
                   isCountingDown = false;
                   executeResume();
               }, beatMs);
           } else {
               setTimeout(showBeat, beatMs);
           }
       };
       showBeat();
   }
   
   function executeResume() {
       instSource = audioCtx.createBufferSource();
       instSource.buffer = instBuf;
       instSource.playbackRate.value = activeRuntimeSettings.playbackSpeed;
       instSource.connect(musicGain);
       if (vocBuf) {
           vocSource = audioCtx.createBufferSource();
           vocSource.buffer = vocBuf;
           vocSource.playbackRate.value = activeRuntimeSettings.playbackSpeed;
           vocSource.connect(musicGain);
       }
       startTime = audioCtx.currentTime - (pausedAt / activeRuntimeSettings.playbackSpeed);
       instSource.start(0, pausedAt);
       if (vocSource) vocSource.start(0, pausedAt);
       if (currentBgType === 'video' && !isMobileMode && !activeRuntimeSettings.lowPower) {
           bgVideo.currentTime = Math.max(0, pausedAt);
           bgVideo.playbackRate = activeRuntimeSettings.playbackSpeed;
           bgVideo.play().catch(e => {});
       }
       isPaused = false;
       document.body.classList.add('playing-active');
       requestAnimationFrame(loop);
   }
   
   function updatePauseMenuUI() {
       pauseBtns.forEach((btn, idx) => {
           if (btn) btn.classList.toggle('active', idx === pauseSelectedIndex);
       });
   }
   
   function triggerPauseAction(action) {
       if (action === 'resume') resumeGameWithCountdown();
       else if (action === 'restart') { stop(); start(); }
       else if (action === 'end') stop();
   }
   
   pauseBtns.forEach((btn, idx) => {
       if (!btn) return;
       btn.onmouseenter = () => { pauseSelectedIndex = idx; updatePauseMenuUI(); };
       btn.onclick = () => triggerPauseAction(btn.getAttribute('data-action'));
   });
   
   document.getElementById('mobile-pause-btn').onclick = pauseGame;
   
   function pollGamepad() {
       const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
       let gp = null;
       if (gamepadIndex !== null && gamepads[gamepadIndex]) {
           gp = gamepads[gamepadIndex];
       } else {
           for (let i = 0; i < gamepads.length; i++) {
               if (gamepads[i] && gamepads[i].connected) {
                   gp = gamepads[i];
                   gamepadIndex = i;
                   break;
               }
           }
       }
       if (!gp) return;
   
       if (padbindListening !== -1) {
           for (let b = 0; b < gp.buttons.length; b++) {
               const btn = gp.buttons[b];
               const pressed = typeof btn === 'object' ? btn.pressed : btn > 0.5;
               if (pressed) {
                   const padProps = ['padLeft', 'padDown', 'padUp', 'padRight'];
                   appSettings[padProps[padbindListening]] = b;
                   applySettingsToEngine();
                   saveSettingsToStorage();
                   padbindListening = -1;
                   break;
               }
           }
           return;
       }
   
       const isBtnPressed = (bIdx) => {
           if (bIdx === undefined || bIdx === null || bIdx < 0 || !gp.buttons[bIdx]) return false;
           const b = gp.buttons[bIdx];
           return typeof b === 'object' ? b.pressed : b > 0.5;
       };
   
       const dpadUp = isBtnPressed(12);
       const dpadDown = isBtnPressed(13);
       const dpadLeft = isBtnPressed(14);
       const dpadRight = isBtnPressed(15);
   
       const faceDown = isBtnPressed(0);
       const faceRight = isBtnPressed(1);
       const faceLeft = isBtnPressed(2);
       const faceUp = isBtnPressed(3);
   
       const l1 = isBtnPressed(4);
       const r1 = isBtnPressed(5);
       const l2 = isBtnPressed(6);
       const r2 = isBtnPressed(7);
   
       const startBtnPad = isBtnPressed(9);
   
       if (isPaused) {
           const navUp = dpadUp || (gp.axes[1] && gp.axes[1] < -0.5);
           const navDown = dpadDown || (gp.axes[1] && gp.axes[1] > 0.5);
           const confirm = faceDown || startBtnPad;
   
           if (navUp && !padMenuPrevState.up) {
               pauseSelectedIndex = (pauseSelectedIndex - 1 + pauseBtns.length) % pauseBtns.length;
               updatePauseMenuUI();
           }
           if (navDown && !padMenuPrevState.down) {
               pauseSelectedIndex = (pauseSelectedIndex + 1) % pauseBtns.length;
               updatePauseMenuUI();
           }
           if (confirm && !padMenuPrevState.confirm) {
               triggerPauseAction(pauseBtns[pauseSelectedIndex].getAttribute('data-action'));
           }
   
           padMenuPrevState.up = !!navUp;
           padMenuPrevState.down = !!navDown;
           padMenuPrevState.confirm = !!confirm;
           return;
       }
   
       if (!isPlaying) {
           if (startBtnPad && !padMenuPrevState.start) {
               if (!startBtn.disabled) start();
           }
           padMenuPrevState.start = !!startBtnPad;
           return;
       }
   
       if (startBtnPad && !padMenuPrevState.start) {
           pauseGame();
           padMenuPrevState.start = !!startBtnPad;
           return;
       }
       padMenuPrevState.start = !!startBtnPad;
   
       for (let lane = 0; lane < 4; lane++) {
           let isPressed = isBtnPressed(padBinds[lane]);
   
           if (lane === 0 && (dpadLeft || faceLeft || l1 || l2)) isPressed = true;
           if (lane === 1 && (dpadDown || faceDown || l1 || l2)) isPressed = true;
           if (lane === 2 && (dpadUp || faceUp || r1 || r2)) isPressed = true;
           if (lane === 3 && (dpadRight || faceRight || r1 || r2)) isPressed = true;
   
           if (isPressed && !padState[lane]) {
               padState[lane] = true;
               pressLaneInput(lane, "pad_" + lane);
           } else if (!isPressed && padState[lane]) {
               padState[lane] = false;
               releaseLaneInput(lane, "pad_" + lane);
           }
       }
   }
   
   window.addEventListener("gamepadconnected", (e) => {
       gamepadIndex = e.gamepad.index;
       showToast(`Controller Connected: ${e.gamepad.id}`);
   });
   
   window.addEventListener("gamepaddisconnected", (e) => {
       if (gamepadIndex === e.gamepad.index) gamepadIndex = null;
       showToast("Controller Disconnected");
   });
   
   function loop(now) {
       pollGamepad();
       if (!isPlaying || isPaused) return;
       const countdownRendering = isCountingDown;
   
       if (!countdownRendering && activeRuntimeSettings.fpsCounter) {
           frameCount++;
           if (now - lastFpsUpdate >= 500) {
               fps = Math.round((frameCount * 1000) / (now - lastFpsUpdate));
               frameCount = 0;
               lastFpsUpdate = now;
               const fpsElem = document.getElementById('fps-display');
               if (fpsElem) fpsElem.innerText = `FPS: ${fps}`;
           }
       }
   
       const stageWidth = canvas.style.width ? parseInt(canvas.style.width, 10) : window.innerWidth;
       const stageHeight = canvas.style.height ? parseInt(canvas.style.height, 10) : window.innerHeight;
   
       if (!countdownRendering) {
           const rawTime = (audioCtx.currentTime - startTime) * 1000 * activeRuntimeSettings.playbackSpeed;
           songTime = rawTime - activeRuntimeSettings.songOffset - (activeRuntimeSettings.inputDelay || 0);
       }
   
       ctx.fillStyle = '#08090d'; 
       ctx.fillRect(0, 0, stageWidth, stageHeight);
   
       if (!isMobileMode && !activeRuntimeSettings.lowPower && !activeRuntimeSettings.performanceMode) {
           ctx.save();
           ctx.globalAlpha = (activeRuntimeSettings.backgroundOpacity ?? 100) / 100;
           if (currentBgType === 'image' && bgImage.complete && bgImage.naturalWidth !== 0) {
               ctx.drawImage(bgImage, 0, 0, stageWidth, stageHeight);
           } else if (currentBgType === 'video' && bgVideo.readyState >= 2) {
               ctx.drawImage(bgVideo, 0, 0, stageWidth, stageHeight);
           }
           ctx.restore();
       }
   
       const metrics = getReceptorMetrics();
       opponentPressedState = [false, false, false, false];
   
       if (!countdownRendering) activeNotes.forEach(n => {
           if (n.holdLength > 0 && n.holding) {
               if (n.isPlayer && !activeRuntimeSettings.botplay && !keyPressedState[n.lane]) {
                   n.holding = false; n.holdEnded = true; 
               } else if (songTime >= n.time + n.holdLength) {
                   n.holding = false; n.holdEnded = true; score += 50; health = Math.min(1, health + 0.02);
               }
               if (n.isPlayer && activeRuntimeSettings.botplay) keyPressedState[n.lane] = true;
               if (!n.isPlayer) opponentPressedState[n.lane] = true;
           }
   
           const isDone = n.missed || (n.hit && !n.holding && (n.holdLength <= 0 || n.holdEnded));
           if (isDone) return;
   
           const diff = n.time - songTime;
           const y = activeRuntimeSettings.downscroll ? metrics.y - (diff * activeRuntimeSettings.scrollSpeed) : metrics.y + (diff * activeRuntimeSettings.scrollSpeed);
   
           if (!n.hit && diff < -200) { 
               n.missed = true; 
               if (n.isPlayer) { health -= 0.08; combo = 0; totalMisses++; totalNotesPassed++; } 
           }
   
           if (activeRuntimeSettings.botplay && n.isPlayer && !n.hit && diff <= 0) { 
               n.hit = true; 
               if (n.holdLength > 0) n.holding = true;
               playHitSound(); combo++; totalHits++; totalNotesPassed++;
               triggerRating(0, metrics.playerX(n.lane) + metrics.size / 2, metrics.y + metrics.size / 2, n.lane); 
           }
           if (!n.isPlayer && !n.hit && diff <= 0) { 
               n.hit = true; 
               if (n.holdLength > 0) n.holding = true;
               opponentPressedState[n.lane] = true; 
           }
   
           if (!n.isPlayer && (isMobileMode || activeRuntimeSettings.middlescroll)) return;
   
           const noteX = n.isPlayer ? metrics.playerX(n.lane) : metrics.opponentX(n.lane);
   
           if (n.holdLength > 0) {
               const diffEnd = (n.time + n.holdLength) - songTime;
               const yEnd = activeRuntimeSettings.downscroll ? metrics.y - (diffEnd * activeRuntimeSettings.scrollSpeed) : metrics.y + (diffEnd * activeRuntimeSettings.scrollSpeed);
               let yHead = n.holding ? metrics.y : y;
               drawHoldTail(ctx, noteX, yHead, yEnd, metrics.size, n.lane, n.holding);
           }
   
           if (!n.hit && (y >= -200 && y <= stageHeight + 200)) {
               drawNote(ctx, noteX, y, metrics.size, n.lane, n.isPlayer);
           }
       });
   
       for (let i = 0; i < 8; i++) {
           const lane = i % 4;
           const isPlayer = i >= 4;
           if (!isPlayer && (isMobileMode || activeRuntimeSettings.middlescroll)) continue;
           const x = isPlayer ? metrics.playerX(lane) : metrics.opponentX(lane);
           const pressed = isPlayer ? keyPressedState[lane] : opponentPressedState[lane];
           drawReceptor(ctx, x, metrics.y, metrics.size, lane, pressed);
       }
   
       if (isMobileMode) {
           ctx.save();
           const uX = activeRuntimeSettings.uiXOffset || 0;
           const uY = activeRuntimeSettings.uiYOffset || 0;
           const uScale = activeRuntimeSettings.uiScale || 1.0;
           ctx.translate(uX, uY);
           ctx.scale(uScale, uScale);
   
           ctx.fillStyle = "rgba(10, 12, 18, 0.85)";
           ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
           ctx.lineWidth = 1;
           ctx.fillRect(12, 12, stageWidth - 70, 48);
           ctx.strokeRect(12, 12, stageWidth - 70, 48);
   
           ctx.font = "bold 12px JetBrains Mono";
           ctx.fillStyle = "#00d2ff";
           ctx.fillText(`SCORE: ${score}`, 22, 30);
   
           ctx.fillStyle = totalMisses > 0 ? "#f9393f" : "#8d94a8";
           ctx.fillText(`MISS: ${totalMisses}`, 150, 30);
   
           ctx.fillStyle = "#ffd700";
           ctx.fillText(`COMBO: ${combo}`, 150, 48);
           ctx.restore();
       } else {
           const missX = (activeRuntimeSettings.middlescroll ? 180 : stageWidth / 2) + (activeRuntimeSettings.uiXOffset || 0);
           const missY = (activeRuntimeSettings.downscroll ? 200 : stageHeight - 200) + (activeRuntimeSettings.uiYOffset || 0);
           const uScale = activeRuntimeSettings.uiScale || 1.0;
   
           ctx.save();
           ctx.translate(missX, missY);
           ctx.scale(uScale, uScale);
           ctx.textAlign = "center";
           ctx.textBaseline = "middle";
           ctx.fillStyle = "rgba(10, 12, 18, 0.85)";
           ctx.strokeStyle = totalMisses > 0 ? "rgba(249, 57, 63, 0.8)" : "rgba(56, 239, 125, 0.8)";
           ctx.lineWidth = 2;
           ctx.fillRect(-60, -24, 120, 48);
           ctx.strokeRect(-60, -24, 120, 48);
   
           ctx.font = "bold 10px Outfit";
           ctx.fillStyle = "#8d94a8";
           ctx.fillText("MISSES", 0, -10);
   
           ctx.font = "bold 20px JetBrains Mono";
           ctx.fillStyle = totalMisses > 0 ? "#f9393f" : "#38ef7d";
           ctx.fillText(totalMisses, 0, 10);
           ctx.restore();
       }
   
       ctx.save();
       const uiX = (stageWidth / 2) + (activeRuntimeSettings.uiXOffset || 0);
       const uiY = (isMobileMode ? 140 : stageHeight / 2 - 50) + (activeRuntimeSettings.uiYOffset || 0);
       const uScaleBase = activeRuntimeSettings.uiScale || 1.0;
   
       ctx.textAlign = "center"; ctx.textBaseline = "middle";
   
       if (combo > 0 && !isMobileMode && !activeRuntimeSettings.performanceMode) {
           ctx.fillStyle = comboUI.isFC ? "#ffd700" : "#ffffff";
           ctx.font = `bold ${36 * uScaleBase}px Outfit`;
           ctx.fillText(combo, uiX, uiY + 50);
       }
   
       if (comboUI.alpha > 0 && !activeRuntimeSettings.performanceMode) {
           ctx.globalAlpha = comboUI.alpha;
           comboUI.yOffset -= 1.5; 
           if (comboUI.scale > 1.0) comboUI.scale -= 0.05;
           comboUI.alpha -= 0.018; 
           ctx.fillStyle = "#ffffff";
           ctx.font = `italic bold ${32 * comboUI.scale * uScaleBase}px Outfit`;
           ctx.fillText(comboUI.rating.toUpperCase(), uiX, uiY + comboUI.yOffset);
       }
       ctx.restore();
   
       const hbWidth = isMobileMode ? stageWidth - 32 : 600;
       const hbX = isMobileMode ? 16 : (stageWidth - 600) / 2;
       const hbY = isMobileMode ? stageHeight - 12 : stageHeight - 40;
   
       ctx.save();
       ctx.translate((activeRuntimeSettings.uiXOffset || 0), (activeRuntimeSettings.uiYOffset || 0));
       ctx.translate(hbX + hbWidth/2, hbY + 4);
       ctx.scale(activeRuntimeSettings.uiScale || 1.0, activeRuntimeSettings.uiScale || 1.0);
       ctx.translate(-(hbX + hbWidth/2), -(hbY + 4));
   
       ctx.fillStyle = '#10131e'; 
       ctx.fillRect(hbX, hbY, hbWidth, 8);
       ctx.fillStyle = health > 0.25 ? '#38ef7d' : '#f9393f'; 
       ctx.fillRect(hbX + (hbWidth * (1 - health)), hbY, hbWidth * health, 8);
       ctx.restore();
       
       if (health <= 0) stop();
   
       if (activeRuntimeSettings.vsync) {
           requestAnimationFrame(loop);
       } else {
           setTimeout(() => loop(performance.now()), 0);
       }
   }
   
   function menuLoop() {
       if (!isPlaying || isPaused) {
           pollGamepad();
       }
       requestAnimationFrame(menuLoop);
   }
   requestAnimationFrame(menuLoop);
   
   /* --- KEYBOARD & CONTROLLER INPUT HANDLING --- */
   
   window.onkeydown = (e) => {
       if (document.activeElement.tagName === 'INPUT') return;
       
       if (keybindListening !== -1) {
           e.preventDefault();
           let k = e.key.toUpperCase();
           if (e.code === 'ControlLeft') k = 'LCTRL';
           if (e.code === 'ControlRight') k = 'RCTRL';
           if (e.code === 'AltLeft') k = 'LALT';
           if (e.code === 'AltRight') k = 'RALT';
           if (k === ' ') k = 'SPACE';
   
           const keysProps = ['keyLeft', 'keyDown', 'keyUp', 'keyRight'];
           appSettings[keysProps[keybindListening]] = k;
           applySettingsToEngine(); 
           saveSettingsToStorage();
           keybindListening = -1;
           return;
       }
   
       if (e.code === 'Space' && !document.getElementById('delay-calc-modal').classList.contains('hidden')) {
           e.preventDefault();
           handleDelayTap();
           return;
       }
   
       const k = e.key.toLowerCase();
       
       if (isPaused) {
           if (k === 'arrowup' || k === 'w') {
               e.preventDefault();
               pauseSelectedIndex = (pauseSelectedIndex - 1 + pauseBtns.length) % pauseBtns.length;
               updatePauseMenuUI(); return;
           }
           if (k === 'arrowdown' || k === 's') {
               e.preventDefault();
               pauseSelectedIndex = (pauseSelectedIndex + 1) % pauseBtns.length;
               updatePauseMenuUI(); return;
           }
           if (k === 'enter' || k === ' ') {
               e.preventDefault();
               triggerPauseAction(pauseBtns[pauseSelectedIndex].getAttribute('data-action')); return;
           }
           return;
       }
   
       if (k === 'enter' || k === ' ') {
           e.preventDefault();
           if (isPlaying) pauseGame(); else if (!startBtn.disabled) start();
           return;
       }
   
       if (k === 'r') { stop(); start(); return; }
   
       const arrowMap = { "arrowleft": 0, "arrowdown": 1, "arrowup": 2, "arrowright": 3 };
       let inputMappedStr = k.toUpperCase();
       if (e.code === 'ControlLeft') inputMappedStr = 'LCTRL';
       if (e.code === 'ControlRight') inputMappedStr = 'RCTRL';
       if (e.code === 'AltLeft') inputMappedStr = 'LALT';
       if (e.code === 'AltRight') inputMappedStr = 'RALT';
   
       let lane = arrowMap[k] !== undefined ? arrowMap[k] : keys.map(k => k.toUpperCase()).indexOf(inputMappedStr);
   
       if (lane !== -1 && !keyPressedState[lane]) {
           pressLaneInput(lane, "kbd_" + lane);
       }
   };
   
   window.onkeyup = (e) => {
       if (document.activeElement.tagName === 'INPUT' || keybindListening !== -1) return;
       const k = e.key.toLowerCase();
       const arrowMap = { "arrowleft": 0, "arrowdown": 1, "arrowup": 2, "arrowright": 3 };
       
       let inputMappedStr = k.toUpperCase();
       if (e.code === 'ControlLeft') inputMappedStr = 'LCTRL';
       if (e.code === 'ControlRight') inputMappedStr = 'RCTRL';
       if (e.code === 'AltLeft') inputMappedStr = 'LALT';
       if (e.code === 'AltRight') inputMappedStr = 'RALT';
       
       let lane = arrowMap[k] !== undefined ? arrowMap[k] : keys.map(k => k.toUpperCase()).indexOf(inputMappedStr);
       
       if (lane !== -1) releaseLaneInput(lane, "kbd_" + lane);
   };
   
   startBtn.onclick = start;
   mobileStartBtn.onclick = start;
   loadCountdownSounds();
   initAssets();
