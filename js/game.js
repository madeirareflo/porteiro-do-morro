/* ==========================================================================
   PORTEIRO DO MORRO — Loop Principal 3D, Controles, Inspeção e Julgamento
   ========================================================================== */
window.PM = window.PM || {};

// Converte cores sRGB (hex/CSS em Three.js r128) para espaço Linear uma única vez por material!
// Resolve o bug de double-gamma que lavava cores (vermelho->rosa, preto->cinza, fog escuro->cinza).
PM.linearizeObject = function (root) {
  if (!root) return;
  function convertMat(mat) {
    if (!mat || mat.isShaderMaterial) return;
    mat.userData = mat.userData || {};
    if (mat.userData._isLinear) return;
    mat.userData._isLinear = true;

    if (mat.color && mat.color.r <= 1.0 && mat.color.g <= 1.0 && mat.color.b <= 1.0) {
      mat.color.convertSRGBToLinear();
    }
    if (
      mat.emissive &&
      (mat.emissive.r > 0 || mat.emissive.g > 0 || mat.emissive.b > 0) &&
      mat.emissive.r <= 1.0 &&
      mat.emissive.g <= 1.0 &&
      mat.emissive.b <= 1.0
    ) {
      mat.emissive.convertSRGBToLinear();
    }
  }

  root.traverse((obj) => {
    if (!obj.material) return;
    if (Array.isArray(obj.material)) {
      for (let i = 0; i < obj.material.length; i++) convertMat(obj.material[i]);
    } else {
      convertMat(obj.material);
    }
  });
};

PM.Game = (function () {
  let scene, camera, renderer, flashlight, flashTarget;
  let clock;
  let raycaster;

  // Presets de qualidade gráfica com teto de orçamento de pixels (evita travar em telas 2K/4K!)
  const QUALITY_ORDER = ['low', 'medium', 'high'];
  const QUALITY_PRESETS = {
    low: { label: 'Baixa', maxPixels: 1280 * 720, shadows: false },
    medium: { label: 'Média', maxPixels: 1600 * 900, shadows: true },
    high: { label: 'Alta', maxPixels: 1920 * 1080, shadows: true },
  };
  let qualityKey = 'medium';

  // Contador de FPS ao vivo
  let fpsFrames = 0;
  let fpsAccum = 0;

  // Vetores pré-alocados para loop zero-GC (zero alocação por frame!)
  const _lookDir = { vec: null };
  const _rayOrigin = { x: 0, y: 0 };
  let raycastCooldown = 0;
  let shadowRefreshCooldown = 0;

  // Estado do jogo
  let gameStarted = false;
  let dayNumber = 1;
  let score = 0;
  let lives = 3;
  let shiftData = null;
  let carQueueIndex = 0;
  let shiftStats = { correct: 0, wrong: 0, caught: 0 };
  let awaitingShiftAction = null; // 'start_shift' | 'next_day' | 'restart'

  // Veículo atual na cena
  let activeVehicle = null;
  let carPhase = 'idle'; // 'idle' | 'arriving' | 'inspecting' | 'leaving_approved' | 'leaving_denied' | 'breaching' | 'exploded'
  const CAR_STOP_Z = 0.6;
  const CAR_SPAWN_Z = 38.0;
  let carSpeedZ = 0;
  let breachTimer = 0;
  let explodeTimer = 0;
  let shakeIntensity = 0;
  const explosionParts = [];
  let explosionLight = null;
  const BUMP_Z = 5.4;
  let bumpFrontHit = false;
  let bumpRearHit = false;
  let brakeDive = 0;
  let brakeDiveVel = 0;
  let fpsCap = 60; // Limite padrão 60 FPS para evitar aquecimento no PC e celular!
  let lastRenderMs = 0;
  let lookSens = 1.0;
  let radioGroup = null;
  let radioLedMat = null;
  let radioAnimTimer = 0;
  const RADIO_ANIM_DUR = 1.55;

  // Detecção de dispositivo mobile/touch para ativar joystick virtual e gestos
  const isMobile =
    (typeof window !== 'undefined' &&
      (navigator.maxTouchPoints > 0 ||
        'ontouchstart' in window ||
        /Android|iPhone|iPad|iPod/i.test(navigator.userAgent))) &&
    (window.matchMedia ? window.matchMedia('(pointer: coarse)').matches || /Android/i.test(navigator.userAgent) : true);
  const touchMove = { x: 0, y: 0 }; // joystick esquerdo (-1..+1)

  // Controle de Câmera e Jogador em 1ª Pessoa
  const player = {
    x: -3.6,
    y: 1.65,
    z: -1.4,
    yaw: -0.78,
    pitch: -0.06,
    flashlightOn: false,
    zooming: false,
    walkBobPhase: 0,
    lastStepHalf: 0,
    moveKeys: { w: false, a: false, s: false, d: false },
  };
  let isPointerLocked = false;
  let isDragging = false;
  let lastMouseX = 0;
  let lastMouseY = 0;

  // Câmeras rápidas de inspeção (para facilitar navegação!)
  const CAM_PRESETS = [
    { name: 'Guarita (Visão Geral)', x: -3.8, y: 1.78, z: -1.8, yaw: -2.14, pitch: -0.15 },
    { name: 'Frente (Faróis / Adesivo / Placa)', x: -0.75, y: 1.42, z: -4.15, yaw: -2.86, pitch: -0.12 },
    { name: 'Janela do Motorista', x: -2.2, y: 1.48, z: 0.48, yaw: -1.65, pitch: -0.08 },
    { name: 'Traseira (Porta-Malas / Placa)', x: 0.35, y: 1.68, z: 4.85, yaw: 0.14, pitch: -0.24 },
  ];
  let camPresetIdx = 0;
  let camLerpTarget = null;

  let currentHoveredPart = null;
  let feedbackTimeout = null;

  // Elementos DOM
  const el = {};

  function cacheDom() {
    const ids = [
      'canvas-container', 'crosshair-wrap', 'crosshair', 'inspect-hint',
      'top-hud', 'hud-day', 'hud-car-count', 'hud-score', 'hud-lives', 'hud-cam-name',
      'hud-fps', 'btn-quality', 'btn-clipboard', 'btn-cam', 'btn-hud-fullscreen', 'btn-mute', 'btn-hud-quit',
      'car-status-chip', 'car-model-info',
      'doc-card', 'doc-portrait', 'doc-name', 'doc-plate', 'doc-claim', 'doc-dest', 'btn-close-doc',
      'dialogue-box', 'dialogue-name', 'dialogue-tag', 'dialogue-text',
      'feedback-banner', 'feedback-title', 'feedback-desc',
      'action-bar', 'act-talk', 'act-lights', 'act-windows', 'act-trunk', 'act-flash', 'act-approve', 'act-deny',
      'clipboard-modal', 'clip-day-title', 'clip-rules-list', 'clip-streets-list', 'clip-wanted-list', 'btn-close-clip',
      'start-screen', 'btn-start-game', 'btn-fullscreen', 'btn-quit-desktop',
      'shift-modal', 'shift-badge', 'shift-title', 'shift-desc', 'shift-stats', 'btn-shift-continue',
      'mobile-joy-base', 'mobile-joy-knob', 'btn-mobile-zoom',
      'settings-modal', 'btn-close-settings', 'set-quality', 'set-fps', 'set-sens', 'set-sens-val',
      'set-vol', 'set-vol-val', 'set-baile', 'set-mute', 'btn-set-resume', 'btn-set-restart', 'btn-set-quit',
    ];
    ids.forEach((id) => (el[id] = document.getElementById(id)));
    if (isMobile) {
      document.body.classList.add('is-mobile');
    }
  }

  function requestNativeFullscreenToggle() {
    if (window.chrome && window.chrome.webview) {
      window.chrome.webview.postMessage('toggle_fullscreen');
    } else if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen && document.exitFullscreen().catch(() => {});
    }
  }

  function requestNativeQuit() {
    if (window.AndroidBridge && typeof window.AndroidBridge.exitApp === 'function') {
      window.AndroidBridge.exitApp();
    } else if (window.chrome && window.chrome.webview) {
      window.chrome.webview.postMessage('quit');
    } else {
      window.close();
    }
  }

  function applyQualityPreset(key) {
    if (!QUALITY_PRESETS[key]) key = 'medium';
    qualityKey = key;
    const preset = QUALITY_PRESETS[key];

    if (el['btn-quality']) {
      el['btn-quality'].textContent = `⚙️ Qualidade: ${preset.label}`;
    }

    if (!renderer) return;
    const rawDpr = window.devicePixelRatio || 1;
    const maxScale = Math.sqrt(preset.maxPixels / Math.max(1, window.innerWidth * window.innerHeight));
    const dpr = Math.min(rawDpr, Math.max(0.7, maxScale));

    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight);

    const prevShadows = renderer.shadowMap.enabled;
    const prevShadowType = renderer.shadowMap.type;
    renderer.shadowMap.enabled = preset.shadows;
    renderer.shadowMap.type = THREE.PCFShadowMap; // Rápido e nítido em PC e celular (evita travar ao abrir mala/cancela!)
    if (PM.World && typeof PM.World.setShadowQuality === 'function') {
      PM.World.setShadowQuality(key === 'high' && !isMobile);
    }
    renderer.shadowMap.needsUpdate = true;

    if ((prevShadows !== preset.shadows || prevShadowType !== renderer.shadowMap.type) && scene) {
      scene.traverse((obj) => {
        if (!obj.material) return;
        if (Array.isArray(obj.material)) {
          for (let i = 0; i < obj.material.length; i++) obj.material[i].needsUpdate = true;
        } else {
          obj.material.needsUpdate = true;
        }
      });
    }
  }

  function cycleQualityPreset() {
    const idx = QUALITY_ORDER.indexOf(qualityKey);
    const next = QUALITY_ORDER[(idx + 1) % QUALITY_ORDER.length];
    PM.Audio.click();
    applyQualityPreset(next);
  }

  function initThree() {
    if (typeof THREE === 'undefined') {
      alert('Erro ao carregar Three.js. Verifique os arquivos na pasta vendor/.');
      return false;
    }

    _lookDir.vec = new THREE.Vector3();
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.15, 320);
    scene.add(camera);
    buildFirstPersonRadio();

    // Pipeline Direto Nativo: ZERO EffectComposer / ZERO offscreen passes!
    // ACESFilmicToneMapping + sRGBEncoding rodam direto no backbuffer em 1 único pass!
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
      depth: true,
    });
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.physicallyCorrectLights = false;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap; // Muito mais leve que PCFSoftShadowMap
    renderer.shadowMap.autoUpdate = false;        // Shadow pass sob demanda (0ms durante inspeção parada!)
    el['canvas-container'].appendChild(renderer.domElement);

    // Lanterna tática sempre visible=true com intensity=0 quando apagada (evita recompilar shaders WebGL ao apertar [F]!)
    flashlight = new THREE.SpotLight(0xfff5d8, 0, 22, Math.PI / 5.4, 0.58, 1.2);
    flashlight.castShadow = false;
    flashlight.visible = true;
    flashTarget = new THREE.Object3D();
    scene.add(flashlight);
    scene.add(flashTarget);
    flashlight.target = flashTarget;

    // Luz de explosão pré-alocada (evita recompilar shaders WebGL quando um invasor explode!)
    explosionLight = new THREE.PointLight(0xff7b00, 0, 24);
    explosionLight.visible = true;
    scene.add(explosionLight);

    PM.World.build(scene, renderer);
    // Lineariza todas as cores hex do cenário e neblina (corrige double-gamma em Three.js r128!)
    PM.linearizeObject(scene);
    if (scene.fog && scene.fog.color) {
      scene.fog.color.convertSRGBToLinear();
    }

    applyQualityPreset(qualityKey);
    renderer.shadowMap.needsUpdate = true;

    raycaster = new THREE.Raycaster();
    raycaster.far = 8.8;
    clock = new THREE.Clock();

    window.addEventListener('resize', onResize);
    return true;
  }

  function onResize() {
    if (!camera || !renderer) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    applyQualityPreset(qualityKey);
  }

  function buildFirstPersonRadio() {
    radioGroup = new THREE.Group();
    radioGroup.position.set(0.28, -0.58, -0.52);
    radioGroup.rotation.set(0.25, -0.35, 0.08);
    radioGroup.visible = false;

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.65, metalness: 0.2 });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x0f1217, roughness: 0.92 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc68642, roughness: 0.68 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    radioLedMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });

    // Corpo do rádio HT tático
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.165, 0.045), bodyMat);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.009, 0.19, 6), gripMat);
    ant.position.set(-0.025, 0.175, 0);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.058, 0.036),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    screen.position.set(0, 0.04, 0.024);
    const speakerGrill = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.048, 0.008), gripMat);
    speakerGrill.position.set(0, -0.025, 0.022);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), radioLedMat);
    led.position.set(0.025, 0.072, 0.023);
    const pttBtn = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, 0.04, 0.018),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    pttBtn.position.set(-0.046, 0.02, 0);

    // Mão direita + antebraço segurando o rádio
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.105, 0.068), skinMat);
    hand.position.set(0.012, -0.038, -0.018);
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.055, 0.028), skinMat);
    thumb.position.set(-0.048, 0.018, 0.012);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.28, 8), sleeveMat);
    arm.position.set(0.075, -0.175, 0.04);
    arm.rotation.set(-0.35, 0, -0.36);

    radioGroup.add(body, ant, screen, speakerGrill, led, pttBtn, hand, thumb, arm);
    camera.add(radioGroup);
  }

  function triggerRadioApproveAnim() {
    if (!radioGroup) return;
    radioAnimTimer = RADIO_ANIM_DUR;
    radioGroup.visible = true;
    PM.Audio.radioChirp();
  }

  function updateRadioAnim(dt) {
    if (!radioGroup || radioAnimTimer <= 0) return;
    radioAnimTimer -= dt;
    if (radioAnimTimer <= 0) {
      radioAnimTimer = 0;
      radioGroup.visible = false;
      return;
    }
    const elapsed = RADIO_ANIM_DUR - radioAnimTimer;
    let p = 1;
    if (elapsed < 0.28) {
      p = elapsed / 0.28;
      p = 1 - Math.pow(1 - p, 3);
    } else if (radioAnimTimer < 0.35) {
      p = radioAnimTimer / 0.35;
    }
    const talking = elapsed >= 0.25 && radioAnimTimer >= 0.35;
    const bob = talking ? Math.sin(elapsed * 16) * 0.008 : 0;
    radioGroup.position.set(0.24 - p * 0.07, -0.58 + p * 0.38 + bob, -0.52);
    radioGroup.rotation.set(0.25 - p * 0.18, -0.38 + p * 0.14, 0.08 - p * 0.05);
    if (radioLedMat) {
      radioLedMat.color.setHex(talking && Math.sin(elapsed * 22) > 0 ? 0xef4444 : 0x22c55e);
    }
  }

  function isModalOpen() {
    return (
      !el['clipboard-modal'].classList.contains('hidden') ||
      !el['settings-modal'].classList.contains('hidden') ||
      !el['start-screen'].classList.contains('hidden') ||
      !el['shift-modal'].classList.contains('hidden')
    );
  }

  function toggleSettings(forceState) {
    if (!el['settings-modal']) return;
    const isHidden = el['settings-modal'].classList.contains('hidden');
    const shouldOpen = typeof forceState === 'boolean' ? forceState : isHidden;
    PM.Audio.click();
    if (shouldOpen) {
      if (el['set-quality']) el['set-quality'].value = qualityKey;
      if (el['set-fps']) el['set-fps'].value = String(fpsCap);
      if (el['set-mute']) el['set-mute'].checked = PM.Audio.isMuted();
      el['settings-modal'].classList.remove('hidden');
      if (document.pointerLockElement) document.exitPointerLock();
      Object.keys(player.moveKeys).forEach((k) => (player.moveKeys[k] = false));
    } else {
      el['settings-modal'].classList.add('hidden');
      if (gameStarted && !isModalOpen()) requestGamePointerLock();
    }
  }

  window.PM.onAndroidBack = function () {
    if (!gameStarted) {
      requestNativeQuit();
      return true;
    }
    if (el['clipboard-modal'] && !el['clipboard-modal'].classList.contains('hidden')) {
      toggleClipboard(false);
      return true;
    }
    if (el['shift-modal'] && !el['shift-modal'].classList.contains('hidden')) {
      return true;
    }
    toggleSettings();
    return true;
  };

  function bindEvents() {
    // Botões de início e turno
    el['btn-start-game'].addEventListener('click', () => {
      PM.Audio.init();
      PM.Audio.click();
      PM.Audio.startNightAmbience();
      el['start-screen'].classList.add('hidden');
      startNewGame();
    });

    el['btn-fullscreen'].addEventListener('click', () => {
      PM.Audio.click();
      requestNativeFullscreenToggle();
    });

    el['btn-quit-desktop'].addEventListener('click', () => {
      PM.Audio.click();
      requestNativeQuit();
    });

    el['btn-hud-fullscreen'].addEventListener('click', () => {
      PM.Audio.click();
      requestNativeFullscreenToggle();
    });

    el['btn-hud-quit'].addEventListener('click', () => {
      PM.Audio.click();
      requestNativeQuit();
    });

    el['btn-shift-continue'].addEventListener('click', () => {
      PM.Audio.click();
      el['shift-modal'].classList.add('hidden');
      if (awaitingShiftAction === 'start_shift') {
        beginShiftCars();
        requestGamePointerLock();
      } else if (awaitingShiftAction === 'next_day') {
        dayNumber++;
        prepareDay(dayNumber);
      } else if (awaitingShiftAction === 'restart') {
        startNewGame();
      }
    });

    // HUD superior
    el['btn-quality'].addEventListener('click', () => cycleQualityPreset());
    el['btn-clipboard'].addEventListener('click', () => toggleClipboard());
    el['btn-close-clip'].addEventListener('click', () => toggleClipboard(false));
    el['btn-cam'].addEventListener('click', () => cycleCameraPreset());
    el['btn-close-doc'].addEventListener('click', () => {
      PM.Audio.paper();
      el['doc-card'].classList.add('hidden');
    });
    el['btn-mute'].addEventListener('click', () => {
      const m = PM.Audio.setMuted(!PM.Audio.isMuted());
      el['btn-mute'].textContent = m ? '🔇' : '🔊';
      if (el['set-mute']) el['set-mute'].checked = m;
    });

    // Eventos do Menu de Configurações (ESC / Voltar Android)
    if (el['btn-close-settings']) el['btn-close-settings'].addEventListener('click', () => toggleSettings(false));
    if (el['btn-set-resume']) el['btn-set-resume'].addEventListener('click', () => toggleSettings(false));
    if (el['btn-set-restart']) {
      el['btn-set-restart'].addEventListener('click', () => {
        toggleSettings(false);
        prepareDay(dayNumber);
      });
    }
    if (el['btn-set-quit']) el['btn-set-quit'].addEventListener('click', () => requestNativeQuit());
    if (el['set-quality']) {
      el['set-quality'].addEventListener('change', (e) => applyQualityPreset(e.target.value));
    }
    if (el['set-fps']) {
      el['set-fps'].addEventListener('change', (e) => {
        fpsCap = parseInt(e.target.value, 10) || 0;
        lastRenderMs = 0;
      });
    }
    if (el['set-sens']) {
      el['set-sens'].addEventListener('input', (e) => {
        lookSens = parseFloat(e.target.value) || 1.0;
        if (el['set-sens-val']) el['set-sens-val'].textContent = `${lookSens.toFixed(1)}x`;
      });
    }
    if (el['set-vol']) {
      el['set-vol'].addEventListener('input', (e) => {
        const pct = parseInt(e.target.value, 10);
        PM.Audio.setVolume(pct / 100);
        if (el['set-vol-val']) el['set-vol-val'].textContent = `${pct}%`;
      });
    }
    if (el['set-baile']) {
      el['set-baile'].addEventListener('change', (e) => PM.Audio.setBaileEnabled(e.target.checked));
    }
    if (el['set-mute']) {
      el['set-mute'].addEventListener('change', (e) => {
        const m = PM.Audio.setMuted(e.target.checked);
        el['btn-mute'].textContent = m ? '🔇' : '🔊';
      });
    }

    // Ações da barra inferior
    el['act-talk'].addEventListener('click', () => actionTalkAndDoc());
    el['act-lights'].addEventListener('click', () => actionOrderLights());
    el['act-windows'].addEventListener('click', () => actionOrderWindows());
    el['act-trunk'].addEventListener('click', () => actionToggleTrunk());
    el['act-flash'].addEventListener('click', () => toggleFlashlight());
    el['act-approve'].addEventListener('click', () => handleDecision(true));
    el['act-deny'].addEventListener('click', () => handleDecision(false));

    // Controle de mouse estilo jogo FPS real:
    // - Primeiro clique no cenário trava o cursor (Pointer Lock) -> mover o mouse já gira a câmera livremente!
    // - Com cursor travado, clique esquerdo interage com o objeto na mira (motorista, porta-malas, faróis, placa, etc.)
    // - ESC solta o mouse para clicar em menus; fallback de arrastar continua ativo se Pointer Lock não estiver disponível.
    const domEl = renderer.domElement;
    domEl.addEventListener('mousedown', (e) => {
      if (!gameStarted || isModalOpen()) return;
      PM.Audio.init();
      if (e.button === 2) {
        player.zooming = true;
        return;
      }
      if (e.button === 0) {
        camLerpTarget = null;
        if (isPointerLocked) {
          if (currentHoveredPart) {
            interactWithPart(currentHoveredPart);
          }
        } else {
          requestGamePointerLock();
          isDragging = true;
          lastMouseX = e.clientX;
          lastMouseY = e.clientY;
        }
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 2) player.zooming = false;
      if (e.button === 0) isDragging = false;
    });

    domEl.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('mousemove', (e) => {
      if (!gameStarted || isModalOpen()) return;
      if (isPointerLocked) {
        player.yaw -= e.movementX * 0.0023 * lookSens;
        player.pitch = Math.max(-1.05, Math.min(1.05, player.pitch - e.movementY * 0.0023 * lookSens));
        camLerpTarget = null;
      } else if (isDragging) {
        const dx = e.clientX - lastMouseX;
        const dy = e.clientY - lastMouseY;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        player.yaw -= dx * 0.0042 * lookSens;
        player.pitch = Math.max(-1.05, Math.min(1.05, player.pitch - dy * 0.0042 * lookSens));
      }
    });

    document.addEventListener('pointerlockchange', () => {
      isPointerLocked = document.pointerLockElement === renderer.domElement;
      updateCamIndicator();
    });

    // Teclado
    window.addEventListener('keydown', (e) => {
      const code = e.code;

      if (code === 'F11') {
        e.preventDefault();
        requestNativeFullscreenToggle();
        return;
      }

      if (!gameStarted) return;

      if (code === 'Tab') {
        e.preventDefault();
        if (el['shift-modal'].classList.contains('hidden')) {
          toggleClipboard();
        }
        return;
      }

      if (code === 'Escape') {
        if (!el['clipboard-modal'].classList.contains('hidden')) {
          toggleClipboard(false);
        } else if (el['shift-modal'].classList.contains('hidden')) {
          toggleSettings();
        }
        return;
      }

      if (isModalOpen()) return;

      if (code === 'KeyW' || code === 'ArrowUp') player.moveKeys.w = true;
      if (code === 'KeyS' || code === 'ArrowDown') player.moveKeys.s = true;
      if (code === 'KeyA' || code === 'ArrowLeft') player.moveKeys.a = true;
      if (code === 'KeyD' || code === 'ArrowRight') player.moveKeys.d = true;
      if (code === 'KeyZ') player.zooming = true;

      if (code === 'KeyF') toggleFlashlight();
      if (code === 'KeyG') cycleQualityPreset();
      if (code === 'KeyC') cycleCameraPreset();
      if (code === 'KeyM') {
        const m = PM.Audio.setMuted(!PM.Audio.isMuted());
        el['btn-mute'].textContent = m ? '🔇' : '🔊';
      }
      if (code === 'KeyE' && currentHoveredPart) interactWithPart(currentHoveredPart);

      if (code === 'Digit1') actionTalkAndDoc();
      if (code === 'Digit2') actionOrderLights();
      if (code === 'Digit3') actionOrderWindows();
      if (code === 'Digit4') actionToggleTrunk();
      if (code === 'KeyQ') handleDecision(true);
      if (code === 'KeyX') handleDecision(false);
    });

    window.addEventListener('keyup', (e) => {
      const code = e.code;
      if (code === 'KeyW' || code === 'ArrowUp') player.moveKeys.w = false;
      if (code === 'KeyS' || code === 'ArrowDown') player.moveKeys.s = false;
      if (code === 'KeyA' || code === 'ArrowLeft') player.moveKeys.a = false;
      if (code === 'KeyD' || code === 'ArrowRight') player.moveKeys.d = false;
      if (code === 'KeyZ') player.zooming = false;
    });

    // ===== CONTROLES TOUCH MOBILE (JOYSTICK ESQUERDO + OLHAR DIREITO + TAP) =====
    if (isMobile) {
      let joyTouchId = null;
      let joyCenterX = 0;
      let joyCenterY = 0;
      const JOY_MAX = 38;

      el['mobile-joy-base'].addEventListener('touchstart', (e) => {
        if (!gameStarted || isModalOpen()) return;
        e.preventDefault();
        PM.Audio.init();
        const t = e.changedTouches[0];
        joyTouchId = t.identifier;
        const rect = el['mobile-joy-base'].getBoundingClientRect();
        joyCenterX = rect.left + rect.width / 2;
        joyCenterY = rect.top + rect.height / 2;
      }, { passive: false });

      el['mobile-joy-base'].addEventListener('touchmove', (e) => {
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === joyTouchId) {
            let dx = t.clientX - joyCenterX;
            let dy = t.clientY - joyCenterY;
            const len = Math.hypot(dx, dy);
            if (len > JOY_MAX) {
              dx = (dx / len) * JOY_MAX;
              dy = (dy / len) * JOY_MAX;
            }
            touchMove.x = dx / JOY_MAX;
            touchMove.y = -dy / JOY_MAX; // cima = frente (+1)
            el['mobile-joy-knob'].style.transform = `translate(${dx}px, ${dy}px)`;
            break;
          }
        }
      }, { passive: false });

      function endJoy(e) {
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === joyTouchId) {
            joyTouchId = null;
            touchMove.x = 0;
            touchMove.y = 0;
            el['mobile-joy-knob'].style.transform = 'translate(0px, 0px)';
            break;
          }
        }
      }
      el['mobile-joy-base'].addEventListener('touchend', endJoy);
      el['mobile-joy-base'].addEventListener('touchcancel', endJoy);

      // Arraste na tela 3D para olhar + toque rápido (tap) para inspecionar peça na mira
      let lookTouchId = null;
      let lookLastX = 0;
      let lookLastY = 0;
      let lookMoved = 0;

      domEl.addEventListener('touchstart', (e) => {
        if (!gameStarted || isModalOpen()) return;
        PM.Audio.init();
        const t = e.changedTouches[0];
        lookTouchId = t.identifier;
        lookLastX = t.clientX;
        lookLastY = t.clientY;
        lookMoved = 0;
        camLerpTarget = null;
      }, { passive: true });

      domEl.addEventListener('touchmove', (e) => {
        if (!gameStarted || isModalOpen()) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === lookTouchId) {
            const dx = t.clientX - lookLastX;
            const dy = t.clientY - lookLastY;
            lookLastX = t.clientX;
            lookLastY = t.clientY;
            lookMoved += Math.abs(dx) + Math.abs(dy);
            player.yaw -= dx * 0.0055;
            player.pitch = Math.max(-1.05, Math.min(1.05, player.pitch - dy * 0.0055));
            break;
          }
        }
      }, { passive: true });

      domEl.addEventListener('touchend', (e) => {
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === lookTouchId) {
            if (lookMoved < 14 && currentHoveredPart) {
              interactWithPart(currentHoveredPart);
            }
            lookTouchId = null;
            break;
          }
        }
      }, { passive: true });

      // Botão Zoom mobile (segurar)
      el['btn-mobile-zoom'].addEventListener('touchstart', (e) => {
        e.preventDefault();
        player.zooming = true;
        el['btn-mobile-zoom'].classList.add('active');
      }, { passive: false });
      function endZoom() {
        player.zooming = false;
        el['btn-mobile-zoom'].classList.remove('active');
      }
      el['btn-mobile-zoom'].addEventListener('touchend', endZoom);
      el['btn-mobile-zoom'].addEventListener('touchcancel', endZoom);
    }
  }

  function startNewGame() {
    gameStarted = true;
    dayNumber = 1;
    score = 0;
    lives = 3;
    el['top-hud'].classList.remove('hidden');
    el['action-bar'].classList.remove('hidden');
    el['crosshair-wrap'].classList.remove('hidden');
    el['car-status-chip'].classList.remove('hidden');
    if (isMobile) {
      el['mobile-joy-base'].classList.remove('hidden');
      el['btn-mobile-zoom'].classList.remove('hidden');
    }
    updateHud();
    prepareDay(dayNumber);
  }

  function prepareDay(day) {
    clearActiveVehicle();
    PM.World.setGateOpen(false);
    shiftData = PM.Data.generateShiftQueue(day);
    carQueueIndex = 0;
    shiftStats = { correct: 0, wrong: 0, caught: 0 };

    populateClipboard(shiftData);
    updateHud();

    // Mostra briefing do turno
    el['shift-badge'].textContent = `TURNO ${day}`;
    el['shift-title'].textContent = shiftData.config.title;
    el['shift-desc'].textContent = shiftData.config.briefing;
    el['shift-stats'].classList.add('hidden');
    el['btn-shift-continue'].textContent = 'INICIAR TURNO';
    awaitingShiftAction = 'start_shift';
    el['shift-modal'].classList.remove('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  }

  function beginShiftCars() {
    applyCameraPreset(0, true);
    spawnNextCar();
  }

  function populateClipboard(data) {
    el['clip-day-title'].textContent = `${data.config.title} — Morro Vila do Sol`;

    el['clip-rules-list'].innerHTML = data.config.rules.map((r) => `<li>${r}</li>`).join('');
    el['clip-streets-list'].innerHTML = PM.Data.VALID_STREETS.map((s) => `<li>${s}</li>`).join('');

    if (data.wantedList.length === 0) {
      el['clip-wanted-list'].innerHTML =
        '<div class="wanted-empty">Nenhum veículo específico em alerta no rádio neste turno. Fique atento às regras e ao porta-malas!</div>';
    } else {
      el['clip-wanted-list'].innerHTML = data.wantedList
        .map(
          (w) => `
          <div class="wanted-card">
            🚨 <strong>PLACA: ${w.plate}</strong><br/>
            Veículo: ${w.model.label} (${w.color.name})<br/>
            <em>${w.note}</em>
          </div>`
        )
        .join('');
    }
  }

  function requestGamePointerLock() {
    if (isMobile) return;
    if (!renderer || !renderer.domElement || isModalOpen()) return;
    if (document.pointerLockElement === renderer.domElement) return;
    if (renderer.domElement.requestPointerLock) {
      try {
        const res = renderer.domElement.requestPointerLock();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch (e) {}
    }
  }

  function toggleClipboard(forceState) {
    const isHidden = el['clipboard-modal'].classList.contains('hidden');
    const shouldOpen = typeof forceState === 'boolean' ? forceState : isHidden;
    PM.Audio.paper();
    if (shouldOpen) {
      el['clipboard-modal'].classList.remove('hidden');
      if (document.pointerLockElement) document.exitPointerLock();
    } else {
      el['clipboard-modal'].classList.add('hidden');
      requestGamePointerLock();
    }
  }

  function toggleFlashlight() {
    player.flashlightOn = !player.flashlightOn;
    flashlight.intensity = player.flashlightOn ? 2.8 : 0;
    el['act-flash'].classList.toggle('active', player.flashlightOn);
    PM.Audio.flashlight();
  }

  function applyCameraPreset(idx, instant = false) {
    camPresetIdx = idx % CAM_PRESETS.length;
    const p = CAM_PRESETS[camPresetIdx];
    if (instant) {
      player.x = p.x;
      player.y = p.y;
      player.z = p.z;
      player.yaw = p.yaw;
      player.pitch = p.pitch;
      camLerpTarget = null;
    } else {
      camLerpTarget = { ...p };
    }
    updateCamIndicator();
  }

  function cycleCameraPreset() {
    PM.Audio.click();
    applyCameraPreset((camPresetIdx + 1) % CAM_PRESETS.length, false);
  }

  function updateCamIndicator() {
    if (isPointerLocked) {
      el['hud-cam-name'].textContent = 'Mouse Livre FPS (Clique inspeciona • ESC solta)';
    } else {
      el['hud-cam-name'].textContent = `${CAM_PRESETS[camPresetIdx].name} • Clique na tela p/ mouse FPS`;
    }
  }

  function clearActiveVehicle() {
    if (activeVehicle) {
      scene.remove(activeVehicle.root);
      if (typeof activeVehicle.dispose === 'function') {
        activeVehicle.dispose();
      }
      activeVehicle = null;
    }
    PM.Audio.stopEngineIdle();
    PM.World.setGuardsCombatTarget(null);
    clearExplosionEffects();
    bumpFrontHit = false;
    bumpRearHit = false;
    brakeDive = 0;
    brakeDiveVel = 0;
    el['doc-card'].classList.add('hidden');
    el['dialogue-box'].classList.add('hidden');
    setInspectionButtonsEnabled(false);
  }

  function clearExplosionEffects() {
    for (let i = explosionParts.length - 1; i >= 0; i--) {
      const p = explosionParts[i];
      scene.remove(p.mesh);
      if (p.mesh.geometry) p.mesh.geometry.dispose();
      if (p.mesh.material) p.mesh.material.dispose();
    }
    explosionParts.length = 0;
    if (explosionLight) {
      explosionLight.intensity = 0;
    }
  }

  function startBreachAttempt() {
    if (!activeVehicle || carPhase === 'breaching' || carPhase === 'exploded') return;
    const vCase = activeVehicle.data;
    vCase.state.trunkOpen = false;
    setInspectionButtonsEnabled(false);
    el['doc-card'].classList.add('hidden');
    carPhase = 'breaching';
    carSpeedZ = -2.5;
    breachTimer = 0;
    PM.Audio.tireScreech();
    PM.Audio.revEngine(true);
    PM.World.triggerAlarm(5.0);
    PM.World.setGuardsCombatTarget(activeVehicle.root.position);
    showFeedback(
      'error',
      '🚨 INVASÃO! O CARRO TENTOU FURAR A CANCELA!',
      `${vCase.driverName}: "Sai da frente, vou passar na marra!" — Os seguranças abriram fogo!`
    );
  }

  function triggerCarExplosion() {
    if (!activeVehicle || carPhase === 'exploded') return;
    carPhase = 'exploded';
    explodeTimer = 2.85;
    carSpeedZ = 0;
    shakeIntensity = 0.42;

    const pos = activeVehicle.root.position.clone();
    PM.World.setGuardsCombatTarget(null);
    PM.Audio.explosion();
    activeVehicle.setCharred();
    activeVehicle.root.rotation.z = (Math.random() > 0.5 ? 1 : -1) * 0.14;
    activeVehicle.root.rotation.x += 0.08;

    // Reusa a luz pré-alocada da explosão (ZERO recompilação de shader!)
    if (explosionLight) {
      explosionLight.position.set(pos.x, pos.y + 1.8, pos.z);
      explosionLight.intensity = 12;
    }

    // Bola de fogo + fumaça + destroços voando
    const fireColors = [0xfff3b0, 0xff9f1c, 0xff4500, 0x222222];
    for (let i = 0; i < 18; i++) {
      const isSmoke = i >= 10;
      const geo = new THREE.SphereGeometry(isSmoke ? 0.55 + Math.random() * 0.5 : 0.45 + Math.random() * 0.45, 8, 8);
      const mat = new THREE.MeshBasicMaterial({
        color: isSmoke ? 0x1c1917 : fireColors[i % 3],
        transparent: true,
        opacity: isSmoke ? 0.78 : 0.95,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos.x + (Math.random() - 0.5) * 1.4, pos.y + 0.8 + Math.random() * 0.6, pos.z + (Math.random() - 0.5) * 2.0);
      scene.add(mesh);
      explosionParts.push({
        mesh,
        vx: (Math.random() - 0.5) * (isSmoke ? 2.2 : 6.0),
        vy: isSmoke ? 2.5 + Math.random() * 2.5 : 2.0 + Math.random() * 6.0,
        vz: (Math.random() - 0.5) * (isSmoke ? 2.2 : 6.0),
        grow: isSmoke ? 1.8 : 2.8,
        gravity: isSmoke ? -0.6 : 11,
        life: isSmoke ? 2.6 : 0.95 + Math.random() * 0.35,
        maxLife: isSmoke ? 2.6 : 1.15,
      });
    }
    // Estilhaços escuros girando
    for (let i = 0; i < 14; i++) {
      const geo = new THREE.BoxGeometry(0.18 + Math.random() * 0.25, 0.1 + Math.random() * 0.18, 0.22 + Math.random() * 0.26);
      const mat = new THREE.MeshLambertMaterial({ color: i % 2 === 0 ? 0x1f1d1b : 0x5c2b0e });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos.x + (Math.random() - 0.5) * 1.2, pos.y + 1.0, pos.z + (Math.random() - 0.5) * 1.8);
      scene.add(mesh);
      explosionParts.push({
        mesh,
        vx: (Math.random() - 0.5) * 12,
        vy: 6 + Math.random() * 7,
        vz: (Math.random() - 0.5) * 12,
        spin: 6 + Math.random() * 8,
        grow: 0,
        gravity: 16,
        life: 2.4,
        maxLife: 2.4,
      });
    }

    score += 180;
    shiftStats.correct++;
    shiftStats.caught++;
    updateHud();
    showFeedback(
      'success',
      '💥 INVASOR EXPLODIDO E NEUTRALIZADO! (+180 pts)',
      `O carro tentou passar à força (${activeVehicle.data.flawReason}) e os guardas deram conta!`
    );
  }

  function setInspectionButtonsEnabled(enabled) {
    ['act-talk', 'act-lights', 'act-windows', 'act-trunk', 'act-approve', 'act-deny'].forEach(
      (id) => (el[id].disabled = !enabled)
    );
  }

  function spawnNextCar() {
    clearActiveVehicle();
    PM.World.setGateOpen(false);

    if (carQueueIndex >= shiftData.queue.length) {
      finishShift();
      return;
    }

    const vCase = shiftData.queue[carQueueIndex];
    activeVehicle = PM.Vehicle.create(vCase);
    PM.linearizeObject(activeVehicle.root);
    activeVehicle.root.position.set(-14.0, 0, CAR_SPAWN_Z);
    activeVehicle.root.rotation.set(0, -1.0, 0);
    scene.add(activeVehicle.root);
    if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true;

    carPhase = 'arriving';
    carSpeedZ = -8.5;
    PM.Audio.startEngineIdle();
    updateHud();

    el['car-model-info'].textContent = `${vCase.model.label} • ${vCase.color.name} (Aproximando...)`;
  }

  function renderPortraitSVG(app) {
    const hairOrCap = app.isGringo
      ? `<path d="M21 28 L25 13 Q42 9 59 13 L63 28 Z" fill="${app.capColor}"/>
         <ellipse cx="42" cy="28" rx="28" ry="6" fill="${app.capColor}" stroke="rgba(0,0,0,0.15)" stroke-width="1"/>`
      : app.hasCap
      ? `<path d="M20 30 Q20 12 42 12 Q64 12 64 30 Z" fill="${app.capColor}"/>
         <rect x="15" y="27" width="54" height="5.5" rx="2.5" fill="${app.capColor}"/>`
      : `<path d="M19 34 Q18 13 42 13 Q66 13 65 34 Q55 24 42 25 Q29 24 19 34 Z" fill="${app.hairColor}"/>`;

    const gringoExtras = app.isGringo
      ? `<circle cx="26" cy="84" r="4" fill="#fef08a"/>
         <circle cx="58" cy="82" r="3.5" fill="#ffffff"/>
         <circle cx="34" cy="91" r="3" fill="#4ade80"/>
         <line x1="33" y1="70" x2="36" y2="86" stroke="#111827" stroke-width="2.2"/>
         <line x1="51" y1="70" x2="48" y2="86" stroke="#111827" stroke-width="2.2"/>
         <rect x="33" y="84" width="18" height="12" rx="2" fill="#1f2937"/>
         <circle cx="42" cy="90" r="3.8" fill="#94a3b8"/>`
      : '';

    const glasses = app.hasGlasses
      ? `<rect x="23" y="37" width="16" height="11" rx="3" fill="#090d16" stroke="#1e293b" stroke-width="1.5"/>
         <rect x="45" y="37" width="16" height="11" rx="3" fill="#090d16" stroke="#1e293b" stroke-width="1.5"/>
         <line x1="39" y1="41" x2="45" y2="41" stroke="#1e293b" stroke-width="2.5"/>
         <line x1="25" y1="39" x2="31" y2="45" stroke="rgba(255,255,255,0.28)" stroke-width="2"/>
         <line x1="47" y1="39" x2="53" y2="45" stroke="rgba(255,255,255,0.28)" stroke-width="2"/>`
      : `<ellipse cx="32" cy="43" rx="4.2" ry="3.2" fill="#ffffff"/>
         <circle cx="32" cy="43" r="2.2" fill="#0f172a"/>
         <circle cx="31.2" cy="42.2" r="0.8" fill="#ffffff"/>
         <ellipse cx="52" cy="43" rx="4.2" ry="3.2" fill="#ffffff"/>
         <circle cx="52" cy="43" r="2.2" fill="#0f172a"/>
         <circle cx="51.2" cy="42.2" r="0.8" fill="#ffffff"/>`;

    const beard = app.hasBeard
      ? `<path d="M22 49 Q23 71 42 72 Q61 71 62 49 Q58 63 42 64 Q26 63 22 49 Z" fill="${app.hairColor}"/>
         <path d="M33 56 Q42 53 51 56 Q42 59 33 56 Z" fill="${app.hairColor}"/>`
      : `<path d="M35 58 Q42 62 49 58" stroke="#7c2d12" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;

    return `
      <svg viewBox="0 0 84 98" width="84" height="98" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="bgGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#bfdbfe"/>
            <stop offset="100%" stop-color="#93c5fd"/>
          </linearGradient>
        </defs>
        <rect width="84" height="98" fill="url(#bgGrad)"/>
        <path d="M8 98 Q13 70 42 70 Q71 70 76 98 Z" fill="${app.shirt.hex}"/>
        <rect x="35" y="61" width="14" height="14" rx="4" fill="${app.skin}"/>
        <ellipse cx="20" cy="45" rx="3.5" ry="5.5" fill="${app.skin}"/>
        <ellipse cx="64" cy="45" rx="3.5" ry="5.5" fill="${app.skin}"/>
        <rect x="21" y="21" width="42" height="46" rx="19" fill="${app.skin}"/>
        <line x1="26" y1="36" x2="36" y2="36" stroke="${app.hairColor}" stroke-width="2.2" stroke-linecap="round"/>
        <line x1="48" y1="36" x2="58" y2="36" stroke="${app.hairColor}" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M42 43 L39.5 51 L44.5 51 Z" fill="rgba(0,0,0,0.13)"/>
        ${hairOrCap}
        ${glasses}
        ${beard}
        ${gringoExtras}
      </svg>`;
  }

  function showDialogue(name, text, tag = 'Motorista') {
    el['dialogue-name'].textContent = name;
    el['dialogue-tag'].textContent = tag;
    el['dialogue-text'].textContent = `"${text}"`;
    el['dialogue-box'].classList.remove('hidden');
  }

  function showDocument(vCase) {
    vCase.state.docShown = true;
    PM.Audio.paper();
    el['doc-portrait'].innerHTML = renderPortraitSVG(vCase.docAppearance);
    el['doc-name'].textContent = vCase.driverName;
    el['doc-plate'].textContent = vCase.docPlate;
    el['doc-claim'].textContent =
      vCase.claimType === 'tourist'
        ? 'Turista Perdido (Gringo)'
        : vCase.claimType === 'app_driver'
        ? 'Motorista de App (Perdido)'
        : vCase.claimType === 'resident'
        ? 'Morador (com adesivo)'
        : vCase.claimType === 'delivery'
        ? 'Entregador'
        : 'Visitante';
    el['doc-dest'].textContent = vCase.street;
    el['doc-card'].classList.remove('hidden');
  }

  function actionTalkAndDoc() {
    if (!activeVehicle || carPhase !== 'inspecting') return;
    const vCase = activeVehicle.data;
    PM.Audio.click();
    showDialogue(vCase.driverName, vCase.speech, 'Identificação');
    showDocument(vCase);
    // Se estiver na Guarita, dá uma aproximada suave para a janela se o jogador quiser
  }

  function actionOrderLights() {
    if (!activeVehicle || carPhase !== 'inspecting') return;
    const vCase = activeVehicle.data;
    const st = vCase.state;
    PM.Audio.radioChirp();

    if (!st.headlightsOn && st.hazardsOn) {
      showDialogue(vCase.driverName, 'Já tô com o farol apagado e o pisca-alerta ligado, chefe!', 'Protocolo OK');
      return;
    }

    if (st.refusesLightOrder) {
      showDialogue(
        vCase.driverName,
        'Ih, tô na correria pô! Mó caô esse pisca aí, quebrou agora. Quebra esse galho e libera a cancela!',
        '⚠️ RECUSOU!'
      );
      return;
    }

    st.headlightsOn = false;
    st.hazardsOn = true;
    activeVehicle.syncLights();
    showDialogue(
      vCase.driverName,
      'Coé patrão, vacilo meu! Esqueci na subida — já apaguei o farol e liguei o pisca, tranquilão!',
      'Obedeceu'
    );
  }

  function actionOrderWindows() {
    if (!activeVehicle || carPhase !== 'inspecting') return;
    const vCase = activeVehicle.data;
    const st = vCase.state;
    PM.Audio.radioChirp();

    if (st.windowsDown && st.cabinLightOn) {
      showDialogue(vCase.driverName, 'Vidro já tá aberto e a luz interna acesa, pode olhar tranquilo!', 'Protocolo OK');
      return;
    }

    if (st.refusesWindowOrder) {
      showDialogue(
        vCase.driverName,
        'Não dá pra abrir o vidro não, o ar tá ligado e o vidro travou. Confia, libera aí!',
        '⚠️ RECUSOU!'
      );
      return;
    }

    st.windowsDown = true;
    st.cabinLightOn = true;
    activeVehicle.syncLights();
    PM.Audio.windowSlide();
    showDialogue(
      vCase.driverName,
      'Beleza, chefe! Abaixei o vidro e acendi a luz do teto pra você me ver direito.',
      'Obedeceu'
    );
  }

  function actionToggleTrunk() {
    if (!activeVehicle || carPhase !== 'inspecting') return;
    const vCase = activeVehicle.data;
    const st = vCase.state;
    st.trunkOpen = !st.trunkOpen;
    PM.Audio.trunkOpen();

    if (st.trunkOpen) {
      if (vCase.trunkItem.illegal) {
        showDialogue(
          vCase.driverName,
          'C-claro, abri aí... mas não tem nada demais não, é só material de trabalho...',
          'Porta-Malas Aberto'
        );
      } else {
        showDialogue(
          vCase.driverName,
          'Tranquilo! Porta-malas destravado, pode dar uma olhada lá atrás.',
          'Porta-Malas Aberto'
        );
      }
      // Se o jogador estiver longe, sugere olhar atrás (ou muda ângulo se não estiver em pointer lock)
      if (!isPointerLocked && camPresetIdx !== 3) {
        applyCameraPreset(3, false);
      }
    } else {
      showDialogue(vCase.driverName, 'Fechei o porta-malas.', 'Porta-Malas Fechado');
    }
  }

  function interactWithPart(part) {
    if (!activeVehicle || carPhase !== 'inspecting') return;
    const vCase = activeVehicle.data;
    if (part === 'driver') {
      actionTalkAndDoc();
    } else if (part === 'trunk') {
      actionToggleTrunk();
    } else if (part === 'lights') {
      actionOrderLights();
    } else if (part === 'plate') {
      PM.Audio.click();
      showDialogue('Inspeção Visual', `Placa lida no veículo: ${vCase.plate}`, 'Placa 3D');
    } else if (part === 'sticker') {
      PM.Audio.click();
      const mapTxt = {
        valid: 'Adesivo VERDE válido: VILA DO SOL • MORADOR 2026.',
        expired: 'ALERTA: Adesivo VENCIDO (ano 2023)!',
        fake: 'ALERTA: Adesivo FALSIFICADO ("VILA DO MAR")!',
        app: 'Adesivo APP TRANSPORTE (GPS ativo — carro de aplicativo perdido!).',
        none: 'Sem adesivo no para-brisa.',
      };
      showDialogue('Inspeção do Para-Brisa', mapTxt[vCase.sticker], 'Adesivo');
    } else if (part === 'phone') {
      PM.Audio.click();
      if (vCase.phoneMode === 'suspicious' && vCase.phoneNote) {
        showDialogue(
          'Inspeção do Celular no Painel',
          `🚨 ALERTA NA TELA: [${vCase.phoneNote.title}] "${vCase.phoneNote.line1} — ${vCase.phoneNote.line2}"`,
          '⚠️ CELULAR SUSPEITO!'
        );
      } else if (vCase.phoneMode === 'app') {
        showDialogue(
          'Inspeção do Celular no Painel',
          `Tela de corrida de aplicativo: RECALCULANDO ROTA para ${vCase.street} (R$ 24,50).`,
          '📱 APP PERDIDO'
        );
      } else if (vCase.phoneMode === 'gringo') {
        showDialogue(
          'Inspeção do Celular no Painel',
          `Google Maps em inglês: "WRONG TURN — Rerouting to ${vCase.street}".`,
          '🗺️ GPS GRINGO'
        );
      } else {
        showDialogue(
          'Inspeção do Celular no Painel',
          `GPS normal apontando para ${vCase.street} (Vila do Sol). Tudo certo!`,
          '📱 GPS OK'
        );
      }
    }
  }

  function showFeedback(type, title, desc) {
    const banner = el['feedback-banner'];
    banner.className = type;
    el['feedback-title'].textContent = title;
    el['feedback-desc'].textContent = desc;
    banner.classList.remove('hidden');
    if (feedbackTimeout) clearTimeout(feedbackTimeout);
    feedbackTimeout = setTimeout(() => {
      banner.classList.add('hidden');
    }, 4600);
  }

  function handleDecision(approved) {
    if (!activeVehicle || carPhase !== 'inspecting') return;

    const vCase = activeVehicle.data;
    const st = vCase.state;
    setInspectionButtonsEnabled(false);
    el['doc-card'].classList.add('hidden');

    // Fecha o porta-malas antes de sair
    st.trunkOpen = false;

    const protocolViolations = [];
    if (st.headlightsOn) protocolViolations.push('farol aceso');
    if (!st.hazardsOn) protocolViolations.push('pisca-alerta desligado');
    if (!st.windowsDown) protocolViolations.push('vidro fechado');
    if (!st.cabinLightOn) protocolViolations.push('luz interna apagada');

    if (approved) {
      // Jogador LIBEROU o carro — animação em 1ª pessoa pegando o rádio HT!
      triggerRadioApproveAnim();
      showDialogue(
        'Você (Rádio HT)',
        'Atenção cancela: carro conferido, pode liberar a subida. Câmbio!',
        '📻 LIBEROU NO RÁDIO'
      );
      PM.World.setGateOpen(true);
      PM.Audio.gateOpen();
      PM.Audio.revEngine(true);
      carPhase = 'leaving_approved';
      carSpeedZ = -1.5;

      if (vCase.isEnemy) {
        // ERRO GRAVE: deixou infiltrado entrar!
        lives--;
        shiftStats.wrong++;
        PM.Audio.errorBuzz();
        PM.World.triggerAlarm(2.5);
        showFeedback(
          'error',
          '🚨 ALERTA! VOCÊ LIBEROU UM INFILTRADO! (-1 Moral)',
          `Motivo que passou batido: ${vCase.flawReason}`
        );
      } else if (protocolViolations.length > 0) {
        // Morador real, mas liberado fora do protocolo
        score += 35;
        shiftStats.correct++;
        PM.Audio.honkFriendly();
        showFeedback(
          'warning',
          '⚠️ MORADOR LIBERADO FORA DO PROTOCOLO (+35 pts)',
          `Ele era morador de verdade, mas entrou com: ${protocolViolations.join(', ')}. Sempre dê a ordem [2] ou [3] antes de abrir a cancela!`
        );
      } else {
        // ACERTO PERFEITO!
        score += 100;
        shiftStats.correct++;
        PM.Audio.approveSuccess();
        PM.Audio.honkFriendly();
        showFeedback(
          'success',
          '✅ ENTRADA LIBERADA COM SEGURANÇA! (+100 pts)',
          `${vCase.driverName} cumpriu todas as regras da Vila do Sol.`
        );
      }
    } else {
      // Jogador BARROU o carro — resposta firme/grosseira de porteiro do morro!
      const toughLines = [
        'Você tem 10 segundos pra dar meia-volta se não quiser virar saudade!',
        'Já é, parceiro! Tem 10 segundos pra ralar daqui antes que o bagulho fique doido!',
        'Aqui não entra não! Dá meia-volta em 10 segundos se não quiser virar saudade!',
      ];
      const toughLine = toughLines[Math.floor(Math.random() * toughLines.length)];
      showDialogue('Você (Porteiro)', toughLine, '⛔ ACESSO BARRADO');
      PM.Audio.radioChirp();
      shakeIntensity = Math.max(shakeIntensity, 0.08);

      if (vCase.isEnemy && vCase.willBreach && !vCase.isGringo && !vCase.isAppDriver) {
        // Carro errado tenta furar a cancela mesmo sendo barrado -> tiroteio e explosão!
        startBreachAttempt();
        updateHud();
        return;
      }

      carPhase = 'leaving_denied';
      carSpeedZ = 2.0;

      if (vCase.isEnemy) {
        // ACERTO! Infiltrado, gringo ou carro de app perdido barrado!
        score += 150;
        shiftStats.correct++;
        shiftStats.caught++;
        PM.Audio.bustedSuccess();
        if (vCase.isAppDriver) {
          PM.Audio.honkFriendly();
          showFeedback(
            'success',
            '📱 CARRO DE APP ORIENTADO DE VOLTA! (+150 pts)',
            `Mandou bem! O GPS mandou ele errado (${vCase.street}) e ele voltou para a avenida.`
          );
        } else if (vCase.isGringo) {
          PM.Audio.honkFriendly();
          showFeedback(
            'success',
            '🧭 TURISTA GRINGO ORIENTADO DE VOLTA! (+150 pts)',
            `Mandou bem! Ele estava perdido procurando ${vCase.street} e voltou para a avenida.`
          );
        } else {
          PM.Audio.tireScreech();
          PM.World.triggerAlarm(2.2);
          showFeedback(
            'success',
            '🛡️ INFILTRADO DESMASCARADO E BARRADO! (+150 pts)',
            `Excelente trabalho! Irregularidade confirmada: ${vCase.flawReason}`
          );
        }
      } else {
        // ERRO: barrou morador inocente!
        lives--;
        shiftStats.wrong++;
        PM.Audio.errorBuzz();
        PM.Audio.revEngine(false);
        const tip =
          protocolViolations.length > 0
            ? `Ele só esqueceu (${protocolViolations.join(', ')}) — bastava dar a ordem [2] ou [3] que ele teria obedecido!`
            : 'Documento, placa, endereço e porta-malas estavam todos corretos.';
        showFeedback(
          'error',
          '❌ OPA! VOCÊ BARROU UM MORADOR LEGÍTIMO! (-1 Moral)',
          tip
        );
      }
    }

    updateHud();
    if (lives <= 0) {
      setTimeout(() => showGameOver(), 1800);
    }
  }

  function finishShift() {
    clearActiveVehicle();
    PM.World.setGateOpen(false);
    if (document.pointerLockElement) document.exitPointerLock();

    el['shift-badge'].textContent = `FIM DO TURNO ${dayNumber}`;
    el['shift-title'].textContent = 'Plantão Concluído!';
    el['shift-desc'].textContent =
      'Bom trabalho na cancela da Vila do Sol! Confira o resumo do seu turno antes de assumir o próximo plantão.';
    el['shift-stats'].innerHTML = `
      <div class="stat-box"><span>Decisões Corretas</span><strong>${shiftStats.correct}</strong></div>
      <div class="stat-box"><span>Infiltrados Barrados</span><strong>${shiftStats.caught}</strong></div>
      <div class="stat-box"><span>Pontuação Total</span><strong>${score}</strong></div>
    `;
    el['shift-stats'].classList.remove('hidden');
    el['btn-shift-continue'].textContent =
      dayNumber < 3 ? `IR PARA O TURNO ${dayNumber + 1}` : `CONTINUAR NO PLANTÃO ${dayNumber + 1}`;
    awaitingShiftAction = 'next_day';
    el['shift-modal'].classList.remove('hidden');
  }

  function showGameOver() {
    clearActiveVehicle();
    PM.World.setGateOpen(false);
    if (document.pointerLockElement) document.exitPointerLock();

    el['shift-badge'].textContent = 'PLANTÃO ENCERRADO';
    el['shift-title'].textContent = 'Você perdeu a confiança na portaria!';
    el['shift-desc'].textContent =
      'A moral da comunidade chegou a zero após erros seguidos na cancela. Fique de olho nas luzes, placas, retratos, ruas válidas e no porta-malas!';
    el['shift-stats'].innerHTML = `
      <div class="stat-box"><span>Turno Alcançado</span><strong>${dayNumber}</strong></div>
      <div class="stat-box"><span>Infiltrados Barrados</span><strong>${shiftStats.caught}</strong></div>
      <div class="stat-box"><span>Pontuação Final</span><strong>${score}</strong></div>
    `;
    el['shift-stats'].classList.remove('hidden');
    el['btn-shift-continue'].textContent = 'TENTAR NOVAMENTE';
    awaitingShiftAction = 'restart';
    el['shift-modal'].classList.remove('hidden');
  }

  function updateHud() {
    el['hud-day'].textContent = dayNumber;
    const total = shiftData ? shiftData.config.carsCount : 5;
    const current = Math.min(carQueueIndex + 1, total);
    el['hud-car-count'].textContent = `${current} / ${total}`;
    el['hud-score'].textContent = score;
    el['hud-lives'].textContent = lives > 0 ? '❤️'.repeat(lives) + '🖤'.repeat(Math.max(0, 3 - lives)) : '🖤🖤🖤';
  }

  function updatePlayerMovement(dt) {
    if (!gameStarted || isModalOpen()) return;

    // Transição suave para câmera rápida se ativa
    if (camLerpTarget) {
      const k = Math.min(1, dt * 6.5);
      player.x += (camLerpTarget.x - player.x) * k;
      player.y += (camLerpTarget.y - player.y) * k;
      player.z += (camLerpTarget.z - player.z) * k;

      // Interpolação angular curta para yaw
      let dyaw = camLerpTarget.yaw - player.yaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      player.yaw += dyaw * k;
      player.pitch += (camLerpTarget.pitch - player.pitch) * k;

      if (
        Math.hypot(camLerpTarget.x - player.x, camLerpTarget.z - player.z) < 0.03 &&
        Math.abs(dyaw) < 0.02
      ) {
        camLerpTarget = null;
      }
    }

    // Movimento livre WASD + Joystick Virtual Mobile
    let forward = (player.moveKeys.w ? 1 : 0) - (player.moveKeys.s ? 1 : 0) + touchMove.y;
    let strafe = (player.moveKeys.d ? 1 : 0) - (player.moveKeys.a ? 1 : 0) + touchMove.x;
    const moveMag = Math.hypot(forward, strafe);
    if (moveMag > 1) {
      forward /= moveMag;
      strafe /= moveMag;
    }
    if (Math.abs(forward) > 0.04 || Math.abs(strafe) > 0.04) {
      camLerpTarget = null;
      const speed = 4.6 * dt;
      const sin = Math.sin(player.yaw);
      const cos = Math.cos(player.yaw);
      let nx = player.x + (-sin * forward + cos * strafe) * speed;
      let nz = player.z + (-cos * forward - sin * strafe) * speed;

      // Limites da área de inspeção
      nx = Math.max(-6.2, Math.min(4.8, nx));
      nz = Math.max(-5.5, Math.min(7.5, nz));

      // Colisão simples com o carro parado no centro (evita entrar dentro do carro)
      if (activeVehicle && carPhase === 'inspecting') {
        const halfW = activeVehicle.dims.wid / 2 + 0.45;
        const halfL = activeVehicle.dims.len / 2 + 0.45;
        const cz = activeVehicle.root.position.z;
        if (Math.abs(nx) < halfW && Math.abs(nz - cz) < halfL) {
          // Empurra pelo eixo mais próximo
          const penX = halfW - Math.abs(nx);
          const penZ = halfL - Math.abs(nz - cz);
          if (penX < penZ) {
            nx = nx < 0 ? -halfW : halfW;
          } else {
            nz = nz < cz ? cz - halfL : cz + halfL;
          }
        }
      }

      player.x = nx;
      player.z = nz;
      player.walkBobPhase += dt * 9.5;
      player.y = 1.65 + Math.sin(player.walkBobPhase) * 0.032;
      const stepHalf = Math.floor(player.walkBobPhase / Math.PI);
      if (stepHalf !== player.lastStepHalf) {
        player.lastStepHalf = stepHalf;
        PM.Audio.footstep();
      }
    } else if (!camLerpTarget) {
      player.y += (1.65 - player.y) * Math.min(1, dt * 8.0);
    }

    // Aplica posição e rotação na câmera (+ tremor de explosão se ativo!)
    let sx = 0, sy = 0;
    if (shakeIntensity > 0.002) {
      sx = (Math.random() - 0.5) * shakeIntensity;
      sy = (Math.random() - 0.5) * shakeIntensity;
      shakeIntensity *= Math.max(0, 1 - dt * 4.2);
    } else {
      shakeIntensity = 0;
    }
    camera.position.set(player.x + sx, player.y + sy, player.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = player.yaw;
    camera.rotation.x = player.pitch;

    // Zoom suave
    const targetFov = player.zooming ? 30 : 62;
    if (Math.abs(camera.fov - targetFov) > 0.1) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 12);
      camera.updateProjectionMatrix();
    }

    // Atualiza posição e direção da lanterna (zero alocação por frame!)
    if (player.flashlightOn) {
      flashlight.position.copy(camera.position);
      _lookDir.vec.set(0, 0, -1).applyQuaternion(camera.quaternion).multiplyScalar(8);
      flashTarget.position.copy(camera.position).add(_lookDir.vec);
    }
  }

  function updateVehicleLogic(dt, nowMs) {
    if (!activeVehicle) return;

    const root = activeVehicle.root;
    const dist = root.position.distanceTo(camera.position);

    if (carPhase === 'arriving') {
      const remaining = root.position.z - CAR_STOP_Z;
      carSpeedZ = -Math.max(2.0, Math.min(11.0, remaining * 1.4));
      root.position.z += carSpeedZ * dt;

      // Curva suave vindo da avenida transversal esquerda até alinhar em x = 0!
      const z = root.position.z;
      if (z > 28) {
        const cx = -Math.pow((z - 28) / 10, 1.8) * 14.0;
        const nz = z - 0.5;
        const nx = nz > 28 ? -Math.pow((nz - 28) / 10, 1.8) * 14.0 : 0;
        root.position.x = cx;
        root.rotation.y = Math.atan2(-(nx - cx), 0.5);
      } else {
        root.position.x = 0;
        root.rotation.y = 0;
      }

      // Animação de suspensão ao passar pelo quebra-mola (z = 5.4)
      const halfWheelBase = activeVehicle.dims.len * 0.34;
      const bumpHalfW = 0.78;
      const zFront = z - halfWheelBase;
      const zRear = z + halfWheelBase;
      const liftF = Math.abs(zFront - BUMP_Z) < bumpHalfW
        ? Math.cos(((zFront - BUMP_Z) / bumpHalfW) * (Math.PI / 2)) * 0.145
        : 0;
      const liftR = Math.abs(zRear - BUMP_Z) < bumpHalfW
        ? Math.cos(((zRear - BUMP_Z) / bumpHalfW) * (Math.PI / 2)) * 0.145
        : 0;
      if (!bumpFrontHit && zFront <= BUMP_Z + 0.12) {
        bumpFrontHit = true;
        PM.Audio.speedBumpThump();
      }
      if (!bumpRearHit && zRear <= BUMP_Z + 0.12) {
        bumpRearHit = true;
        PM.Audio.speedBumpThump();
      }
      root.position.y = (liftF + liftR) * 0.55;
      root.rotation.x = (liftF - liftR) * 0.52;
      root.rotation.z = (liftF - liftR) * 0.08;

      if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true;

      if (root.position.z <= CAR_STOP_Z) {
        root.position.set(0, 0, CAR_STOP_Z);
        root.rotation.set(0, 0, 0);
        carSpeedZ = 0;
        brakeDive = -0.042; // Mergulho suave na frenagem ao parar na cancela!
        brakeDiveVel = 0;
        carPhase = 'inspecting';
        setInspectionButtonsEnabled(true);
        const vCase = activeVehicle.data;
        el['car-model-info'].textContent = `${vCase.model.label} • ${vCase.color.name}`;
        showDialogue(vCase.driverName, vCase.greeting || 'Boa noite, chefe! Posso subir?', 'Chegou na cancela');
        if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true;
      }
    } else if (carPhase === 'inspecting') {
      // Mola amortecida da frenagem até estabilizar
      if (Math.abs(brakeDive) > 0.0005 || Math.abs(brakeDiveVel) > 0.0005) {
        brakeDiveVel += (-brakeDive * 55 - brakeDiveVel * 8.5) * dt;
        brakeDive += brakeDiveVel * dt;
        root.rotation.x = brakeDive;
      } else {
        root.rotation.x = 0;
      }
    } else if (carPhase === 'leaving_approved') {
      carSpeedZ = Math.max(-15, carSpeedZ - 9.5 * dt);
      root.position.z += carSpeedZ * dt;
      if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true;
      const z = root.position.z;
      const cx = PM.World.getRoadCenterX(z);
      const cy = PM.World.getRoadHeight(z);
      const nz = z - 0.5;
      const nx = PM.World.getRoadCenterX(nz);
      const ny = PM.World.getRoadHeight(nz);
      root.position.set(cx, cy, z);
      root.rotation.y = Math.atan2(-(nx - cx), 0.5);
      root.rotation.x = Math.atan2(ny - cy, 0.5);

      if (z < -58) {
        carQueueIndex++;
        if (lives > 0) spawnNextCar();
      }
    } else if (carPhase === 'breaching') {
      breachTimer += dt;
      carSpeedZ = Math.max(-14.5, carSpeedZ - 14.0 * dt);
      root.position.z += carSpeedZ * dt;
      // Atualiza alvo dos guardas enquanto o carro avança pela cancela!
      PM.World.setGuardsCombatTarget(root.position);
      // Balanço leve de pneus cantando + balas atingindo
      root.rotation.z = Math.sin(nowMs * 0.035) * 0.045;
      if (root.position.z < -3.6) {
        // Arromba/levanta a cancela na marra
        PM.World.setGateOpen(true);
      }
      if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true;
      if (breachTimer >= 1.38 || root.position.z <= -8.2) {
        triggerCarExplosion();
      }
    } else if (carPhase === 'exploded') {
      explodeTimer -= dt;
      if (explosionLight) {
        explosionLight.intensity = Math.max(0, explosionLight.intensity - dt * 11.5);
      }
      for (let i = explosionParts.length - 1; i >= 0; i--) {
        const p = explosionParts[i];
        p.life -= dt;
        p.vy -= p.gravity * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        if (p.mesh.position.y < 0.08 && p.gravity > 5) {
          p.mesh.position.y = 0.08;
          p.vy *= -0.35;
          p.vx *= 0.65;
          p.vz *= 0.65;
        }
        if (p.spin) {
          p.mesh.rotation.x += p.spin * dt;
          p.mesh.rotation.z += p.spin * 0.7 * dt;
        }
        if (p.grow > 0) {
          const s = 1 + p.grow * dt;
          p.mesh.scale.multiplyScalar(s);
          if (p.mesh.material.transparent) {
            p.mesh.material.opacity = Math.max(0, (p.life / p.maxLife) * 0.85);
          }
        }
        if (p.life <= 0) {
          scene.remove(p.mesh);
          if (p.mesh.geometry) p.mesh.geometry.dispose();
          if (p.mesh.material) p.mesh.material.dispose();
          explosionParts.splice(i, 1);
        }
      }
      if (explodeTimer <= 0) {
        carQueueIndex++;
        if (lives > 0) spawnNextCar();
      }
    } else if (carPhase === 'leaving_denied') {
      const accel = activeVehicle.data.isEnemy ? 13.0 : 6.5;
      carSpeedZ = Math.min(activeVehicle.data.isEnemy ? 18 : 10, carSpeedZ + accel * dt);
      root.position.z += carSpeedZ * dt;
      // Animação de suspensão também ao dar ré passando pelo quebra-mola!
      const halfWheelBase = activeVehicle.dims.len * 0.34;
      const bumpHalfW = 0.78;
      const zFront = root.position.z - halfWheelBase;
      const zRear = root.position.z + halfWheelBase;
      const liftF = Math.abs(zFront - BUMP_Z) < bumpHalfW
        ? Math.cos(((zFront - BUMP_Z) / bumpHalfW) * (Math.PI / 2)) * 0.145
        : 0;
      const liftR = Math.abs(zRear - BUMP_Z) < bumpHalfW
        ? Math.cos(((zRear - BUMP_Z) / bumpHalfW) * (Math.PI / 2)) * 0.145
        : 0;
      root.position.y = (liftF + liftR) * 0.55;
      root.rotation.x = (liftF - liftR) * 0.52;
      if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true;
      if (root.position.z > 32) {
        carQueueIndex++;
        if (lives > 0) spawnNextCar();
      }
    }

    const movingParts = activeVehicle.update(dt, nowMs, carSpeedZ, dist);
    if (movingParts && renderer.shadowMap.enabled && shadowRefreshCooldown <= 0) {
      renderer.shadowMap.needsUpdate = true;
      shadowRefreshCooldown = 0.066; // ~15 Hz durante animação da mala (elimina stutter sem perder sombra!)
    }
  }

  function updateCrosshairInspection(dt) {
    if (!gameStarted || !activeVehicle || carPhase !== 'inspecting' || isModalOpen()) {
      if (currentHoveredPart !== null) {
        currentHoveredPart = null;
        el['crosshair'].classList.remove('active');
        el['inspect-hint'].classList.add('hidden');
      }
      return;
    }

    // Throttle de raycast a ~30 Hz sobre lista plana pré-filtrada (reduz custo CPU em >80%)
    raycastCooldown -= dt;
    if (raycastCooldown > 0) return;
    raycastCooldown = 0.033;

    raycaster.setFromCamera(_rayOrigin, camera);
    const targets = activeVehicle.inspectTargets || activeVehicle.root.children;
    const hits = raycaster.intersectObjects(targets, false);
    const playerBehindCar = player.z > activeVehicle.root.position.z + 1.05;
    let foundPart = null;
    for (let i = 0; i < hits.length; i++) {
      const part = hits[i].object.userData ? hits[i].object.userData.inspectPart : null;
      if (!part) continue;
      // Quando está atrás do carro olhando o porta-malas, nunca deixa o hit atravessar pro motorista!
      if (playerBehindCar && part === 'driver') continue;
      foundPart = part;
      break;
    }

    currentHoveredPart = foundPart;
    if (foundPart) {
      const vCase = activeVehicle.data;
      const labels = {
        driver: `[E] Falar & Pedir Documento (${vCase.state.windowsDown ? 'Vidro aberto' : 'Vidro escuro fechado!'})`,
        trunk: vCase.state.trunkOpen
          ? `[E] Fechar Porta-Malas — Vendo: ${vCase.trunkItem.label}`
          : '[E] Abrir Porta-Malas p/ Inspecionar',
        lights: `[E] Farol: ${vCase.state.headlightsOn ? 'ACESO ⚠️' : 'Apagado ✓'} | Pisca: ${
          vCase.state.hazardsOn ? 'LIGADO ✓' : 'Desligado ⚠️'
        }`,
        plate: `Placa 3D: ${vCase.plate} (Compare com Doc e Rádio!)`,
        sticker:
          vCase.sticker === 'valid'
            ? 'Adesivo: VILA DO SOL 2026 ✓'
            : vCase.sticker === 'expired'
            ? 'Adesivo: VENCIDO 2023 ⚠️'
            : vCase.sticker === 'app'
            ? 'Adesivo: APP TRANSPORTE (Perdido!) ⚠️'
            : 'Adesivo: VILA DO MAR (FALSO!) ⚠️',
        phone:
          vCase.phoneMode === 'suspicious'
            ? '[E] Celular no Painel: MENSAGEM SUSPEITA! ⚠️'
            : vCase.phoneMode === 'app'
            ? '[E] Celular no Painel: App recalculando rota ⚠️'
            : vCase.phoneMode === 'gringo'
            ? '[E] Celular no Painel: GPS turístico (Wrong Turn) ⚠️'
            : '[E] Conferir Celular / GPS no Painel',
      };
      el['crosshair'].classList.add('active');
      el['inspect-hint'].textContent = labels[foundPart] || '';
      el['inspect-hint'].classList.remove('hidden');
    } else {
      el['crosshair'].classList.remove('active');
      el['inspect-hint'].classList.add('hidden');
    }
  }

  function animate(nowMs) {
    requestAnimationFrame(animate);
    if (document.hidden) {
      clock.getDelta();
      return;
    }
    const now = typeof nowMs === 'number' ? nowMs : performance.now();
    // Limitador de FPS (reduz aquecimento/uso de GPU em PCs e celulares!)
    if (fpsCap > 0) {
      const minInterval = 1000 / fpsCap;
      if (now - lastRenderMs < minInterval - 1) return;
      lastRenderMs = now;
    }
    const dt = Math.min(0.05, clock.getDelta());

    // Atualiza indicador de FPS a cada 0.5s
    fpsFrames++;
    fpsAccum += dt;
    if (fpsAccum >= 0.5 && el['hud-fps']) {
      const fps = Math.round(fpsFrames / fpsAccum);
      el['hud-fps'].textContent = `${fps} FPS`;
      el['hud-fps'].className = fps >= 50 ? 'fps-badge' : fps >= 28 ? 'fps-badge fps-mid' : 'fps-badge fps-low';
      fpsFrames = 0;
      fpsAccum = 0;
    }

    if (!gameStarted) {
      const t = now * 0.00022;
      camera.position.set(Math.sin(t) * 5.2, 3.6, 8.5 + Math.cos(t) * 2.0);
      camera.lookAt(0, 2.2, -16);
    } else {
      updatePlayerMovement(dt);
      updateRadioAnim(dt);
      updateVehicleLogic(dt, now);
      updateCrosshairInspection(dt);
    }

    const worldMoved = PM.World.update(dt, now, activeVehicle ? activeVehicle.root.position : null);
    if (shadowRefreshCooldown > 0) shadowRefreshCooldown -= dt;
    if (worldMoved && renderer.shadowMap.enabled && shadowRefreshCooldown <= 0) {
      renderer.shadowMap.needsUpdate = true;
      shadowRefreshCooldown = 0.066;
    }
    renderer.render(scene, camera);
  }

  function boot() {
    cacheDom();
    if (!initThree()) return;
    bindEvents();
    animate();
  }

  window.addEventListener('DOMContentLoaded', boot);

  return {};
})();
