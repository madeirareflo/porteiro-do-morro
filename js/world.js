/* ==========================================================================
   PORTEIRO DO MORRO — Cenário 3D Otimizado (60+ FPS, Bar Profundo, Avenida & Guardas)
   ========================================================================== */
window.PM = window.PM || {};

PM.World = (function () {
  let gatePivot = null;
  let gateTargetAngle = 0;
  let gateCurrentAngle = 0;
  let alarmLight = null;
  let alarmMesh = null;
  let alarmActiveUntil = 0;
  let fanBlades = null;
  let trafficYellowMat = null;
  let sharedContactShadowTex = null;
  let sharedHaloTex = null;
  const guards = [];
  const civilians = [];
  let combatTarget = null;
  let combatFireCooldown = 0;
  let worldSceneRef = null;
  const tracers = [];
  let tracerGeo = null;
  let tracerMat = null;
  const baileBeams = [];
  const baileBulbs = [];
  const baileWoofers = [];
  const baileDancers = [];
  let baileLight = null;
  const beaconMats = [];
  const viaductCars = [];
  const streetMoths = [];
  let barberPole = null;
  let barCeilingFan = null;
  let worldKeyLight = null;
  let sharedLightPoolTex = null;

  // Construtor matemático de braço articulado com manga curta real, bíceps, cotovelo, pulso/relógio e mão esculpida!
  // Garante 100% de conexão anatômica no ombro sem braços invertidos ou soltos.
  const _armUp = new THREE.Vector3(0, 1, 0);
  function buildJointedArm(
    shoulderLocal,
    elbowLocal,
    handLocal,
    upperMat,
    skinMat,
    rUpper = 0.046,
    rFore = 0.036,
    opts = null
  ) {
    const pivot = new THREE.Group();
    pivot.position.copy(shoulderLocal);

    const eRel = new THREE.Vector3().subVectors(elbowLocal, shoulderLocal);
    const hRel = new THREE.Vector3().subVectors(handLocal, shoulderLocal);
    const foreVec = new THREE.Vector3().subVectors(hRel, eRel);
    const upperDir = eRel.clone().normalize();
    const foreDir = foreVec.clone().normalize();
    const upperLen = Math.max(0.06, eRel.length());
    const hasSleeve = opts && opts.hasSleeve !== undefined ? opts.hasSleeve : upperMat !== skinMat;

    if (hasSleeve) {
      // Manga curta realista de camiseta (mais solta que o braço!) + bíceps saindo da manga até o cotovelo
      const shCap = new THREE.Mesh(new THREE.SphereGeometry(rUpper * 1.24, 9, 8), upperMat);
      pivot.add(shCap);

      const sleeveLen = upperLen * 0.62;
      const sleeveMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(rUpper * 1.22, rUpper * 1.32, sleeveLen, 10),
        upperMat
      );
      sleeveMesh.position.copy(upperDir).multiplyScalar(sleeveLen * 0.5);
      sleeveMesh.quaternion.setFromUnitVectors(_armUp, upperDir);
      pivot.add(sleeveMesh);

      const bicepLen = upperLen * 0.44;
      const bicepMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(rUpper * 0.94, rUpper * 0.84, bicepLen, 9),
        skinMat
      );
      bicepMesh.position.copy(upperDir).multiplyScalar(upperLen - bicepLen * 0.5);
      bicepMesh.quaternion.setFromUnitVectors(_armUp, upperDir);
      pivot.add(bicepMesh);
    } else {
      // Regata / ombro descoberto com deltoide e bíceps esculpidos
      const deltoid = new THREE.Mesh(new THREE.SphereGeometry(rUpper * 1.14, 9, 8), skinMat);
      pivot.add(deltoid);
      const upperMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(rUpper * 1.02, rUpper * 0.86, upperLen, 9),
        skinMat
      );
      upperMesh.position.copy(eRel).multiplyScalar(0.5);
      upperMesh.quaternion.setFromUnitVectors(_armUp, upperDir);
      pivot.add(upperMesh);
    }

    const elCap = new THREE.Mesh(new THREE.SphereGeometry(rFore * 1.06, 8, 8), skinMat);
    elCap.position.copy(eRel);
    pivot.add(elCap);

    const foreLen = Math.max(0.05, foreVec.length());
    const foreMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(rFore * 1.02, rFore * 0.78, foreLen, 9),
      skinMat
    );
    foreMesh.position.copy(eRel).addScaledVector(foreVec, 0.5);
    foreMesh.quaternion.setFromUnitVectors(_armUp, foreDir);
    pivot.add(foreMesh);

    if (opts && opts.watchMat) {
      const watchPos = eRel.clone().addScaledVector(foreVec, 0.84);
      const watchBand = new THREE.Mesh(
        new THREE.CylinderGeometry(rFore * 0.88, rFore * 0.88, 0.024, 9),
        opts.watchMat
      );
      watchBand.position.copy(watchPos);
      watchBand.quaternion.setFromUnitVectors(_armUp, foreDir);
      pivot.add(watchBand);
    }

    // Mão esculpida (palma achatada + volume dos dedos)
    const hand = new THREE.Mesh(new THREE.SphereGeometry(rFore * 1.02, 8, 8), skinMat);
    hand.scale.set(0.88, 1.18, 0.95);
    hand.position.copy(hRel);
    hand.quaternion.setFromUnitVectors(_armUp, foreDir);
    pivot.add(hand);

    return { pivot, handRel: hRel };
  }

  // ===== FUNÇÕES MATEMÁTICAS DO RELEVO E DA ESTRADA CURVA =====
  function getRoadCenterX(z) {
    if (z >= -14) return 0;
    const t = Math.min(1.4, (-14 - z) / 48);
    return -Math.pow(t, 1.85) * 19.0;
  }

  function getRoadHeight(z) {
    if (z >= -9) return 0;
    const d = -9 - z;
    return d < 6 ? ((d * d) / 12) * 0.165 : (d - 3) * 0.165;
  }

  function getTerrainHeight(x, z) {
    const rcx = getRoadCenterX(z);
    const dist = Math.abs(x - rcx);
    const rh = getRoadHeight(z);

    // Platô plano da entrada + avenida urbana da base
    if (z >= -7 && (Math.abs(x) < 16 || z >= 12)) return -0.02;
    if (dist <= 5.3) return rh - 0.03;

    const bank = Math.max(0, dist - 5.3);
    const zBlend = Math.min(1, Math.max(0, (4 - z) / 14));
    const sideSlope = Math.pow(bank, 1.18) * (z < -7 ? 0.22 : 0.09) * zBlend;
    const backHill = z < -18 ? Math.pow(-18 - z, 1.08) * 0.14 : 0;
    const noise =
      (Math.sin(x * 0.11 + z * 0.09) * 1.1 + Math.cos(x * 0.23 - z * 0.17) * 0.55) *
      Math.min(1, bank / 6);

    return rh + sideSlope + backHill + noise - 0.04;
  }

  // ===== HELPERS DE TEXTURA & NORMAL MAP SOBEL =====
  function makeCanvas(width, height, drawFn) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    drawFn(ctx, width, height);
    return canvas;
  }

  function makeCanvasTexture(width, height, drawFn, isColor = true) {
    const canvas = makeCanvas(width, height, drawFn);
    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    if (isColor && THREE.sRGBEncoding) {
      tex.encoding = THREE.sRGBEncoding;
    }
    return tex;
  }

  function heightCanvasToNormalTexture(heightCanvas, strength = 1.6) {
    const w = heightCanvas.width;
    const h = heightCanvas.height;
    const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;

    const outCanvas = document.createElement('canvas');
    outCanvas.width = w;
    outCanvas.height = h;
    const outCtx = outCanvas.getContext('2d');
    const outImg = outCtx.createImageData(w, h);
    const dst = outImg.data;

    function sample(x, y) {
      const wx = (x + w) % w;
      const wy = (y + h) % h;
      return src[(wy * w + wx) * 4] / 255.0;
    }

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const tl = sample(x - 1, y - 1);
        const t = sample(x, y - 1);
        const tr = sample(x + 1, y - 1);
        const l = sample(x - 1, y);
        const r = sample(x + 1, y);
        const bl = sample(x - 1, y + 1);
        const b = sample(x, y + 1);
        const br = sample(x + 1, y + 1);

        const dX = tr + 2.0 * r + br - (tl + 2.0 * l + bl);
        const dY = bl + 2.0 * b + br - (tl + 2.0 * t + tr);

        let nx = -dX * strength;
        let ny = -dY * strength;
        let nz = 1.0;
        const invLen = 1.0 / Math.hypot(nx, ny, nz);
        nx *= invLen;
        ny *= invLen;
        nz *= invLen;

        const idx = (y * w + x) * 4;
        dst[idx] = Math.floor((nx * 0.5 + 0.5) * 255);
        dst[idx + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
        dst[idx + 2] = Math.floor((nz * 0.5 + 0.5) * 255);
        dst[idx + 3] = 255;
      }
    }

    outCtx.putImageData(outImg, 0, 0);
    const normalTex = new THREE.CanvasTexture(outCanvas);
    normalTex.anisotropy = 4;
    normalTex.wrapS = normalTex.wrapT = THREE.RepeatWrapping;
    return normalTex;
  }

  function getContactShadowTexture() {
    if (sharedContactShadowTex) return sharedContactShadowTex;
    sharedContactShadowTex = makeCanvasTexture(128, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const g = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
      g.addColorStop(0.0, 'rgba(3, 4, 8, 0.88)');
      g.addColorStop(0.55, 'rgba(3, 4, 8, 0.56)');
      g.addColorStop(0.84, 'rgba(3, 4, 8, 0.16)');
      g.addColorStop(1.0, 'rgba(3, 4, 8, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
    return sharedContactShadowTex;
  }

  // Sprite de Halo Gaussiano (simula Bloom noturno em 0ms de pós-processamento!)
  function getHaloTexture() {
    if (sharedHaloTex) return sharedHaloTex;
    sharedHaloTex = makeCanvasTexture(64, 64, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const g = ctx.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
      g.addColorStop(0.0, 'rgba(255, 245, 215, 0.92)');
      g.addColorStop(0.28, 'rgba(255, 215, 145, 0.42)');
      g.addColorStop(0.62, 'rgba(255, 185, 100, 0.11)');
      g.addColorStop(1.0, 'rgba(255, 160, 80, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
    return sharedHaloTex;
  }

  function addHaloSprite(sceneOrGroup, x, y, z, scale, colorHex, opacity) {
    const mat = new THREE.SpriteMaterial({
      map: getHaloTexture(),
      color: colorHex,
      transparent: true,
      opacity: opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sp = new THREE.Sprite(mat);
    sp.position.set(x, y, z);
    sp.scale.set(scale, scale, 1);
    sceneOrGroup.add(sp);
    return sp;
  }

  // Poças de luz noturna suave no chão (simula iluminação indireta / bounce light a ~0ms de GPU!)
  function getLightPoolTexture() {
    if (sharedLightPoolTex) return sharedLightPoolTex;
    sharedLightPoolTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const g = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
      g.addColorStop(0.0, 'rgba(255, 250, 235, 0.85)');
      g.addColorStop(0.32, 'rgba(255, 235, 200, 0.44)');
      g.addColorStop(0.68, 'rgba(255, 210, 160, 0.14)');
      g.addColorStop(1.0, 'rgba(255, 190, 130, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
    return sharedLightPoolTex;
  }

  function addGroundLightPool(scene, x, y, z, w, d, colorHex, opacity = 0.24, rotY = 0) {
    const mat = new THREE.MeshBasicMaterial({
      map: getLightPoolTexture(),
      color: colorHex,
      transparent: true,
      opacity: opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    pool.rotation.x = -Math.PI / 2;
    if (rotY) pool.rotation.z = rotY;
    pool.position.set(x, y, z);
    scene.add(pool);
    return pool;
  }

  // ===== IBL NOTURNO REALISTA =====
  function setupEnvironmentMap(scene, renderer) {
    if (!renderer || typeof THREE.PMREMGenerator === 'undefined') return;
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();

      const envScene = new THREE.Scene();
      const skyTex = makeCanvasTexture(512, 256, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0.0, '#0a1228');
        g.addColorStop(0.32, '#14203e');
        g.addColorStop(0.47, '#1f2d52');
        g.addColorStop(0.51, '#3b3c58');
        g.addColorStop(0.55, '#12151e');
        g.addColorStop(1.0, '#07080d');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // Faixa sutil de luzes da cidade no horizonte para reflexos ricos na lataria e vidros!
        for (let i = 0; i < 28; i++) {
          const bx = (i / 28) * w;
          const rg = ctx.createRadialGradient(bx, 128, 1, bx, 128, 14);
          rg.addColorStop(0, i % 3 === 0 ? 'rgba(255, 200, 120, 0.45)' : 'rgba(130, 200, 255, 0.35)');
          rg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = rg;
          ctx.fillRect(bx - 14, 114, 28, 28);
        }

        const spots = [
          [72, 102, 'rgba(255, 224, 168, 0.85)', 24],
          [190, 98, 'rgba(255, 228, 178, 0.9)', 28],
          [322, 104, 'rgba(255, 195, 130, 0.78)', 22],
          [438, 106, 'rgba(170, 212, 255, 0.65)', 24],
          // Reflexo colorido sutil vindo do Baile da Vila!
          [135, 112, 'rgba(255, 65, 210, 0.42)', 26],
          [265, 114, 'rgba(0, 225, 255, 0.38)', 24],
        ];
        spots.forEach(([sx, sy, col, rad]) => {
          const rg = ctx.createRadialGradient(sx, sy, 1, sx, sy, rad);
          rg.addColorStop(0, col);
          rg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = rg;
          ctx.fillRect(sx - rad, sy - rad, rad * 2, rad * 2);
        });
      });

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(40, 20, 14),
        new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide })
      );
      envScene.add(dome);

      const envRT = pmrem.fromScene(envScene, 0.04);
      scene.environment = envRT.texture;
      skyTex.dispose();
      dome.geometry.dispose();
      dome.material.dispose();
      pmrem.dispose();
    } catch (e) {}
  }

  // ===== ALVENARIA 512x512 EM ESCALA REAL =====
  function createBrickMaterialSet() {
    const heightCanvas = makeCanvas(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#383838';
      ctx.fillRect(0, 0, w, h);
      const rows = 16;
      const cols = 8;
      const bh = h / rows;
      const bw = w / cols;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (bw / 2);
        for (let c = -1; c <= cols; c++) {
          const v = 175 + Math.floor(Math.random() * 48);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(c * bw + offset + 2, r * bh + 2, bw - 4, bh - 4);
        }
      }
      ctx.fillStyle = '#a0a0a0';
      ctx.fillRect(0, 0, 22, h);
      ctx.fillRect(w - 22, 0, 22, h);
      ctx.fillRect(0, 0, w, 20);
      ctx.fillRect(0, h - 24, w, 24);
      ctx.fillRect(0, h / 2 - 10, w, 20);
    });

    const normalTex = heightCanvasToNormalTexture(heightCanvas, 1.45);

    const colorTex = makeCanvasTexture(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#4c4842';
      ctx.fillRect(0, 0, w, h);
      const rows = 16;
      const cols = 8;
      const bh = h / rows;
      const bw = w / cols;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (bw / 2);
        for (let c = -1; c <= cols; c++) {
          const red = 112 + Math.floor(Math.random() * 34);
          const grn = 54 + Math.floor(Math.random() * 20);
          const blu = 36 + Math.floor(Math.random() * 14);
          ctx.fillStyle = `rgb(${red},${grn},${blu})`;
          ctx.fillRect(c * bw + offset + 2, r * bh + 2, bw - 4, bh - 4);
        }
      }
      ctx.fillStyle = '#626468';
      ctx.fillRect(0, 0, 22, h);
      ctx.fillRect(w - 22, 0, 22, h);
      ctx.fillRect(0, 0, w, 20);
      ctx.fillRect(0, h - 24, w, 24);
      ctx.fillRect(0, h / 2 - 10, w, 20);

      for (let i = 0; i < 20; i++) {
        const sx = Math.random() * w;
        const sw = 10 + Math.random() * 28;
        const g = ctx.createLinearGradient(0, 0, 0, 120 + Math.random() * 140);
        g.addColorStop(0, 'rgba(12,12,14,0.34)');
        g.addColorStop(1, 'rgba(12,12,14,0)');
        ctx.fillStyle = g;
        ctx.fillRect(sx, 0, sw, 260);
      }

      const aoGrad = ctx.createLinearGradient(0, h * 0.72, 0, h);
      aoGrad.addColorStop(0, 'rgba(8,8,10,0)');
      aoGrad.addColorStop(1, 'rgba(8,8,10,0.45)');
      ctx.fillStyle = aoGrad;
      ctx.fillRect(0, h * 0.72, w, h * 0.28);
    });
    colorTex.wrapS = colorTex.wrapT = THREE.RepeatWrapping;

    return { colorTex, normalTex };
  }

  function createCorrugatedZincNormal() {
    const heightCanvas = makeCanvas(128, 128, (ctx, w, h) => {
      for (let x = 0; x < w; x++) {
        const wave = Math.floor((Math.sin((x / w) * Math.PI * 16) * 0.5 + 0.5) * 255);
        ctx.fillStyle = `rgb(${wave},${wave},${wave})`;
        ctx.fillRect(x, 0, 1, h);
      }
    });
    return heightCanvasToNormalTexture(heightCanvas, 2.0);
  }

  // ===== CÉU NOTURNO & HORIZONTE CINEMATOGRÁFICO DO RIO =====
  function createSkyAndHorizon(scene) {
    const tex = makeCanvasTexture(2048, 1024, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0.0, '#03050e');
      grad.addColorStop(0.26, '#081024');
      grad.addColorStop(0.48, '#101b36');
      grad.addColorStop(0.64, '#182545');
      grad.addColorStop(0.75, '#252b48');
      grad.addColorStop(0.815, '#332d45');
      grad.addColorStop(0.87, '#0d1019');
      grad.addColorStop(1.0, '#040508');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Faixa sutil da Via Láctea / nebulosidade estelar no alto
      ctx.save();
      ctx.translate(w * 0.48, h * 0.22);
      ctx.rotate(-0.24);
      const mw = ctx.createRadialGradient(0, 0, 20, 0, 0, 560);
      mw.addColorStop(0, 'rgba(135, 165, 235, 0.09)');
      mw.addColorStop(0.55, 'rgba(95, 125, 195, 0.04)');
      mw.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = mw;
      ctx.fillRect(-580, -140, 1160, 280);
      ctx.restore();

      // Estrelas nítidas (pontos finos astronômicos, sem quadrados borrados!)
      let stSeed = 91;
      function sr() {
        stSeed = (stSeed * 16807) % 2147483647;
        return (stSeed - 1) / 2147483646;
      }
      for (let i = 0; i < 520; i++) {
        const x = sr() * w;
        const y = sr() * (h * 0.58);
        const r = sr() < 0.86 ? 0.55 + sr() * 0.65 : 1.2 + sr() * 0.65;
        const alpha = (0.25 + sr() * 0.65) * (1 - y / (h * 0.68));
        const tint = sr() > 0.75 ? '255, 236, 205' : sr() > 0.35 ? '220, 235, 255' : '185, 215, 255';
        ctx.fillStyle = `rgba(${tint}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Camadas suaves de nuvens noturnas iluminadas pelo luar e pela cidade
      for (let i = 0; i < 24; i++) {
        const cx = sr() * w;
        const cy = h * (0.42 + sr() * 0.27);
        const rx = 90 + sr() * 210;
        const ry = 14 + sr() * 28;
        const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
        cg.addColorStop(0, cy > h * 0.6 ? 'rgba(92, 84, 118, 0.14)' : 'rgba(66, 88, 134, 0.13)');
        cg.addColorStop(0.6, 'rgba(42, 56, 92, 0.06)');
        cg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cordilheira distante da Serra do Mar / Maciço da Tijuca (dupla camada com perspectiva atmosférica!)
      ctx.fillStyle = '#13192b';
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 20) {
        const farRidge =
          h * 0.775 -
          Math.sin(x * 0.0065) * 34 -
          Math.cos(x * 0.017) * 20 -
          Math.max(0, Math.sin((x - 580) * 0.011)) * 42;
        ctx.lineTo(x, farRidge);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#080b13';
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 16) {
        const ridge =
          h * 0.808 -
          Math.sin(x * 0.009 + 1.2) * 26 -
          Math.cos(x * 0.024) * 16 -
          Math.max(0, Math.sin((x - 360) * 0.018)) * 34;
        ctx.lineTo(x, ridge);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Reflexo de água da Baía de Guanabara / orla iluminada no horizonte
      const bayY = h * 0.835;
      const bayGrad = ctx.createLinearGradient(0, bayY - 10, 0, bayY + 26);
      bayGrad.addColorStop(0, 'rgba(18, 28, 48, 0)');
      bayGrad.addColorStop(0.5, 'rgba(26, 44, 74, 0.35)');
      bayGrad.addColorStop(1, 'rgba(8, 10, 16, 0)');
      ctx.fillStyle = bayGrad;
      ctx.fillRect(0, bayY - 10, w, 36);

      // Milhares de micro-luzes da malha urbana carioca e comunidades distantes
      for (let i = 0; i < 680; i++) {
        const lx = sr() * w;
        const ly = h * (0.792 + sr() * 0.062);
        const warm = sr() > 0.26;
        ctx.fillStyle = warm
          ? `rgba(255, ${185 + Math.floor(sr() * 45)}, ${95 + Math.floor(sr() * 55)}, ${0.35 + sr() * 0.5})`
          : `rgba(145, 210, 255, ${0.3 + sr() * 0.42})`;
        ctx.fillRect(lx, ly, 1.5 + sr() * 2.2, 1.3 + sr());
      }

      // Brilho urbano sutil (skyglow de vapor de sódio) refletindo na bruma da cidade
      const haze = ctx.createLinearGradient(0, h * 0.68, 0, h * 0.85);
      haze.addColorStop(0, 'rgba(255, 165, 90, 0)');
      haze.addColorStop(0.58, 'rgba(255, 148, 78, 0.16)');
      haze.addColorStop(1, 'rgba(255, 130, 68, 0)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, h * 0.68, w, h * 0.17);
    });

    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(250, 24, 16),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false })
    );
    scene.add(sky);

    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(4.0, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff6dc, fog: false })
    );
    moon.position.set(-76, 86, -150);
    scene.add(moon);
    addHaloSprite(scene, -76, 86, -150, 26, 0xdbeafe, 0.32);

    // Pão de Açúcar + Morro da Urca + luz do Bondinho na esquerda do horizonte
    const sugarGroup = new THREE.Group();
    sugarGroup.position.set(-108, 22, -168);
    const sugarMat = new THREE.MeshBasicMaterial({ color: 0x0a0e19, fog: false });
    const sugarPeak = new THREE.Mesh(new THREE.ConeGeometry(22, 54, 12), sugarMat);
    sugarPeak.scale.set(0.95, 1.0, 0.85);
    const urcaPeak = new THREE.Mesh(new THREE.ConeGeometry(18, 34, 10), sugarMat);
    urcaPeak.position.set(26, -10, 6);
    const sugarLamp = new THREE.Mesh(new THREE.SphereGeometry(0.65, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffd27a, fog: false }));
    sugarLamp.position.set(0, 27.2, 0);
    const bondinhoGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 26.8, 0),
      new THREE.Vector3(26, 6.8, 6),
    ]);
    const bondinhoLine = new THREE.Line(bondinhoGeo, new THREE.LineBasicMaterial({ color: 0x3b4963, transparent: true, opacity: 0.45, fog: false }));
    sugarGroup.add(sugarPeak, urcaPeak, sugarLamp, bondinhoLine);
    scene.add(sugarGroup);

    // Corcovado e Cristo Redentor iluminado ao longe
    const corcovadoGroup = new THREE.Group();
    corcovadoGroup.position.set(92, 34, -172);
    const peak = new THREE.Mesh(
      new THREE.ConeGeometry(28, 62, 10),
      new THREE.MeshBasicMaterial({ color: 0x0b0e18, fog: false })
    );
    const statueMat = new THREE.MeshBasicMaterial({ color: 0xfff2cc, fog: false });
    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.2, 2.0), statueMat);
    pedestal.position.y = 31.8;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 5.4, 1.1), statueMat);
    body.position.y = 35.4;
    const arms = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.9, 0.9), statueMat);
    arms.position.y = 36.7;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 8), statueMat);
    head.position.y = 38.6;
    corcovadoGroup.add(peak, pedestal, body, arms, head);
    corcovadoGroup.rotation.y = -0.45;
    scene.add(corcovadoGroup);
    addHaloSprite(scene, 92, 70, -172, 18, 0xffe8b0, 0.25);
  }

  // ===== TERRENO 3D PBR DETALHADO (TEXTURA DE MATA ATLÂNTICA/TERRA/ROCHA + NORMAL MAP!) =====
  function createTerrainMesh(scene) {
    const geo = new THREE.PlaneGeometry(240, 210, 96, 84);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0, -35);

    const pos = geo.attributes.position;
    const uvs = geo.attributes.uv;
    const colors = new Float32Array(pos.count * 3);
    const cUrban = new THREE.Color(0x4a4d54).convertSRGBToLinear();
    const cForestDark = new THREE.Color(0x305234).convertSRGBToLinear();
    const cForestMid = new THREE.Color(0x46703d).convertSRGBToLinear();
    const cSoil = new THREE.Color(0x594836).convertSRGBToLinear();
    const cRock = new THREE.Color(0x5c6068).convertSRGBToLinear();
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i);
      const wz = pos.getZ(i);
      const h = getTerrainHeight(wx, wz);
      pos.setY(i, h);
      uvs.setXY(i, wx * 0.16, wz * 0.16);

      const distRoad = Math.abs(wx - getRoadCenterX(wz));
      const hRight = getTerrainHeight(wx + 1.0, wz);
      const hBack = getTerrainHeight(wx, wz - 1.0);
      const slope = Math.hypot(hRight - h, hBack - h);

      if (wz >= -7 && (Math.abs(wx) < 16 || wz >= 12)) {
        tmp.copy(cUrban);
      } else if (distRoad < 8.6) {
        tmp.copy(cUrban).lerp(cSoil, Math.min(1, Math.max(0, (distRoad - 5.2) / 3.4)));
      } else if (slope > 0.56) {
        tmp.copy(cSoil).lerp(cRock, Math.min(1, (slope - 0.56) / 0.45));
      } else {
        const patch = Math.sin(wx * 0.16) * Math.cos(wz * 0.14) * 0.5 + 0.5;
        const soilMix = Math.max(0, Math.sin(wx * 0.31 - wz * 0.27) * 0.35);
        tmp.copy(cForestDark).lerp(cForestMid, patch).lerp(cSoil, soilMix);
      }

      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    // Textura seamless 512x512 de vegetação rasteira, tufos de capim, terra batida e brita granítica
    const terrHeightCanvas = makeCanvas(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#7c7c7c';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 6500; i++) {
        const v = 50 + Math.floor(Math.random() * 145);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        const rx = Math.random() * w;
        const ry = Math.random() * h;
        ctx.fillRect(rx, ry, 2 + Math.random() * 3, 1 + Math.random() * 3);
      }
      ctx.strokeStyle = '#b8b8b8';
      ctx.lineWidth = 1.5;
      for (let b = 0; b < 900; b++) {
        const bx = Math.random() * w;
        const by = Math.random() * h;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + (Math.random() - 0.5) * 6, by - 4 - Math.random() * 5);
        ctx.stroke();
      }
    });
    const terrNormal = heightCanvasToNormalTexture(terrHeightCanvas, 1.45);
    terrNormal.wrapS = terrNormal.wrapT = THREE.RepeatWrapping;

    const terrColorTex = makeCanvasTexture(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#adb6a6';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 14000; i++) {
        const shade = 128 + Math.floor(Math.random() * 78);
        const warm = Math.random() > 0.72;
        ctx.fillStyle = warm
          ? `rgb(${shade + 16},${shade + 4},${shade - 12})`
          : `rgb(${shade - 8},${shade + 14},${shade - 10})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 4, 2 + Math.random() * 4);
      }
      // Fios de capim e folhagem tropical no solo
      for (let g = 0; g < 2200; g++) {
        const gx = Math.random() * w;
        const gy = Math.random() * h;
        ctx.strokeStyle = g % 3 === 0 ? 'rgba(218, 242, 198, 0.44)' : 'rgba(62, 82, 54, 0.42)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx + (Math.random() - 0.5) * 8, gy - 5 - Math.random() * 7);
        ctx.stroke();
      }
      // Pedriscos graníticos sutis
      for (let r = 0; r < 240; r++) {
        const rx = Math.random() * w;
        const ry = Math.random() * h;
        const rv = 175 + Math.floor(Math.random() * 55);
        ctx.fillStyle = `rgba(${rv},${rv + 2},${rv + 5},0.5)`;
        ctx.beginPath();
        ctx.arc(rx, ry, 1.4 + Math.random() * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    terrColorTex.wrapS = terrColorTex.wrapT = THREE.RepeatWrapping;

    const terrainMat = new THREE.MeshStandardMaterial({
      map: terrColorTex,
      normalMap: terrNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      vertexColors: true,
      roughness: 0.91,
      metalness: 0.02,
      envMapIntensity: 0.34,
    });
    const terrain = new THREE.Mesh(geo, terrainMat);
    terrain.receiveShadow = true;
    scene.add(terrain);
  }

  // ===== STRIP/RIBBON CURVO PARA PISTA E CALÇADAS =====
  function buildRibbonGeometry(zStart, zEnd, steps, xOffsetLeft, xOffsetRight, yOffset, uvRepeatPerMeter) {
    const positions = new Float32Array((steps + 1) * 2 * 3);
    const uvs = new Float32Array((steps + 1) * 2 * 2);
    const indices = [];

    let accDist = 0;
    let prevX = getRoadCenterX(zStart);
    let prevY = getRoadHeight(zStart);
    let prevZ = zStart;

    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const z = zStart + (zEnd - zStart) * f;
      const cx = getRoadCenterX(z);
      const cy = getRoadHeight(z);

      if (i > 0) accDist += Math.hypot(cx - prevX, cy - prevY, z - prevZ);
      prevX = cx;
      prevY = cy;
      prevZ = z;

      const vi = i * 2;
      positions[vi * 3] = cx + xOffsetLeft;
      positions[vi * 3 + 1] = cy + yOffset;
      positions[vi * 3 + 2] = z;

      positions[(vi + 1) * 3] = cx + xOffsetRight;
      positions[(vi + 1) * 3 + 1] = cy + yOffset;
      positions[(vi + 1) * 3 + 2] = z;

      const v = accDist * uvRepeatPerMeter;
      uvs[vi * 2] = 0;
      uvs[vi * 2 + 1] = v;
      uvs[(vi + 1) * 2] = 1;
      uvs[(vi + 1) * 2 + 1] = v;

      if (i < steps) {
        const a = vi, b = vi + 1, c = vi + 2, d = vi + 3;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function createCurvedRoadMesh(scene) {
    const roadAlbedo = makeCanvasTexture(1024, 1024, (ctx, w, h) => {
      ctx.fillStyle = '#1e2024';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 36000; i++) {
        const v = 22 + Math.floor(Math.random() * 24);
        ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }

      const trackGradL = ctx.createLinearGradient(w * 0.2, 0, w * 0.42, 0);
      trackGradL.addColorStop(0, 'rgba(10,11,14,0)');
      trackGradL.addColorStop(0.5, 'rgba(10,11,14,0.38)');
      trackGradL.addColorStop(1, 'rgba(10,11,14,0)');
      ctx.fillStyle = trackGradL;
      ctx.fillRect(w * 0.2, 0, w * 0.22, h);

      const trackGradR = ctx.createLinearGradient(w * 0.58, 0, w * 0.8, 0);
      trackGradR.addColorStop(0, 'rgba(10,11,14,0)');
      trackGradR.addColorStop(0.5, 'rgba(10,11,14,0.38)');
      trackGradR.addColorStop(1, 'rgba(10,11,14,0)');
      ctx.fillStyle = trackGradR;
      ctx.fillRect(w * 0.58, 0, w * 0.22, h);

      ctx.strokeStyle = 'rgba(10, 11, 13, 0.55)';
      ctx.lineWidth = 2;
      for (let c = 0; c < 6; c++) {
        let cx = 120 + Math.random() * (w - 240);
        let cy = Math.random() * h;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        for (let s = 0; s < 14; s++) {
          cx += (Math.random() - 0.5) * 44;
          cy += 18 + Math.random() * 28;
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();
      }

      const leftGutter = ctx.createLinearGradient(0, 0, 74, 0);
      leftGutter.addColorStop(0, 'rgba(12, 11, 10, 0.65)');
      leftGutter.addColorStop(1, 'rgba(12, 11, 10, 0)');
      ctx.fillStyle = leftGutter;
      ctx.fillRect(0, 0, 74, h);

      const rightGutter = ctx.createLinearGradient(w - 74, 0, w, 0);
      rightGutter.addColorStop(0, 'rgba(12, 11, 10, 0)');
      rightGutter.addColorStop(1, 'rgba(12, 11, 10, 0.65)');
      ctx.fillStyle = rightGutter;
      ctx.fillRect(w - 74, 0, 74, h);

      ctx.fillStyle = 'rgba(200, 203, 194, 0.72)';
      ctx.fillRect(46, 0, 18, h);
      ctx.fillRect(w - 64, 0, 18, h);

      ctx.fillStyle = 'rgba(207, 160, 40, 0.84)';
      for (let y = 0; y < h; y += 170) {
        ctx.fillRect(w / 2 - 9, y, 18, 92);
      }
    });
    roadAlbedo.wrapS = roadAlbedo.wrapT = THREE.RepeatWrapping;

    const roadHeightCanvas = makeCanvas(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 8000; i++) {
        const v = 90 + Math.floor(Math.random() * 82);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
    });
    const roadNormal = heightCanvasToNormalTexture(roadHeightCanvas, 0.95);

    // Mapa de rugosidade variável do asfalto (trilhas polidas de pneu e manchas de sereno noturno refletindo luz!)
    const roadRoughTex = makeCanvasTexture(
      512,
      512,
      (ctx, w, h) => {
        ctx.fillStyle = '#c4c4c4'; // ~0.77 roughness base
        ctx.fillRect(0, 0, w, h);
        // Trilhas polidas dos pneus (mais lisas/especulares)
        [w * 0.28, w * 0.68].forEach((tx) => {
          const g = ctx.createLinearGradient(tx - 58, 0, tx + 58, 0);
          g.addColorStop(0, 'rgba(95,95,95,0)');
          g.addColorStop(0.5, 'rgba(82,82,82,0.75)');
          g.addColorStop(1, 'rgba(95,95,95,0)');
          ctx.fillStyle = g;
          ctx.fillRect(tx - 58, 0, 116, h);
        });
        // Manchas orgânicas de umidade noturna perto das sarjetas
        for (let i = 0; i < 26; i++) {
          const px = Math.random() < 0.5 ? 25 + Math.random() * 95 : w - 120 + Math.random() * 95;
          const py = Math.random() * h;
          const pr = 22 + Math.random() * 48;
          const pg = ctx.createRadialGradient(px, py, 2, px, py, pr);
          pg.addColorStop(0, 'rgba(52,52,52,0.85)');
          pg.addColorStop(1, 'rgba(196,196,196,0)');
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      false
    );
    roadRoughTex.wrapS = roadRoughTex.wrapT = THREE.RepeatWrapping;

    const roadMat = new THREE.MeshStandardMaterial({
      map: roadAlbedo,
      normalMap: roadNormal,
      normalScale: new THREE.Vector2(0.62, 0.62),
      roughnessMap: roadRoughTex,
      roughness: 0.86,
      metalness: 0.14,
      envMapIntensity: 1.18,
    });

    // Pista principal de z=+34 (esquina da avenida) até z=-68 (ladeira curva)
    const roadGeo = buildRibbonGeometry(34, -68, 60, -4.7, 4.7, 0.015, 0.11);
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);

    const swCanvas = makeCanvas(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#52504c';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 2400; i++) {
        const v = 68 + Math.floor(Math.random() * 28);
        ctx.fillStyle = `rgb(${v},${v - 1},${v - 3})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 3, 3);
      }
      ctx.strokeStyle = '#232321';
      ctx.lineWidth = 4;
      for (let y = 0; y <= h; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.stroke();
    });
    const swTex = new THREE.CanvasTexture(swCanvas);
    if (THREE.sRGBEncoding) swTex.encoding = THREE.sRGBEncoding;
    swTex.wrapS = swTex.wrapT = THREE.RepeatWrapping;
    const swNormal = heightCanvasToNormalTexture(swCanvas, 1.35);
    swNormal.wrapS = swNormal.wrapT = THREE.RepeatWrapping;

    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: swTex,
      normalMap: swNormal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.84,
      envMapIntensity: 0.48,
    });
    const curbMat = new THREE.MeshLambertMaterial({ color: 0x9b9890 });

    const leftSw = new THREE.Mesh(buildRibbonGeometry(34, -68, 60, -8.5, -4.7, 0.18, 0.22), sidewalkMat);
    const rightSw = new THREE.Mesh(buildRibbonGeometry(34, -68, 60, 4.7, 8.5, 0.18, 0.22), sidewalkMat);
    leftSw.receiveShadow = true;
    rightSw.receiveShadow = true;
    scene.add(leftSw, rightSw);

    function buildCurbWall(zStart, zEnd, steps, xOff) {
      const positions = new Float32Array((steps + 1) * 2 * 3);
      const indices = [];
      for (let i = 0; i <= steps; i++) {
        const z = zStart + (zEnd - zStart) * (i / steps);
        const cx = getRoadCenterX(z);
        const cy = getRoadHeight(z);
        const vi = i * 2;
        positions[vi * 3] = cx + xOff;
        positions[vi * 3 + 1] = cy - 0.02;
        positions[vi * 3 + 2] = z;
        positions[(vi + 1) * 3] = cx + xOff;
        positions[(vi + 1) * 3 + 1] = cy + 0.18;
        positions[(vi + 1) * 3 + 2] = z;
        if (i < steps) {
          const a = vi, b = vi + 1, c = vi + 2, d = vi + 3;
          if (xOff < 0) indices.push(a, c, b, b, c, d);
          else indices.push(a, b, c, b, d, c);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    }
    scene.add(new THREE.Mesh(buildCurbWall(34, -68, 60, -4.7), curbMat));
    scene.add(new THREE.Mesh(buildCurbWall(34, -68, 60, 4.7), curbMat));

    // ===== MUROS DE ARRIMO DE PEDRA GRANÍTICA E CONCRETO NA SUBIDA DA LADEIRA (z = -5.8 até -64) =====
    // Elimina o corte seco do terreno verde na calçada e dá autenticidade carioca (estilo Santa Teresa / Vidigal!)
    const retHeightCanvas = makeCanvas(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#454545';
      ctx.fillRect(0, 0, w, h);
      const rows = 5;
      const rh = h / rows;
      for (let r = 0; r < rows; r++) {
        let cx = (r % 2) * -18;
        while (cx < w) {
          const bw = 28 + ((r * 17 + Math.floor(cx)) % 22);
          const v = 150 + ((r * 31 + Math.floor(cx * 3)) % 75);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(cx + 2, r * rh + 2, bw - 4, rh - 4);
          cx += bw;
        }
      }
      // Pilares verticais de concreto armado
      ctx.fillStyle = '#c8c8c8';
      ctx.fillRect(0, 0, 18, h);
      ctx.fillRect(w - 18, 0, 18, h);
      ctx.fillRect(0, 0, w, 12);
    });
    const retNormal = heightCanvasToNormalTexture(retHeightCanvas, 1.55);

    const retWallTex = makeCanvasTexture(512, 256, (ctx, w, h) => {
      ctx.fillStyle = '#33363b';
      ctx.fillRect(0, 0, w, h);
      const rows = 5;
      const rh = h / rows;
      for (let r = 0; r < rows; r++) {
        let cx = (r % 2) * -36;
        while (cx < w) {
          const bw = 54 + ((r * 29 + Math.max(0, Math.floor(cx))) % 44);
          const base = 76 + ((r * 23 + Math.max(0, Math.floor(cx))) % 36);
          const warm = (r + Math.floor(cx)) % 3 === 0 ? 8 : 0;
          ctx.fillStyle = `rgb(${base + warm},${base + 2},${base - 2})`;
          ctx.fillRect(cx + 3, r * rh + 3, bw - 6, rh - 6);
          cx += bw;
        }
      }
      // Pilares de concreto + viga de coroamento
      ctx.fillStyle = '#5e6268';
      ctx.fillRect(0, 0, 32, h);
      ctx.fillRect(w - 32, 0, 32, h);
      ctx.fillRect(0, 0, w, 22);
      // Barbacãs (tubos de PVC de drenagem pluvial com manchas de limo escuro)
      [140, 370].forEach((dx) => {
        const leak = ctx.createLinearGradient(0, 138, 0, h);
        leak.addColorStop(0, 'rgba(18, 28, 16, 0.65)');
        leak.addColorStop(1, 'rgba(12, 18, 12, 0.1)');
        ctx.fillStyle = leak;
        ctx.fillRect(dx - 10, 138, 20, h - 138);
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(dx, 136, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f1318';
        ctx.beginPath();
        ctx.arc(dx, 136, 5.5, 0, Math.PI * 2);
        ctx.fill();
      });
      // Limo e umidade na base junto à calçada
      const moss = ctx.createLinearGradient(0, h * 0.68, 0, h);
      moss.addColorStop(0, 'rgba(16, 26, 15, 0)');
      moss.addColorStop(1, 'rgba(14, 24, 14, 0.62)');
      ctx.fillStyle = moss;
      ctx.fillRect(0, h * 0.68, w, h * 0.32);
    });
    retWallTex.wrapS = retWallTex.wrapT = THREE.RepeatWrapping;

    const retWallMat = new THREE.MeshStandardMaterial({
      map: retWallTex,
      normalMap: retNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.88,
      envMapIntensity: 0.4,
    });

    function buildRetainingWallGeo(zStart, zEnd, steps, xOff, wallH) {
      const positions = new Float32Array((steps + 1) * 2 * 3);
      const uvs = new Float32Array((steps + 1) * 2 * 2);
      const indices = [];
      let acc = 0;
      let px = getRoadCenterX(zStart), py = getRoadHeight(zStart), pz = zStart;
      for (let i = 0; i <= steps; i++) {
        const z = zStart + (zEnd - zStart) * (i / steps);
        const cx = getRoadCenterX(z);
        const cy = getRoadHeight(z);
        if (i > 0) acc += Math.hypot(cx - px, cy - py, z - pz);
        px = cx; py = cy; pz = z;
        const hScale = Math.min(1, i / 4);
        const topY = cy + 0.18 + wallH * (0.35 + 0.65 * hScale);
        const vi = i * 2;
        positions[vi * 3] = cx + xOff;
        positions[vi * 3 + 1] = cy - 0.35;
        positions[vi * 3 + 2] = z;
        positions[(vi + 1) * 3] = cx + xOff + (xOff < 0 ? -0.22 : 0.22);
        positions[(vi + 1) * 3 + 1] = topY;
        positions[(vi + 1) * 3 + 2] = z;
        const u = acc * 0.22;
        uvs[vi * 2] = u; uvs[vi * 2 + 1] = 0;
        uvs[(vi + 1) * 2] = u; uvs[(vi + 1) * 2 + 1] = 1;
        if (i < steps) {
          const a = vi, b = vi + 1, c = vi + 2, d = vi + 3;
          if (xOff < 0) indices.push(a, b, c, b, d, c);
          else indices.push(a, c, b, b, c, d);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      g.setIndex(indices);
      g.computeVertexNormals();
      return g;
    }

    const retLeft = new THREE.Mesh(buildRetainingWallGeo(-6.2, -64, 42, -8.42, 1.55), retWallMat);
    const retRight = new THREE.Mesh(buildRetainingWallGeo(-5.8, -64, 42, 8.42, 1.55), retWallMat);
    retLeft.receiveShadow = true;
    retRight.receiveShadow = true;
    scene.add(retLeft, retRight);

    // Bueiro
    const manholeTex = makeCanvasTexture(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#2f333a';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 60, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#14161a';
      ctx.lineWidth = 6;
      ctx.stroke();
      for (let r = 16; r < 52; r += 14) {
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
        ctx.stroke();
      }
    });
    const manhole = new THREE.Mesh(
      new THREE.CircleGeometry(0.52, 18),
      new THREE.MeshStandardMaterial({ map: manholeTex, metalness: 0.72, roughness: 0.48 })
    );
    manhole.rotation.x = -Math.PI / 2;
    manhole.position.set(2.4, 0.022, 2.2);
    scene.add(manhole);

    // Grelha de drenagem (boca de lobo) no meio-fio direito + tachões refletivos ("olho de gato")!
    const drainTex = makeCanvasTexture(128, 64, (ctx, w, h) => {
      ctx.fillStyle = '#181a20';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#334155';
      for (let x = 8; x < w; x += 16) ctx.fillRect(x, 6, 8, h - 12);
    });
    const drain = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 0.42),
      new THREE.MeshStandardMaterial({ map: drainTex, metalness: 0.75, roughness: 0.45 })
    );
    drain.rotation.x = -Math.PI / 2;
    drain.position.set(4.35, 0.024, 4.1);
    scene.add(drain);

    const studGeo = new THREE.BoxGeometry(0.11, 0.032, 0.11);
    const studAmber = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const studRed = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    for (let sz = -6; sz <= 24; sz += 3.0) {
      const st = new THREE.Mesh(studGeo, Math.abs(sz - 5.4) < 2.2 ? studRed : studAmber);
      st.position.set(0, 0.025, sz);
      scene.add(st);
    }
    // Marcas sutis de pneu antes do quebra-mola e faixa PARE
    const skidMat = new THREE.MeshBasicMaterial({ color: 0x050608, transparent: true, opacity: 0.28, depthWrite: false });
    [-0.78, 0.78].forEach((ox) => {
      const skid = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 6.2), skidMat);
      skid.rotation.x = -Math.PI / 2;
      skid.position.set(ox, 0.02, 8.9);
      scene.add(skid);
    });

    // Quebra-molas
    const bumpTex = makeCanvasTexture(256, 64, (ctx, w, h) => {
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#c49108' : '#16171a';
        ctx.fillRect(i * (w / 10), 0, w / 10, h);
      }
    });
    const speedBump = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 9.1, 12, 1, false, 0, Math.PI),
      new THREE.MeshStandardMaterial({ map: bumpTex, roughness: 0.78 })
    );
    speedBump.rotation.z = Math.PI / 2;
    speedBump.position.set(0, 0.0, 5.4);
    speedBump.receiveShadow = true;
    scene.add(speedBump);

    // Placa amarela de alerta "QUEBRA-MOLAS" na calçada direita antes da lombada
    const bumpSignPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 2.3, 6),
      new THREE.MeshLambertMaterial({ color: 0x3b4452 })
    );
    bumpSignPole.position.set(5.1, 1.25, 7.6);
    const bumpDiamondTex = makeCanvasTexture(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#eab308';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#111317';
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#111317';
      ctx.beginPath();
      ctx.moveTo(22, 84);
      ctx.quadraticCurveTo(64, 34, 106, 84);
      ctx.closePath();
      ctx.fill();
    });
    const bumpDiamond = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.54, 0.04),
      new THREE.MeshLambertMaterial({ map: bumpDiamondTex })
    );
    bumpDiamond.position.set(5.1, 2.28, 7.6);
    bumpDiamond.rotation.z = Math.PI / 4;
    bumpDiamond.rotation.y = -0.22;
    scene.add(bumpSignPole, bumpDiamond);

    // Faixa PARE
    const stopTex = makeCanvasTexture(512, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(205,205,198,0.82)';
      ctx.fillRect(0, 8, w, 18);
      ctx.font = 'bold 64px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PARE • INSPEÇÃO', w / 2, 102);
    });
    const stopMark = new THREE.Mesh(
      new THREE.PlaneGeometry(6.8, 1.7),
      new THREE.MeshStandardMaterial({ map: stopTex, transparent: true, roughness: 0.85, depthWrite: false })
    );
    stopMark.rotation.x = -Math.PI / 2;
    stopMark.position.set(0, 0.025, 3.25);
    stopMark.receiveShadow = true;
    scene.add(stopMark);

    return { roadMat, sidewalkMat };
  }

  function addStaticContactAO(scene, x, y, z, w, d, opacity = 0.65) {
    const ao = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({
        map: getContactShadowTexture(),
        transparent: true,
        opacity,
        depthWrite: false,
      })
    );
    ao.rotation.x = -Math.PI / 2;
    ao.position.set(x, y, z);
    scene.add(ao);
  }

  // Texturas procedurais de janelas emolduradas (4 vidraças, peitoril, cortinas/persianas e luz interna!)
  // Substitui retângulos lisos em 200+ janelas da favela e da cidade com ZERO draw calls extras!
  function createFramedWindowTex(mode) {
    return makeCanvasTexture(128, 128, (ctx, w, h) => {
      // Moldura externa e peitoril de concreto
      ctx.fillStyle = '#252932';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#474c56';
      ctx.fillRect(0, h - 10, w, 10);

      // Fundo do cômodo / vidro
      const gx = 9, gy = 9, gw = w - 18, gh = h - 20;
      const g = ctx.createLinearGradient(0, gy, 0, gy + gh);
      if (mode === 'warm') {
        g.addColorStop(0, '#fff1b8');
        g.addColorStop(0.5, '#f2c166');
        g.addColorStop(1, '#a86e2a');
      } else if (mode === 'amber') {
        g.addColorStop(0, '#ffd48a');
        g.addColorStop(0.55, '#d98234');
        g.addColorStop(1, '#6e3614');
      } else if (mode === 'tv') {
        g.addColorStop(0, '#bae6fd');
        g.addColorStop(0.55, '#60a5fa');
        g.addColorStop(1, '#1e3a8a');
      } else {
        g.addColorStop(0, '#172336');
        g.addColorStop(0.55, '#0d1522');
        g.addColorStop(1, '#070b12');
      }
      ctx.fillStyle = g;
      ctx.fillRect(gx, gy, gw, gh);

      if (mode !== 'dark') {
        // Silhueta sutil de cortinas laterais ou persiana
        ctx.fillStyle = 'rgba(28, 22, 18, 0.34)';
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx + 26, gy);
        ctx.quadraticCurveTo(gx + 14, gy + gh * 0.55, gx + 22, gy + gh);
        ctx.lineTo(gx, gy + gh);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(gx + gw, gy);
        ctx.lineTo(gx + gw - 24, gy);
        ctx.quadraticCurveTo(gx + gw - 12, gy + gh * 0.55, gx + gw - 20, gy + gh);
        ctx.lineTo(gx + gw, gy + gh);
        ctx.closePath();
        ctx.fill();

        if (mode === 'amber') {
          ctx.fillStyle = 'rgba(35, 20, 10, 0.25)';
          for (let y = gy + 6; y < gy + gh * 0.52; y += 9) {
            ctx.fillRect(gx, y, gw, 4);
          }
        }
      } else {
        // Reflexo oblíquo sutil do céu noturno no vidro apagado
        ctx.fillStyle = 'rgba(130, 175, 235, 0.12)';
        ctx.beginPath();
        ctx.moveTo(gx + 12, gy);
        ctx.lineTo(gx + 42, gy);
        ctx.lineTo(gx + 16, gy + gh);
        ctx.lineTo(gx, gy + gh);
        ctx.closePath();
        ctx.fill();
      }

      // Esquadria metálica interna (cruz de 4 vidros)
      ctx.fillStyle = '#1b1f27';
      ctx.fillRect(w / 2 - 3, gy, 6, gh);
      ctx.fillRect(gx, gy + gh * 0.48 - 3, gw, 6);
      ctx.strokeStyle = '#383e4a';
      ctx.lineWidth = 3;
      ctx.strokeRect(gx, gy, gw, gh);
    });
  }

  function createUrbanFacadeTex(baseHex, accentHex) {
    return makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 6 + Math.random() * 14, 4 + Math.random() * 10);
      }
      // Cornijas de laje entre andares + colunas
      ctx.fillStyle = accentHex;
      ctx.fillRect(0, 0, w, 12);
      ctx.fillRect(0, h / 2 - 6, w, 12);
      ctx.fillRect(0, h - 16, w, 16);
      ctx.fillRect(0, 0, 10, h);
      ctx.fillRect(w - 10, 0, 10, h);
      // Sujeira urbana e escorridos de chuva
      const ao = ctx.createLinearGradient(0, h * 0.72, 0, h);
      ao.addColorStop(0, 'rgba(8,10,14,0)');
      ao.addColorStop(1, 'rgba(8,10,14,0.42)');
      ctx.fillStyle = ao;
      ctx.fillRect(0, h * 0.72, w, h * 0.28);
    });
  }

  // ===== CENÁRIO DE ONDE OS CARROS VÊM (BORRACHARIA, MERCADINHO, AVENIDA & PRÉDIOS!) =====
  function createLowerCityAvenue(scene, brickSet, sidewalkMat) {
    // 1. Avenida Transversal do "Asfalto" (z = +34 até +45, x = -55 até +55)
    const aveTex = makeCanvasTexture(512, 256, (ctx, w, h) => {
      ctx.fillStyle = '#1b1d22';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 6500; i++) {
        const v = 20 + Math.floor(Math.random() * 20);
        ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      ctx.fillStyle = 'rgba(205, 160, 42, 0.82)';
      for (let x = 0; x < w; x += 96) {
        ctx.fillRect(x, h / 2 - 4, 52, 8);
      }
      ctx.fillStyle = 'rgba(200, 204, 196, 0.65)';
      ctx.fillRect(0, 8, w, 6);
      ctx.fillRect(0, h - 14, w, 6);
    });
    aveTex.wrapS = aveTex.wrapT = THREE.RepeatWrapping;
    aveTex.repeat.set(8, 1);

    const avenue = new THREE.Mesh(
      new THREE.PlaneGeometry(114, 11.2),
      new THREE.MeshLambertMaterial({ map: aveTex })
    );
    avenue.rotation.x = -Math.PI / 2;
    avenue.position.set(0, 0.012, 39.6);
    scene.add(avenue);

    // Calçada oposta da avenida
    const oppSw = new THREE.Mesh(new THREE.BoxGeometry(114, 0.2, 4.2), sidewalkMat);
    oppSw.position.set(0, 0.08, 47.0);
    scene.add(oppSw);

    // Faixa de pedestres pintada na esquina (z = 33.4)
    const cwTex = makeCanvasTexture(256, 64, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(210, 214, 210, 0.82)';
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(14 + i * 40, 4, 22, h - 8);
      }
    });
    const crosswalk = new THREE.Mesh(
      new THREE.PlaneGeometry(8.8, 2.2),
      new THREE.MeshBasicMaterial({ map: cwTex, transparent: true, depthWrite: false })
    );
    crosswalk.rotation.x = -Math.PI / 2;
    crosswalk.position.set(0, 0.025, 33.3);
    scene.add(crosswalk);

    // Semáforo urbano na esquina com amarelo intermitente noturno
    const poleMat = new THREE.MeshLambertMaterial({ color: 0x3b424e });
    const tlPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.8, 8), poleMat);
    tlPole.position.set(-5.3, 2.4, 33.2);
    const tlArm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.08), poleMat);
    tlArm.position.set(-4.3, 4.7, 33.2);
    const tlBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.82, 0.28),
      new THREE.MeshLambertMaterial({ color: 0x161920 })
    );
    tlBox.position.set(-5.3, 4.0, 33.05);
    trafficYellowMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const tlRed = new THREE.Mesh(new THREE.CircleGeometry(0.085, 10), new THREE.MeshBasicMaterial({ color: 0x2b0b0b }));
    tlRed.position.set(0, 0.24, -0.145);
    tlRed.rotation.y = Math.PI;
    const tlYel = new THREE.Mesh(new THREE.CircleGeometry(0.09, 10), trafficYellowMat);
    tlYel.position.set(0, 0, -0.145);
    tlYel.rotation.y = Math.PI;
    const tlGrn = new THREE.Mesh(new THREE.CircleGeometry(0.085, 10), new THREE.MeshBasicMaterial({ color: 0x0b2b18 }));
    tlGrn.position.set(0, -0.24, -0.145);
    tlGrn.rotation.y = Math.PI;
    tlBox.add(tlRed, tlYel, tlGrn);
    scene.add(tlPole, tlArm, tlBox);

    // 2. Construções fechando os lados da rua de chegada (z = 13 até 33) com texturas ricas!
    const wallPlaster = new THREE.MeshStandardMaterial({
      map: createUrbanFacadeTex('#6f6a60', '#4d5057'),
      normalMap: brickSet.normalTex,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughness: 0.88,
    });
    const wallBeige = new THREE.MeshStandardMaterial({
      map: createUrbanFacadeTex('#847258', '#524b42'),
      normalMap: brickSet.normalTex,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughness: 0.86,
    });
    const shutterTex = makeCanvasTexture(256, 128, (ctx, w, h) => {
      for (let y = 0; y < h; y += 8) {
        ctx.fillStyle = y % 16 === 0 ? '#4b5360' : '#323842';
        ctx.fillRect(0, y, w, 4);
        ctx.fillStyle = '#5e6775';
        ctx.fillRect(0, y + 4, w, 2);
      }
      ctx.strokeStyle = '#1f242c';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#1f242c';
      ctx.fillRect(w / 2 - 4, 0, 8, h);
      // Pichação urbana sutil na porta de aço fechada
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.24)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(46, 86);
      ctx.lineTo(68, 52);
      ctx.lineTo(84, 88);
      ctx.lineTo(108, 56);
      ctx.stroke();
    });
    const steelDoorMat = new THREE.MeshStandardMaterial({ map: shutterTex, metalness: 0.55, roughness: 0.52 });
    const brickMat = new THREE.MeshStandardMaterial({
      map: brickSet.colorTex,
      normalMap: brickSet.normalTex,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.86,
    });
    const winLitTex = createFramedWindowTex('warm');
    const winAmberTex = createFramedWindowTex('amber');
    const winDimTex = createFramedWindowTex('dark');
    const winLitMat = new THREE.MeshBasicMaterial({ map: winLitTex });
    const winAmberMat = new THREE.MeshBasicMaterial({ map: winAmberTex });
    const winDimMat = new THREE.MeshBasicMaterial({ map: winDimTex });

    // Helper para caixa externa de Ar-Condicionado Split nas fachadas
    const acBoxMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
    const acFanMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    function addSplitAC(ax, ay, az, rotY) {
      const ac = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.46, 0.68), acBoxMat);
      const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.3, 10), acFanMat);
      fan.rotation.z = Math.PI / 2;
      fan.position.set(0.01, 0, -0.08);
      ac.add(box, fan);
      ac.position.set(ax, ay, az);
      ac.rotation.y = rotY;
      scene.add(ac);
    }

    // LADO ESQUERDO (após o muro grafitado em z = 12.8): Sobrado geminado + Borracharia 24H
    const leftSobrado = new THREE.Mesh(new THREE.BoxGeometry(6.8, 6.2, 8.8), wallPlaster);
    leftSobrado.position.set(-10.8, 3.2, 17.5);
    const leftCornice = new THREE.Mesh(new THREE.BoxGeometry(7.15, 0.22, 9.1), new THREE.MeshLambertMaterial({ color: 0x4b5058 }));
    leftCornice.position.set(-10.7, 6.35, 17.5);
    scene.add(leftSobrado, leftCornice);
    [15.4, 19.6].forEach((wz) => {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 1.22), wz === 15.4 ? winLitMat : winDimMat);
      w.position.set(-7.36, 4.65, wz);
      w.rotation.y = Math.PI / 2;
      scene.add(w);
    });
    addSplitAC(-7.26, 4.5, 13.9, 0);
    // Sacada do sobrado com grade vazada
    const balcony = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.18, 5.2), new THREE.MeshLambertMaterial({ color: 0x4a4d54 }));
    balcony.position.set(-7.0, 3.05, 17.5);
    const balRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 5.2), new THREE.MeshLambertMaterial({ color: 0x282c34 }));
    balRail.position.set(-6.48, 3.55, 17.5);
    scene.add(balcony, balRail);

    // Borracharia 24H de esquina (z = 22.8 até 32.2) com interior ilustrado de oficina!
    const shopBody = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.8, 9.2), brickMat);
    shopBody.position.set(-10.8, 2.0, 27.6);
    const shopRoofSlab = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.2, 9.5), new THREE.MeshLambertMaterial({ color: 0x484c54 }));
    shopRoofSlab.position.set(-10.7, 3.95, 27.6);
    scene.add(shopBody, shopRoofSlab);
    const shopSignTex = makeCanvasTexture(384, 96, (ctx, w, h) => {
      ctx.fillStyle = '#0f2942';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BORRACHARIA 24H', w / 2, 46);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('PNEUS • BALANCEAMENTO', w / 2, 76);
    });
    const shopSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.85, 5.2),
      new THREE.MeshBasicMaterial({ map: shopSignTex })
    );
    shopSign.position.set(-7.35, 3.35, 27.6);
    scene.add(shopSign);
    // Interior iluminado da borracharia (compressor vermelho, bancada, prateleira de rodas e lâmpada)
    const shopIntTex = makeCanvasTexture(256, 160, (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#9c6e34');
      bg.addColorStop(0.55, '#6e4c24');
      bg.addColorStop(1, '#2a2420');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      // Luminária interna
      ctx.fillStyle = '#fff5cc';
      ctx.fillRect(90, 10, 76, 8);
      // Prateleira de pneus/rodas ao fundo
      ctx.fillStyle = '#1e242d';
      ctx.fillRect(18, 44, 96, 8);
      ctx.fillRect(18, 86, 96, 8);
      [34, 66, 98].forEach((tx) => {
        ctx.fillStyle = '#111318';
        ctx.beginPath();
        ctx.arc(tx, 70, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(tx, 70, 6, 0, Math.PI * 2);
        ctx.fill();
      });
      // Compressor de ar vermelho + bancada
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(154, 104, 58, 30);
      ctx.fillStyle = '#334155';
      ctx.fillRect(142, 88, 88, 12);
      ctx.strokeStyle = '#1f242d';
      ctx.lineWidth = 8;
      ctx.strokeRect(3, 3, w - 6, h - 6);
    });
    const shopOpen = new THREE.Mesh(
      new THREE.PlaneGeometry(3.9, 2.45),
      new THREE.MeshBasicMaterial({ map: shopIntTex })
    );
    shopOpen.position.set(-7.35, 1.38, 27.6);
    shopOpen.rotation.y = Math.PI / 2;
    scene.add(shopOpen);
    addGroundLightPool(scene, -5.6, 0.2, 27.6, 5.2, 6.4, 0xffbe6b, 0.22);
    const tireGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
    const tireMat = new THREE.MeshLambertMaterial({ color: 0x111317 });
    for (let i = 0; i < 4; i++) {
      const t = new THREE.Mesh(tireGeo, tireMat);
      t.position.set(-6.9, 0.29 + i * 0.23, 24.4);
      scene.add(t);
    }

    // LADO DIREITO (após o Bar do Zé em z = 11.2 até 32.5): Mercadinho 2 andares + Sobrado residencial
    const market = new THREE.Mesh(new THREE.BoxGeometry(6.8, 5.6, 9.5), wallBeige);
    market.position.set(10.8, 2.9, 16.5);
    const marketSlab = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.22, 9.8), new THREE.MeshLambertMaterial({ color: 0x4b5058 }));
    marketSlab.position.set(10.7, 5.75, 16.5);
    scene.add(market, marketSlab);
    [14.4, 18.8].forEach((wz, idx) => {
      const mw = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 1.15), idx === 0 ? winAmberMat : winDimMat);
      mw.position.set(7.36, 4.55, wz);
      mw.rotation.y = -Math.PI / 2;
      scene.add(mw);
    });
    const shutter = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.55), steelDoorMat);
    shutter.position.set(7.36, 1.46, 16.8);
    shutter.rotation.y = -Math.PI / 2;
    scene.add(shutter);

    const marketSignTex = makeCanvasTexture(420, 84, (ctx, w, h) => {
      ctx.fillStyle = '#14532d';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('MERCADINHO CENTRAL', w / 2, 54);
    });
    const mSign = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 5.2), new THREE.MeshBasicMaterial({ map: marketSignTex }));
    mSign.position.set(7.34, 3.28, 17.6);
    const mAwning = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.08, 5.6),
      new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.75 })
    );
    mAwning.position.set(6.85, 2.72, 17.6);
    mAwning.rotation.z = 0.25;
    scene.add(mSign, mAwning);

    const rightSobrado = new THREE.Mesh(new THREE.BoxGeometry(7.2, 6.8, 10.6), brickMat);
    rightSobrado.position.set(11.0, 3.5, 27.4);
    const rightSlab = new THREE.Mesh(new THREE.BoxGeometry(7.55, 0.22, 10.9), new THREE.MeshLambertMaterial({ color: 0x484d56 }));
    rightSlab.position.set(10.9, 6.96, 27.4);
    scene.add(rightSobrado, rightSlab);
    [25.2, 29.5].forEach((wz, idx) => {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.22), idx === 0 ? winLitMat : winAmberMat);
      w.position.set(7.36, 5.0, wz);
      w.rotation.y = -Math.PI / 2;
      scene.add(w);
      const wLow = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.18), idx === 1 ? winLitMat : winDimMat);
      wLow.position.set(7.36, 2.15, wz);
      wLow.rotation.y = -Math.PI / 2;
      scene.add(wLow);
    });
    addSplitAC(7.28, 5.1, 27.35, Math.PI);

    // 3. Ponto de ônibus coberto na calçada oposta da avenida
    const busStop = new THREE.Group();
    busStop.position.set(8.5, 0.18, 45.8);
    const bsBack = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.2, 0.12), new THREE.MeshLambertMaterial({ color: 0x263242 }));
    bsBack.position.set(0, 1.1, 0.7);
    const bsRoof = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.12, 1.8), new THREE.MeshLambertMaterial({ color: 0x3b495c }));
    bsRoof.position.set(0, 2.25, 0);
    const bsBench = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 0.45), new THREE.MeshLambertMaterial({ color: 0x5c3a21 }));
    bsBench.position.set(0, 0.48, 0.35);
    busStop.add(bsBack, bsRoof, bsBench);
    scene.add(busStop);

    // 4. 2 carros estacionados detalhados lá na avenida transversal (rodas, faróis e lanternas!)
    const pkWheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.2, 10);
    const pkWheelMat = new THREE.MeshLambertMaterial({ color: 0x111317 });
    const pkGlassMat = new THREE.MeshBasicMaterial({ color: 0x142238 });
    const pkHeadMat = new THREE.MeshBasicMaterial({ color: 0xffeeb0 });
    const pkTailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    [
      { x: 14.5, z: 42.8, col: 0x334155 },
      { x: -21.5, z: 42.8, col: 0x7f1d1d },
      { x: 26.5, z: 42.8, col: 0x1e3a5f },
    ].forEach((pc) => {
      const cg = new THREE.Group();
      const cMat = new THREE.MeshLambertMaterial({ color: pc.col });
      const low = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.72, 1.8), cMat);
      low.position.y = 0.65;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.6, 1.62), cMat);
      cab.position.set(-0.2, 1.28, 0);
      const win = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.4, 1.5), pkGlassMat);
      win.position.set(-0.2, 1.32, 0);
      [[-1.3, -0.86], [-1.3, 0.86], [1.3, -0.86], [1.3, 0.86]].forEach(([wx, wz]) => {
        const w = new THREE.Mesh(pkWheelGeo, pkWheelMat);
        w.rotation.x = Math.PI / 2;
        w.position.set(wx, 0.32, wz);
        cg.add(w);
      });
      [-0.6, 0.6].forEach((lz) => {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.28), pkHeadMat);
        hl.position.set(2.12, 0.72, lz);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.28), pkTailMat);
        tl.position.set(-2.12, 0.72, lz);
        cg.add(hl, tl);
      });
      cg.add(low, cab, win);
      cg.position.set(pc.x, 0, pc.z);
      scene.add(cg);
    });

    // Cruz luminosa verde de FARMÁCIA 24H na esquina + lixeiras na calçada!
    const crossMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 0.76), crossMat);
    crossH.position.set(7.2, 4.1, 21.8);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.76, 0.26), crossMat);
    crossV.position.set(7.2, 4.1, 21.8);
    scene.add(crossH, crossV);
    addHaloSprite(scene, 7.1, 4.1, 21.8, 2.2, 0x22c55e, 0.42);
    [[-6.7, 13.8], [6.7, 12.6], [6.7, 29.8]].forEach(([bx, bz]) => {
      const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.78, 8), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
      bin.position.set(bx, 0.56, bz);
      scene.add(bin);
    });

    // Orelhão clássico carioca azul/amarelo bem encaixado no poste perto do Mercadinho!
    const phoneGroup = new THREE.Group();
    phoneGroup.position.set(6.55, 0.18, 14.3);
    const phPole = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 2.05, 8), new THREE.MeshLambertMaterial({ color: 0x3b4452 }));
    phPole.position.y = 1.02;
    const phShell = new THREE.Mesh(
      new THREE.SphereGeometry(0.44, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.35 })
    );
    phShell.position.set(-0.08, 1.88, 0);
    phShell.rotation.z = 0.14;
    const phStripe = new THREE.Mesh(
      new THREE.TorusGeometry(0.41, 0.032, 6, 14),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    phStripe.position.set(-0.08, 1.72, 0);
    phStripe.rotation.x = Math.PI / 2;
    const phBox = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.3, 0.14), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
    phBox.position.set(-0.06, 1.48, 0);
    phoneGroup.add(phPole, phShell, phStripe, phBox);
    scene.add(phoneGroup);

    // 5. Postes ao longo da avenida transversal com halos luminosos e poças de luz no asfalto!
    [-34, -14, 10, 32].forEach((px) => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 6.4, 7), poleMat);
      p.position.set(px, 3.2, 45.4);
      scene.add(p);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.3), new THREE.MeshBasicMaterial({ color: 0xffe4a8 }));
      lamp.position.set(px, 6.3, 44.3);
      scene.add(lamp);
      addHaloSprite(scene, px, 6.2, 44.3, 4.2, 0xffd28a, 0.45);
      addGroundLightPool(scene, px, 0.03, 41.8, 10.5, 8.5, 0xffc978, 0.22);
    });

    // 6. Quarteirão de prédios urbanos fechando o horizonte atrás da avenida (com texturas de fachada e janelas reais!)
    const bPalette = [
      new THREE.MeshLambertMaterial({ map: createUrbanFacadeTex('#2e3440', '#1f232b') }),
      new THREE.MeshLambertMaterial({ map: createUrbanFacadeTex('#423a32', '#2b2622') }),
      new THREE.MeshLambertMaterial({ map: createUrbanFacadeTex('#293642', '#1c252e') }),
      new THREE.MeshLambertMaterial({ map: createUrbanFacadeTex('#473733', '#2e2421') }),
    ];
    const bBuckets = bPalette.map(() => []);
    const bWinLit = [];
    const bWinTv = [];
    const bWinDark = [];
    const dummy = new THREE.Object3D();

    let s = 123;
    function r() {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    }

    for (let i = 0; i < 12; i++) {
      const x = -50 + i * 9.1 + (r() - 0.5) * 1.4;
      const z = 54.0 + r() * 7.5;
      const w = 7.4 + r() * 2.2;
      const d = 8.0 + r() * 3.5;
      const h = 10.5 + r() * 14.0;

      dummy.position.set(x, h / 2, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      bBuckets[i % bPalette.length].push(dummy.matrix.clone());

      const floors = Math.floor(h / 2.6);
      const cols = 3;
      for (let f = 1; f < floors; f++) {
        for (let c = 0; c < cols; c++) {
          dummy.position.set(x - w / 2 + ((c + 0.5) * w) / cols, f * 2.55, z - d / 2 - 0.06);
          dummy.rotation.set(0, Math.PI, 0);
          dummy.scale.set(1.05, 0.96, 1);
          dummy.updateMatrix();
          const roll = r();
          if (roll > 0.62) bWinLit.push(dummy.matrix.clone());
          else if (roll > 0.48) bWinTv.push(dummy.matrix.clone());
          else bWinDark.push(dummy.matrix.clone());
        }
      }
    }

    const uBox = new THREE.BoxGeometry(1, 1, 1);
    const uWin = new THREE.PlaneGeometry(1, 1);
    bBuckets.forEach((mats, idx) => buildInstancedGroup(scene, uBox, bPalette[idx], mats));
    buildInstancedGroup(scene, uWin, new THREE.MeshBasicMaterial({ map: winLitTex }), bWinLit);
    buildInstancedGroup(scene, uWin, new THREE.MeshBasicMaterial({ map: createFramedWindowTex('tv') }), bWinTv);
    buildInstancedGroup(scene, uWin, new THREE.MeshBasicMaterial({ map: winDimTex }), bWinDark);

    // 7. Skyline de arranha-céus do Rio ao fundo (z = 74..94) com janelas ciano/âmbar + luzes vermelhas de topo!
    const tallBuckets = [[], [], []];
    const tallMats = [
      new THREE.MeshBasicMaterial({ color: 0x131826 }),
      new THREE.MeshBasicMaterial({ color: 0x181f2e }),
      new THREE.MeshBasicMaterial({ color: 0x1b1d2b }),
    ];
    const tallWinAmber = [];
    const tallWinCyan = [];
    const roofBeaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444, fog: false });
    beaconMats.push(roofBeaconMat);
    const pentMats = [];

    for (let i = 0; i < 16; i++) {
      const tx = -82 + i * 11.2 + (r() - 0.5) * 3.0;
      const tz = 76 + r() * 18;
      const tw = 7.5 + r() * 4.5;
      const td = 7.5 + r() * 4.5;
      const th = 22 + r() * 28;
      dummy.position.set(tx, th / 2, tz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(tw, th, td);
      dummy.updateMatrix();
      tallBuckets[i % tallMats.length].push(dummy.matrix.clone());

      // Casa de máquinas no topo + luz vermelha anticolisão
      dummy.position.set(tx, th + 1.4, tz);
      dummy.scale.set(tw * 0.45, 2.8, td * 0.45);
      dummy.updateMatrix();
      pentMats.push(dummy.matrix.clone());

      if (th > 30) {
        const bDot = new THREE.Mesh(new THREE.SphereGeometry(0.42, 6, 6), roofBeaconMat);
        bDot.position.set(tx, th + 3.2, tz);
        scene.add(bDot);
      }

      const fl = Math.floor(th / 3.0);
      for (let f = 2; f < fl; f++) {
        for (let c = 0; c < 3; c++) {
          if (r() < 0.52) continue;
          dummy.position.set(tx - tw / 2 + ((c + 0.5) * tw) / 3, f * 2.9, tz - td / 2 - 0.08);
          dummy.rotation.set(0, Math.PI, 0);
          dummy.scale.set(1.25, 0.95, 1);
          dummy.updateMatrix();
          if (r() > 0.35) tallWinAmber.push(dummy.matrix.clone());
          else tallWinCyan.push(dummy.matrix.clone());
        }
      }
    }
    tallBuckets.forEach((mats, idx) => buildInstancedGroup(scene, uBox, tallMats[idx], mats));
    buildInstancedGroup(scene, uBox, tallMats[2], pentMats);
    buildInstancedGroup(scene, uWin, new THREE.MeshBasicMaterial({ color: 0xffcf7a, fog: false }), tallWinAmber);
    buildInstancedGroup(scene, uWin, new THREE.MeshBasicMaterial({ color: 0x7dd3fc, fog: false }), tallWinCyan);

    // 8. Viaduto elevado ao fundo (z = 66) com tráfego noturno contínuo (dá muita vida à cidade!)
    const viaduct = new THREE.Mesh(
      new THREE.BoxGeometry(180, 1.4, 7.6),
      new THREE.MeshLambertMaterial({ color: 0x1d222d })
    );
    viaduct.position.set(0, 7.2, 66.0);
    scene.add(viaduct);
    for (let px = -72; px <= 72; px += 24) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.8, 7.2, 2.2), new THREE.MeshLambertMaterial({ color: 0x181c26 }));
      col.position.set(px, 3.6, 66.0);
      scene.add(col);
    }
    viaductCars.length = 0;
    for (let i = 0; i < 6; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      const cg = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(3.4, 0.95, 1.6),
        new THREE.MeshBasicMaterial({ color: dir > 0 ? 0x1f2937 : 0x374151 })
      );
      body.position.y = 0.55;
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 1.2), new THREE.MeshBasicMaterial({ color: 0xfff3c4, fog: false }));
      hl.position.set(dir * 1.72, 0.52, 0);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 1.2), new THREE.MeshBasicMaterial({ color: 0xff3b3b, fog: false }));
      tl.position.set(-dir * 1.72, 0.52, 0);
      cg.add(body, hl, tl);
      const startX = -75 + i * 28;
      cg.position.set(startX, 7.9, dir > 0 ? 64.4 : 67.6);
      scene.add(cg);
      viaductCars.push({ group: cg, speed: dir * (11 + (i % 3) * 3.5) });
    }
  }

  // ===== BAR DO ZÉ COM PROFUNDIDADE 3D REAL (SALÃO INTERNO OCO DE 4.8m!) =====
  function createBarDoZe(scene, brickSet) {
    const bar = new THREE.Group();
    // Centro frontal do bar fica em x = 7.2, estendendo até x = 12.0 (4.8m de profundidade real!)
    bar.position.set(9.6, 0.18, 6.2);
    addStaticContactAO(scene, 9.6, 0.19, 6.2, 6.2, 8.4, 0.65);

    const extWallMat = new THREE.MeshStandardMaterial({
      color: 0xa08866,
      normalMap: brickSet.normalTex,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughness: 0.9,
      envMapIntensity: 0.35,
    });

    // Textura interna de meia-parede azulejada (boteco carioca!) + reboco ocre em cima
    const intWallTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#9c835e'; // ocre superior
      ctx.fillRect(0, 0, w, h * 0.56);
      ctx.fillStyle = '#3d637d'; // faixa azul clássica
      ctx.fillRect(0, h * 0.56, w, 12);
      ctx.fillStyle = '#b4c2cb'; // azulejos claros inferiores
      ctx.fillRect(0, h * 0.6, w, h * 0.4);
      ctx.strokeStyle = 'rgba(40,55,70,0.28)';
      ctx.lineWidth = 2;
      for (let y = h * 0.6; y < h; y += 22) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      for (let x = 0; x < w; x += 22) {
        ctx.beginPath();
        ctx.moveTo(x, h * 0.6);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
    });
    const intWallMat = new THREE.MeshStandardMaterial({ map: intWallTex, roughness: 0.72, envMapIntensity: 0.35 });

    // Piso quadriculado terracota e creme visível da rua!
    const tileTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#7c452d' : '#b29e80';
          ctx.fillRect(c * 32, r * 32, 32, 32);
        }
      }
    });
    tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping;
    tileTex.repeat.set(2, 3);
    const barFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(5.0, 7.2),
      new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.62 })
    );
    barFloor.rotation.x = -Math.PI / 2;
    barFloor.position.set(0.0, 0.02, 0);
    barFloor.receiveShadow = true;
    bar.add(barFloor);

    // 3 Paredes internas (fundo, norte, sul) -> interior completamente aberto na frente (-X)!
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.45, 7.4), intWallMat);
    backWall.position.set(2.38, 1.72, 0);
    backWall.receiveShadow = true;
    const northWall = new THREE.Mesh(new THREE.BoxGeometry(5.0, 3.45, 0.24), intWallMat);
    northWall.position.set(0, 1.72, -3.58);
    const southWall = new THREE.Mesh(new THREE.BoxGeometry(5.0, 3.45, 0.24), intWallMat);
    southWall.position.set(0, 1.72, 3.58);
    bar.add(backWall, northWall, southWall);

    // Pilares frontais e viga superior emoldurando o vão aberto de 5.4m
    const pillarGeo = new THREE.BoxGeometry(0.32, 3.45, 0.92);
    const pNorth = new THREE.Mesh(pillarGeo, extWallMat);
    pNorth.position.set(-2.36, 1.72, -3.22);
    pNorth.castShadow = true;
    const pSouth = new THREE.Mesh(pillarGeo, extWallMat);
    pSouth.position.set(-2.36, 1.72, 3.22);
    pSouth.castShadow = true;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.88, 7.4), extWallMat);
    lintel.position.set(-2.36, 3.04, 0);
    bar.add(pNorth, pSouth, lintel);

    // Teto interno escuro com caibros + 2 luminárias pendentes
    const ceiling = new THREE.Mesh(
      new THREE.BoxGeometry(5.3, 0.16, 7.7),
      new THREE.MeshStandardMaterial({ color: 0x3b2c22, roughness: 0.9 })
    );
    ceiling.position.set(0, 3.52, 0);
    bar.add(ceiling);

    [-1.4, 1.4].forEach((lz) => {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.6, 6), new THREE.MeshLambertMaterial({ color: 0x111317 }));
      cord.position.set(0.2, 3.18, lz);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.16, 10, 1, true), new THREE.MeshLambertMaterial({ color: 0x1f2937, side: THREE.DoubleSide }));
      shade.position.set(0.2, 2.86, lz);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffe099 }));
      bulb.position.set(0.2, 2.78, lz);
      bar.add(cord, shade, bulb);
      addHaloSprite(bar, 0.2, 2.75, lz, 1.35, 0xffc870, 0.45);
    });

    // Balcão em L recuado 1.4m para dentro do salão!
    const counterBaseMat = new THREE.MeshStandardMaterial({ color: 0x452817, roughness: 0.72 });
    const counterTopMat = new THREE.MeshStandardMaterial({ color: 0x1f242c, roughness: 0.28, metalness: 0.2 });
    const counterFront = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.0, 3.7), counterBaseMat);
    counterFront.position.set(-0.95, 0.52, 0.95);
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 3.8), counterTopMat);
    counterTop.position.set(-0.95, 1.05, 0.95);
    const counterReturn = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.0, 0.56), counterBaseMat);
    counterReturn.position.set(-0.1, 0.52, -0.62);
    const counterRetTop = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.06, 0.64), counterTopMat);
    counterRetTop.position.set(-0.1, 1.05, -0.62);
    bar.add(counterFront, counterTop, counterReturn, counterRetTop);

    // Vitrine / estufa de salgados iluminada com fileiras de coxinhas/pastéis!
    const estufaBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.05, 0.7),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.35 })
    );
    estufaBase.position.set(-0.92, 1.1, 0.2);
    const estufa = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.34, 0.66),
      new THREE.MeshStandardMaterial({ color: 0xfde68a, transparent: true, opacity: 0.42, roughness: 0.18 })
    );
    estufa.position.set(-0.92, 1.29, 0.2);
    const snackMat = new THREE.MeshLambertMaterial({ color: 0xc2781e });
    for (let sx = -0.09; sx <= 0.09; sx += 0.18) {
      for (let sz = -0.2; sz <= 0.2; sz += 0.2) {
        const snack = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.09, 6), snackMat);
        snack.position.set(-0.92 + sx, 1.22, 0.2 + sz);
        bar.add(snack);
      }
    }
    bar.add(estufaBase, estufa);

    // Chopeira cromada com torneira no balcão + porta-guardanapos
    const tapBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.34, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.32 })
    );
    tapBase.position.set(-0.94, 1.25, 1.48);
    const tapCol = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.04, 0.34, 8),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.2 })
    );
    tapCol.position.set(-0.98, 1.48, 1.48);
    const tapHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 6), new THREE.MeshLambertMaterial({ color: 0x111317 }));
    tapHandle.position.set(-1.02, 1.62, 1.48);
    tapHandle.rotation.z = 0.28;
    const napkin = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.14, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.7, roughness: 0.3 })
    );
    napkin.position.set(-0.9, 1.15, -0.58);
    bar.add(tapBase, tapCol, tapHandle, napkin);

    // Letreiro neon "ABERTO" brilhando na pilastra esquerda!
    const openTex = makeCanvasTexture(160, 72, (ctx, w, h) => {
      ctx.fillStyle = '#18060a';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ff3b5c';
      ctx.lineWidth = 6;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = '#ff5c77';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ABERTO', w / 2, h / 2 + 2);
    });
    const openSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.32, 0.72),
      new THREE.MeshBasicMaterial({ map: openTex })
    );
    openSign.position.set(-2.54, 1.88, -3.18);
    bar.add(openSign);

    // Caibros de madeira no teto + cordão interno de lâmpadas quentes
    const beamMat = new THREE.MeshLambertMaterial({ color: 0x2c1d13 });
    for (let bz = -2.8; bz <= 2.8; bz += 1.4) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.12, 0.12), beamMat);
      beam.position.set(0, 3.4, bz);
      bar.add(beam);
    }
    const intBulbGeo = new THREE.SphereGeometry(0.042, 6, 6);
    const intBulbMat = new THREE.MeshBasicMaterial({ color: 0xffe099 });
    for (let i = 0; i < 5; i++) {
      const ib = new THREE.Mesh(intBulbGeo, intBulbMat);
      ib.position.set(-1.75, 2.52, -2.0 + i * 1.0);
      bar.add(ib);
    }

    // Relógio retrô de parede + flâmula/pôster de boteco
    const posterTex = makeCanvasTexture(128, 180, (ctx, w, h) => {
      ctx.fillStyle = '#7c2d12';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 6;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GELADA', w / 2, 46);
      ctx.fillText('TRINCANDO', w / 2, 74);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText('R$ 9', w / 2, 126);
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('TODO DIA', w / 2, 156);
    });
    const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.78), new THREE.MeshLambertMaterial({ map: posterTex }));
    poster.position.set(-2.54, 1.85, 3.18);
    poster.rotation.y = -Math.PI / 2;
    const clockFace = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.04, 14),
      new THREE.MeshBasicMaterial({ color: 0xf1f5f9 })
    );
    clockFace.rotation.z = Math.PI / 2;
    clockFace.position.set(2.24, 2.82, -0.35);
    const clockRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.19, 0.02, 6, 16),
      new THREE.MeshLambertMaterial({ color: 0x1e293b })
    );
    clockRim.rotation.y = Math.PI / 2;
    clockRim.position.set(2.22, 2.82, -0.35);
    bar.add(poster, clockFace, clockRim);

    // Rolo da porta de aço (embaixo da viga superior) — clássico boteco carioca!
    const shutterRoll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 5.45, 10),
      new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.65, roughness: 0.5 })
    );
    shutterRoll.rotation.x = Math.PI / 2;
    shutterRoll.position.set(-2.22, 2.55, 0);
    bar.add(shutterRoll);

    // Botijão de gás azul encostado na parede sul interna
    const gasTank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.54, 12),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45, metalness: 0.3 })
    );
    gasTank.position.set(-1.95, 0.3, 2.95);
    const gasTop = new THREE.Mesh(
      new THREE.TorusGeometry(0.1, 0.022, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.4 })
    );
    gasTop.rotation.x = Math.PI / 2;
    gasTop.position.set(-1.95, 0.6, 2.95);
    bar.add(gasTank, gasTop);

    // Parede de Fundo: 3 prateleiras com garrafas realistas (corpo + gargalo fino + tampinha)
    const shelfMat = new THREE.MeshLambertMaterial({ color: 0x3b2416 });
    const bottleColors = [0x15803d, 0x92400e, 0xd8dee6, 0xb91c1c, 0x0f766e];
    const bBodyGeo = new THREE.CylinderGeometry(0.036, 0.038, 0.18, 7);
    const bNeckGeo = new THREE.CylinderGeometry(0.015, 0.025, 0.1, 6);
    const bCapGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.025, 6);
    const capMat = new THREE.MeshLambertMaterial({ color: 0xd9a926 });
    for (let s = 0; s < 3; s++) {
      const sy = 1.48 + s * 0.42;
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 3.25), shelfMat);
      shelf.position.set(2.12, sy, 0.1);
      bar.add(shelf);
      for (let i = 0; i < 11; i++) {
        const bMat = new THREE.MeshLambertMaterial({ color: bottleColors[(i + s * 2) % bottleColors.length] });
        const bz = -1.38 + i * 0.295;
        const body = new THREE.Mesh(bBodyGeo, bMat);
        body.position.set(2.12, sy + 0.11, bz);
        const neck = new THREE.Mesh(bNeckGeo, bMat);
        neck.position.set(2.12, sy + 0.25, bz);
        const cap = new THREE.Mesh(bCapGeo, capMat);
        cap.position.set(2.12, sy + 0.31, bz);
        bar.add(body, neck, cap);
      }
    }

    // Quadro negro de preços escrito em giz
    const menuTex = makeCanvasTexture(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#141916';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#6b4226';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TABELA DO ZÉ', w / 2, 32);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 16px monospace';
      ctx.fillText('GELADA   R$  9', w / 2, 60);
      ctx.fillText('LITRÃO   R$ 13', w / 2, 84);
      ctx.fillText('PORÇÃO   R$ 25', w / 2, 108);
    });
    const menuBoard = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.78), new THREE.MeshBasicMaterial({ map: menuTex }));
    menuBoard.position.set(2.24, 2.25, -2.0);
    menuBoard.rotation.y = -Math.PI / 2;
    bar.add(menuBoard);

    // TV de tela plana ligada no jogo de futebol!
    const tvTex = makeCanvasTexture(256, 144, (ctx, w, h) => {
      // Gramado listrado
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#166534' : '#15803d';
        ctx.fillRect(i * (w / 8), 0, w / 8, h);
      }
      ctx.strokeStyle = 'rgba(248,250,252,0.85)';
      ctx.lineWidth = 3;
      ctx.strokeRect(14, 18, w - 28, h - 32);
      ctx.beginPath();
      ctx.moveTo(w / 2, 18);
      ctx.lineTo(w / 2, h - 14);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2, h / 2 + 2, 22, 0, Math.PI * 2);
      ctx.stroke();
      // Jogadores
      [[64, 58, '#ef4444'], [92, 90, '#ef4444'], [138, 70, '#ef4444'], [165, 55, '#f8fafc'], [190, 88, '#f8fafc']].forEach(([px, py, pc]) => {
        ctx.fillStyle = pc;
        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, Math.PI * 2);
        ctx.fill();
      });
      // Placar
      ctx.fillStyle = 'rgba(15,23,42,0.88)';
      ctx.fillRect(16, 10, 86, 20);
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 12px monospace';
      ctx.fillText('FLA 2x1 FLU', 22, 24);
    });
    const tv = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 1.08), new THREE.MeshLambertMaterial({ color: 0x0f1218 }));
    tv.position.set(2.14, 2.7, 1.85);
    tv.rotation.z = 0.14;
    const tvScr = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.54), new THREE.MeshBasicMaterial({ map: tvTex }));
    tvScr.position.set(-0.045, 0, 0);
    tvScr.rotation.y = -Math.PI / 2;
    tv.add(tvScr);
    bar.add(tv);

    // 2 Cervejeiras/Freezers verticais 3D com moldura, puxador e fileiras de latinhas!
    const freezerGlassTex = makeCanvasTexture(128, 256, (ctx, w, h) => {
      ctx.fillStyle = '#9ec4de';
      ctx.fillRect(0, 0, w, h);
      const canCols = ['#dc2626', '#facc15', '#16a34a', '#e2e8f0'];
      for (let row = 0; row < 4; row++) {
        const yBase = 24 + row * 56;
        // Prateleira metálica
        ctx.fillStyle = '#334155';
        ctx.fillRect(6, yBase + 36, w - 12, 6);
        for (let col = 0; col < 5; col++) {
          ctx.fillStyle = canCols[(col + row) % canCols.length];
          ctx.fillRect(14 + col * 21, yBase + 10, 15, 26);
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(14 + col * 21, yBase + 10, 15, 4);
        }
      }
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 10;
      ctx.strokeRect(2, 2, w - 4, h - 4);
    });
    const freezerFrontMat = new THREE.MeshBasicMaterial({ map: freezerGlassTex });
    const handleMetal = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
    [
      { z: 2.38, col: 0x991b1b },
      { z: 1.48, col: 0x1e40af },
    ].forEach((fz) => {
      const fBody = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.92, 0.82), new THREE.MeshLambertMaterial({ color: fz.col }));
      fBody.position.set(1.88, 0.98, fz.z);
      const fGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.46), freezerFrontMat);
      fGlow.position.set(1.535, 1.05, fz.z);
      fGlow.rotation.y = -Math.PI / 2;
      const fHandle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 0.03), handleMetal);
      fHandle.position.set(1.515, 1.15, fz.z - 0.28);
      bar.add(fBody, fGlow, fHandle);
    });

    // Mesa de Sinuca verde com bordas de madeira no lado esquerdo interno!
    const poolWood = new THREE.MeshLambertMaterial({ color: 0x4b2f1c });
    const poolFelt = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.92 });
    const poolFrame = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.16, 1.15), poolWood);
    poolFrame.position.set(0.35, 0.78, -2.25);
    const poolTop = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.04, 0.93), poolFelt);
    poolTop.position.set(0.35, 0.87, -2.25);
    bar.add(poolFrame, poolTop);
    // Bolas coloridas + luminária verde sobre a mesa de sinuca!
    const ballCols = [0xfef08a, 0xef4444, 0x3b82f6, 0x111317, 0xf97316, 0xa855f7];
    const ballGeo = new THREE.SphereGeometry(0.032, 7, 7);
    const cueBall = new THREE.Mesh(ballGeo, new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
    cueBall.position.set(-0.18, 0.92, -2.25);
    bar.add(cueBall);
    for (let i = 0; i < 6; i++) {
      const bRow = i < 3 ? 0 : i < 5 ? 1 : 2;
      const bIdx = i < 3 ? i - 1 : i < 5 ? i - 3.5 : 0;
      const ball = new THREE.Mesh(ballGeo, new THREE.MeshLambertMaterial({ color: ballCols[i] }));
      ball.position.set(0.68 + bRow * 0.065, 0.92, -2.25 + bIdx * 0.068);
      bar.add(ball);
    }
    const poolLampCord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.9, 6), new THREE.MeshLambertMaterial({ color: 0x111317 }));
    poolLampCord.position.set(0.35, 3.05, -2.25);
    const poolShade = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.16, 12, 1, true), new THREE.MeshLambertMaterial({ color: 0x14532d, side: THREE.DoubleSide }));
    poolShade.position.set(0.35, 2.58, -2.25);
    const poolBulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
    poolBulb.position.set(0.35, 2.5, -2.25);
    bar.add(poolLampCord, poolShade, poolBulb);
    [
      [-0.4, -2.68], [1.1, -2.68], [-0.4, -1.82], [1.1, -1.82],
    ].forEach(([px, pz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.74, 0.12), poolWood);
      leg.position.set(px, 0.37, pz);
      bar.add(leg);
    });

    // Pilha de engradados no canto
    const crateGeo = new THREE.BoxGeometry(0.45, 0.32, 0.35);
    const crateRed = new THREE.MeshLambertMaterial({ color: 0x991b1b });
    const crateYel = new THREE.MeshLambertMaterial({ color: 0xca8a04 });
    for (let i = 0; i < 3; i++) {
      const cr = new THREE.Mesh(crateGeo, i === 1 ? crateYel : crateRed);
      cr.position.set(1.9, 0.18 + i * 0.33, -3.1);
      bar.add(cr);
    }

    // NPCs vivos e animados no boteco: Seu Zé, cliente interno, jogador de sinuca & cliente da calçada!
    civilians.length = 0;
    const ze = buildCivilianNPC({ x: 0.1, y: 0.02, z: 0.92, yaw: -Math.PI / 2, shirt: 0xdce2ea, apron: true, seated: false, hasCap: false, mustache: true, role: 'bartender', skin: 0xc68642 });
    const cIn = buildCivilianNPC({ x: -1.45, y: 0.02, z: -2.25, yaw: 1.15, shirt: 0x1d4ed8, apron: false, seated: true, hasCap: true, capColor: 0x1e293b, mustache: false, role: 'drinker', skin: 0x8d5524 });
    const cPool = buildCivilianNPC({ x: -0.78, y: 0.02, z: -2.75, yaw: 0.92, shirt: 0xdc2626, apron: false, seated: false, hasCap: true, capColor: 0x111317, mustache: true, role: 'pool_player', skin: 0xe0ac69 });
    const cOut = buildCivilianNPC({ x: -3.45, y: 0.02, z: 2.13, yaw: Math.PI, shirt: 0x15803d, apron: false, seated: true, skipStool: true, hasCap: false, mustache: false, role: 'sidewalk_drinker', skin: 0xc68642 });
    [ze, cIn, cPool, cOut].forEach((c) => {
      bar.add(c.group);
      civilians.push(c);
    });

    // Mesinha interna com copo pro cliente sentado!
    const innerTblMat = new THREE.MeshLambertMaterial({ color: 0xb88f12 });
    const inTbl = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.045, 0.58), innerTblMat);
    inTbl.position.set(-0.9, 0.7, -2.0);
    const inLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 0.68, 8), innerTblMat);
    inLeg.position.set(-0.9, 0.34, -2.0);
    const inCup = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.12, 7), new THREE.MeshLambertMaterial({ color: 0xf59e0b }));
    inCup.position.set(-0.96, 0.78, -2.05);
    bar.add(inTbl, inLeg, inCup);

    // Toldo + cordão de lâmpadas com halo
    const awningTex = makeCanvasTexture(256, 64, (ctx, w, h) => {
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#183f8f' : '#c8cdd4';
        ctx.fillRect(i * (w / 10), 0, w / 10, h);
      }
    });
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.09, 5.4),
      new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.72 })
    );
    awning.position.set(-3.1, 2.52, 0);
    awning.rotation.z = 0.25;
    awning.castShadow = true;
    bar.add(awning);

    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe49e });
    const bulbGeo = new THREE.SphereGeometry(0.052, 8, 8);
    for (let i = 0; i < 7; i++) {
      const bz = -2.25 + i * 0.75;
      const by = 2.26 - Math.sin((i / 6) * Math.PI) * 0.12;
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(-3.72, by, bz);
      bar.add(bulb);
      addHaloSprite(bar, -3.72, by, bz, 0.72, 0xffc870, 0.45);
    }

    // Letreiro BAR DO ZÉ (canvas 640x128 com fonte 40px -> texto INTEIRO com margem!)
    const barSignTex = makeCanvasTexture(640, 128, (ctx, w, h) => {
      ctx.fillStyle = '#5c1414';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#d9a926';
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#f2d06b';
      ctx.font = 'bold 42px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BAR DO ZÉ • GELADA', w / 2, h / 2 + 2);
    });
    const barSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.88, 4.9),
      new THREE.MeshStandardMaterial({
        map: barSignTex,
        emissive: 0xcc7f1a,
        emissiveMap: barSignTex,
        emissiveIntensity: 0.72,
        roughness: 0.35,
      })
    );
    barSign.position.set(-2.58, 3.12, 0);
    bar.add(barSign);

    // 1 ÚNICA PointLight quente do Bar iluminando interior profundo + balcão + calçada!
    const barLight = new THREE.PointLight(0xffae4c, 1.05, 16);
    barLight.position.set(-1.4, 2.5, 0);
    bar.add(barLight);
    addGroundLightPool(scene, 5.8, 0.2, 6.2, 6.5, 8.2, 0xffb357, 0.28);

    // Ventilador de teto girando suavemente no salão do Bar do Zé + cavalete de ofertas na calçada!
    const cFanStem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.38, 6), new THREE.MeshLambertMaterial({ color: 0x1e242d }));
    cFanStem.position.set(0.1, 3.25, 0.4);
    barCeilingFan = new THREE.Group();
    barCeilingFan.position.set(0.1, 3.06, 0.4);
    const cFanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 10), new THREE.MeshLambertMaterial({ color: 0x262b35 }));
    barCeilingFan.add(cFanHub);
    for (let fb = 0; fb < 4; fb++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.015, 0.11), new THREE.MeshLambertMaterial({ color: 0x5c3a22 }));
      blade.rotation.y = (fb * Math.PI) / 2;
      blade.position.set(Math.cos((fb * Math.PI) / 2) * 0.32, 0, Math.sin((fb * Math.PI) / 2) * 0.32);
      barCeilingFan.add(blade);
    }
    bar.add(cFanStem, barCeilingFan);

    const easelTex = makeCanvasTexture(160, 220, (ctx, w, h) => {
      ctx.fillStyle = '#5c3a21';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#141a17';
      ctx.fillRect(10, 12, w - 20, h - 28);
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HOJE NO ZÉ', w / 2, 46);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('LITRÃO GELADO', w / 2, 88);
      ctx.fillStyle = '#4ade80';
      ctx.font = 'bold 30px monospace';
      ctx.fillText('R$ 13', w / 2, 130);
      ctx.fillStyle = '#fca5a5';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('PORÇÃO • SINUCA', w / 2, 170);
    });
    const easel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.88, 0.56), new THREE.MeshLambertMaterial({ map: easelTex }));
    easel.position.set(-3.95, 0.44, -3.25);
    easel.rotation.z = -0.1;
    bar.add(easel);

    // Mesas amarelas COM cadeiras com 4 PERNAS REAIS na calçada/entrada!
    const yellowPlastic = new THREE.MeshLambertMaterial({ color: 0xb88f12 });
    const bottleMat = new THREE.MeshLambertMaterial({ color: 0x5c2b0e });
    const chairLegGeo = new THREE.CylinderGeometry(0.022, 0.018, 0.44, 6);
    [-1.55, 1.55].forEach((tz) => {
      const tbl = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.7), yellowPlastic);
      tbl.position.set(-3.45, 0.72, tz);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 0.7, 8), yellowPlastic);
      leg.position.set(-3.45, 0.35, tz);
      const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.24, 6), bottleMat);
      bottle.position.set(-3.42, 0.86, tz + 0.08);
      // Copo americano com chopp dourado e colarinho branco!
      const glassBeer = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.025, 0.1, 8),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.2 })
      );
      glassBeer.position.set(-3.55, 0.79, tz - 0.12);
      const foam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.033, 0.032, 0.024, 8),
        new THREE.MeshBasicMaterial({ color: 0xf8fafc })
      );
      foam.position.set(-3.55, 0.85, tz - 0.12);
      bar.add(tbl, leg, bottle, glassBeer, foam);

      [-0.58, 0.58].forEach((dz) => {
        const cz = tz + dz;
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.38), yellowPlastic);
        seat.position.set(-3.45, 0.44, cz);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.04), yellowPlastic);
        back.position.set(-3.45, 0.65, cz + (dz > 0 ? 0.18 : -0.18));
        bar.add(seat, back);

        // 4 pernas apoiadas no piso!
        [
          [-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15],
        ].forEach(([lx, lz]) => {
          const cLeg = new THREE.Mesh(chairLegGeo, yellowPlastic);
          cLeg.position.set(-3.45 + lx, 0.22, cz + lz);
          bar.add(cLeg);
        });
      });
    });

    // Mureta/parapeito de tijolos na laje do bar (textura com repeat proporcional!)
    const parapetTex = brickSet.colorTex.clone();
    parapetTex.needsUpdate = true;
    parapetTex.repeat.set(3.2, 0.55);
    const parapetMat = new THREE.MeshLambertMaterial({ map: parapetTex });
    const parapetFront = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.95, 7.4), parapetMat);
    parapetFront.position.set(-2.45, 4.05, 0);
    bar.add(parapetFront);

    // Caixa d'água azul na laje (afastada para o lado sul para não bloquear o olheiro!)
    const waterTank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.62, 1.15, 12),
      new THREE.MeshLambertMaterial({ color: 0x0b5e8a })
    );
    waterTank.position.set(1.0, 4.18, 2.2);
    const tankLid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.76, 0.74, 0.1, 12),
      new THREE.MeshLambertMaterial({ color: 0x074b70 })
    );
    tankLid.position.set(1.0, 4.78, 2.2);
    bar.add(waterTank, tankLid);

    scene.add(bar);

    // Muro grafitado à esquerda
    const muralTex = makeCanvasTexture(512, 256, (ctx, w, h) => {
      ctx.fillStyle = '#202632';
      ctx.fillRect(0, 0, w, h);
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#b36208');
      grad.addColorStop(0.5, '#077854');
      grad.addColorStop(1, '#173ca8');
      ctx.fillStyle = grad;
      ctx.fillRect(18, 22, w - 36, h - 44);
      ctx.fillStyle = 'rgba(240, 218, 120, 0.25)';
      ctx.beginPath();
      ctx.arc(w * 0.82, 72, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 60px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('RESPEITO & PAZ', w / 2 + 4, 124);
      ctx.fillStyle = '#f0d878';
      ctx.fillText('RESPEITO & PAZ', w / 2, 120);
      ctx.fillStyle = '#dce2ea';
      ctx.font = 'bold 32px sans-serif';
      ctx.fillText('COMUNIDADE VILA DO SOL • RJ', w / 2, 184);
    });
    const muralWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 2.7, 11.2),
      new THREE.MeshStandardMaterial({
        map: muralTex,
        normalMap: brickSet.normalTex,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughness: 0.86,
      })
    );
    muralWall.position.set(-8.65, 1.48, 7.2);
    muralWall.castShadow = true;
    muralWall.receiveShadow = true;
    scene.add(muralWall);
    addStaticContactAO(scene, -8.35, 0.19, 7.2, 1.2, 11.5, 0.58);
  }

  // ===== NPC CIVIL ANATÔMICO E DETALHADO (SEU ZÉ, CLIENTES & SINUCA) =====
  function buildCivilianNPC(cfg) {
    const g = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: cfg.skin || (cfg.apron ? 0xc68642 : 0x8d5524), roughness: 0.64 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: cfg.shirt, roughness: 0.8 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.86 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1e242e, roughness: 0.7 });
    const soleWhiteMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
    const hairMat = new THREE.MeshLambertMaterial({ color: 0x181310 });
    const mouthMat = new THREE.MeshLambertMaterial({ color: 0x6b2818 });

    const baseY = cfg.seated ? 0.44 : 0;
    if (cfg.seated) {
      if (!cfg.skipStool) {
        const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 12), new THREE.MeshLambertMaterial({ color: 0xb88f12 }));
        stool.position.set(0, 0.42, 0);
        g.add(stool);
        [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]].forEach(([lx, lz]) => {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.015, 0.42, 6), new THREE.MeshLambertMaterial({ color: 0xb88f12 }));
          leg.position.set(lx, 0.21, lz);
          g.add(leg);
        });
      }
      const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.145, 0.14, 10), pantsMat);
      pelvis.scale.set(1.12, 1, 0.76);
      pelvis.position.set(0, 0.5, 0.01);
      g.add(pelvis);
      [-0.095, 0.095].forEach((lx) => {
        const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.34, 10), pantsMat);
        thigh.rotation.x = Math.PI / 2;
        thigh.position.set(lx, 0.49, 0.16);
        const knee = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), pantsMat);
        knee.position.set(lx, 0.48, 0.32);
        const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.044, 0.41, 10), pantsMat);
        shin.position.set(lx, 0.26, 0.32);
        const sole = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.026, 0.2), soleWhiteMat);
        sole.position.set(lx, 0.015, 0.36);
        const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.058, 0.185), shoeMat);
        shoe.position.set(lx, 0.054, 0.355);
        g.add(thigh, knee, shin, sole, shoe);
      });
    } else {
      const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.16, 10), pantsMat);
      pelvis.scale.set(1.12, 1, 0.74);
      pelvis.position.set(0, 0.84, 0);
      g.add(pelvis);
      [-0.1, 0.1].forEach((lx) => {
        const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.4, 10), pantsMat);
        thigh.position.set(lx, 0.62, 0);
        const knee = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 8), pantsMat);
        knee.position.set(lx, 0.42, 0.01);
        const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.045, 0.38, 10), pantsMat);
        shin.position.set(lx, 0.23, 0);
        const sole = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.028, 0.215), soleWhiteMat);
        sole.position.set(lx, 0.016, 0.04);
        const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.062, 0.195), shoeMat);
        shoe.position.set(lx, 0.058, 0.036);
        g.add(thigh, knee, shin, sole, shoe);
      });
    }

    // Tronco anatômico esculpido (tórax em V + abdômen + gola)
    const torsoBaseY = cfg.seated ? baseY + 0.32 : 1.1;
    const upper = new THREE.Group();
    upper.position.set(0, torsoBaseY, 0);

    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.156, 0.32, 12), shirtMat);
    chest.scale.set(1.18, 1, 0.74);
    chest.position.y = 0.09;
    const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.156, 0.148, 0.22, 12), shirtMat);
    waist.scale.set(1.12, 1, 0.72);
    waist.position.y = -0.15;
    const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 9), shirtMat);
    shoulders.scale.set(1.22, 0.46, 0.76);
    shoulders.position.set(0, 0.22, 0);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.016, 7, 14), shirtMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.26, 0);
    upper.add(chest, waist, shoulders, collar);

    if (cfg.apron) {
      const apronMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.78 });
      const apron = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.52, 0.028), apronMat);
      apron.position.set(0, -0.07, 0.132);
      const apronPocket = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.13, 0.015), new THREE.MeshLambertMaterial({ color: 0x7f1d1d }));
      apronPocket.position.set(0, -0.14, 0.148);
      const apronStrap = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.01, 6, 12), apronMat);
      apronStrap.rotation.x = Math.PI / 2 - 0.35;
      apronStrap.position.set(0, 0.24, 0.04);
      upper.add(apron, apronPocket, apronStrap);
    }

    // Braços anatomicamente corretos com mangas curtas reais!
    const leftArmBuilt = buildJointedArm(
      new THREE.Vector3(0.215, 0.19, 0.0),
      new THREE.Vector3(0.245, 0.02, 0.11),
      cfg.role === 'pool_player' ? new THREE.Vector3(0.08, -0.04, 0.32) : new THREE.Vector3(0.14, -0.05, 0.24),
      shirtMat,
      skinMat,
      0.044,
      0.034,
      { hasSleeve: true }
    );
    const armLPivot = leftArmBuilt.pivot;
    upper.add(armLPivot);

    const rightHandTarget =
      cfg.role === 'pool_player'
        ? new THREE.Vector3(-0.14, -0.06, 0.22)
        : new THREE.Vector3(-0.13, -0.04, 0.28);
    const rightArmBuilt = buildJointedArm(
      new THREE.Vector3(-0.215, 0.19, 0.0),
      new THREE.Vector3(-0.245, 0.02, 0.11),
      rightHandTarget,
      shirtMat,
      skinMat,
      0.044,
      0.034,
      { hasSleeve: true }
    );
    const armRPivot = rightArmBuilt.pivot;
    const hr = rightArmBuilt.handRel;

    if (cfg.role === 'bartender') {
      const towel = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.025, 0.17),
        new THREE.MeshLambertMaterial({ color: 0xf1f5f9 })
      );
      towel.position.set(hr.x, hr.y - 0.01, hr.z + 0.03);
      armRPivot.add(towel);
    } else if (cfg.role === 'drinker' || cfg.role === 'sidewalk_drinker') {
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.025, 0.1, 8),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.2 })
      );
      cup.position.set(hr.x, hr.y + 0.04, hr.z + 0.02);
      const foam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.033, 0.032, 0.02, 8),
        new THREE.MeshBasicMaterial({ color: 0xf8fafc })
      );
      foam.position.set(hr.x, hr.y + 0.095, hr.z + 0.02);
      armRPivot.add(cup, foam);
    } else if (cfg.role === 'pool_player') {
      const cue = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.022, 1.28, 6),
        new THREE.MeshLambertMaterial({ color: 0x92602f })
      );
      cue.rotation.x = Math.PI / 2 - 0.08;
      cue.position.set(hr.x, hr.y + 0.01, hr.z + 0.34);
      armRPivot.add(cue);
    }
    upper.add(armRPivot);

    // Pescoço e cabeça esculpida com maxilar, orelhas, nariz, lábios e olhos completos!
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.058, 0.1, 9), skinMat);
    neck.position.set(0, 0.31, 0);
    upper.add(neck);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.44, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.122, 16, 14), skinMat);
    head.scale.set(0.91, 1.07, 0.96);
    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), skinMat);
    jaw.scale.set(0.96, 0.85, 0.95);
    jaw.position.set(0, -0.048, 0.024);
    headGroup.add(head, jaw);

    [-0.11, 0.11].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 7, 7), skinMat);
      ear.scale.set(0.52, 1.12, 0.82);
      ear.position.set(ex, 0.0, 0);
      headGroup.add(ear);
    });
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.044, 7), skinMat);
    nose.rotation.x = Math.PI / 2 - 0.25;
    nose.position.set(0, -0.004, 0.122);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.01, 0.012), mouthMat);
    mouth.position.set(0, -0.058, 0.108);
    headGroup.add(nose, mouth);

    const scleraMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9 });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    [-0.042, 0.042].forEach((ox) => {
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), scleraMat);
      sclera.scale.set(1.12, 0.78, 0.55);
      sclera.position.set(ox, 0.02, 0.106);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 7, 6), pupilMat);
      pupil.position.set(ox, 0.02, 0.113);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.009, 0.012), hairMat);
      brow.position.set(ox, 0.044, 0.108);
      brow.rotation.z = ox < 0 ? -0.06 : 0.06;
      headGroup.add(sclera, pupil, brow);
    });
    if (cfg.mustache) {
      const stache = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.017, 0.02), hairMat);
      stache.position.set(0, -0.041, 0.112);
      headGroup.add(stache);
    }

    const hatMat = cfg.hasCap ? new THREE.MeshStandardMaterial({ color: cfg.capColor || 0x1e293b, roughness: 0.7 }) : hairMat;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.126, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.46), hatMat);
    dome.position.set(0, 0.044, -0.012);
    if (!cfg.hasCap) dome.rotation.x = -0.2;
    headGroup.add(dome);
    if (cfg.hasCap) {
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.116, 0.116, 0.014, 12, 1, false, -Math.PI * 0.35, Math.PI * 0.7),
        hatMat
      );
      brim.position.set(0, 0.065, 0.068);
      brim.rotation.x = 0.1;
      headGroup.add(brim);
    }

    upper.add(headGroup);
    g.add(upper);
    g.position.set(cfg.x, cfg.y, cfg.z);
    g.rotation.y = cfg.yaw;
    return {
      group: g,
      upper,
      headGroup,
      armLPivot,
      armRPivot,
      torsoBaseY,
      baseYaw: cfg.yaw,
      role: cfg.role || 'idle',
      seed: Math.random() * Math.PI * 2,
    };
  }

  // ===== CONSTRUTOR DE GUARDA / OLHEIRO ARMADO REALISTA ("CRIA DO RIO" EM ALTA DEFINIÇÃO) =====
  function makeJerseyMaterial(style, fallbackColor) {
    const hexStr = '#' + new THREE.Color(fallbackColor || 0x1f2937).getHexString();
    const tex = makeCanvasTexture(256, 256, (ctx, w, h) => {
      if (style === 'rubro') {
        for (let i = 0; i < 8; i++) {
          ctx.fillStyle = i % 2 === 0 ? '#c81e1e' : '#121418';
          ctx.fillRect(0, i * (h / 8), w, h / 8 + 1);
        }
        // Escudo bordado dourado + patrocínio esportivo no peito
        ctx.fillStyle = '#facc15';
        ctx.fillRect(168, 46, 24, 28);
        ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
        ctx.fillRect(72, 98, 112, 14);
      } else if (style === 'brasil') {
        ctx.fillStyle = '#eab308';
        ctx.fillRect(0, 0, w, h);
        // Padrão jacquard sutil de losangos
        ctx.strokeStyle = 'rgba(202, 138, 4, 0.35)';
        ctx.lineWidth = 2;
        for (let y = 16; y < h; y += 32) {
          for (let x = 16; x < w; x += 32) {
            ctx.strokeRect(x, y, 14, 14);
          }
        }
        ctx.fillStyle = '#15803d';
        ctx.fillRect(0, 0, w, 20);
        ctx.fillRect(0, h - 18, w, 18);
        ctx.fillStyle = '#1d4ed8';
        ctx.beginPath();
        ctx.arc(176, 58, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.fillRect(168, 36, 16, 4);
      } else if (style === 'vasco') {
        ctx.fillStyle = '#12141a';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#f1f5f9';
        ctx.lineWidth = 34;
        ctx.beginPath();
        ctx.moveTo(18, h - 10);
        ctx.lineTo(w - 18, 10);
        ctx.stroke();
        // Cruz de malta vermelha no peito
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(168, 52, 22, 8);
        ctx.fillRect(175, 45, 8, 22);
      } else {
        ctx.fillStyle = hexStr;
        ctx.fillRect(0, 0, w, h);
        // Estampa streetwear sutil no peito + costura da barra
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(82, 58, 92, 18);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(0, h - 10, w, 10);
      }

      // Sombreamento lateral de dobras de tecido (dá volume 3D imediato à camisa!)
      const sideAO = ctx.createLinearGradient(0, 0, w, 0);
      sideAO.addColorStop(0.0, 'rgba(0,0,0,0.32)');
      sideAO.addColorStop(0.18, 'rgba(0,0,0,0.0)');
      sideAO.addColorStop(0.5, 'rgba(255,255,255,0.07)');
      sideAO.addColorStop(0.82, 'rgba(0,0,0,0.0)');
      sideAO.addColorStop(1.0, 'rgba(0,0,0,0.32)');
      ctx.fillStyle = sideAO;
      ctx.fillRect(0, 0, w, h);

      for (let f = 0; f < 5; f++) {
        const fy = 95 + f * 26;
        ctx.strokeStyle = 'rgba(0,0,0,0.14)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(32, fy);
        ctx.quadraticCurveTo(w / 2, fy + 10, w - 32, fy - 2);
        ctx.stroke();
      }
    });
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.76, envMapIntensity: 0.3 });
  }

  function buildArmedGuard(cfg) {
    const g = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: cfg.skin, roughness: 0.63, envMapIntensity: 0.26 });
    const shirtMat = makeJerseyMaterial(cfg.jersey, cfg.shirt);
    const shortsMat = new THREE.MeshStandardMaterial({ color: cfg.shorts || cfg.pants, roughness: 0.82 });
    const stripeMat = new THREE.MeshBasicMaterial({ color: cfg.shortsStripe || 0xe2e8f0 });
    const vestMat = new THREE.MeshStandardMaterial({ color: cfg.vest, roughness: 0.74 });
    const bootMat = new THREE.MeshStandardMaterial({ color: cfg.shoeColor || 0xf1f5f9, roughness: 0.55 });
    const midsoleMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
    const soleMat = new THREE.MeshLambertMaterial({ color: 0x111317 });
    const hairDarkMat = new THREE.MeshLambertMaterial({ color: 0x121010 });
    const fadeSideMat = new THREE.MeshLambertMaterial({ color: 0x2a2320 });
    const gunMetal = new THREE.MeshStandardMaterial({ color: 0x191e27, metalness: 0.68, roughness: 0.36 });
    const gunAccent = new THREE.MeshStandardMaterial({ color: 0x2c3340, metalness: 0.42, roughness: 0.52 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: cfg.chainColor || 0xfacc15,
      metalness: 0.94,
      roughness: 0.18,
      envMapIntensity: 1.35,
    });

    // Contact shadow AO sob os pés
    const ao = new THREE.Mesh(
      new THREE.PlaneGeometry(0.96, 0.96),
      new THREE.MeshBasicMaterial({ map: getContactShadowTexture(), transparent: true, opacity: 0.76, depthWrite: false })
    );
    ao.rotation.x = -Math.PI / 2;
    ao.position.y = 0.025;
    g.add(ao);

    // Quadril / cós da bermuda tactel
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.176, 0.17, 12), shortsMat);
    pelvis.scale.set(1.12, 1, 0.74);
    pelvis.position.set(0, 0.84, 0);
    g.add(pelvis);

    // Pernas anatômicas esculpidas: bermuda larga + joelho 3D + panturrilha torneada + meia/tênis ou Havaianas!
    [-0.115, 0.115].forEach((lx) => {
      const side = lx < 0 ? -1 : 1;
      if (cfg.footwear === 'sandal') {
        // Chinelo Havaianas detalhado com solado anatômico e tiras em V!
        const sole = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.026, 0.245), bootMat);
        sole.position.set(lx, 0.015, 0.05);
        const foot = new THREE.Mesh(new THREE.SphereGeometry(0.054, 9, 8), skinMat);
        foot.scale.set(0.88, 0.55, 1.82);
        foot.position.set(lx, 0.048, 0.044);
        const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.11), midsoleMat);
        strapL.position.set(lx - 0.022, 0.068, 0.078);
        strapL.rotation.y = 0.36;
        const strapR = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.11), midsoleMat);
        strapR.position.set(lx + 0.022, 0.068, 0.078);
        strapR.rotation.y = -0.36;
        g.add(sole, foot, strapL, strapR);
      } else {
        // Tênis esportivo carioca esculpido (entressola alta branca + cabedal + biqueira + listra + meia!)
        const outsole = new THREE.Mesh(new THREE.BoxGeometry(0.122, 0.032, 0.255), midsoleMat);
        outsole.position.set(lx, 0.018, 0.052);
        const upperShoe = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.068, 0.185), bootMat);
        upperShoe.position.set(lx, 0.064, 0.032);
        const toeBox = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), bootMat);
        toeBox.scale.set(0.98, 0.56, 1.25);
        toeBox.position.set(lx, 0.052, 0.122);
        const shoeStripe = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.02, 0.09), stripeMat);
        shoeStripe.position.set(lx, 0.065, 0.04);
        shoeStripe.rotation.x = -0.22;
        const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.046, 0.075, 9), midsoleMat);
        sock.position.set(lx, 0.118, 0.005);
        g.add(outsole, upperShoe, toeBox, shoeStripe, sock);
      }

      // Panturrilha muscular afunilando até o tornozelo + rótula do joelho 3D!
      const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.36, 10), skinMat);
      calf.position.set(lx, 0.28, 0);
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.056, 9, 8), skinMat);
      knee.position.set(lx, 0.465, 0.012);

      // Perna larga da bermuda tactel + barra inferior + bolso cargo + listra esportiva
      const shortLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.104, 0.35, 11), shortsMat);
      shortLeg.position.set(lx, 0.65, 0);
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.13, 0.1), shortsMat);
      pocket.position.set(lx + side * 0.096, 0.66, 0.01);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.34, 0.03), stripeMat);
      stripe.position.set(lx + side * 0.103, 0.65, 0.015);
      g.add(calf, knee, shortLeg, pocket, stripe);
    });

    // Tronco superior anatômico em V (tórax largo + cintura + trapézio + gola!)
    const upper = new THREE.Group();
    upper.position.set(0, 0.88, 0);

    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.172, 0.34, 14), shirtMat);
    chest.scale.set(1.18, 1, 0.72);
    chest.position.y = 0.38;
    const abdomen = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.162, 0.24, 12), shirtMat);
    abdomen.scale.set(1.12, 1, 0.7);
    abdomen.position.y = 0.12;
    const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.215, 12, 10), cfg.tankTop ? skinMat : shirtMat);
    shoulders.scale.set(1.18, 0.46, 0.68);
    shoulders.position.set(0, 0.53, 0);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.074, 0.016, 7, 14), shirtMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.57, 0.005);
    upper.add(chest, abdomen, shoulders, collar);

    // Cordão cubano grosso de ouro/prata + pingente reluzente no peito!
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.013, 7, 16, Math.PI), goldMat);
    chain.position.set(0, 0.555, 0.125);
    chain.rotation.z = Math.PI;
    chain.rotation.x = -0.32;
    const pendant = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.042, 0.01), goldMat);
    pendant.position.set(0, 0.445, 0.156);
    upper.add(chain, pendant);

    // Bandoleira tática diagonal + rádio HT com antena e LED ativo
    const sling = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.56, 0.022), gunAccent);
    sling.position.set(0.02, 0.31, 0.148);
    sling.rotation.z = -0.58;
    const htLedMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
    const htLed = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), htLedMat);
    htLed.position.set(-0.18, 0.54, 0.142);
    upper.add(sling, htLed);

    if (cfg.hasVest) {
      // Colete balístico tático moldado com placas frontais/traseiras, ombreiras e 3 porta-carregadores!
      const vestFront = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.06), vestMat);
      vestFront.position.set(0, 0.32, 0.125);
      const vestBack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.05), vestMat);
      vestBack.position.set(0, 0.32, -0.12);
      const vestBelt = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.18, 0.18, 12), vestMat);
      vestBelt.scale.set(1.16, 1, 0.78);
      vestBelt.position.set(0, 0.24, 0);
      upper.add(vestFront, vestBack, vestBelt);
      [-0.1, 0, 0.1].forEach((px) => {
        const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.125, 0.048), gunMetal);
        pouch.position.set(px, 0.23, 0.165);
        upper.add(pouch);
      });
    } else {
      // Shoulder bag / pochete transversal de peito com zíper cromado!
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.115, 0.072), vestMat);
      bag.position.set(0.04, 0.32, 0.152);
      bag.rotation.z = -0.45;
      const bagZip = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.012, 0.076), stripeMat);
      bagZip.position.set(0.04, 0.33, 0.154);
      bagZip.rotation.z = -0.45;
      upper.add(bag, bagZip);
    }
    const ht = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.13, 0.04), gunMetal);
    ht.position.set(-0.18, 0.485, 0.118);
    const htAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.19, 6), gunMetal);
    htAnt.position.set(-0.18, 0.63, 0.118);
    upper.add(ht, htAnt);

    // Pescoço e cabeça humana detalhada (maxilar, orelhas, nariz, sobrancelhas, cavanhaque, degradê/boné e Juliet!)
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.06, 0.11, 10), skinMat);
    neck.position.set(0, 0.61, 0);
    upper.add(neck);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.75, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.123, 16, 14), skinMat);
    head.scale.set(0.91, 1.07, 0.96);
    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), skinMat);
    jaw.scale.set(0.95, 0.86, 0.95);
    jaw.position.set(0, -0.048, 0.025);
    headGroup.add(head, jaw);

    [-0.112, 0.112].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 7, 7), skinMat);
      ear.scale.set(0.52, 1.12, 0.82);
      ear.position.set(ex, 0.0, 0);
      headGroup.add(ear);
    });
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.045, 7), skinMat);
    nose.rotation.x = Math.PI / 2 - 0.25;
    nose.position.set(0, -0.004, 0.122);
    const mouth = new THREE.Mesh(
      new THREE.BoxGeometry(0.046, 0.01, 0.012),
      new THREE.MeshLambertMaterial({ color: 0x5c2416 })
    );
    mouth.position.set(0, -0.056, 0.108);
    // Bigode fininho + cavanhaque na régua!
    const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.012, 0.016), hairDarkMat);
    mustache.position.set(0, -0.039, 0.113);
    const goatee = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.022, 0.018), hairDarkMat);
    goatee.position.set(0, -0.078, 0.102);
    headGroup.add(nose, mouth, mustache, goatee);

    // Boné esportivo aba curva (frente ou pra trás com fecho snapback) OU Corte Degradê "na régua"!
    const hatMat = new THREE.MeshStandardMaterial({ color: cfg.hatColor, roughness: 0.68 });
    if (cfg.hasCap) {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.127, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.48),
        hatMat
      );
      dome.position.y = 0.038;
      headGroup.add(dome);
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.118, 0.118, 0.015, 14, 1, false, -Math.PI * 0.36, Math.PI * 0.72),
        hatMat
      );
      if (cfg.capBack) {
        brim.position.set(0, 0.048, -0.068);
        brim.rotation.y = Math.PI;
        brim.rotation.x = -0.1;
        // Fecho frontal vazado do boné virado pra trás
        const snapStrap = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.014, 0.014), soleMat);
        snapStrap.position.set(0, 0.052, 0.118);
        headGroup.add(snapStrap);
      } else {
        brim.position.set(0, 0.054, 0.072);
        brim.rotation.x = 0.1;
      }
      headGroup.add(brim);
    } else {
      // Corte Degradê / Disfarçado carioca (topo cheio + faixa intermediária disfarçada!)
      const fadeRing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.114, 0.11, 0.052, 14),
        fadeSideMat
      );
      fadeRing.scale.set(0.91, 1, 0.96);
      fadeRing.position.set(0, 0.052, -0.004);
      const hairTop = new THREE.Mesh(
        new THREE.SphereGeometry(0.125, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.4),
        hairDarkMat
      );
      hairTop.scale.set(0.92, 1.04, 0.98);
      hairTop.position.set(0, 0.052, -0.008);
      headGroup.add(fadeRing, hairTop);
    }

    if (cfg.hasGlasses) {
      // Óculos Oakley Juliet curvado (armação X-Metal + ponte nasal + lentes iridium anguladas + hastes!)
      const xMetalMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.22 });
      const lensMat = new THREE.MeshStandardMaterial({
        color: cfg.glassColor || 0x38bdf8,
        emissive: cfg.glassColor || 0x38bdf8,
        emissiveIntensity: 0.22,
        metalness: 0.85,
        roughness: 0.1,
      });
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.014, 0.02), xMetalMat);
      bridge.position.set(0, 0.022, 0.122);
      [-1, 1].forEach((side) => {
        const rim = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.042, 0.018), xMetalMat);
        rim.position.set(side * 0.048, 0.02, 0.113);
        rim.rotation.y = -side * 0.24;
        const lens = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.032, 0.021), lensMat);
        lens.position.set(side * 0.048, 0.02, 0.115);
        lens.rotation.y = -side * 0.24;
        const temple = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.012, 0.115), xMetalMat);
        temple.position.set(side * 0.106, 0.022, 0.052);
        headGroup.add(rim, lens, temple);
      });
      headGroup.add(bridge);
    } else {
      const scleraMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9 });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
      [-0.042, 0.042].forEach((ox) => {
        const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), scleraMat);
        sclera.scale.set(1.12, 0.76, 0.55);
        sclera.position.set(ox, 0.02, 0.107);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 7, 6), eyeMat);
        eye.position.set(ox, 0.02, 0.114);
        const brow = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.01, 0.012), hairDarkMat);
        brow.position.set(ox, 0.043, 0.109);
        brow.rotation.z = ox < 0 ? 0.08 : -0.08;
        headGroup.add(sclera, eye, brow);
      });
    }
    upper.add(headGroup);

    // ===== FUZIL TÁTICO 3D DETALHADO (TRILHO PICATINNY, CARREGADOR CURVO, MASSA DE MIRA & QUEBRA-CHAMAS) =====
    const rifle = new THREE.Group();
    rifle.position.set(0.05, 0.27, 0.22);
    rifle.rotation.set(0.46, -0.58, -0.18);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.096, 0.34), gunMetal);
    const stockTube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 8), gunMetal);
    stockTube.rotation.x = Math.PI / 2;
    stockTube.position.set(0, 0.015, -0.26);
    const stockPad = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.115, 0.07), gunAccent);
    stockPad.position.set(0, -0.015, -0.37);
    const pistolGrip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.115, 0.05), gunAccent);
    pistolGrip.position.set(0, -0.092, -0.08);
    pistolGrip.rotation.x = 0.35;
    // Carregador curvo de 30 tiros em 2 segmentos
    const magTop = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.11, 0.062), gunMetal);
    magTop.position.set(0, -0.095, 0.055);
    magTop.rotation.x = -0.15;
    const magBot = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.11, 0.06), gunMetal);
    magBot.position.set(0, -0.185, 0.082);
    magBot.rotation.x = -0.36;
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.076, 0.27), gunAccent);
    handguard.position.set(0, 0.01, 0.295);
    // Frisos do trilho tático superior
    for (let rz = -0.1; rz <= 0.38; rz += 0.06) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.012, 0.025), gunMetal);
      rib.position.set(0, 0.052, rz);
      rifle.add(rib);
    }
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.34, 8), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, 0.57);
    // Massa de mira triangular frontal + quebra-chamas na ponta do cano
    const frontSight = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.058, 4), gunMetal);
    frontSight.position.set(0, 0.052, 0.46);
    const flashHider = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.016, 0.065, 8), gunAccent);
    flashHider.rotation.x = Math.PI / 2;
    flashHider.position.set(0, 0.02, 0.75);
    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.052, 0.105), gunMetal);
    optic.position.set(0, 0.078, -0.02);
    const opticLens = new THREE.Mesh(
      new THREE.PlaneGeometry(0.03, 0.03),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide })
    );
    opticLens.position.set(0, 0.08, 0.034);
    const muzzleFlash = new THREE.Mesh(
      new THREE.ConeGeometry(0.095, 0.36, 7),
      new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.95 })
    );
    muzzleFlash.rotation.x = Math.PI / 2;
    muzzleFlash.position.set(0, 0.02, 0.92);
    muzzleFlash.visible = false;
    rifle.add(
      receiver, stockTube, stockPad, pistolGrip, magTop, magBot,
      handguard, barrel, frontSight, flashHider, optic, opticLens, muzzleFlash
    );
    upper.add(rifle);

    // Braços com mangas curtas reais (ou regata muscular) + relógio no pulso esquerdo!
    const armUpperMat = cfg.tankTop ? skinMat : shirtMat;
    const rightGuardArm = buildJointedArm(
      new THREE.Vector3(0.22, 0.49, 0.0),
      new THREE.Vector3(0.26, 0.31, 0.12),
      new THREE.Vector3(0.11, 0.21, 0.23),
      armUpperMat,
      skinMat,
      0.047,
      0.037,
      { hasSleeve: !cfg.tankTop }
    );
    const leftGuardArm = buildJointedArm(
      new THREE.Vector3(-0.22, 0.49, 0.0),
      new THREE.Vector3(-0.25, 0.31, 0.15),
      new THREE.Vector3(-0.07, 0.22, 0.31),
      armUpperMat,
      skinMat,
      0.047,
      0.037,
      { hasSleeve: !cfg.tankTop, watchMat: goldMat }
    );
    const rightArmGroup = rightGuardArm.pivot;
    const leftArmGroup = leftGuardArm.pivot;
    upper.add(rightArmGroup, leftArmGroup);

    g.add(upper);
    g.position.set(cfg.x, cfg.y, cfg.z);
    g.rotation.y = cfg.yaw;

    return {
      group: g,
      upper,
      headGroup,
      rifle,
      rightArmGroup,
      leftArmGroup,
      htLedMat,
      muzzleFlash,
      muzzleTimer: 0,
      baseYaw: cfg.yaw,
      worldPos: new THREE.Vector3(cfg.x, cfg.y, cfg.z),
      seed: Math.random() * Math.PI * 2,
    };
  }

  function createGuardNPCs(scene) {
    guards.length = 0;
    const placements = [
      // 1. Cria da Cancela (Camisa Rubro-Negra, bermuda preta, Juliet ciano, tênis branco)
      { x: 4.9, y: 0.18, z: -4.3, yaw: -0.45, skin: 0xc68642, jersey: 'rubro', shirt: 0xb91c1c, shorts: 0x111317, shortsStripe: 0xef4444, vest: 0x171a20, hasVest: false, hatColor: 0x111317, hasCap: true, capBack: true, hasGlasses: true, glassColor: 0x38bdf8, shoeColor: 0xf1f5f9, footwear: 'sneaker', chainColor: 0xfacc15 },
      // 2. Cria da Guarita (Camisa Brasil amarela, bermuda tactel azul, chinelo, boné preto)
      { x: -4.9, y: 0.18, z: 2.4, yaw: 1.25, skin: 0x8d5524, jersey: 'brasil', shirt: 0xeab308, shorts: 0x1e3a8a, shortsStripe: 0xfacc15, vest: 0x14171c, hasVest: false, hatColor: 0x111317, hasCap: true, capBack: false, hasGlasses: false, shoeColor: 0x1e40af, footwear: 'sandal', chainColor: 0xe2e8f0 },
      // 3. Olheiro da Laje do Bar do Zé (Regata branca, Juliet dourada, cordão de ouro, bermuda preta!)
      { x: 7.7, y: 3.74, z: 3.8, yaw: -1.15, skin: 0xe0ac69, shirt: 0xe5e7eb, tankTop: true, shorts: 0x181c24, shortsStripe: 0xfacc15, vest: 0x1a1e24, hasVest: true, hatColor: 0x7f1d1d, hasCap: true, capBack: true, hasGlasses: true, glassColor: 0xfacc15, shoeColor: 0xf1f5f9, footwear: 'sneaker', chainColor: 0xfacc15 },
      // 4. Olheiro do Muro Grafitado (Camisa Vasco faixa diagonal, bermuda cinza, degradê na régua, chinelo)
      { x: -5.3, y: 0.18, z: 14.5, yaw: 1.05, skin: 0x6b3e26, jersey: 'vasco', shirt: 0x161920, shorts: 0x374151, shortsStripe: 0xf8fafc, vest: 0x1a1e18, hasVest: false, hatColor: 0x0f172a, hasCap: false, hasGlasses: false, shoeColor: 0x111317, footwear: 'sandal', chainColor: 0xe2e8f0 },
      // 5. Guarda da Calçada do Bar (Camisa Rubro-Negra, corte degradê + Juliet rubi, tênis vermelho/branco)
      { x: 5.4, y: 0.18, z: 11.2, yaw: -1.2, skin: 0xc68642, jersey: 'rubro', shirt: 0xdce2ea, shorts: 0x1e293b, shortsStripe: 0xf1f5f9, vest: 0x14171c, hasVest: false, hatColor: 0x111317, hasCap: false, hasGlasses: true, glassColor: 0xf43f5e, shoeColor: 0xdc2626, footwear: 'sneaker', chainColor: 0xfacc15 },
      // 6. Sentinela da Subida (Streetwear verde oliva, bermuda preta, colete tático, boné pra trás)
      { x: -5.2, y: getRoadHeight(-11.5) + 0.18, z: -11.5, yaw: 0.55, skin: 0x8d5524, jersey: 'street', shirt: 0x365314, shorts: 0x111317, shortsStripe: 0x84cc16, vest: 0x1c201a, hasVest: true, hatColor: 0x14532d, hasCap: true, capBack: true, hasGlasses: false, shoeColor: 0xf1f5f9, footwear: 'sneaker', chainColor: 0xfacc15 },
    ];

    placements.forEach((cfg) => {
      const g = buildArmedGuard(cfg);
      scene.add(g.group);
      guards.push(g);
    });
  }

  function createGuaritaAndGate(scene, brickSet, zincNormal) {
    const group = new THREE.Group();
    group.position.set(-6.15, 0.18, -2.5);
    addStaticContactAO(scene, -6.15, 0.19, -2.5, 4.4, 4.7, 0.72);

    const wallMat = new THREE.MeshStandardMaterial({
      map: brickSet.colorTex,
      normalMap: brickSet.normalTex,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 0.86,
      envMapIntensity: 0.46,
    });
    const plasterMat = new THREE.MeshLambertMaterial({ color: 0xa8a296 });
    const graniteMat = new THREE.MeshStandardMaterial({ color: 0x2c3038, roughness: 0.3, metalness: 0.2 });
    const roofMat = new THREE.MeshStandardMaterial({
      color: 0x525a64,
      metalness: 0.6,
      roughness: 0.44,
      normalMap: zincNormal,
    });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x1a1d24 });

    const floor = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 3.5), plasterMat);
    floor.position.y = 0.08;
    floor.receiveShadow = true;
    const wallBack = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.55, 0.22), wallMat);
    wallBack.position.set(0, 1.35, -1.6);
    wallBack.castShadow = true;
    wallBack.receiveShadow = true;
    const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.55, 3.3), wallMat);
    wallLeft.position.set(-1.44, 1.35, 0);
    wallLeft.castShadow = true;
    const lowFront = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.06, 0.22), wallMat);
    lowFront.position.set(0, 0.61, 1.6);
    const lowRight = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.06, 2.25), wallMat);
    lowRight.position.set(1.44, 0.61, -0.48);
    const sillRight = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 2.32), graniteMat);
    sillRight.position.set(1.44, 1.16, -0.48);
    const sillFront = new THREE.Mesh(new THREE.BoxGeometry(3.08, 0.06, 0.32), graniteMat);
    sillFront.position.set(0, 1.16, 1.6);
    group.add(floor, wallBack, wallLeft, lowFront, lowRight, sillRight, sillFront);

    [
      [1.44, 1.6], [1.44, -1.6], [-1.44, 1.6], [-1.44, -1.6],
    ].forEach(([px, pz]) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.6, 0.24), plasterMat);
      col.position.set(px, 1.38, pz);
      col.castShadow = true;
      group.add(col);
    });

    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.1, 4.3), roofMat);
    roof.position.set(0.2, 2.8, 0);
    roof.rotation.z = -0.09;
    roof.castShadow = true;
    group.add(roof);

    // Moldura metálica escura (rufo/calha) em volta do telhado de zinco
    const fasciaMat = new THREE.MeshStandardMaterial({ color: 0x1b2029, roughness: 0.45, metalness: 0.65 });
    const fasciaF = new THREE.Mesh(new THREE.BoxGeometry(4.08, 0.14, 0.08), fasciaMat);
    fasciaF.position.set(0.2, 2.76, 2.15);
    fasciaF.rotation.z = -0.09;
    const fasciaB = fasciaF.clone();
    fasciaB.position.z = -2.15;
    group.add(fasciaF, fasciaB);

    // Faixa zebrada amarela/preta de segurança na base externa da guarita
    const kickTex = makeCanvasTexture(256, 32, (ctx, w, h) => {
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#ca9a12' : '#14161a';
        ctx.fillRect(i * 32, 0, 32, h);
      }
    });
    const kickMat = new THREE.MeshLambertMaterial({ map: kickTex });
    const kickFront = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.22, 0.24), kickMat);
    kickFront.position.set(0, 0.22, 1.61);
    const kickRight = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 2.28), kickMat);
    kickRight.position.set(1.45, 0.22, -0.48);
    group.add(kickFront, kickRight);

    // Bancada em L com gaveteiro e pés de aço apoiados no chão!
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a22, roughness: 0.62 });
    const counter = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.075, 2.55), woodMat);
    counter.position.set(1.0, 1.04, -0.22);
    const counterSide = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.075, 0.62), woodMat);
    counterSide.position.set(-0.08, 1.04, -1.16);
    const drawerUnit = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.88, 0.56), darkMat);
    drawerUnit.position.set(1.02, 0.56, -1.18);
    [-0.14, 0.1, 0.34].forEach((dy) => {
      const pull = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.028, 0.16), plasterMat);
      pull.position.set(0.73, 0.5 + dy, -1.18);
      group.add(pull);
    });
    const legGeo = new THREE.BoxGeometry(0.06, 0.92, 0.06);
    [[1.3, 0.95], [0.7, 0.95], [-0.78, -0.92]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(legGeo, fasciaMat);
      leg.position.set(lx, 0.54, lz);
      group.add(leg);
    });
    group.add(counter, counterSide, drawerUnit);

    // Monitor CFTV panorâmico com grade de 4 câmeras da comunidade!
    const monitorStand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.12), darkMat);
    monitorStand.position.set(1.08, 1.15, -0.18);
    const monitorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.72), darkMat);
    monitorFrame.position.set(1.06, 1.38, -0.18);
    monitorFrame.rotation.y = -0.35;
    const cctvTex = makeCanvasTexture(256, 160, (ctx, w, h) => {
      ctx.fillStyle = '#04120c';
      ctx.fillRect(0, 0, w, h);
      const cams = ['CAM 01 CANCELA', 'CAM 02 BAR DO ZÉ', 'CAM 03 SUBIDA', 'CAM 04 BAILE'];
      cams.forEach((lbl, idx) => {
        const cx = (idx % 2) * 128;
        const cy = Math.floor(idx / 2) * 80;
        ctx.fillStyle = idx === 3 ? '#1a0a24' : '#082018';
        ctx.fillRect(cx + 3, cy + 3, 122, 74);
        ctx.strokeStyle = '#22c55e';
        ctx.lineWidth = 2;
        ctx.strokeRect(cx + 3, cy + 3, 122, 74);
        ctx.fillStyle = '#4ade80';
        ctx.font = 'bold 11px monospace';
        ctx.fillText(lbl, cx + 8, cy + 17);
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(cx + 114, cy + 14, 3.5, 0, Math.PI * 2);
        ctx.fill();
        // Silhueta simples da câmera
        ctx.fillStyle = idx === 3 ? 'rgba(255,47,210,0.45)' : 'rgba(74,222,128,0.22)';
        ctx.fillRect(cx + 18, cy + 44, 92, 22);
      });
    });
    const cctvScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.66, 0.38),
      new THREE.MeshBasicMaterial({ map: cctvTex })
    );
    cctvScreen.position.set(-0.028, 0, 0);
    cctvScreen.rotation.y = -Math.PI / 2;
    monitorFrame.add(cctvScreen);
    group.add(monitorStand, monitorFrame);

    // Teclado + mouse + mousepad na bancada
    const kb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.42), darkMat);
    kb.position.set(0.79, 1.09, -0.18);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.008, 0.16), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
    pad.position.set(0.79, 1.084, 0.18);
    const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.022, 0.09), plasterMat);
    mouse.position.set(0.79, 1.095, 0.18);
    group.add(kb, pad, mouse);

    // Rádio base + dock HT + garrafa térmica + copo americano + prancheta de controle!
    const thermos = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.072, 0.28, 10), new THREE.MeshStandardMaterial({ color: 0xa82020, roughness: 0.4 }));
    thermos.position.set(0.92, 1.22, 0.8);
    const thermosCap = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.06, 10), darkMat);
    thermosCap.position.set(0.92, 1.38, 0.8);
    const mug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.028, 0.095, 10),
      new THREE.MeshStandardMaterial({ color: 0x9fd3ff, transparent: true, opacity: 0.65, roughness: 0.15 })
    );
    mug.position.set(0.74, 1.125, 0.66);
    const radio = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.12), darkMat);
    radio.position.set(1.06, 1.19, 0.46);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.42, 6), darkMat);
    ant.position.set(1.08, 1.48, 0.46);
    const radioLed = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), new THREE.MeshBasicMaterial({ color: 0x4ade80 }));
    radioLed.position.set(0.975, 1.24, 0.46);
    const paperStack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.32), new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
    paperStack.position.set(0.84, 1.09, -0.78);
    paperStack.rotation.y = 0.25;
    group.add(thermos, thermosCap, mug, radio, ant, radioLed, paperStack);

    // Ventilador de parede montado no ALTO da parede esquerda (fora da bancada!)
    const fanMount = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.16, 8), darkMat);
    fanMount.rotation.z = Math.PI / 2;
    fanMount.position.set(-1.26, 2.08, -1.05);
    const fanCage = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.016, 6, 18),
      fasciaMat
    );
    fanCage.rotation.y = Math.PI / 2;
    fanCage.position.set(-1.12, 2.08, -1.05);
    fanBlades = new THREE.Group();
    fanBlades.position.set(-1.12, 2.08, -1.05);
    const bladeMat = new THREE.MeshLambertMaterial({ color: 0x2b85b3 });
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.21, 0.065), bladeMat);
      blade.rotation.x = (i * Math.PI * 2) / 3;
      fanBlades.add(blade);
    }
    group.add(fanMount, fanCage, fanBlades);

    // Quadro de regras + caixa de disjuntores na parede do fundo
    const boardTex = makeCanvasTexture(220, 140, (ctx, w, h) => {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('REGRAS DA VILA', w / 2, 28);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('• FAROL APAGADO', 16, 56);
      ctx.fillText('• PISCA LIGADO', 16, 78);
      ctx.fillText('• VIDROS BAIXOS', 16, 100);
      ctx.fillText('• LUZ INTERNA ON', 16, 122);
    });
    const ruleBoard = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.6), new THREE.MeshLambertMaterial({ map: boardTex }));
    ruleBoard.position.set(-0.35, 1.82, -1.48);
    const breakerBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.1), plasterMat);
    breakerBox.position.set(0.65, 1.86, -1.46);
    const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.1, 6), darkMat);
    conduit.position.set(0.65, 2.25, -1.48);
    group.add(ruleBoard, breakerBox, conduit);

    // Galão azul de água mineral no canto + lixeira sob a bancada
    const galaoStand = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.72, 0.38), plasterMat);
    galaoStand.position.set(-1.05, 0.48, -1.16);
    const galao = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.42, 12),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.75, roughness: 0.2 })
    );
    galao.position.set(-1.05, 1.05, -1.16);
    const trash = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.36, 10), darkMat);
    trash.position.set(1.02, 0.34, 0.52);
    group.add(galaoStand, galao, trash);

    // Cadeira completa com encosto, assento e 4 pés apoiados no chão!
    const chairMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.5), chairMat);
    seat.position.set(-0.15, 0.56, -0.2);
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.48), chairMat);
    backrest.position.set(-0.37, 0.82, -0.2);
    const chairPost = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.38, 8), fasciaMat);
    chairPost.position.set(-0.15, 0.34, -0.2);
    const chairBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.05, 6), fasciaMat);
    chairBase.position.set(-0.15, 0.18, -0.2);
    group.add(seat, backrest, chairPost, chairBase);

    // Luminária tubular fluorescente no teto + PointLight compartilhada (guarita E alarme!)
    const tubeFix = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 1.15), fasciaMat);
    tubeFix.position.set(0.1, 2.58, -0.1);
    const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.05, 8), new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
    bulb.rotation.x = Math.PI / 2;
    bulb.position.set(0.1, 2.53, -0.1);
    group.add(tubeFix, bulb);
    addHaloSprite(group, 0.1, 2.48, -0.1, 1.85, 0xffd996, 0.52);

    alarmLight = new THREE.PointLight(0xffd089, 1.25, 13);
    alarmLight.position.set(0.35, 2.38, 0.05);
    group.add(alarmLight);

    alarmMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.17, 0.24, 10),
      new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0x220404, emissiveIntensity: 1.0, roughness: 0.25 })
    );
    alarmMesh.position.set(1.25, 2.95, 1.35);
    group.add(alarmMesh);

    scene.add(group);

    // Barreiras New Jersey
    const jerseyTex = makeCanvasTexture(256, 64, (ctx, w, h) => {
      ctx.fillStyle = '#6f747c';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#c9980a' : '#16171a';
        ctx.fillRect(i * 32, h - 22, 32, 22);
      }
    });
    const jerseyMat = new THREE.MeshLambertMaterial({ map: jerseyTex });
    [
      [-5.6, -5.2], [5.6, -5.2],
    ].forEach(([jx, jz]) => {
      const jb = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.85, 0.55), jerseyMat);
      jb.position.set(jx, 0.55, jz);
      jb.castShadow = true;
      jb.receiveShadow = true;
      scene.add(jb);
      addStaticContactAO(scene, jx, 0.19, jz, 2.2, 0.95, 0.55);
    });

    // Cancela animada com gabinete metálico detalhado (porta de manutenção, parafusos e faixa técnica!)
    const postBoxTex = makeCanvasTexture(128, 256, (ctx, w, h) => {
      ctx.fillStyle = '#c2490e';
      ctx.fillRect(0, 0, w, h);
      // Painel de acesso técnico embutido
      ctx.fillStyle = '#9e3808';
      ctx.fillRect(16, 46, w - 32, 136);
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 4;
      ctx.strokeRect(16, 46, w - 32, 136);
      // Frestas de ventilação do motor
      ctx.fillStyle = '#291205';
      for (let y = 64; y <= 104; y += 10) ctx.fillRect(30, y, w - 60, 4);
      // Adesivo de alerta elétrico
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(w / 2, 124);
      ctx.lineTo(w / 2 - 18, 156);
      ctx.lineTo(w / 2 + 18, 156);
      ctx.closePath();
      ctx.fill();
      // Base zebrada preta e amarela
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#eab308' : '#14161a';
        ctx.fillRect(i * (w / 6), h - 42, w / 6 + 1, 42);
      }
    });
    const postBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 1.2, 0.58),
      new THREE.MeshStandardMaterial({ map: postBoxTex, roughness: 0.52, metalness: 0.35 })
    );
    postBase.position.set(-4.5, 0.6, -4.6);
    postBase.castShadow = true;
    const postCap = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.07, 0.64), darkMat);
    postCap.position.set(-4.5, 1.22, -4.6);
    scene.add(postBase, postCap);
    addGroundLightPool(scene, -4.2, 0.03, -2.2, 5.4, 5.2, 0xffd596, 0.2);

    gatePivot = new THREE.Group();
    gatePivot.position.set(-4.5, 1.05, -4.6);
    const poleTex = makeCanvasTexture(256, 32, (ctx, w, h) => {
      for (let i = 0; i < 12; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#b91c1c' : '#cbd5e1';
        ctx.fillRect(i * (w / 12), 0, w / 12, h);
      }
    });
    const pole = new THREE.Mesh(new THREE.BoxGeometry(8.95, 0.14, 0.12), new THREE.MeshLambertMaterial({ map: poleTex }));
    pole.position.set(4.47, 0, 0);
    pole.castShadow = true;
    gatePivot.add(pole);
    [-2.5, 0, 2.5].forEach((offset) => {
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.046, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff3b3b }));
      led.position.set(4.5 + offset, 0.1, 0);
      gatePivot.add(led);
      addHaloSprite(gatePivot, 4.5 + offset, 0.1, 0, 0.45, 0xff2b2b, 0.5);
    });
    const counterWeight = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.26, 0.26), darkMat);
    counterWeight.position.set(-0.45, 0, 0);
    gatePivot.add(counterWeight);
    scene.add(gatePivot);

    const rightRest = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.05, 0.3), new THREE.MeshLambertMaterial({ color: 0x2d3748 }));
    rightRest.position.set(4.5, 0.54, -4.6);
    scene.add(rightRest);

    // Câmera dome de segurança sob o canto do telhado da guarita + frisos/balizadores amarelo-pretos!
    const camDomeMetal = new THREE.MeshLambertMaterial({ color: 0x3b4452 });
    const camDomeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 10), camDomeMetal);
    camDomeBase.position.set(-4.38, 2.66, -1.1);
    const camDomeGlass = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshStandardMaterial({ color: 0x090c12, roughness: 0.1, metalness: 0.6 }));
    camDomeGlass.position.set(-4.38, 2.61, -1.1);
    const camLed = new THREE.Mesh(new THREE.SphereGeometry(0.015, 5, 5), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    camLed.position.set(-4.32, 2.61, -1.04);
    scene.add(camDomeBase, camDomeGlass, camLed);
    [[-4.4, -0.75], [-7.75, -0.75]].forEach(([bx, bz]) => {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.85, 8), new THREE.MeshLambertMaterial({ color: 0xca9a12 }));
      bollard.position.set(bx, 0.6, bz);
      const bBand = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.18, 8), new THREE.MeshLambertMaterial({ color: 0x16171a }));
      bBand.position.set(bx, 0.78, bz);
      scene.add(bollard, bBand);
    });

    // ===== BARRICADA DE PNEUS AO REDOR DA CATRACA / CANCELA =====
    const tireGeo = new THREE.TorusGeometry(0.32, 0.135, 9, 16);
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.94, metalness: 0.04 });
    const tireStripeMat = new THREE.MeshStandardMaterial({ color: 0xd9a406, roughness: 0.82 });
    const tireWhiteMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85 });

    function addTireStack(sx, sz, count, useStripe) {
      for (let i = 0; i < count; i++) {
        const mat = i === count - 1 && useStripe ? (useStripe === 'yellow' ? tireStripeMat : tireWhiteMat) : tireMat;
        const tire = new THREE.Mesh(tireGeo, mat);
        tire.rotation.x = Math.PI / 2;
        const jitterX = i > 0 ? Math.sin(sx * 7 + i * 2.1) * 0.055 : 0;
        const jitterZ = i > 0 ? Math.cos(sz * 5 + i * 1.7) * 0.055 : 0;
        tire.position.set(sx + jitterX, 0.14 + i * 0.25, sz + jitterZ);
        tire.castShadow = i < 2;
        tire.receiveShadow = true;
        scene.add(tire);
      }
      addStaticContactAO(scene, sx, 0.03, sz, 1.05, 1.05, 0.62);
    }

    // Lado esquerdo (protegendo o pé da cancela e a lateral da guarita)
    addTireStack(-4.85, -3.95, 3, 'yellow');
    addTireStack(-5.58, -4.15, 2, null);
    addTireStack(-4.95, -5.88, 3, 'white');
    addTireStack(-5.72, -5.98, 2, 'yellow');
    // Pneu inclinado apoiado na barricada esquerda
    const leanL = new THREE.Mesh(tireGeo, tireMat);
    leanL.position.set(-4.38, 0.42, -4.1);
    leanL.rotation.set(0.18, 0.45, -0.35);
    leanL.castShadow = true;
    scene.add(leanL);

    // Lado direito (flanqueando o apoio da cancela e a barreira New Jersey)
    addTireStack(4.78, -3.92, 3, 'yellow');
    addTireStack(5.52, -4.12, 2, 'white');
    addTireStack(4.88, -5.92, 2, null);
    addTireStack(5.65, -5.88, 3, 'yellow');
    const leanR = new THREE.Mesh(tireGeo, tireMat);
    leanR.position.set(4.32, 0.42, -4.15);
    leanR.rotation.set(0.15, -0.5, 0.35);
    leanR.castShadow = true;
    scene.add(leanR);

    // Cones
    const coneMat = new THREE.MeshLambertMaterial({ color: 0xc24f0c });
    const whiteBand = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
    [
      [-4.2, -3.2], [4.2, -3.2], [4.2, 2.8],
    ].forEach(([cx, cz]) => {
      const cone = new THREE.Group();
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.74, 10), coneMat);
      body.position.y = 0.37;
      body.castShadow = true;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.155, 0.16, 10), whiteBand);
      band.position.y = 0.43;
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.48), coneMat);
      base.position.y = 0.03;
      cone.add(body, band, base);
      cone.position.set(cx, 0.02, cz);
      scene.add(cone);
      addStaticContactAO(scene, cx, 0.025, cz, 0.75, 0.75, 0.52);
    });

    // Placa de Regras agrupada com postes SEMPRE atrás das bordas (zero texto cortado!)
    const signTex = makeCanvasTexture(768, 384, (ctx, w, h) => {
      ctx.fillStyle = '#0d2238';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ca9a12';
      ctx.lineWidth = 14;
      ctx.strokeRect(12, 12, w - 24, h - 24);
      ctx.fillStyle = '#e5c147';
      ctx.font = 'bold 54px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('MORRO VILA DO SOL', w / 2, 86);
      ctx.fillStyle = '#dce2ea';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText('ATENÇÃO MOTORISTA:', w / 2, 150);
      ctx.fillStyle = '#a3d5f5';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText('• FAROL APAGADO  • PISCA-ALERTA LIGADO', w / 2, 212);
      ctx.fillText('• VIDROS ABAIXADOS  • LUZ INTERNA ACESA', w / 2, 264);
      ctx.fillStyle = '#e08b8b';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText('REDUZA • INSPEÇÃO OBRIGATÓRIA NA CANCELA', w / 2, 330);
    });
    const signGroup = new THREE.Group();
    signGroup.position.set(6.55, 0, -3.2);
    signGroup.rotation.y = -0.35;

    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.25, 0.14), new THREE.MeshLambertMaterial({ map: signTex }));
    signBoard.position.set(0, 3.05, 0);
    signBoard.castShadow = true;

    const poleMetal = new THREE.MeshLambertMaterial({ color: 0x3b4452 });
    const signPole1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.7, 8), poleMetal);
    signPole1.position.set(-1.68, 1.85, -0.15);
    const signPole2 = signPole1.clone();
    signPole2.position.set(1.68, 1.85, -0.15);
    signGroup.add(signBoard, signPole1, signPole2);
    scene.add(signGroup);

    // Placa azul RJ fixada na lateral direita do poste [-5.6, -7] (sem cortar o texto!)
    const rjStreetTex = makeCanvasTexture(320, 128, (ctx, w, h) => {
      ctx.fillStyle = '#172e6e';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 6;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('Ladeira da', 18, 36);
      ctx.font = 'bold 36px sans-serif';
      ctx.fillText('Vila do Sol', 18, 76);
      ctx.font = '16px sans-serif';
      ctx.fillStyle = '#a3c0e8';
      ctx.fillText('RIO DE JANEIRO • CEP 22410', 18, 106);
    });
    const rjBracket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.06), poleMetal);
    rjBracket.position.set(-5.42, 4.35, -6.96);
    const rjSign = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.5, 0.05), new THREE.MeshLambertMaterial({ map: rjStreetTex }));
    rjSign.position.set(-4.68, 4.35, -6.96);
    scene.add(rjBracket, rjSign);
  }

  function createPalmFrondTexture() {
    return makeCanvasTexture(128, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#25421f';
      ctx.fillRect(w / 2 - 3, 0, 6, h);
      for (let y = 14; y < h - 8; y += 11) {
        const taper = Math.sin(((y - 8) / (h - 12)) * Math.PI);
        const len = 10 + taper * 52;
        ctx.fillStyle = y % 22 === 0 ? '#1f4524' : '#2a562d';
        ctx.beginPath();
        ctx.moveTo(w / 2, y);
        ctx.quadraticCurveTo(w / 2 - len * 0.6, y - 5, w / 2 - len, y + 6);
        ctx.lineTo(w / 2, y + 6);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(w / 2, y);
        ctx.quadraticCurveTo(w / 2 + len * 0.6, y - 5, w / 2 + len, y + 6);
        ctx.lineTo(w / 2, y + 6);
        ctx.closePath();
        ctx.fill();
      }
    });
  }

  function buildInstancedGroup(scene, geometry, material, matrices) {
    if (matrices.length === 0) return null;
    const imesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    for (let i = 0; i < matrices.length; i++) imesh.setMatrixAt(i, matrices[i]);
    imesh.instanceMatrix.needsUpdate = true;
    scene.add(imesh);
    return imesh;
  }

  // ===== ENCOSTA DA FAVELA (PROPORÇÃO NATURAL + TEXTURAS DE REBOCO REAL!) =====
  function createPlasterWallTex(baseHex) {
    return makeCanvasTexture(128, 128, (ctx, w, h) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, w, h);
      // Manchas orgânicas de reboco e desgaste
      for (let i = 0; i < 420; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.055)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 6 + Math.random() * 12, 4 + Math.random() * 8);
      }
      // Viga cinza horizontal no topo e base (estrutura real de laje/pilares)
      ctx.fillStyle = 'rgba(70,74,82,0.55)';
      ctx.fillRect(0, 0, w, 6);
      ctx.fillRect(0, h - 6, w, 6);
      ctx.fillRect(0, 0, 5, h);
      ctx.fillRect(w - 5, 0, 5, h);
      // Umidade na base
      const g = ctx.createLinearGradient(0, h * 0.68, 0, h);
      g.addColorStop(0, 'rgba(10,12,14,0)');
      g.addColorStop(1, 'rgba(10,12,14,0.34)');
      ctx.fillStyle = g;
      ctx.fillRect(0, h * 0.68, w, h * 0.32);
    });
  }

  function createChapiscoFoundationTex() {
    return makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#3a3e45';
      ctx.fillRect(0, 0, w, h);
      // Fileiras de blocos de concreto aparente + chapisco rústico
      const rows = 8, cols = 4;
      const bh = h / rows, bw = w / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (bw / 2);
        for (let c = -1; c <= cols; c++) {
          const v = 50 + ((r * 19 + c * 31 + 60) % 24);
          ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
          ctx.fillRect(c * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
        }
      }
      for (let i = 0; i < 2600; i++) {
        const v = 34 + Math.floor(Math.random() * 44);
        ctx.fillStyle = `rgba(${v},${v + 2},${v + 4},0.45)`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      // Pilares laterais de concreto e limo escuro na base
      ctx.fillStyle = 'rgba(88, 94, 104, 0.65)';
      ctx.fillRect(0, 0, 14, h);
      ctx.fillRect(w - 14, 0, 14, h);
      const g = ctx.createLinearGradient(0, h * 0.58, 0, h);
      g.addColorStop(0, 'rgba(12,18,12,0)');
      g.addColorStop(1, 'rgba(10,16,10,0.58)');
      ctx.fillStyle = g;
      ctx.fillRect(0, h * 0.58, w, h * 0.42);
    });
  }

  function createTropicalFoliageTex() {
    return makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      // Folhagem densa em camadas (folhas tropicais, samambaias e arbustos da Mata Atlântica)
      const leafPalette = ['#112615', '#17361d', '#1f4726', '#29592e', '#356b36'];
      for (let i = 0; i < 58; i++) {
        const ang = (i / 58) * Math.PI * 2 + (i % 5) * 0.2;
        const dist = 16 + (i % 7) * 13;
        const lx = w / 2 + Math.cos(ang) * dist * 0.85;
        const ly = h * 0.58 + Math.sin(ang) * dist * 0.68 - (i % 4) * 8;
        const len = 34 + (i % 5) * 11;
        const wid = 13 + (i % 4) * 4;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(ang + Math.PI / 2);
        ctx.fillStyle = leafPalette[i % leafPalette.length];
        ctx.beginPath();
        ctx.moveTo(0, -len * 0.5);
        ctx.quadraticCurveTo(wid, 0, 0, len * 0.5);
        ctx.quadraticCurveTo(-wid, 0, 0, -len * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(72, 128, 68, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, -len * 0.42);
        ctx.lineTo(0, len * 0.42);
        ctx.stroke();
        ctx.restore();
      }
    });
  }

  function createFavelaHillside(scene, brickSet) {
    const chapiscoTex = createChapiscoFoundationTex();
    const zincRoofTex = makeCanvasTexture(128, 128, (ctx, w, h) => {
      for (let x = 0; x < w; x += 8) {
        ctx.fillStyle = x % 16 === 0 ? '#596370' : '#3d4550';
        ctx.fillRect(x, 0, 5, h);
        ctx.fillStyle = '#707b8a';
        ctx.fillRect(x + 5, 0, 3, h);
      }
      // Manchas sutis de ferrugem de telha de zinco
      ctx.fillStyle = 'rgba(120, 62, 28, 0.25)';
      ctx.fillRect(18, 24, 38, 52);
      ctx.fillRect(76, 68, 34, 42);
    });
    const tankRibTex = makeCanvasTexture(64, 128, (ctx, w, h) => {
      ctx.fillStyle = '#0b5e8a';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#0e74a8';
      ctx.fillRect(0, 12, w, 10);
      ctx.fillRect(0, 56, w, 10);
      ctx.fillRect(0, 96, w, 10);
      ctx.fillStyle = '#073f5e';
      ctx.fillRect(0, 0, w, 10);
    });

    const housePalette = [
      new THREE.MeshLambertMaterial({ map: brickSet.colorTex }),
      new THREE.MeshLambertMaterial({ map: createPlasterWallTex('#946e3b') }),
      new THREE.MeshLambertMaterial({ map: createPlasterWallTex('#36556b') }),
      new THREE.MeshLambertMaterial({ map: createPlasterWallTex('#824c54') }),
      new THREE.MeshLambertMaterial({ map: createPlasterWallTex('#45614e') }),
      new THREE.MeshLambertMaterial({ map: createPlasterWallTex('#7c7870') }),
      new THREE.MeshLambertMaterial({ color: 0x9a543c, map: brickSet.colorTex }),
    ];

    const foundationMat = new THREE.MeshLambertMaterial({ map: chapiscoTex });
    const slabMat = new THREE.MeshLambertMaterial({ color: 0x575c65 });
    const roofMat = new THREE.MeshLambertMaterial({ map: zincRoofTex });
    const tankMat = new THREE.MeshLambertMaterial({ map: tankRibTex });
    const dishMat = new THREE.MeshLambertMaterial({ color: 0x9ca6b2 });

    const winMats = [
      new THREE.MeshBasicMaterial({ map: createFramedWindowTex('warm') }),
      new THREE.MeshBasicMaterial({ map: createFramedWindowTex('amber') }),
      new THREE.MeshBasicMaterial({ map: createFramedWindowTex('tv') }),
      new THREE.MeshBasicMaterial({ map: createFramedWindowTex('dark') }),
    ];

    const houseBuckets = housePalette.map(() => []);
    const foundationMatrices = [];
    const slabMatrices = [];
    const tinMatrices = [];
    const winBuckets = [[], [], [], []];
    const tankMatrices = [];
    const dishMatrices = [];

    const dummy = new THREE.Object3D();
    let seed = 42;
    function rand() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }

    for (let zRow = 0; zRow < 9; zRow++) {
      const zBase = -11 - zRow * 7.6;
      const count = 11 + Math.floor(zRow * 0.7);
      for (let i = 0; i < count; i++) {
        const spread = 82 + zRow * 6;
        const x = (i / (count - 1) - 0.5) * spread + (rand() - 0.5) * 4.4;
        const z = zBase + (rand() - 0.5) * 3.8;
        const w = 3.8 + rand() * 3.4;
        const d = 3.6 + rand() * 3.0;

        const localRcx = getRoadCenterX(z);
        if (z > -44 && Math.abs(x - localRcx) < 8.4 + w * 0.44) continue;
        // Mantém áreas livres ao redor da Barbearia, Açaí e Baile (zero sobreposição de casas!)
        if (x < -5.5 && x > -16.5 && z > -21 && z < -8) continue;
        if (x > 5.5 && x < 17.5 && z > -14 && z < -3) continue;
        if (x > 7.0 && x < 19.5 && z > -25.5 && z < -15.5) continue;
        // Pequenas clareiras naturais de mata na encosta para não parecer parede de Lego!
        if (zRow > 2 && rand() < 0.16) continue;

        const minCornerY = Math.min(
          getTerrainHeight(x - w / 2, z - d / 2),
          getTerrainHeight(x + w / 2, z - d / 2),
          getTerrainHeight(x - w / 2, z + d / 2),
          getTerrainHeight(x + w / 2, z + d / 2)
        );
        const maxCornerY = Math.max(
          getTerrainHeight(x - w / 2, z - d / 2),
          getTerrainHeight(x + w / 2, z - d / 2),
          getTerrainHeight(x - w / 2, z + d / 2),
          getTerrainHeight(x + w / 2, z + d / 2)
        );

        const baseY = minCornerY - 0.6;
        const foundationH = Math.max(0.8, maxCornerY - minCornerY + 0.75);
        const upperH = 2.6 + rand() * 3.0;
        const totalH = foundationH + upperH;

        dummy.position.set(x, baseY + foundationH / 2, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(w + 0.08, foundationH, d + 0.08);
        dummy.updateMatrix();
        foundationMatrices.push(dummy.matrix.clone());

        const pIdx = Math.floor(rand() * housePalette.length);
        dummy.position.set(x, baseY + foundationH + upperH / 2, z);
        dummy.scale.set(w, upperH, d);
        dummy.updateMatrix();
        houseBuckets[pIdx].push(dummy.matrix.clone());

        const roofY = baseY + totalH;
        if (rand() > 0.32) {
          dummy.position.set(x, roofY + 0.08, z);
          dummy.scale.set(w + 0.28, 0.16, d + 0.28);
          dummy.updateMatrix();
          slabMatrices.push(dummy.matrix.clone());
        } else {
          dummy.position.set(x, roofY + 0.2, z);
          dummy.rotation.set(0.14, 0, 0);
          dummy.scale.set(w + 0.42, 0.1, d + 0.42);
          dummy.updateMatrix();
          tinMatrices.push(dummy.matrix.clone());
        }

        const cols = Math.max(1, Math.floor(w / 1.8));
        const rows = Math.max(1, Math.floor(upperH / 2.2));
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const isLit = rand() > 0.34;
            const wIdx = isLit ? (rand() > 0.18 ? (rand() > 0.4 ? 0 : 1) : 2) : 3;
            dummy.position.set(
              x - w / 2 + ((c + 0.5) * w) / cols,
              baseY + foundationH + ((r + 0.55) * upperH) / rows,
              z + d / 2 + 0.05
            );
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            winBuckets[wIdx].push(dummy.matrix.clone());
          }
        }

        if (rand() > 0.55) {
          dummy.position.set(x + (rand() - 0.5) * (w * 0.4), roofY + 0.55, z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          tankMatrices.push(dummy.matrix.clone());
        }
        if (rand() > 0.72) {
          dummy.position.set(x - w * 0.25, roofY + 0.45, z + d * 0.25);
          dummy.rotation.set(-0.9, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          dishMatrices.push(dummy.matrix.clone());
        }
      }
    }

    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const winGeo = new THREE.PlaneGeometry(0.68, 0.78);
    const tankGeo = new THREE.CylinderGeometry(0.46, 0.4, 0.85, 8);
    const dishGeo = new THREE.ConeGeometry(0.38, 0.18, 8, 1, true);

    buildInstancedGroup(scene, unitBox, foundationMat, foundationMatrices);
    houseBuckets.forEach((mats, idx) => buildInstancedGroup(scene, unitBox, housePalette[idx], mats));
    buildInstancedGroup(scene, unitBox, slabMat, slabMatrices);
    buildInstancedGroup(scene, unitBox, roofMat, tinMatrices);
    winBuckets.forEach((mats, idx) => buildInstancedGroup(scene, winGeo, winMats[idx], mats));
    buildInstancedGroup(scene, tankGeo, tankMat, tankMatrices);
    buildInstancedGroup(scene, dishGeo, dishMat, dishMatrices);

    // Escadaria comunitária de concreto firme no morro (degraus com base profunda!)
    const stairMat = new THREE.MeshLambertMaterial({ color: 0x52565e });
    const railMetal = new THREE.MeshLambertMaterial({ color: 0x2a313d });
    for (let st = 0; st < 14; st++) {
      const sz = -17.8 - st * 1.1;
      const sx = -9.6 - st * 0.14;
      const sy = getTerrainHeight(sx, sz) + 0.18;
      const step = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.5, 1.15), stairMat);
      step.position.set(sx, sy - 0.56, sz);
      scene.add(step);
      if (st % 4 === 0) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.05, 6), railMetal);
        post.position.set(sx + 0.95, sy + 0.65, sz);
        scene.add(post);
      }
    }

    // Lojinhas comunitárias com arquitetura rica, laje, degraus e fundação de chapisco (ZERO flutuação!)
    const shopFoundMat = new THREE.MeshLambertMaterial({ map: chapiscoTex });

    const barbX = -9.8, barbZ = -13.2;
    const barbY = Math.max(getTerrainHeight(barbX, barbZ), getRoadHeight(barbZ) + 0.18);
    const barbearia = new THREE.Group();
    barbearia.position.set(barbX, barbY, barbZ);
    barbearia.rotation.y = 0.12;
    const barbBase = new THREE.Mesh(new THREE.BoxGeometry(4.5, 4.4, 4.3), shopFoundMat);
    barbBase.position.y = -2.2;
    const barbFacadeTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
      // Reboco grafite urbano em cima + revestimento tijolinho escuro embaixo
      ctx.fillStyle = '#1e2736';
      ctx.fillRect(0, 0, w, h * 0.65);
      ctx.fillStyle = '#2d3748';
      ctx.fillRect(0, h * 0.63, w, 8);
      ctx.fillStyle = '#3b2820';
      ctx.fillRect(0, h * 0.66, w, h * 0.34);
      for (let y = Math.floor(h * 0.68); y < h; y += 16) {
        for (let x = (y % 32 === 0 ? 0 : -16); x < w; x += 34) {
          ctx.fillStyle = '#52362a';
          ctx.fillRect(x + 2, y + 2, 30, 12);
        }
      }
      // Faixas decorativas barber nas quinas
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, 16, w, 5);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(0, 24, w, 4);
    });
    const barbBody = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 3.3, 4.2),
      new THREE.MeshStandardMaterial({ map: barbFacadeTex, roughness: 0.82 })
    );
    barbBody.position.y = 1.65;
    const barbSlab = new THREE.Mesh(new THREE.BoxGeometry(4.85, 0.18, 4.65), slabMat);
    barbSlab.position.y = 3.38;
    // Mureta de tijolos na laje da Barbearia
    const barbParapet = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.65, 4.5), new THREE.MeshLambertMaterial({ map: brickSet.colorTex }));
    barbParapet.position.y = 3.78;
    const barbStep1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.4, 3.6), slabMat);
    barbStep1.position.set(2.45, -0.62, 0);
    const barbWinTex = makeCanvasTexture(256, 160, (ctx, w, h) => {
      ctx.fillStyle = '#171c26';
      ctx.fillRect(0, 0, w, h);
      const wg = ctx.createLinearGradient(0, 10, 0, h - 10);
      wg.addColorStop(0, '#fff3c4');
      wg.addColorStop(1, '#d9a05b');
      ctx.fillStyle = wg;
      ctx.fillRect(10, 10, w - 20, h - 20);
      // 2 Espelhos com LED neon azul + cadeiras de barbeiro + bancada
      [30, 144].forEach((mx) => {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 4;
        ctx.strokeRect(mx, 20, 68, 72);
        ctx.fillStyle = '#bae6fd';
        ctx.fillRect(mx + 3, 23, 62, 66);
        // Cadeira de barbeiro preta e cromada
        ctx.fillStyle = '#111827';
        ctx.fillRect(mx + 16, 98, 36, 32);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(mx + 30, 130, 8, 16);
      });
      // Esquadria de vidro temperado
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(w / 2 - 3, 8, 6, h - 16);
    });
    const barbWin = new THREE.Mesh(new THREE.PlaneGeometry(2.65, 1.65), new THREE.MeshBasicMaterial({ map: barbWinTex }));
    barbWin.position.set(2.22, 1.42, 0);
    barbWin.rotation.y = Math.PI / 2;
    // Ar-condicionado split externo na lateral
    const barbAC = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.44, 0.64), new THREE.MeshLambertMaterial({ color: 0xcbd5e1 }));
    barbAC.position.set(2.32, 2.35, -1.55);
    const barbSignTex = makeCanvasTexture(384, 80, (ctx, w, h) => {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 30px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BARBEARIA DO CRIA', w / 2, 50);
    });
    const barbSign = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.68, 3.85), new THREE.MeshBasicMaterial({ map: barbSignTex }));
    barbSign.position.set(2.28, 2.82, 0);
    const bpTex = makeCanvasTexture(64, 128, (ctx, w, h) => {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 14;
      for (let y = -64; y < 192; y += 44) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y + 44);
        ctx.stroke();
      }
      ctx.strokeStyle = '#2563eb';
      for (let y = -42; y < 192; y += 44) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y + 44);
        ctx.stroke();
      }
    });
    barberPole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.72, 12), new THREE.MeshBasicMaterial({ map: bpTex }));
    barberPole.position.set(2.38, 1.72, 1.65);
    const bpCapTop = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 }));
    bpCapTop.position.set(2.38, 2.1, 1.65);
    const bpCapBot = bpCapTop.clone();
    bpCapBot.position.y = 1.34;
    barbearia.add(barbBase, barbBody, barbSlab, barbParapet, barbStep1, barbWin, barbAC, barbSign, barberPole, bpCapTop, bpCapBot);
    scene.add(barbearia);
    addHaloSprite(scene, barbX + 2.5, barbY + 1.8, barbZ, 3.0, 0x7dd3fc, 0.34);

    // AÇAÍ DO MORRO em z = -8.4 com fachada ripada de madeira + azulejo roxo + laje + balcão iluminado!
    const acaiX = 10.2, acaiZ = -8.4;
    const acaiY = Math.max(getTerrainHeight(acaiX, acaiZ), getRoadHeight(acaiZ) + 0.18);
    const acai = new THREE.Group();
    acai.position.set(acaiX, acaiY, acaiZ);
    acai.rotation.y = -0.18;
    const acaiBase = new THREE.Mesh(new THREE.BoxGeometry(4.2, 4.4, 4.2), shopFoundMat);
    acaiBase.position.y = -2.2;
    const acaiFacadeTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
      // Painel superior de madeira ripada quente + base de pastilhas roxo-açaí!
      for (let x = 0; x < w; x += 12) {
        ctx.fillStyle = x % 24 === 0 ? '#5c3820' : '#472a17';
        ctx.fillRect(x, 0, 10, h * 0.62);
        ctx.fillStyle = '#261409';
        ctx.fillRect(x + 10, 0, 2, h * 0.62);
      }
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, h * 0.61, w, 6);
      ctx.fillStyle = '#3b1363';
      ctx.fillRect(0, h * 0.64, w, h * 0.36);
      ctx.strokeStyle = 'rgba(216, 180, 254, 0.18)';
      ctx.lineWidth = 2;
      for (let y = Math.floor(h * 0.64); y < h; y += 18) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
      for (let x = 0; x < w; x += 18) {
        ctx.beginPath(); ctx.moveTo(x, h * 0.64); ctx.lineTo(x, h); ctx.stroke();
      }
    });
    const acaiBody = new THREE.Mesh(
      new THREE.BoxGeometry(4.0, 3.15, 4.0),
      new THREE.MeshStandardMaterial({ map: acaiFacadeTex, roughness: 0.78 })
    );
    acaiBody.position.y = 1.58;
    const acaiSlab = new THREE.Mesh(new THREE.BoxGeometry(4.45, 0.18, 4.45), slabMat);
    acaiSlab.position.y = 3.24;
    const acaiParapet = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.58, 4.3), new THREE.MeshLambertMaterial({ map: brickSet.colorTex }));
    acaiParapet.position.y = 3.62;
    const acaiLanding = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.5, 3.6), slabMat);
    acaiLanding.position.set(-2.35, -0.68, 0);
    const acaiWinTex = makeCanvasTexture(256, 160, (ctx, w, h) => {
      const ag = ctx.createLinearGradient(0, 0, 0, h);
      ag.addColorStop(0, '#4c1d95');
      ag.addColorStop(0.6, '#6b21a8');
      ag.addColorStop(1, '#2e1065');
      ctx.fillStyle = ag;
      ctx.fillRect(0, 0, w, h);
      // Painel luminoso de preços + potes de cobertura e copos de açaí no balcão!
      ctx.fillStyle = '#1e1b4b';
      ctx.fillRect(14, 14, w - 28, 66);
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 21px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('COPO 500ML • R$ 14', w / 2, 42);
      ctx.fillStyle = '#f3e8ff';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('NINHO • PAÇOCA • MORANGO', w / 2, 68);
      // Balcão inox + potes coloridos de toppings
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(10, 122, w - 20, 28);
      ['#fef08a', '#f8fafc', '#d97706', '#ef4444', '#581c87'].forEach((tc, ti) => {
        ctx.fillStyle = tc;
        ctx.fillRect(26 + ti * 42, 96, 28, 26);
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2;
        ctx.strokeRect(26 + ti * 42, 96, 28, 26);
      });
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, w - 8, h - 8);
    });
    const acaiWin = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 1.48), new THREE.MeshBasicMaterial({ map: acaiWinTex }));
    acaiWin.position.set(-2.02, 1.42, 0);
    acaiWin.rotation.y = -Math.PI / 2;
    const acaiCounterLedge = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 2.7), new THREE.MeshLambertMaterial({ color: 0xfacc15 }));
    acaiCounterLedge.position.set(-2.14, 0.72, 0);
    const acaiAwningTex = makeCanvasTexture(128, 64, (ctx, w, h) => {
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#7e22ce' : '#facc15';
        ctx.fillRect(i * 16, 0, 16, h);
      }
    });
    const acaiAwning = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 0.08, 3.6),
      new THREE.MeshStandardMaterial({ map: acaiAwningTex, roughness: 0.7 })
    );
    acaiAwning.position.set(-2.45, 2.32, 0);
    acaiAwning.rotation.z = 0.25;
    const acaiSignTex = makeCanvasTexture(384, 80, (ctx, w, h) => {
      ctx.fillStyle = '#2e1065';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 32px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('AÇAÍ DO MORRO', w / 2, 52);
    });
    const acaiSign = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.65, 3.55), new THREE.MeshBasicMaterial({ map: acaiSignTex }));
    acaiSign.position.set(-2.08, 2.78, 0);
    acai.add(acaiBase, acaiBody, acaiSlab, acaiParapet, acaiLanding, acaiWin, acaiCounterLedge, acaiAwning, acaiSign);
    scene.add(acai);
    addHaloSprite(scene, acaiX - 2.3, acaiY + 2.0, acaiZ, 3.2, 0xd8b4fe, 0.38);

    // Zona de exclusão de vegetação ao redor de construções/palcos (impede árvores e folhas dentro do Baile, Quadra, Barbearia e Açaí!)
    function isInLandmarkExclusion(x, z, pad = 2.0) {
      // Baile da Vila (centro 13.0, -20.5, rotacionado -0.62, deck 9.6x6.6)
      if (x > 5.0 - pad && x < 21.0 + pad && z > -28.0 - pad && z < -13.0 + pad) return true;
      // Quadra Poliesportiva (centro -19.5, -24.5, deck 11.5x7.2)
      if (x > -27.5 - pad && x < -11.5 + pad && z > -30.5 - pad && z < -18.0 + pad) return true;
      // Barbearia do Cria (-9.8, -13.2)
      if (x > -13.8 - pad && x < -5.8 + pad && z > -17.2 - pad && z < -9.2 + pad) return true;
      // Açaí do Morro (10.2, -8.4)
      if (x > 6.2 - pad && x < 14.2 + pad && z > -12.4 - pad && z < -4.4 + pad) return true;
      return false;
    }

    // Vegetação tropical orgânica (planos cruzados com folhas recortadas em alphaTest — fora das áreas úteis!)
    const foliageTex = createTropicalFoliageTex();
    const foliageMat = new THREE.MeshLambertMaterial({
      map: foliageTex,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
    });
    const bushPlaneGeo = new THREE.PlaneGeometry(1.75, 1.45);
    const bushCrossMatrices = [];
    for (let b = 0; b < 54; b++) {
      const bx = (rand() - 0.5) * 66;
      const bz = -7 - rand() * 56;
      if (Math.abs(bx - getRoadCenterX(bz)) < 8.7) continue;
      if (isInLandmarkExclusion(bx, bz, 1.8)) continue;
      const by = getTerrainHeight(bx, bz);
      const sc = 0.85 + rand() * 1.25;
      const baseRot = rand() * Math.PI;
      for (let p = 0; p < 2; p++) {
        dummy.position.set(bx, by + sc * 0.52, bz);
        dummy.rotation.set((rand() - 0.5) * 0.18, baseRot + p * (Math.PI / 2), 0);
        dummy.scale.set(sc * 1.15, sc, sc);
        dummy.updateMatrix();
        bushCrossMatrices.push(dummy.matrix.clone());
      }
    }
    buildInstancedGroup(scene, bushPlaneGeo, foliageMat, bushCrossMatrices);

    // Quadra poliesportiva comunitária iluminada no lado esquerdo do morro (equilibra o Baile!)
    const qx = -19.5;
    const qz = -24.5;
    const qy = Math.max(getTerrainHeight(qx, qz) + 0.4, 2.6);
    const quadra = new THREE.Group();
    quadra.position.set(qx, qy, qz);
    quadra.rotation.y = 0.42;
    const courtTex = makeCanvasTexture(256, 160, (ctx, w, h) => {
      ctx.fillStyle = '#1e3a5f';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 4;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.beginPath();
      ctx.moveTo(w / 2, 10);
      ctx.lineTo(w / 2, h - 10);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 22, 0, Math.PI * 2);
      ctx.stroke();
    });
    const courtSlab = new THREE.Mesh(
      new THREE.BoxGeometry(11.5, 0.8, 7.2),
      new THREE.MeshLambertMaterial({ map: courtTex })
    );
    courtSlab.position.y = -0.4;
    const courtStiltMat = new THREE.MeshLambertMaterial({ color: 0x262933 });
    [[-5.0, -2.9], [5.0, -2.9], [-5.0, 2.9], [5.0, 2.9]].forEach(([sx, sz]) => {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.65, 8.5, 0.65), courtStiltMat);
      st.position.set(sx, -4.65, sz);
      quadra.add(st);
    });
    // Traves + refletores altos da quadra
    const goalMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    [-5.1, 5.1].forEach((gx) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 2.2), goalMat);
      post.position.set(gx, 0.7, 0);
      quadra.add(post);
    });
    [[-5.2, -3.2], [5.2, -3.2]].forEach(([lx, lz]) => {
      const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.6, 6), courtStiltMat);
      fp.position.set(lx, 2.3, lz);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.25, 0.2), new THREE.MeshBasicMaterial({ color: 0xe0f2fe }));
      lamp.position.set(lx, 4.6, lz);
      quadra.add(fp, lamp);
      addHaloSprite(quadra, lx, 4.5, lz, 4.2, 0xbfe6ff, 0.55);
    });
    quadra.add(courtSlab);
    scene.add(quadra);

    // Torre de telecomunicações no cume da comunidade com luz vermelha piscante!
    const towerX = 4.0;
    const towerZ = -70.0;
    const towerY = getTerrainHeight(towerX, towerZ);
    const towerMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 1.15, 22, 4), towerMat);
    tower.position.set(towerX, towerY + 10.5, towerZ);
    const tBeaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444, fog: false });
    beaconMats.push(tBeaconMat);
    const tBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 6), tBeaconMat);
    tBeacon.position.set(towerX, towerY + 21.8, towerZ);
    scene.add(tower, tBeacon);
    addHaloSprite(scene, towerX, towerY + 21.8, towerZ, 3.6, 0xff2b2b, 0.5);

    // Luzinhas dos becos com Halo Sprite
    const alleyMatrices = [];
    for (let i = 0; i < 12; i++) {
      const lz = -16 - i * 4.2;
      const rcx = getRoadCenterX(lz);
      const lx = rcx + (i % 2 === 0 ? -5.8 : 5.8);
      const ly = getRoadHeight(lz) + 4.4;
      dummy.position.set(lx, ly, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      alleyMatrices.push(dummy.matrix.clone());
      addHaloSprite(scene, lx, ly, lz, 2.2, 0xffcc70, 0.4);
    }
    buildInstancedGroup(
      scene,
      new THREE.SphereGeometry(0.16, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xffdf99 }),
      alleyMatrices
    );

    // Palmeiras com folhas recortadas arqueadas (MeshLambertMaterial)
    const palmFrondTex = createPalmFrondTexture();
    const frondGeo = new THREE.PlaneGeometry(0.95, 3.2, 1, 4);
    const fPos = frondGeo.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      const t = (fPos.getY(i) + 1.6) / 3.2;
      fPos.setZ(i, -Math.pow(t, 1.8) * 1.15);
    }
    frondGeo.computeVertexNormals();
    frondGeo.translate(0, 1.5, 0);
    const frondMat = new THREE.MeshLambertMaterial({ map: palmFrondTex, alphaTest: 0.42, side: THREE.DoubleSide });

    const trunkMatrices = [];
    const frondMatrices = [];
    const palmCoords = [
      [-14.6, -10.8], [-13.4, 13.5], [15.8, -9.5], [14.2, 14.5],
      [-10.2, -29.5], [22.4, -22.8], [-20.5, -36], [18.5, -36],
    ];
    palmCoords.forEach(([tx, tz], idx) => {
      const ty = getTerrainHeight(tx, tz) - 0.15;
      const lean = ((idx % 3) - 1) * 0.08;
      for (let s = 0; s < 5; s++) {
        const sc = 1.0 - s * 0.08;
        dummy.position.set(tx + lean * s * s * 0.15, ty + 0.65 + s * 1.25, tz);
        dummy.rotation.set(0, 0, -lean * s * 0.25);
        dummy.scale.set(sc, 1, sc);
        dummy.updateMatrix();
        trunkMatrices.push(dummy.matrix.clone());
      }
      const crownX = tx + lean * 16 * 0.15;
      const crownY = ty + 6.45;
      for (let f = 0; f < 9; f++) {
        const angle = (f * Math.PI * 2) / 9 + (idx % 2) * 0.2;
        dummy.position.set(crownX, crownY, tz);
        dummy.rotation.set(0, angle, 0);
        dummy.rotateX(0.95 + (f % 2) * 0.24);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        frondMatrices.push(dummy.matrix.clone());
      }
    });
    buildInstancedGroup(scene, new THREE.CylinderGeometry(0.18, 0.25, 1.38, 7), new THREE.MeshLambertMaterial({ color: 0x3b2c22 }), trunkMatrices);
    buildInstancedGroup(scene, frondGeo, frondMat, frondMatrices);

    // Árvores frondosas escuras nas encostas
    const canopyMatrices = [];
    const treeTrunkMatrices = [];
    for (let i = 0; i < 38; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tz = -10 - rand() * 58;
      const rcx = getRoadCenterX(tz);
      const tx = rcx + side * (7.2 + rand() * 34);
      if (isInLandmarkExclusion(tx, tz, 3.2)) continue;
      const ty = getTerrainHeight(tx, tz);
      const hScale = 0.8 + rand() * 1.1;

      dummy.position.set(tx, ty + 1.1 * hScale, tz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(0.9, hScale, 0.9);
      dummy.updateMatrix();
      treeTrunkMatrices.push(dummy.matrix.clone());

      dummy.position.set(tx, ty + 2.8 * hScale, tz);
      dummy.rotation.set(rand() * 0.4, rand() * Math.PI, rand() * 0.4);
      dummy.scale.set(1.25 + rand() * 0.85, 1.0 + rand() * 0.65, 1.25 + rand() * 0.85);
      dummy.updateMatrix();
      canopyMatrices.push(dummy.matrix.clone());
    }
    const canopyTex = makeCanvasTexture(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#18301c';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 650; i++) {
        ctx.fillStyle = i % 3 === 0 ? '#274d2c' : i % 2 === 0 ? '#1e3c22' : '#102113';
        ctx.beginPath();
        ctx.arc(Math.random() * w, Math.random() * h, 3 + Math.random() * 6, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    buildInstancedGroup(scene, new THREE.CylinderGeometry(0.18, 0.28, 2.4, 6), new THREE.MeshLambertMaterial({ color: 0x2e231c }), treeTrunkMatrices);
    buildInstancedGroup(scene, new THREE.IcosahedronGeometry(1.55, 1), new THREE.MeshLambertMaterial({ map: canopyTex }), canopyMatrices);
  }

  function createStreetLightsAndWires(scene) {
    const poleMat = new THREE.MeshLambertMaterial({ color: 0x454d59 });
    const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xfff0c8 });
    const wireMat = new THREE.LineBasicMaterial({ color: 0x0b0e14 });

    const coneAlphaTex = makeCanvasTexture(
      16,
      64,
      (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0.0, 'rgb(200,200,200)');
        g.addColorStop(0.55, 'rgb(65,65,65)');
        g.addColorStop(1.0, 'rgb(0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      },
      false
    );
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xffd584,
      alphaMap: coneAlphaTex,
      transparent: true,
      opacity: 0.055,
      depthWrite: false,
      side: THREE.FrontSide,
      blending: THREE.AdditiveBlending,
    });

    const poleCoords = [
      [-5.6, 12, 1], [-5.6, -7, 1], [5.6, 12, -1], [5.6, -7, -1],
    ];

    poleCoords.forEach(([px, pz, dir], idx) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 6.6, 8), poleMat);
      pole.position.set(px, 3.3, pz);
      pole.castShadow = true;
      scene.add(pole);

      if (idx === 1) {
        const trans = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.72, 10), new THREE.MeshLambertMaterial({ color: 0x2a323e }));
        trans.position.set(px, 4.7, pz + 0.32);
        scene.add(trans);
      }
      // Caixas de medição e rolo de cabo telecom bem colado no poste!
      const eBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.14), new THREE.MeshLambertMaterial({ color: 0x334155 }));
      eBox.position.set(px, 2.35, pz + 0.14);
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 6, 12), new THREE.MeshLambertMaterial({ color: 0x111317 }));
      coil.position.set(px + dir * 0.13, 3.65, pz);
      coil.rotation.y = Math.PI / 2;
      scene.add(eBox, coil);

      // Mariposas sutis orbitando as lâmpadas quentes!
      const lx = px + dir * 1.42;
      const mothGeo = new THREE.BoxGeometry(0.045, 0.018, 0.045);
      const mothMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
      for (let m = 0; m < 2; m++) {
        const moth = new THREE.Mesh(mothGeo, mothMat);
        scene.add(moth);
        streetMoths.push({ mesh: moth, cx: lx, cy: 6.18, cz: pz, r: 0.32 + m * 0.18, spd: 2.2 + m * 1.1, phase: idx * 1.7 + m * 2.5 });
      }

      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.09, 0.09), poleMat);
      arm.position.set(px + dir * 0.76, 6.42, pz);
      arm.rotation.z = dir * 0.1;
      scene.add(arm);

      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.26), lampGlowMat);
      lamp.position.set(px + dir * 1.42, 6.36, pz);
      scene.add(lamp);

      // Halo Sprite gaussiano (glow realista sem Bloom offscreen!)
      addHaloSprite(scene, px + dir * 1.42, 6.28, pz, 4.0, 0xffd68e, 0.52);

      // Poça de luz quente de vapor de sódio no asfalto/calçada sob cada poste!
      addGroundLightPool(scene, px + dir * 2.1, 0.03, pz, 9.2, 8.6, 0xffcb7d, 0.26);

      const lightCone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 6.1, 12, 1, true), coneMat);
      lightCone.position.set(px + dir * 1.42, 3.25, pz);
      scene.add(lightCone);
    });

    const wirePairs = [
      [new THREE.Vector3(-5.6, 5.7, 12), new THREE.Vector3(-5.6, 5.7, -7)],
      [new THREE.Vector3(-5.6, 5.45, 12), new THREE.Vector3(-5.6, 5.45, -7)],
      [new THREE.Vector3(5.6, 5.7, 12), new THREE.Vector3(5.6, 5.7, -7)],
      [new THREE.Vector3(5.6, 5.45, 12), new THREE.Vector3(5.6, 5.45, -7)],
      [new THREE.Vector3(-5.6, 5.6, -7), new THREE.Vector3(5.6, 5.6, -7)],
      [new THREE.Vector3(-5.6, 5.3, 12), new THREE.Vector3(5.6, 5.3, 12)],
    ];
    const segPoints = [];
    wirePairs.forEach(([a, b]) => {
      const mid = a.clone().lerp(b, 0.5);
      mid.y -= 0.48;
      const pts = new THREE.QuadraticBezierCurve3(a, mid, b).getPoints(12);
      for (let i = 0; i < pts.length - 1; i++) segPoints.push(pts[i], pts[i + 1]);
    });
    scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(segPoints), wireMat));

    // Par de tênis pendurado no fio atravessando a rua (toque clássico carioca!)
    const shoeHang = new THREE.Group();
    shoeHang.position.set(1.2, 5.12, -7.0);
    const laceMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    const snkMat = new THREE.MeshLambertMaterial({ color: 0xf1f5f9 });
    const laceL = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.34, 4), laceMat);
    laceL.position.set(-0.06, -0.17, 0);
    const laceR = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.24, 4), laceMat);
    laceR.position.set(0.07, -0.12, 0);
    const snkL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.24), snkMat);
    snkL.position.set(-0.07, -0.35, 0);
    snkL.rotation.z = 0.28;
    const snkR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.24), snkMat);
    snkR.position.set(0.08, -0.25, 0);
    snkR.rotation.z = -0.24;
    shoeHang.add(laceL, laceR, snkL, snkR);
    scene.add(shoeHang);
  }

  function createBaileFunkArea(scene) {
    // Palco / Laje do Baile Funk na encosta direita da comunidade (bem visível da guarita!)
    const bx = 13.0;
    const bz = -20.5;
    const by = Math.max(getTerrainHeight(bx, bz) + 0.6, 2.2);

    const baile = new THREE.Group();
    baile.position.set(bx, by, bz);
    baile.rotation.y = -0.62;

    // Laje de concreto + pilares descendo até dentro do morro (zero efeito flutuante!)
    const concreteMat = new THREE.MeshLambertMaterial({ color: 0x2d313b });
    const darkConcMat = new THREE.MeshLambertMaterial({ color: 0x1c1f26 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.9, 6.6), concreteMat);
    deck.position.set(0, -0.45, 0);
    baile.add(deck);
    [[-4.2, -2.7], [4.2, -2.7], [-4.2, 2.7], [4.2, 2.7]].forEach(([px, pz]) => {
      const stilt = new THREE.Mesh(new THREE.BoxGeometry(0.65, 8.5, 0.65), darkConcMat);
      stilt.position.set(px, -4.7, pz);
      baile.add(stilt);
    });

    // Guarda-corpo frontal + mureta baixa lateral
    const railMat = new THREE.MeshLambertMaterial({ color: 0x3b4252 });
    const frontRailTop = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.08, 0.08), railMat);
    frontRailTop.position.set(0, 0.92, 3.22);
    const frontRailMid = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.06, 0.06), railMat);
    frontRailMid.position.set(0, 0.48, 3.22);
    baile.add(frontRailTop, frontRailMid);
    for (let rx = -4.5; rx <= 4.5; rx += 1.5) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.96, 0.08), railMat);
      post.position.set(rx, 0.48, 3.22);
      baile.add(post);
    }

    // Estrutura metálica (truss) do palco
    const trussMat = new THREE.MeshLambertMaterial({ color: 0x1e222b });
    [[-4.3, -2.7], [4.3, -2.7], [-4.3, 2.7], [4.3, 2.7]].forEach(([px, pz]) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.4, 0.2), trussMat);
      p.position.set(px, 2.2, pz);
      baile.add(p);
    });
    const topBarBack = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.22, 0.22), trussMat);
    topBarBack.position.set(0, 4.35, -2.7);
    const topBarFront = topBarBack.clone();
    topBarFront.position.z = 2.7;
    const sideBarL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 5.6), trussMat);
    sideBarL.position.set(-4.3, 4.35, 0);
    const sideBarR = sideBarL.clone();
    sideBarR.position.x = 4.3;
    baile.add(topBarBack, topBarFront, sideBarL, sideBarR);

    // Paredão de Som com textura de tela metálica + cones escuros + anéis LED neon!
    const grilleTex = makeCanvasTexture(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#0e1015';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1d222c';
      for (let y = 4; y < h; y += 8) {
        for (let x = 4; x < w; x += 8) {
          ctx.fillRect(x, y, 3, 3);
        }
      }
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, w - 4, h - 4);
    });
    const boxMat = new THREE.MeshStandardMaterial({ map: grilleTex, roughness: 0.78, metalness: 0.25 });
    const wall = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.9, 1.15), boxMat);
    wall.position.set(0, 1.45, -2.1);
    baile.add(wall);
    // Torres laterais de cornetas / tweeters
    [-3.55, 3.55].forEach((tx) => {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.55, 0.95), boxMat);
      tower.position.set(tx, 1.28, -2.0);
      baile.add(tower);
    });

    const wooferColors = [0xff2fd2, 0x00e5ff, 0xfacc15];
    const coneDarkMat = new THREE.MeshStandardMaterial({ color: 0x090a0d, roughness: 0.9 });
    for (let row = 0; row < 2; row++) {
      for (let col = -2; col <= 2; col++) {
        const wx = col * 1.1;
        const wy = 0.85 + row * 1.2;
        const wooferDisk = new THREE.Mesh(new THREE.CircleGeometry(0.38, 16), coneDarkMat);
        wooferDisk.position.set(wx, wy, -1.51);
        const cap = new THREE.Mesh(
          new THREE.CircleGeometry(0.11, 12),
          new THREE.MeshBasicMaterial({ color: 0x2a2f3a })
        );
        cap.position.set(wx, wy, -1.505);
        const ringMat = new THREE.MeshBasicMaterial({ color: wooferColors[(row + col + 6) % wooferColors.length] });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.045, 8, 18), ringMat);
        ring.position.set(wx, wy, -1.495);
        baile.add(wooferDisk, cap, ring);
        baileWoofers.push(ring);
      }
    }

    // Cabine do DJ + pick-ups + DJ animado!
    const djBooth = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 1.05, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x151822, roughness: 0.55 })
    );
    djBooth.position.set(0, 0.52, -0.55);
    const djNeonStrip = new THREE.Mesh(
      new THREE.BoxGeometry(2.48, 0.08, 0.04),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff })
    );
    djNeonStrip.position.set(0, 0.95, -0.09);
    const djNeonStrip2 = new THREE.Mesh(
      new THREE.BoxGeometry(2.48, 0.06, 0.04),
      new THREE.MeshBasicMaterial({ color: 0xff2fd2 })
    );
    djNeonStrip2.position.set(0, 0.22, -0.09);
    baile.add(djBooth, djNeonStrip, djNeonStrip2);

    // DJ atrás da cabine + multidão de 10 NPCs anatômicos (tronco arredondado, pernas separadas, tênis, bonés e celulares filmando!)
    baileDancers.length = 0;
    const djGroup = new THREE.Group();
    djGroup.position.set(0, 1.05, -1.1);
    const djSkin = new THREE.MeshLambertMaterial({ color: 0x8d5524 });
    const djShirt = new THREE.MeshLambertMaterial({ color: 0xf43f5e });
    const djBody = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.52, 10), djShirt);
    djBody.scale.set(1.16, 1, 0.74);
    djBody.position.y = 0.28;
    const djShoulders = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), djShirt);
    djShoulders.scale.set(1.18, 0.45, 0.72);
    djShoulders.position.y = 0.51;
    const djHead = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 9), djSkin);
    djHead.scale.set(0.92, 1.08, 0.96);
    djHead.position.y = 0.72;
    const djCap = new THREE.Mesh(new THREE.SphereGeometry(0.129, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.46), new THREE.MeshLambertMaterial({ color: 0x111827 }));
    djCap.position.y = 0.75;
    const djPhones = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.024, 6, 12, Math.PI), new THREE.MeshBasicMaterial({ color: 0x00e5ff }));
    djPhones.position.y = 0.74;
    const djArmL = new THREE.Group();
    djArmL.position.set(-0.23, 0.5, 0);
    const djSleeveL = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.18, 7), djShirt);
    djSleeveL.position.y = 0.08;
    const djArmLMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.03, 0.36, 7), djSkin);
    djArmLMesh.position.y = 0.22;
    djArmL.add(djSleeveL, djArmLMesh);
    const djArmR = new THREE.Group();
    djArmR.position.set(0.23, 0.5, 0);
    const djSleeveR = djSleeveL.clone();
    const djArmRMesh = djArmLMesh.clone();
    djArmR.add(djSleeveR, djArmRMesh);
    djGroup.add(djBody, djShoulders, djHead, djCap, djPhones, djArmL, djArmR);
    baile.add(djGroup);
    baileDancers.push({ group: djGroup, armL: djArmL, armR: djArmR, baseY: 1.05, phase: 0, amp: 0.09, sway: 0.14 });

    const crowdColors = [0xff2fd2, 0x38bdf8, 0xfacc15, 0x22c55e, 0xe2e8f0, 0xf97316, 0xa855f7, 0xf43f5e];
    const crowdSpots = [
      [-3.1, 0.9], [-2.0, 1.3], [-0.9, 1.8], [0.2, 1.4], [1.3, 1.9],
      [2.4, 1.1], [3.3, 1.7], [-2.6, 2.3], [0.8, 2.5], [-1.1, 0.8],
    ];
    const dancerPantsMat = new THREE.MeshLambertMaterial({ color: 0x181c26 });
    const dancerShoeMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
    const dancerHairMat = new THREE.MeshLambertMaterial({ color: 0x111318 });
    const phoneGlowMat = new THREE.MeshBasicMaterial({ color: 0xbae6fd });
    crowdSpots.forEach(([cx, cz], idx) => {
      const d = new THREE.Group();
      const shirtMat = new THREE.MeshLambertMaterial({ color: crowdColors[idx % crowdColors.length] });
      const skinMat = new THREE.MeshLambertMaterial({ color: idx % 3 === 0 ? 0x6b3e26 : idx % 2 === 0 ? 0x8d5524 : 0xc68642 });

      // Duas pernas separadas + tênis brancos!
      [-0.085, 0.085].forEach((lx) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.048, 0.66, 8), dancerPantsMat);
        leg.position.set(lx, 0.37, 0);
        const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.055, 0.18), dancerShoeMat);
        shoe.position.set(lx, 0.03, 0.03);
        d.add(leg, shoe);
      });

      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.145, 0.54, 10), shirtMat);
      torso.scale.set(1.14, 1, 0.72);
      torso.position.y = 0.96;
      const shCap = new THREE.Mesh(new THREE.SphereGeometry(0.175, 9, 7), shirtMat);
      shCap.scale.set(1.16, 0.45, 0.72);
      shCap.position.y = 1.2;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.118, 10, 8), skinMat);
      head.scale.set(0.92, 1.07, 0.96);
      head.position.y = 1.42;
      const capOrHair = new THREE.Mesh(
        new THREE.SphereGeometry(0.122, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.46),
        idx % 2 === 0 ? dancerHairMat : shirtMat
      );
      capOrHair.position.y = 1.46;

      // Braços com manga curta + antebraço (3 dançarinos filmando com celular aceso!)
      const armLPiv = new THREE.Group();
      armLPiv.position.set(-0.2, 1.2, 0);
      const slL = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.16, 7), shirtMat);
      slL.position.y = 0.07;
      const aL = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.36, 7), skinMat);
      aL.position.y = 0.22;
      armLPiv.add(slL, aL);

      const armRPiv = new THREE.Group();
      armRPiv.position.set(0.2, 1.2, 0);
      const slR = slL.clone();
      const aR = aL.clone();
      armRPiv.add(slR, aR);
      if (idx % 3 === 1) {
        const cell = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.095, 0.012), phoneGlowMat);
        cell.position.set(0, 0.42, 0.02);
        armRPiv.add(cell);
      }

      d.add(torso, shCap, head, capOrHair, armLPiv, armRPiv);
      d.position.set(cx, 0, cz);
      d.rotation.y = Math.PI + (Math.random() - 0.5) * 0.9;
      baile.add(d);
      baileDancers.push({
        group: d,
        armL: armLPiv,
        armR: armRPiv,
        baseY: 0,
        phase: idx * 0.75,
        amp: 0.09 + (idx % 3) * 0.03,
        sway: 0.14 + (idx % 2) * 0.08,
      });
    });

    // Faixa luminosa "BAILE DA VILA • RJ" montada NA FRENTE da barra superior (zero corte!)
    const signTex = makeCanvasTexture(640, 112, (ctx, w, h) => {
      ctx.fillStyle = '#0a0414';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ff2fd2';
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#00f0ff';
      ctx.font = 'bold 52px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BAILE DA VILA • RJ', w / 2, 74);
    });
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(6.8, 1.18),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    signMesh.position.set(0, 4.42, 2.86);
    baile.add(signMesh);

    // Lâmpadas coloridas RGB ao longo da barra frontal abaixo da placa
    const bulbPalette = [0xff2fd2, 0x00e5ff, 0xfacc15, 0xa855f7, 0x22c55e, 0xff4d4d];
    for (let i = 0; i < 9; i++) {
      const lx = -3.8 + i * 0.95;
      const c = bulbPalette[i % bulbPalette.length];
      const mat = new THREE.MeshBasicMaterial({ color: c });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), mat);
      bulb.position.set(lx, 3.72, 2.7);
      baile.add(bulb);
      const halo = addHaloSprite(baile, lx, 3.72, 2.7, 1.65, c, 0.72);
      baileBulbs.push({ mesh: bulb, halo, baseColor: c, phase: i * 0.85 });
    }

    // Feixes volumétricos SUAVES com gradiente alpha (zero octógono duro no céu!)
    const beamAlphaTex = makeCanvasTexture(
      32,
      128,
      (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0.0, 'rgb(255,255,255)');
        g.addColorStop(0.32, 'rgb(145,145,145)');
        g.addColorStop(0.75, 'rgb(42,42,42)');
        g.addColorStop(1.0, 'rgb(0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      },
      false
    );
    const beamPalette = [0xff2fd2, 0x00e5ff, 0xfacc15, 0xa855f7];
    beamPalette.forEach((col, i) => {
      const pivot = new THREE.Group();
      pivot.position.set(-2.85 + i * 1.9, 4.3, -1.8);
      const coneMat = new THREE.MeshBasicMaterial({
        color: col,
        alphaMap: beamAlphaTex,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 2.6, 17.0, 20, 1, true), coneMat);
      cone.position.y = 8.5;
      pivot.add(cone);
      baile.add(pivot);
      baileBeams.push({ pivot, mat: coneMat, phase: i * 1.55 });
    });

    // 1 única PointLight RGB compartilhada (sem sombra = custo quase zero!)
    baileLight = new THREE.PointLight(0xff2fd2, 2.6, 28);
    baileLight.position.set(0, 3.4, 1.4);
    baile.add(baileLight);

    scene.add(baile);
  }

  function setGuardsCombatTarget(pos) {
    combatTarget = pos ? pos.clone() : null;
    if (!combatTarget) {
      for (let i = 0; i < guards.length; i++) {
        guards[i].muzzleFlash.visible = false;
        guards[i].muzzleTimer = 0;
      }
    }
  }

  function spawnTracer(fromPos, toPos) {
    if (!worldSceneRef) return;
    if (!tracerGeo) {
      tracerGeo = new THREE.BoxGeometry(0.035, 0.035, 1.15);
      tracerMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
    }
    const mesh = new THREE.Mesh(tracerGeo, tracerMat);
    mesh.position.copy(fromPos);
    mesh.lookAt(toPos);
    worldSceneRef.add(mesh);
    const dir = new THREE.Vector3().subVectors(toPos, fromPos).normalize();
    tracers.push({ mesh, dir, speed: 68, life: 0.22 });
  }

  function build(scene, renderer) {
    worldSceneRef = scene;
    scene.fog = new THREE.FogExp2(0x0b1122, 0.0054);
    setupEnvironmentMap(scene, renderer);

    // ===== ORÇAMENTO ENXUTO: APENAS 4 LUZES NO MUNDO (60 FPS ESTÁVEL!) =====
    // 1. HemisphereLight noturna (mais contraste entre luar frio e chão quente)
    const hemi = new THREE.HemisphereLight(0x5272ad, 0x211913, 0.38);
    scene.add(hemi);

    // 2. Key Light (Sombra escalável 1024x1024 em Média / 2048x2048 nítida em Alta!)
    const keyLight = new THREE.DirectionalLight(0xffe1b0, 1.24);
    worldKeyLight = keyLight;
    keyLight.position.set(-9, 18, 11);
    keyLight.target.position.set(0, 0.4, 0);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.bias = -0.00018;
    keyLight.shadow.normalBias = 0.016;
    keyLight.shadow.camera.near = 6;
    keyLight.shadow.camera.far = 52;
    keyLight.shadow.camera.left = -12;
    keyLight.shadow.camera.right = 12;
    keyLight.shadow.camera.top = 13;
    keyLight.shadow.camera.bottom = -12;
    scene.add(keyLight);
    scene.add(keyLight.target);

    // 3. Bar do Zé PointLight (criada em createBarDoZe)
    // 4. Guarita/Alarme PointLight compartilhada (criada em createGuaritaAndGate)

    const brickSet = createBrickMaterialSet();
    const zincNormal = createCorrugatedZincNormal();

    createSkyAndHorizon(scene);
    createTerrainMesh(scene);
    const roadAssets = createCurvedRoadMesh(scene);
    createLowerCityAvenue(scene, brickSet, roadAssets.sidewalkMat);
    createBarDoZe(scene, brickSet);
    createGuaritaAndGate(scene, brickSet, zincNormal);
    createFavelaHillside(scene, brickSet);
    createBaileFunkArea(scene);
    createStreetLightsAndWires(scene);
    createGuardNPCs(scene);
  }

  function setShadowQuality(isHigh) {
    if (!worldKeyLight) return;
    const targetSize = isHigh ? 2048 : 1024;
    if (worldKeyLight.shadow.mapSize.width !== targetSize) {
      worldKeyLight.shadow.mapSize.set(targetSize, targetSize);
      if (worldKeyLight.shadow.map) {
        worldKeyLight.shadow.map.dispose();
        worldKeyLight.shadow.map = null;
      }
    }
  }

  function setGateOpen(open) {
    gateTargetAngle = open ? Math.PI * 0.44 : 0;
  }

  function triggerAlarm(durationSec = 2.6) {
    alarmActiveUntil = performance.now() + durationSec * 1000;
  }

  function update(dt, nowMs, activeCarPos) {
    let movingShadow = false;

    if (gatePivot) {
      const prev = gateCurrentAngle;
      gateCurrentAngle += (gateTargetAngle - gateCurrentAngle) * Math.min(1, dt * 5.0);
      gatePivot.rotation.z = gateCurrentAngle;
      if (Math.abs(gateCurrentAngle - prev) > 0.0015) movingShadow = true;
    }
    if (fanBlades) {
      fanBlades.rotation.x += dt * 12;
    }
    if (barCeilingFan) {
      barCeilingFan.rotation.y += dt * 3.2;
    }
    if (barberPole) {
      barberPole.rotation.y += dt * 3.8;
    }
    if (alarmLight && alarmMesh) {
      if (nowMs < alarmActiveUntil) {
        const on = Math.sin(nowMs * 0.026) > 0;
        alarmLight.color.setHex(on ? 0xff2222 : 0x550808);
        alarmLight.intensity = on ? 3.2 : 0.4;
        alarmMesh.material.emissive.setRGB(on ? 1.8 : 0.12, 0.03, 0.03);
      } else {
        alarmLight.color.setHex(0xffd089);
        alarmLight.intensity = 1.25;
        alarmMesh.material.emissive.setRGB(0.12, 0.02, 0.02);
      }
    }
    // Semáforo amarelo intermitente na avenida
    if (trafficYellowMat) {
      trafficYellowMat.color.setHex(Math.sin(nowMs * 0.0055) > 0 ? 0xf59e0b : 0x2b1d05);
    }
    // Luzes vermelhas anticolisão nos arranha-céus e torre do morro
    const beaconOn = Math.sin(nowMs * 0.004) > 0.2;
    for (let i = 0; i < beaconMats.length; i++) {
      beaconMats[i].color.setHex(beaconOn ? 0xff2b2b : 0x3b0808);
    }
    // Tráfego noturno contínuo no viaduto elevado ao fundo!
    for (let i = 0; i < viaductCars.length; i++) {
      const vc = viaductCars[i];
      vc.group.position.x += vc.speed * dt;
      if (vc.speed > 0 && vc.group.position.x > 88) vc.group.position.x = -88;
      if (vc.speed < 0 && vc.group.position.x < -88) vc.group.position.x = 88;
    }
    // Mariposas orbitando a luz quente dos postes
    for (let i = 0; i < streetMoths.length; i++) {
      const m = streetMoths[i];
      const ang = nowMs * 0.001 * m.spd + m.phase;
      m.mesh.position.set(
        m.cx + Math.cos(ang) * m.r,
        m.cy + Math.sin(ang * 2.1) * 0.12,
        m.cz + Math.sin(ang) * m.r
      );
    }
    // Luzes e paredão pulsantes do Baile da Vila
    if (baileLight) {
      const beat = Math.sin(nowMs * 0.0112) > 0.35;
      const hue = ((nowMs * 0.00018) % 1);
      baileLight.color.setHSL(hue, 0.95, 0.55);
      baileLight.intensity = beat ? 3.4 : 1.7;
    }
    for (let i = 0; i < baileBeams.length; i++) {
      const bm = baileBeams[i];
      bm.pivot.rotation.z = Math.sin(nowMs * 0.0014 + bm.phase) * 0.65;
      bm.pivot.rotation.x = 0.22 + Math.cos(nowMs * 0.0011 + bm.phase) * 0.45;
      bm.mat.opacity = 0.14 + Math.max(0, Math.sin(nowMs * 0.0085 + bm.phase)) * 0.14;
    }
    for (let i = 0; i < baileBulbs.length; i++) {
      const b = baileBulbs[i];
      const on = Math.sin(nowMs * 0.009 + b.phase) > -0.25;
      b.halo.material.opacity = on ? 0.85 : 0.22;
      b.mesh.scale.setScalar(on ? 1.15 : 0.82);
    }
    for (let i = 0; i < baileWoofers.length; i++) {
      const pump = 1 + Math.max(0, Math.sin(nowMs * 0.0112)) * 0.16;
      baileWoofers[i].scale.setScalar(pump);
    }
    for (let i = 0; i < baileDancers.length; i++) {
      const dn = baileDancers[i];
      dn.group.position.y = dn.baseY + Math.abs(Math.sin(nowMs * 0.0056 + dn.phase)) * dn.amp;
      dn.group.rotation.z = Math.sin(nowMs * 0.0028 + dn.phase) * dn.sway;
      if (dn.armL && dn.armR) {
        const wave = Math.sin(nowMs * 0.0085 + dn.phase);
        dn.armL.rotation.z = 0.38 + wave * 0.42;
        dn.armR.rotation.z = -0.38 + wave * 0.42;
        dn.armL.rotation.x = Math.cos(nowMs * 0.0085 + dn.phase) * 0.22;
        dn.armR.rotation.x = -Math.cos(nowMs * 0.0085 + dn.phase) * 0.22;
      }
    }

    // NPCs do Boteco animados: Seu Zé limpando o balcão, clientes bebendo, jogador de sinuca!
    for (let i = 0; i < civilians.length; i++) {
      const cv = civilians[i];
      const t = nowMs * 0.001 + cv.seed;
      cv.upper.position.y = cv.torsoBaseY + Math.sin(t * 1.9) * 0.012;
      if (cv.role === 'bartender') {
        cv.armRPivot.rotation.y = Math.sin(t * 2.8) * 0.3;
        cv.armRPivot.rotation.x = Math.sin(t * 5.6) * 0.06;
        cv.headGroup.rotation.y = Math.sin(t * 0.7) * 0.32;
        cv.headGroup.rotation.x = 0.08 + Math.sin(t * 1.4) * 0.05;
      } else if (cv.role === 'drinker' || cv.role === 'sidewalk_drinker') {
        const sipCycle = Math.sin(t * 1.15);
        const sip = Math.max(0, sipCycle - 0.55) / 0.45;
        cv.armRPivot.rotation.x = -sip * 0.65;
        cv.headGroup.rotation.x = -sip * 0.2;
        cv.headGroup.rotation.y = Math.sin(t * 0.55) * 0.28;
      } else if (cv.role === 'pool_player') {
        // Rotação limpa no ombro (sem soltar o braço do torso!)
        cv.armRPivot.rotation.x = Math.sin(t * 2.6) * 0.22;
        cv.upper.rotation.x = 0.24 + Math.sin(t * 1.3) * 0.035;
        cv.headGroup.rotation.x = -0.14;
        cv.headGroup.rotation.y = Math.sin(t * 0.9) * 0.14;
      }
    }

    // Projéteis traçantes dos guardas
    for (let i = tracers.length - 1; i >= 0; i--) {
      const tr = tracers[i];
      tr.life -= dt;
      tr.mesh.position.addScaledVector(tr.dir, tr.speed * dt);
      if (tr.life <= 0) {
        if (worldSceneRef) worldSceneRef.remove(tr.mesh);
        tracers.splice(i, 1);
      }
    }

    // Guardas armados: low-ready calmo OU modo combate atirando no carro invasor!
    if (combatTarget) {
      combatFireCooldown -= dt;
      const shouldShoot = combatFireCooldown <= 0;
      if (shouldShoot) {
        combatFireCooldown = 0.085 + Math.random() * 0.065;
        if (PM.Audio && PM.Audio.gunshot) PM.Audio.gunshot();
      }
      for (let i = 0; i < guards.length; i++) {
        const gd = guards[i];
        const dx = combatTarget.x - gd.worldPos.x;
        const dz = combatTarget.z - gd.worldPos.z;
        const targetWorldYaw = Math.atan2(dx, dz);
        let rel = targetWorldYaw - gd.baseYaw;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        gd.group.rotation.y += (targetWorldYaw - gd.group.rotation.y) * Math.min(1, dt * 10);
        // Levanta o fuzil e os braços coordenadamente para mirar direto no carro!
        gd.rifle.rotation.x += (0.04 - gd.rifle.rotation.x) * Math.min(1, dt * 14);
        gd.rifle.rotation.y += (0.0 - gd.rifle.rotation.y) * Math.min(1, dt * 14);
        gd.rifle.rotation.z += (0.0 - gd.rifle.rotation.z) * Math.min(1, dt * 14);
        if (gd.rightArmGroup) gd.rightArmGroup.rotation.x += (-0.28 - gd.rightArmGroup.rotation.x) * Math.min(1, dt * 14);
        if (gd.leftArmGroup) {
          gd.leftArmGroup.rotation.x += (-0.34 - gd.leftArmGroup.rotation.x) * Math.min(1, dt * 14);
          gd.leftArmGroup.rotation.z += (-0.12 - gd.leftArmGroup.rotation.z) * Math.min(1, dt * 14);
        }
        gd.headGroup.rotation.y *= 0.85;

        if (gd.muzzleTimer > 0) {
          gd.muzzleTimer -= dt;
          gd.muzzleFlash.visible = gd.muzzleTimer > 0;
        }
        if (shouldShoot && (i % 2 === Math.floor(nowMs / 80) % 2 || Math.random() < 0.45)) {
          gd.muzzleFlash.visible = true;
          gd.muzzleTimer = 0.055;
          const from = new THREE.Vector3();
          gd.muzzleFlash.getWorldPosition(from);
          const to = new THREE.Vector3(
            combatTarget.x + (Math.random() - 0.5) * 1.1,
            combatTarget.y + 0.85 + Math.random() * 0.5,
            combatTarget.z + (Math.random() - 0.5) * 1.4
          );
          spawnTracer(from, to);
        }
      }
    } else {
      for (let i = 0; i < guards.length; i++) {
        const gd = guards[i];
        const gt = nowMs * 0.001 + gd.seed;
        // Respiração + transferência natural de peso + acompanhamento suave dos 2 braços no fuzil + cheque periódico no HT!
        gd.upper.position.y = 0.88 + Math.sin(gt * 2.1) * 0.014;
        gd.upper.rotation.z = Math.sin(gt * 0.85) * 0.028;
        gd.upper.rotation.y = Math.cos(gt * 0.65) * 0.04;
        gd.group.rotation.y += (gd.baseYaw - gd.group.rotation.y) * Math.min(1, dt * 4);
        const rBob = Math.sin(gt * 1.35) * 0.045;
        gd.rifle.rotation.x += (0.46 + rBob - gd.rifle.rotation.x) * Math.min(1, dt * 4);
        gd.rifle.rotation.y += (-0.58 + Math.cos(gt * 0.95) * 0.04 - gd.rifle.rotation.y) * Math.min(1, dt * 4);
        gd.rifle.rotation.z += (-0.18 - gd.rifle.rotation.z) * Math.min(1, dt * 4);
        if (gd.rightArmGroup) {
          gd.rightArmGroup.rotation.x += (rBob * 0.6 - gd.rightArmGroup.rotation.x) * Math.min(1, dt * 5);
        }
        // Gesto periódico levando a mão esquerda ao rádio HT no ombro!
        if (gd.leftArmGroup) {
          const rc = Math.sin(gt * 0.55 + i * 1.3);
          const checking = rc > 0.78 ? (rc - 0.78) / 0.22 : 0;
          gd.leftArmGroup.rotation.x = -checking * 0.48 + rBob * 0.5 * (1 - checking);
          gd.leftArmGroup.rotation.z = checking * 0.16;
          if (gd.htLedMat) {
            gd.htLedMat.color.setHex(checking > 0.2 && Math.sin(nowMs * 0.02) > 0 ? 0xef4444 : 0x4ade80);
          }
        }
        if (gd.muzzleFlash) gd.muzzleFlash.visible = false;
        if (activeCarPos) {
          const dx = activeCarPos.x - gd.worldPos.x;
          const dz = activeCarPos.z - gd.worldPos.z;
          const targetWorldYaw = Math.atan2(dx, dz);
          let rel = targetWorldYaw - gd.baseYaw;
          while (rel > Math.PI) rel -= Math.PI * 2;
          while (rel < -Math.PI) rel += Math.PI * 2;
          const clamped = Math.max(-0.5, Math.min(0.5, rel));
          gd.headGroup.rotation.y += (clamped - gd.headGroup.rotation.y) * Math.min(1, dt * 3.5);
        } else {
          gd.headGroup.rotation.y += (Math.sin(gt * 0.72) * 0.32 - gd.headGroup.rotation.y) * Math.min(1, dt * 2.0);
        }
      }
    }

    return movingShadow;
  }

  return {
    build,
    setShadowQuality,
    setGateOpen,
    triggerAlarm,
    setGuardsCombatTarget,
    update,
    getRoadCenterX,
    getRoadHeight,
    getTerrainHeight,
    makeCanvas,
    makeCanvasTexture,
    heightCanvasToNormalTexture,
    getContactShadowTexture,
  };
})();
