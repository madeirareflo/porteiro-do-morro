/* ==========================================================================
   PORTEIRO DO MORRO — Veículos 3D Realistas PBR (Caixas de Roda & Motorista Proporcional)
   ========================================================================== */
window.PM = window.PM || {};

PM.Vehicle = (function () {
  let shared = null;

  function getSharedAssets() {
    if (shared) return shared;

    const PaintClass = THREE.MeshPhysicalMaterial || THREE.MeshStandardMaterial;

    const dashTex = PM.World.makeCanvasTexture(512, 128, (ctx, w, h) => {
      // Fundo do painel de instrumentos
      ctx.fillStyle = '#070b12';
      ctx.fillRect(0, 0, w, h);
      // Aro sutil do cluster esquerdo
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(10, 12, 236, 104);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      ctx.strokeRect(10, 12, 236, 104);

      // Conta-giros (RPM) e Velocímetro (KM/H)
      [70, 180].forEach((cx, idx) => {
        ctx.strokeStyle = idx === 0 ? '#38bdf8' : '#22d3ee';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(cx, 74, 38, Math.PI * 0.82, Math.PI * 2.18);
        ctx.stroke();
        // Faixa vermelha
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(cx, 74, 38, Math.PI * 1.85, Math.PI * 2.18);
        ctx.stroke();
        // Ponteiro
        ctx.strokeStyle = '#f87171';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx, 74);
        ctx.lineTo(cx + (idx === 0 ? 18 : -16), 44);
        ctx.stroke();
        // Miolo
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(cx, 74, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(idx === 0 ? 'RPM' : 'KM/H', cx, 106);
      });
      // Barra digital central de marcha/combustível
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('0', 125, 68);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(111, 82, 28, 6);

      // Tela Multimídia / GPS no centro
      ctx.fillStyle = '#0f2933';
      ctx.fillRect(272, 14, 224, 100);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 4;
      ctx.strokeRect(272, 14, 224, 100);
      // Mapa simplificado
      ctx.strokeStyle = '#1e4e5c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(286, 98);
      ctx.lineTo(352, 56);
      ctx.lineTo(426, 70);
      ctx.lineTo(476, 32);
      ctx.stroke();
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(310, 96);
      ctx.quadraticCurveTo(366, 48, 444, 42);
      ctx.stroke();
      ctx.fillStyle = '#5eead4';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('GPS • RJ  22:40', 284, 34);
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('VILA DO SOL →', 284, 102);
    });

    const tireHeight = PM.World.makeCanvas(128, 64, (ctx, w, h) => {
      ctx.fillStyle = '#4a4a4a';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#d4d4d4';
      for (let x = 0; x < w; x += 16) {
        ctx.fillRect(x + 2, 6, 10, 22);
        ctx.fillRect(x + 6, 36, 10, 22);
      }
    });
    const tireNormal = PM.World.heightCanvasToNormalTexture(tireHeight, 1.5);
    tireNormal.repeat.set(6, 1);

    const beamAlpha = PM.World.makeCanvasTexture(
      32,
      128,
      (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        // uv.y = 1 (y=0 no canvas) fica na ponta estreita junta ao farol; uv.y = 0 (y=h) na ponta aberta à frente
        g.addColorStop(0.0, 'rgb(255,255,255)');
        g.addColorStop(0.38, 'rgb(125,125,125)');
        g.addColorStop(1.0, 'rgb(0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      },
      false
    );

    const honeycombTex = PM.World.makeCanvasTexture(128, 64, (ctx, w, h) => {
      ctx.fillStyle = '#08090d';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#20242c';
      ctx.lineWidth = 3;
      for (let x = 0; x < w; x += 16) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 8, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + 8, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
    });
    honeycombTex.wrapS = honeycombTex.wrapT = THREE.RepeatWrapping;

    const pizzaTex = PM.World.makeCanvasTexture(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#d4b45c';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#b91c1c';
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#991b1b';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PIZZA RJ', w / 2, 72);
    });

    const spyWaveTex = PM.World.makeCanvasTexture(128, 64, (ctx, w, h) => {
      ctx.fillStyle = '#042212';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let x = 0; x < w; x += 4) {
        ctx.lineTo(x, h / 2 + Math.sin(x * 0.25) * 18);
      }
      ctx.stroke();
    });

    const seatTex = PM.World.makeCanvasTexture(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#1d222b';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#252b36';
      ctx.fillRect(22, 0, 84, h);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      for (let y = 16; y < h; y += 22) {
        ctx.beginPath();
        ctx.moveTo(22, y);
        ctx.lineTo(106, y);
        ctx.stroke();
      }
      ctx.strokeStyle = '#475569';
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(20, 2, 88, h - 4);
      ctx.setLineDash([]);
    });

    // Texturas óticas multi-câmara para Faróis Projetores LED/Xenon, Lanternas Traseiras LED, Setas e Desembaçador!
    function buildHeadlightOpticTex(isOn) {
      return PM.World.makeCanvasTexture(256, 128, (ctx, w, h) => {
        ctx.fillStyle = isOn ? '#1e293b' : '#0b0e14';
        ctx.fillRect(0, 0, w, h);
        // Moldura cromada interna
        ctx.strokeStyle = isOn ? '#e2e8f0' : '#64748b';
        ctx.lineWidth = 6;
        ctx.strokeRect(6, 6, w - 12, h - 12);
        // 2 Projetores circulares (farol baixo + farol alto)
        [78, 178].forEach((cx, idx) => {
          const rad = idx === 0 ? 38 : 32;
          const g = ctx.createRadialGradient(cx, h / 2, 3, cx, h / 2, rad);
          if (isOn) {
            g.addColorStop(0, '#ffffff');
            g.addColorStop(0.45, '#fef3c7');
            g.addColorStop(0.82, '#93c5fd');
            g.addColorStop(1, '#1e293b');
          } else {
            g.addColorStop(0, '#cbd5e1');
            g.addColorStop(0.45, '#475569');
            g.addColorStop(0.85, '#1e293b');
            g.addColorStop(1, '#090c10');
          }
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(cx, h / 2, rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 3;
          ctx.stroke();
        });
        // Fita DRL em L de assinatura moderna
        ctx.strokeStyle = isOn ? '#ffffff' : '#94a3b8';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(16, 22);
        ctx.lineTo(16, h - 16);
        ctx.lineTo(w - 18, h - 16);
        ctx.stroke();
      });
    }

    const headlightOnTex = buildHeadlightOpticTex(true);
    const headlightOffTex = buildHeadlightOpticTex(false);

    const tailLedTex = PM.World.makeCanvasTexture(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#260508';
      ctx.fillRect(0, 0, w, h);
      // Grade colmeia refletiva rubi ao fundo
      ctx.strokeStyle = '#5c0b12';
      ctx.lineWidth = 2;
      for (let x = 0; x < w; x += 14) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 8, h); ctx.stroke();
      }
      // Guias luminosas duplas em C de LED rubi intenso!
      ctx.strokeStyle = '#ff2424';
      ctx.lineWidth = 14;
      ctx.strokeRect(18, 20, w - 36, h - 40);
      ctx.strokeStyle = '#ff8585';
      ctx.lineWidth = 5;
      ctx.strokeRect(18, 20, w - 36, h - 40);
      // Barra central LED
      ctx.fillStyle = '#ff2a2a';
      ctx.fillRect(42, h / 2 - 7, w - 84, 14);
      ctx.strokeStyle = '#0f1319';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, w - 6, h - 6);
    });

    function buildBlinkerTex(isOn) {
      return PM.World.makeCanvasTexture(128, 64, (ctx, w, h) => {
        ctx.fillStyle = isOn ? '#ea580c' : '#291507';
        ctx.fillRect(0, 0, w, h);
        for (let y = 8; y < h - 8; y += 14) {
          for (let x = 10; x < w - 10; x += 18) {
            ctx.fillStyle = isOn ? '#fef08a' : '#5c310e';
            ctx.fillRect(x, y, 12, 9);
          }
        }
        ctx.strokeStyle = '#111318';
        ctx.lineWidth = 5;
        ctx.strokeRect(2, 2, w - 4, h - 4);
      });
    }
    const blinkerOnTex = buildBlinkerTex(true);
    const blinkerOffTex = buildBlinkerTex(false);

    const rearDefrostTex = PM.World.makeCanvasTexture(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#070c16';
      ctx.fillRect(0, 0, w, h);
      // Borda preta serigrafada (frit) + filamentos horizontais de desembaçador!
      ctx.strokeStyle = '#020408';
      ctx.lineWidth = 14;
      ctx.strokeRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(194, 120, 56, 0.36)';
      ctx.lineWidth = 1.6;
      for (let y = 18; y < h - 16; y += 13) {
        ctx.beginPath();
        ctx.moveTo(12, y);
        ctx.lineTo(w - 12, y);
        ctx.stroke();
      }
    });

    shared = {
      PaintClass,
      darkTrimMat: new THREE.MeshStandardMaterial({ color: 0x13161c, roughness: 0.68, envMapIntensity: 0.35 }),
      wheelWellMat: new THREE.MeshStandardMaterial({
        color: 0x0a0c10,
        roughness: 0.96,
        side: THREE.DoubleSide,
        envMapIntensity: 0.1,
      }),
      grilleMat: new THREE.MeshStandardMaterial({
        map: honeycombTex,
        roughness: 0.72,
        metalness: 0.25,
      }),
      carpetMat: new THREE.MeshStandardMaterial({ color: 0x14171d, roughness: 0.94, envMapIntensity: 0.18 }),
      seatMat: new THREE.MeshStandardMaterial({ map: seatTex, roughness: 0.84, envMapIntensity: 0.22 }),
      chromeMat: new THREE.MeshStandardMaterial({
        color: 0xdbe4ee,
        metalness: 0.96,
        roughness: 0.11,
        envMapIntensity: 1.35,
      }),
      alloyMat: new THREE.MeshStandardMaterial({
        color: 0xc5ced8,
        metalness: 0.9,
        roughness: 0.17,
        envMapIntensity: 1.25,
      }),
      caliperMat: new THREE.MeshStandardMaterial({ color: 0x991b1b, metalness: 0.35, roughness: 0.42 }),
      housingMat: new THREE.MeshStandardMaterial({ color: 0x0e1116, roughness: 0.4, metalness: 0.5 }),
      headlightLensMat: new PaintClass({
        color: 0xdbeafe,
        roughness: 0.06,
        metalness: 0.1,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.22,
      }),
      tintGlassMat: new PaintClass({
        color: 0x060b14,
        metalness: 0.22,
        roughness: 0.05,
        clearcoat: 1.0,
        envMapIntensity: 1.35,
        transparent: true,
        opacity: 0.86,
      }),
      rearGlassMat: new PaintClass({
        map: rearDefrostTex,
        metalness: 0.2,
        roughness: 0.06,
        clearcoat: 1.0,
        envMapIntensity: 1.3,
        transparent: true,
        opacity: 0.88,
      }),
      frontGlassMat: new PaintClass({
        color: 0x89b4e5,
        metalness: 0.16,
        roughness: 0.04,
        clearcoat: 1.0,
        envMapIntensity: 1.28,
        transparent: true,
        opacity: 0.24,
      }),
      // Pneus pretos foscos realistas (não ficam cinza nem brilhantes!)
      tireMat: new THREE.MeshStandardMaterial({
        color: 0x121418,
        roughness: 0.88,
        metalness: 0.02,
        normalMap: tireNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        envMapIntensity: 0.22,
      }),
      discMat: new THREE.MeshStandardMaterial({ color: 0x565f6b, metalness: 0.8, roughness: 0.3 }),
      dashScreenMat: new THREE.MeshBasicMaterial({ map: dashTex }),
      headlightMatOn: new THREE.MeshBasicMaterial({
        map: headlightOnTex,
        color: new THREE.Color(1.85, 1.8, 1.6),
      }),
      headlightMatOff: new THREE.MeshStandardMaterial({
        map: headlightOffTex,
        metalness: 0.55,
        roughness: 0.2,
      }),
      fogLightMat: new THREE.MeshBasicMaterial({ color: 0x94a3b8 }),
      blinkerMatOn: new THREE.MeshBasicMaterial({
        map: blinkerOnTex,
        color: new THREE.Color(1.9, 1.25, 0.3),
      }),
      blinkerMatOff: new THREE.MeshStandardMaterial({
        map: blinkerOffTex,
        roughness: 0.36,
      }),
      // Lanterna traseira multi-câmara com guias de LED rubi realistas!
      tailMat: new THREE.MeshBasicMaterial({ map: tailLedTex }),
      beamMat: new THREE.MeshBasicMaterial({
        color: 0xfff3be,
        alphaMap: beamAlpha,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        side: THREE.FrontSide,
        blending: THREE.AdditiveBlending,
      }),
      contactShadowMat: new THREE.MeshBasicMaterial({
        map: PM.World.getContactShadowTexture(),
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
      wheelShadowMat: new THREE.MeshBasicMaterial({
        map: PM.World.getContactShadowTexture(),
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
      invisibleMat: new THREE.MeshBasicMaterial({ visible: false }),
      pizzaBoxMat: new THREE.MeshStandardMaterial({ map: pizzaTex, roughness: 0.82 }),
      spyWaveMat: new THREE.MeshBasicMaterial({ map: spyWaveTex }),
      scleraMat: new THREE.MeshBasicMaterial({ color: 0xd8dee6 }),
      pupilMat: new THREE.MeshBasicMaterial({ color: 0x0a0e14 }),
      pantsMat: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88 }),
    };

    return shared;
  }

  function makePlateTexture(plateText) {
    return PM.World.makeCanvasTexture(256, 84, (ctx, w, h) => {
      ctx.fillStyle = '#d4dae4';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 5;
      ctx.strokeRect(2, 2, w - 4, h - 4);
      ctx.fillStyle = '#1b44b8';
      ctx.fillRect(4, 4, w - 8, 22);
      ctx.fillStyle = '#eef2f7';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BRASIL • RJ', w / 2, 20);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 44px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(plateText, w / 2, 68);
    });
  }

  function makeStickerTexture(stickerType) {
    if (stickerType === 'none') return null;
    return PM.World.makeCanvasTexture(180, 120, (ctx, w, h) => {
      if (stickerType === 'valid') {
        ctx.fillStyle = '#15803d';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 8;
        ctx.strokeRect(6, 6, w - 12, h - 12);
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 24px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('VILA DO SOL', w / 2, 46);
        ctx.fillStyle = '#f1f5f9';
        ctx.font = 'bold 22px sans-serif';
        ctx.fillText('MORADOR', w / 2, 76);
        ctx.font = 'bold 24px monospace';
        ctx.fillText('2026', w / 2, 105);
      } else if (stickerType === 'expired') {
        ctx.fillStyle = '#a16207';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 8;
        ctx.strokeRect(6, 6, w - 12, h - 12);
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 24px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('VILA DO SOL', w / 2, 46);
        ctx.fillStyle = '#fecaca';
        ctx.font = 'bold 22px sans-serif';
        ctx.fillText('VENCIDO', w / 2, 76);
        ctx.font = 'bold 28px monospace';
        ctx.fillText('2023', w / 2, 106);
      } else if (stickerType === 'app') {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 8;
        ctx.strokeRect(6, 6, w - 12, h - 12);
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 34px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('APP', w / 2, 56);
        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText('TRANSPORTE', w / 2, 88);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = 'bold 14px monospace';
        ctx.fillText('GPS ATIVO', w / 2, 108);
      } else {
        ctx.fillStyle = '#991b1b';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#fca5a5';
        ctx.lineWidth = 8;
        ctx.strokeRect(6, 6, w - 12, h - 12);
        ctx.fillStyle = '#f1f5f9';
        ctx.font = 'bold 24px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('VILA DO MAR', w / 2, 48);
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText('ACESSO VIP', w / 2, 82);
        ctx.font = 'bold 18px monospace';
        ctx.fillText('?? 2026', w / 2, 106);
      }
    });
  }

  // ===== CONSTRUTOR DE LATERAL ESCULPIDA COM ARCOS DE PARA-LAMA RECORTADOS =====
  function buildSideBodyWithWheelWells(len, sillY, beltY, wheelY, wheelR, zWheelFront, zWheelRear, panelThick, mat, disposableGeos) {
    const shape = new THREE.Shape();
    const archR = wheelR + 0.055;
    const zF = -len / 2;
    const zR = len / 2;

    // Ângulo exato onde o arco da roda intercepta a soleira (sem degrau!)
    const dy = sillY - wheelY;
    const dx = Math.sqrt(Math.max(0.001, archR * archR - dy * dy));
    const startAng = Math.PI - Math.asin(dy / archR);
    const endAng = Math.asin(dy / archR);

    // Contorno inferior (frente -> arco dianteiro -> soleira -> arco traseiro -> traseira)
    shape.moveTo(zF + 0.06, sillY);
    shape.lineTo(zWheelFront - dx, sillY);
    shape.absarc(zWheelFront, wheelY, archR, startAng, endAng, true);
    shape.lineTo(zWheelRear - dx, sillY);
    shape.absarc(zWheelRear, wheelY, archR, startAng, endAng, true);
    shape.lineTo(zR - 0.06, sillY);

    // Contorno traseiro e linha das portas / capô curvo
    shape.lineTo(zR, sillY + 0.16);
    shape.lineTo(zR, beltY - 0.04);
    shape.quadraticCurveTo(zR - 0.06, beltY, zR - 0.18, beltY);
    shape.lineTo(zF + 0.96, beltY);
    // Queda suave aerodinâmica do capô dianteiro
    shape.quadraticCurveTo(zF + 0.42, beltY - 0.04, zF + 0.06, beltY - 0.16);
    shape.quadraticCurveTo(zF, beltY - 0.24, zF, sillY + 0.22);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: panelThick,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 3,
      curveSegments: 16,
    });
    // rotateY(-PI/2): sx (+Z traseira) vira +Z local! depth vira -X, centralizamos em X=0.
    geo.rotateY(-Math.PI / 2);
    geo.translate(panelThick / 2, 0, 0);
    disposableGeos.push(geo);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  // ===== MOTORISTA HUMANO PROPORCIONAL (BRAÇOS ARTICULADOS ATÉ O VOLANTE) =====
  function buildDriver(app, sh, disposableMats, disposableGeos, disposableTexs, steeringTargetLocal) {
    const driver = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: app.skin, roughness: 0.65, envMapIntensity: 0.25 });
    let shirtMat;
    if (app.shirt && app.shirt.floral) {
      const floralTex = PM.World.makeCanvasTexture(128, 128, (ctx, w, h) => {
        ctx.fillStyle = app.shirt.hex;
        ctx.fillRect(0, 0, w, h);
        const colors = ['#fef08a', '#ffffff', '#fb7185', '#4ade80'];
        for (let i = 0; i < 20; i++) {
          ctx.fillStyle = colors[i % colors.length];
          const fx = (i * 37) % w;
          const fy = (i * 53) % h;
          ctx.beginPath();
          ctx.arc(fx, fy, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.arc(fx, fy, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      disposableTexs.push(floralTex);
      shirtMat = new THREE.MeshStandardMaterial({ map: floralTex, roughness: 0.8, envMapIntensity: 0.22 });
    } else {
      shirtMat = new THREE.MeshStandardMaterial({ color: app.shirt.hex, roughness: 0.82, envMapIntensity: 0.2 });
    }
    const hairMat = new THREE.MeshStandardMaterial({ color: app.hairColor, roughness: 0.9, envMapIntensity: 0.15 });
    const mouthMat = new THREE.MeshStandardMaterial({ color: 0x6b2814, roughness: 0.72 });
    disposableMats.push(skinMat, shirtMat, hairMat, mouthMat);

    function trackGeo(g) {
      disposableGeos.push(g);
      return g;
    }

    // Quadril e pernas sentadas no banco (apontando para os pedais em -Z)
    const pelvis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.14, 0.26)), sh.pantsMat);
    pelvis.position.set(0, 0.08, 0.02);
    driver.add(pelvis);

    const thighGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.06, 0.36, 10));
    const shinGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.045, 0.34, 10));
    [-0.1, 0.1].forEach((lx) => {
      const thigh = new THREE.Mesh(thighGeo, sh.pantsMat);
      thigh.rotation.x = Math.PI / 2 - 0.15;
      thigh.position.set(lx, 0.12, -0.18);
      const shin = new THREE.Mesh(shinGeo, sh.pantsMat);
      shin.rotation.x = 0.22;
      shin.position.set(lx, -0.04, -0.36);
      driver.add(thigh, shin);
    });

    // Tronco proporcional
    const chest = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.155, 0.48, 14)), shirtMat);
    chest.scale.set(1.18, 1, 0.7);
    chest.position.set(0, 0.34, 0.04);
    chest.rotation.x = 0.08;
    driver.add(chest);

    const shoulders = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.195, 14, 10)), shirtMat);
    shoulders.scale.set(1.15, 0.42, 0.65);
    shoulders.position.set(0, 0.56, 0.05);
    driver.add(shoulders);

    // Gola da camisa
    const collar = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.072, 0.018, 8, 14)), shirtMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.59, 0.04);
    driver.add(collar);

    // Pescoço fino e natural
    const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.052, 0.06, 0.12, 10)), skinMat);
    neck.position.set(0, 0.64, 0.04);
    driver.add(neck);

    // Cabeça em proporção humana realista (0.125 em vez de 0.165!)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.77, 0.03);

    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.125, 18, 16)), skinMat);
    head.scale.set(0.9, 1.08, 0.96);
    headGroup.add(head);

    const earGeo = trackGeo(new THREE.SphereGeometry(0.025, 8, 8));
    [-0.112, 0.112].forEach((ex) => {
      const ear = new THREE.Mesh(earGeo, skinMat);
      ear.scale.set(0.55, 1.1, 0.8);
      ear.position.set(ex, 0.0, 0.0);
      headGroup.add(ear);
    });

    const nose = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.018, 0.048, 8)), skinMat);
    nose.rotation.x = -Math.PI / 2 + 0.25;
    nose.position.set(0, -0.004, -0.124);
    headGroup.add(nose);

    const eyesGroup = new THREE.Group();
    const whiteGeo = trackGeo(new THREE.SphereGeometry(0.015, 10, 8));
    const pupilGeo = trackGeo(new THREE.SphereGeometry(0.011, 8, 8));
    const lidGeo = trackGeo(new THREE.BoxGeometry(0.036, 0.009, 0.016));
    const browGeo = trackGeo(new THREE.BoxGeometry(0.04, 0.01, 0.012));
    [-0.046, 0.046].forEach((ox) => {
      const white = new THREE.Mesh(whiteGeo, sh.scleraMat);
      white.scale.set(1.1, 0.78, 0.55);
      white.position.set(ox, 0.024, -0.101);
      const pupil = new THREE.Mesh(pupilGeo, sh.pupilMat);
      pupil.position.set(ox, 0.024, -0.108);
      eyesGroup.add(white, pupil);

      const upperLid = new THREE.Mesh(lidGeo, skinMat);
      upperLid.position.set(ox, 0.033, -0.108);
      headGroup.add(upperLid);

      const brow = new THREE.Mesh(browGeo, hairMat);
      brow.position.set(ox, 0.049, -0.112);
      headGroup.add(brow);
    });
    headGroup.add(eyesGroup);
    driver.userData.eyesGroup = eyesGroup;

    const mouth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.048, 0.01, 0.012)), mouthMat);
    mouth.position.set(0, -0.058, -0.11);
    headGroup.add(mouth);

    if (app.isGringo) {
      // Chapéu bucket de turista + câmera pendurada no pescoço!
      const bucketMat = new THREE.MeshStandardMaterial({ color: app.capColor, roughness: 0.72 });
      const strapMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
      const camBodyMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.4, metalness: 0.5 });
      disposableMats.push(bucketMat, strapMat, camBodyMat);
      const bDome = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.11, 0.128, 0.095, 16)),
        bucketMat
      );
      bDome.position.set(0, 0.085, 0);
      const bBrim = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.13, 0.19, 0.045, 16, 1, true)),
        bucketMat
      );
      bBrim.position.set(0, 0.032, 0);
      headGroup.add(bDome, bBrim);

      const camBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.072, 0.055)), camBodyMat);
      camBody.position.set(0, 0.47, -0.175);
      const camLens = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.027, 0.04, 10)), sh.chromeMat);
      camLens.rotation.x = Math.PI / 2;
      camLens.position.set(0, 0.47, -0.215);
      const strapL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.014, 0.2, 0.012)), strapMat);
      strapL.position.set(-0.048, 0.56, -0.145);
      strapL.rotation.z = -0.26;
      const strapR = strapL.clone();
      strapR.position.x = 0.048;
      strapR.rotation.z = 0.26;
      driver.add(camBody, camLens, strapL, strapR);
    } else if (app.hasCap) {
      const capMat = new THREE.MeshStandardMaterial({ color: app.capColor, roughness: 0.62 });
      disposableMats.push(capMat);
      const dome = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.126, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.45)),
        capMat
      );
      dome.scale.set(0.95, 0.96, 1.0);
      dome.position.set(0, 0.044, 0.012);
      const brim = new THREE.Mesh(
        trackGeo(
          new THREE.CylinderGeometry(0.118, 0.118, 0.014, 14, 1, false, -Math.PI * 0.35, Math.PI * 0.7)
        ),
        capMat
      );
      brim.rotation.y = Math.PI;
      brim.rotation.x = 0.08;
      brim.position.set(0, 0.068, -0.072);
      headGroup.add(dome, brim);
    } else {
      const hairTop = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.129, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.44)),
        hairMat
      );
      hairTop.scale.set(0.94, 1.02, 1.02);
      hairTop.position.set(0, 0.044, 0.022);
      hairTop.rotation.x = 0.22;
      headGroup.add(hairTop);
    }

    if (app.hasGlasses) {
      const lensMat = new sh.PaintClass({
        color: 0x05070b,
        metalness: 0.3,
        roughness: 0.08,
        clearcoat: 1.0,
      });
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.8, roughness: 0.25 });
      disposableMats.push(lensMat, frameMat);
      const lensGeo = trackGeo(new THREE.BoxGeometry(0.072, 0.044, 0.016));
      [-0.046, 0.046].forEach((gx) => {
        const lens = new THREE.Mesh(lensGeo, lensMat);
        lens.position.set(gx, 0.027, -0.124);
        headGroup.add(lens);
      });
      const bridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.01, 0.012)), frameMat);
      bridge.position.set(0, 0.034, -0.125);
      const templeGeo = trackGeo(new THREE.BoxGeometry(0.01, 0.01, 0.125));
      const templeL = new THREE.Mesh(templeGeo, frameMat);
      templeL.position.set(-0.108, 0.032, -0.065);
      const templeR = new THREE.Mesh(templeGeo, frameMat);
      templeR.position.set(0.108, 0.032, -0.065);
      headGroup.add(bridge, templeL, templeR);
    }

    if (app.hasBeard) {
      const beard = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.116, 14, 10, 0, Math.PI * 2, Math.PI * 0.64, Math.PI * 0.32)),
        hairMat
      );
      beard.scale.set(0.9, 1.0, 0.96);
      beard.position.set(0, -0.018, -0.008);
      const mustache = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.068, 0.014, 0.018)), hairMat);
      mustache.position.set(0, -0.038, -0.115);
      headGroup.add(beard, mustache);
    }

    headGroup.rotation.y = 0.78;
    driver.add(headGroup);
    driver.userData.headGroup = headGroup;

    // Braços articulados em 2 segmentos alcançando a borda do aro do volante!
    function buildLimb(a, b, rTop, rBot, mat) {
      const dir = new THREE.Vector3().subVectors(b, a);
      const len = dir.length();
      const mesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(rTop, rBot, len, 10)), mat);
      mesh.position.copy(a).addScaledVector(dir, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      return mesh;
    }

    // Cinto de segurança diagonal atravessando o peito do motorista!
    const seatbelt = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.036, 0.46, 0.014)),
      sh.darkTrimMat
    );
    seatbelt.position.set(-0.02, 0.36, -0.075);
    seatbelt.rotation.z = -0.52;
    seatbelt.rotation.x = 0.08;
    driver.add(seatbelt);

    const handGeo = trackGeo(new THREE.SphereGeometry(0.034, 8, 8));
    const jointGeo = trackGeo(new THREE.SphereGeometry(0.04, 8, 8));
    [-1, 1].forEach((side) => {
      const shoulder = new THREE.Vector3(side * 0.21, 0.52, 0.03);
      const elbow = new THREE.Vector3(side * 0.235, 0.32, -0.12);
      const handPos = new THREE.Vector3(
        side * 0.145,
        steeringTargetLocal.y + 0.02,
        steeringTargetLocal.z + 0.01
      );
      // Manga curta realista + bíceps saindo da manga até o cotovelo
      const sleeveEnd = shoulder.clone().lerp(elbow, 0.58);
      driver.add(buildLimb(shoulder, sleeveEnd, 0.058, 0.062, shirtMat));
      driver.add(buildLimb(sleeveEnd, elbow, 0.044, 0.039, skinMat));
      const elbowCap = new THREE.Mesh(jointGeo, skinMat);
      elbowCap.position.copy(elbow);
      driver.add(elbowCap);
      driver.add(buildLimb(elbow, handPos, 0.038, 0.031, skinMat));
      if (side === -1) {
        const wristPos = elbow.clone().lerp(handPos, 0.82);
        const watch = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.034, 0.034, 0.02, 8)), sh.chromeMat);
        watch.position.copy(wristPos);
        watch.rotation.x = Math.PI / 2;
        driver.add(watch);
      }
      const hand = new THREE.Mesh(handGeo, skinMat);
      hand.position.copy(handPos);
      driver.add(hand);
    });

    return driver;
  }

  // ===== PASSAGEIRO TRASEIRO DETALHADO E ANIMADO (CARROS DE APP E GRINGOS) =====
  function buildPassenger(cfg, sh, disposableMats, disposableGeos, disposableTexs) {
    const pax = new THREE.Group();
    function trackGeo(g) {
      disposableGeos.push(g);
      return g;
    }
    function trackMat(m) {
      disposableMats.push(m);
      return m;
    }

    const skinMat = trackMat(new THREE.MeshStandardMaterial({ color: cfg.skin, roughness: 0.66 }));
    const shirtMat = trackMat(new THREE.MeshStandardMaterial({ color: cfg.shirt, roughness: 0.8 }));
    const pantsMat = trackMat(new THREE.MeshStandardMaterial({ color: cfg.pants, roughness: 0.88 }));
    const hairMat = trackMat(new THREE.MeshStandardMaterial({ color: cfg.hair, roughness: 0.9 }));
    const mouthMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b2814, roughness: 0.72 }));

    // Quadril + pernas sentadas no banco traseiro + sapatos
    const pelvis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.12, 0.26)), pantsMat);
    pelvis.position.set(0, 0.1, 0.02);
    pax.add(pelvis);
    const thighGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.058, 0.34, 8));
    const shinGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.044, 0.32, 8));
    [-0.095, 0.095].forEach((lx) => {
      const thigh = new THREE.Mesh(thighGeo, pantsMat);
      thigh.rotation.x = Math.PI / 2;
      thigh.position.set(lx, 0.11, -0.14);
      const shin = new THREE.Mesh(shinGeo, pantsMat);
      shin.position.set(lx, -0.04, -0.29);
      pax.add(thigh, shin);
    });

    // Tronco + ombros + pescoço
    const upper = new THREE.Group();
    upper.position.set(0, 0.15, 0.04);
    const chest = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.14, 0.44, 12)), shirtMat);
    chest.scale.set(1.16, 1.0, 0.72);
    chest.position.set(0, 0.24, 0);
    const shoulders = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.175, 10, 8)), shirtMat);
    shoulders.scale.set(1.18, 0.48, 0.74);
    shoulders.position.set(0, 0.42, 0);
    const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.046, 0.054, 0.1, 8)), skinMat);
    neck.position.set(0, 0.51, 0);
    upper.add(chest, shoulders, neck);

    // Cabeça detalhada com rosto completo (olhos, sobrancelhas, nariz, orelhas, boca, cabelo!)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.63, 0);
    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.115, 14, 12)), skinMat);
    head.scale.set(0.91, 1.08, 0.96);
    headGroup.add(head);

    [-0.104, 0.104].forEach((ex) => {
      const ear = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.02, 6, 6)), skinMat);
      ear.scale.set(0.55, 1.1, 0.8);
      ear.position.set(ex, 0, 0);
      headGroup.add(ear);
    });
    const nose = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.015, 0.04, 6)), skinMat);
    nose.rotation.x = -Math.PI / 2 + 0.25;
    nose.position.set(0, -0.004, -0.112);
    headGroup.add(nose);

    const eyesGroup = new THREE.Group();
    [-0.041, 0.041].forEach((ox) => {
      const w = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.014, 8, 6)), sh.scleraMat);
      w.scale.set(1.1, 0.78, 0.55);
      w.position.set(ox, 0.022, -0.095);
      const p = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.009, 6, 6)), sh.pupilMat);
      p.position.set(ox, 0.022, -0.101);
      const br = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.034, 0.008, 0.01)), hairMat);
      br.position.set(ox, 0.044, -0.102);
      eyesGroup.add(w, p);
      headGroup.add(br);
    });
    headGroup.add(eyesGroup);

    const mouth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.042, 0.009, 0.01)), mouthMat);
    mouth.position.set(0, -0.052, -0.102);
    headGroup.add(mouth);

    const hairTop = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.121, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.45)),
      hairMat
    );
    hairTop.position.set(0, 0.04, 0.02);
    hairTop.rotation.x = 0.22;
    headGroup.add(hairTop);
    if (cfg.hasBun) {
      const bun = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.056, 8, 8)), hairMat);
      bun.position.set(0, 0.08, 0.11);
      headGroup.add(bun);
    }
    if (cfg.hasGlasses) {
      const gLensMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.15, metalness: 0.5 }));
      [-0.042, 0.042].forEach((gx) => {
        const l = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.058, 0.036, 0.012)), gLensMat);
        l.position.set(gx, 0.022, -0.114);
        headGroup.add(l);
      });
    }
    upper.add(headGroup);

    // Braços perfeitamente articulados (ombro -> cotovelo -> mão) segurando celular aceso ou bolsa!
    function buildLimb(a, b, rTop, rBot, mat) {
      const dir = new THREE.Vector3().subVectors(b, a);
      const len = dir.length();
      const mesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(rTop, rBot, len, 8)), mat);
      mesh.position.copy(a).addScaledVector(dir, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      return mesh;
    }
    const jGeo = trackGeo(new THREE.SphereGeometry(0.035, 7, 7));
    const hGeo = trackGeo(new THREE.SphereGeometry(0.03, 7, 7));
    [-1, 1].forEach((side) => {
      const shPos = new THREE.Vector3(side * 0.19, 0.4, 0.0);
      const elPos = new THREE.Vector3(side * 0.21, 0.22, -0.1);
      const haPos = cfg.holdsPhone
        ? new THREE.Vector3(side * 0.045, 0.23, -0.25)
        : new THREE.Vector3(side * 0.11, 0.14, -0.22);
      const slEnd = shPos.clone().lerp(elPos, 0.58);
      upper.add(buildLimb(shPos, slEnd, 0.052, 0.055, shirtMat));
      upper.add(buildLimb(slEnd, elPos, 0.039, 0.034, skinMat));
      const el = new THREE.Mesh(jGeo, skinMat);
      el.position.copy(elPos);
      upper.add(el);
      upper.add(buildLimb(elPos, haPos, 0.034, 0.028, skinMat));
      const ha = new THREE.Mesh(hGeo, skinMat);
      ha.position.copy(haPos);
      upper.add(ha);
    });

    if (cfg.holdsPhone) {
      const pTex = PM.World.makeCanvasTexture(64, 112, (ctx, w, h) => {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#15803d';
        ctx.fillRect(0, 0, w, 18);
        ctx.fillStyle = '#dcfce7';
        ctx.fillRect(8, 28, 38, 14);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(16, 50, 40, 16);
        ctx.fillStyle = '#dcfce7';
        ctx.fillRect(8, 74, 34, 14);
      });
      disposableTexs.push(pTex);
      const phone = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.068, 0.118, 0.012)),
        sh.darkTrimMat
      );
      phone.position.set(0, 0.26, -0.27);
      phone.rotation.x = -0.58;
      const scr = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(0.058, 0.104)),
        trackMat(new THREE.MeshBasicMaterial({ map: pTex }))
      );
      scr.position.set(0, 0, 0.007);
      phone.add(scr);
      upper.add(phone);
    } else {
      // Mochila/bolsa apoiada no colo
      const bag = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.28, 0.22, 0.16)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 }))
      );
      bag.position.set(0, 0.16, -0.21);
      upper.add(bag);
    }

    pax.add(upper);
    pax.userData = {
      upper,
      headGroup,
      eyesGroup,
      baseYaw: cfg.lookYaw || 0.42,
      seed: Math.random() * Math.PI * 2,
      blinkTimer: 1.4 + Math.random() * 2.4,
    };
    return pax;
  }

  function buildTrunkItem(item, sh, pulsingLeds, disposableMats, disposableGeos, disposableTexs) {
    const g = new THREE.Group();

    function trackGeo(geo) {
      disposableGeos.push(geo);
      return geo;
    }
    function trackMat(mat) {
      disposableMats.push(mat);
      return mat;
    }

    if (!item || item.id === 'empty') {
      // Estepe + macaco no fundo do porta-malas vazio (nunca parece um buraco preto!)
      const spareTire = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.24, 0.085, 8, 18)), sh.tireMat);
      spareTire.rotation.x = Math.PI / 2;
      spareTire.position.set(-0.22, 0.09, 0.0);
      const spareRim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 12)), sh.alloyMat);
      spareRim.position.set(-0.22, 0.09, 0.0);
      const toolbox = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.32, 0.12, 0.2)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.3 }))
      );
      toolbox.position.set(0.32, 0.06, 0.08);
      g.add(spareTire, spareRim, toolbox);
      return g;
    }

    if (item.id === 'groceries') {
      const bagColors = [0xd4dce6, 0x2b85b3, 0xd4b644];
      const bagGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.14, 0.36, 10));
      for (let i = 0; i < 3; i++) {
        const bag = new THREE.Mesh(
          bagGeo,
          trackMat(new THREE.MeshStandardMaterial({ color: bagColors[i], roughness: 0.78 }))
        );
        bag.position.set(-0.38 + i * 0.38, 0.18, (i % 2) * 0.1 - 0.05);
        g.add(bag);
        const itemTop = new THREE.Mesh(
          trackGeo(
            i === 0
              ? new THREE.CylinderGeometry(0.035, 0.035, 0.28, 8)
              : new THREE.SphereGeometry(0.11, 10, 10)
          ),
          trackMat(new THREE.MeshStandardMaterial({ color: i === 1 ? 0x1d8a43 : 0xb36208, roughness: 0.68 }))
        );
        itemTop.position.set(bag.position.x, 0.38, bag.position.z);
        if (i === 0) itemTop.rotation.z = 0.25;
        g.add(itemTop);
      }
    } else if (item.id === 'gas') {
      const tankMat = trackMat(
        new THREE.MeshStandardMaterial({ color: 0x0b6da1, metalness: 0.45, roughness: 0.36 })
      );
      const tank = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.54, 18)), tankMat);
      tank.rotation.z = Math.PI / 2;
      tank.position.set(0, 0.23, 0);
      const handle = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.12, 0.025, 8, 16)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0x07527a, metalness: 0.5 }))
      );
      handle.rotation.y = Math.PI / 2;
      handle.position.set(0.3, 0.23, 0);
      const valve = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.08, 10)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0xd4a418, metalness: 0.8, roughness: 0.24 }))
      );
      valve.rotation.z = Math.PI / 2;
      valve.position.set(0.28, 0.23, 0);
      g.add(tank, handle, valve);
    } else if (item.id === 'pizza') {
      const boxGeo = trackGeo(new THREE.BoxGeometry(0.54, 0.065, 0.54));
      for (let i = 0; i < 4; i++) {
        const b = new THREE.Mesh(boxGeo, sh.pizzaBoxMat);
        b.position.set(0, 0.04 + i * 0.072, 0);
        b.rotation.y = i * 0.08;
        g.add(b);
      }
    } else if (item.id === 'speaker') {
      const box = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.84, 0.42, 0.38)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: 0.48, metalness: 0.3 }))
      );
      box.position.set(0, 0.22, 0);
      g.add(box);
      const ringGeo = trackGeo(new THREE.TorusGeometry(0.13, 0.02, 10, 20));
      const coneGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.05, 0.05, 16));
      const coneMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e2530, metalness: 0.5 }));
      [-0.23, 0.23].forEach((x, idx) => {
        const ring = new THREE.Mesh(
          ringGeo,
          trackMat(
            new THREE.MeshBasicMaterial({
              color: idx === 0 ? new THREE.Color(0.28, 1.35, 2.0) : new THREE.Color(1.5, 0.38, 2.0),
            })
          )
        );
        ring.position.set(x, 0.22, 0.195);
        const cone = new THREE.Mesh(coneGeo, coneMat);
        cone.rotation.x = Math.PI / 2;
        cone.position.set(x, 0.22, 0.18);
        g.add(ring, cone);
      });
    } else if (item.id === 'drinks') {
      const crate = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.64, 0.3, 0.44)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55 }))
      );
      crate.position.set(0, 0.15, 0);
      g.add(crate);
      const bottleMat = trackMat(
        new sh.PaintClass({ color: 0x137a38, roughness: 0.18, clearcoat: 1.0 })
      );
      const botGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.042, 0.34, 10));
      for (let x = -0.2; x <= 0.2; x += 0.13) {
        for (let z = -0.12; z <= 0.12; z += 0.12) {
          const bot = new THREE.Mesh(botGeo, bottleMat);
          bot.position.set(x, 0.24, z);
          g.add(bot);
        }
      }
    } else if (item.id === 'spy_case') {
      const caseMesh = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.74, 0.24, 0.48)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0x0f141c, metalness: 0.65, roughness: 0.32 }))
      );
      caseMesh.position.set(0, 0.13, 0);
      const screen = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.36, 0.18)), sh.spyWaveMat);
      screen.rotation.x = -Math.PI / 2;
      screen.position.set(-0.08, 0.255, 0);
      const ant = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.012, 0.02, 0.5)),
        sh.chromeMat
      );
      ant.position.set(0.26, 0.42, -0.12);
      const ledMat = trackMat(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.14, 0.14) }));
      const led = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.05, 10, 10)), ledMat);
      led.position.set(0.22, 0.28, 0.12);
      pulsingLeds.push(ledMat);
      g.add(caseMesh, screen, ant, led);
    } else if (item.id === 'drone') {
      const body = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.3, 0.11, 0.38)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0x0f141c, metalness: 0.7, roughness: 0.28 }))
      );
      body.position.set(0, 0.18, 0);
      const camMat = trackMat(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.14, 0.14) }));
      const cam = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.065, 10, 10)), camMat);
      cam.position.set(0, 0.14, 0.21);
      pulsingLeds.push(camMat);
      g.add(body, cam);

      const armMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2d3748, metalness: 0.6 }));
      const rotorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.35 }));
      const armGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.035, 0.045));
      const rotorGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.015, 16));
      [
        [-0.32, -0.24],
        [0.32, -0.24],
        [-0.32, 0.24],
        [0.32, 0.24],
      ].forEach(([rx, rz]) => {
        const arm = new THREE.Mesh(armGeo, armMat);
        arm.position.set(rx * 0.5, 0.18, rz * 0.5);
        arm.rotation.y = Math.atan2(rx, rz);
        const rotor = new THREE.Mesh(rotorGeo, rotorMat);
        rotor.position.set(rx, 0.23, rz);
        g.add(arm, rotor);
      });
    } else if (item.id === 'cloned_plates') {
      const fakePlates = ['XPT9Z11', 'KLM0A88', 'BRA4F22', 'RJM7C55'];
      const plGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.025, 0.2));
      fakePlates.forEach((p, idx) => {
        const tex = makePlateTexture(p);
        disposableTexs.push(tex);
        const pl = new THREE.Mesh(
          plGeo,
          trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 }))
        );
        pl.position.set((idx % 2) * 0.14 - 0.07, 0.04 + idx * 0.055, (idx - 1.5) * 0.08);
        pl.rotation.y = (idx - 1.5) * 0.24;
        g.add(pl);
      });
    } else if (item.id === 'rival_radio') {
      const base = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.68, 0.28, 0.36)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0x1a202c, metalness: 0.6, roughness: 0.38 }))
      );
      base.position.set(0, 0.15, 0);
      const screenMat = trackMat(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.3, 0.16, 0.16) }));
      const screen = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.32, 0.14)), screenMat);
      screen.position.set(-0.1, 0.18, 0.185);
      pulsingLeds.push(screenMat);
      const ant1 = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.012, 0.018, 0.56)),
        sh.chromeMat
      );
      ant1.position.set(0.24, 0.43, 0);
      g.add(base, screen, ant1);
    }

    return g;
  }

  function tagInspectable(obj, partName, inspectTargets) {
    obj.traverse((child) => {
      if (child.isMesh) {
        child.userData.inspectPart = partName;
        inspectTargets.push(child);
      }
    });
  }

  function create(vehicleCase) {
    const sh = getSharedAssets();
    const root = new THREE.Group();
    const modelId = vehicleCase.model.id;
    const bodyColor = vehicleCase.color.hex;

    const disposableGeos = [];
    const disposableMats = [];
    const disposableTexs = [];
    const inspectTargets = [];
    const pulsingLeds = [];

    function trackGeo(g) {
      disposableGeos.push(g);
      return g;
    }
    function trackMat(m) {
      disposableMats.push(m);
      return m;
    }

    // Pintura automotiva realista com verniz clearcoat equilibrado
    const bodyMat = trackMat(
      new sh.PaintClass({
        color: bodyColor,
        metalness: 0.48,
        roughness: 0.2,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.38,
      })
    );

    const dims = {
      hatch: { len: 4.0, wid: 1.86, baseH: 0.66, cabLen: 1.98, cabH: 0.68, cabZ: 0.14, wheelY: 0.35 },
      sedan: { len: 4.52, wid: 1.9, baseH: 0.65, cabLen: 2.04, cabH: 0.66, cabZ: 0.02, wheelY: 0.35 },
      suv: { len: 4.58, wid: 2.04, baseH: 0.82, cabLen: 2.52, cabH: 0.78, cabZ: 0.26, wheelY: 0.42 },
      van: { len: 4.7, wid: 2.06, baseH: 0.86, cabLen: 3.4, cabH: 0.94, cabZ: 0.4, wheelY: 0.4 },
    }[modelId];

    const sillY = 0.19;
    const beltY = dims.wheelY - 0.05 + dims.baseH;
    const cabFrontZ = dims.cabZ - dims.cabLen / 2;
    const cabRearZ = dims.cabZ + dims.cabLen / 2;
    const trunkLen = 1.06;
    const trunkFrontZ = dims.len / 2 - trunkLen;
    const zWheelFront = -dims.len / 2 + 0.78;
    const zWheelRear = dims.len / 2 - 0.78;
    const sideThick = 0.15;

    // ===== 0. CONTACT AO (CHASSI) =====
    const chassisAO = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(dims.wid + 0.55, dims.len + 0.65)),
      sh.contactShadowMat
    );
    chassisAO.rotation.x = -Math.PI / 2;
    chassisAO.position.set(0, 0.024, 0);
    root.add(chassisAO);

    // ===== 1. LATERAIS ESCULPIDAS COM ARCOS DE PARA-LAMA RECORTADOS =====
    const sideOffset = dims.wid / 2 - sideThick / 2 - 0.025;
    [-1, 1].forEach((side) => {
      const panel = buildSideBodyWithWheelWells(
        dims.len,
        sillY,
        beltY,
        dims.wheelY,
        dims.wheelY,
        zWheelFront,
        zWheelRear,
        sideThick,
        bodyMat,
        disposableGeos
      );
      panel.position.set(side * sideOffset, 0, 0);
      root.add(panel);

      // Forro interno escuro da porta (sempre no lado INTERNO em ambos os lados -1 e +1!)
      const innerCard = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.04, beltY - sillY - 0.12, cabRearZ - cabFrontZ - 0.08)),
        sh.darkTrimMat
      );
      innerCard.position.set(
        side * (dims.wid / 2 - sideThick - 0.025),
        sillY + (beltY - sillY) / 2,
        dims.cabZ
      );
      root.add(innerCard);

      // Friso lateral preto, maçaneta cromada, linha da porta e tampa de combustível
      const sx = side * (dims.wid / 2 - 0.005);
      const trim = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.03, 0.055, dims.len * 0.42)),
        sh.darkTrimMat
      );
      trim.position.set(sx, sillY + 0.24, 0.05);
      const handleRecess = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.052, 0.17)), sh.darkTrimMat);
      handleRecess.position.set(sx + side * 0.004, beltY - 0.11, dims.cabZ + 0.18);
      const handle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.026, 0.145)), sh.chromeMat);
      handle.position.set(sx + side * 0.015, beltY - 0.11, dims.cabZ + 0.18);
      // Vincos sutis de divisão das portas
      const doorSeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.008, beltY - sillY - 0.08, 0.014)), sh.darkTrimMat);
      doorSeam.position.set(sx + side * 0.004, sillY + (beltY - sillY) / 2, dims.cabZ + 0.25);
      const frontSeam = doorSeam.clone();
      frontSeam.position.z = cabFrontZ + 0.18;
      if (side === -1) {
        const fuelCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.095, 0.095, 0.012, 12)), sh.darkTrimMat);
        fuelCap.rotation.z = Math.PI / 2;
        fuelCap.position.set(sx - 0.003, beltY - 0.2, zWheelRear + 0.26);
        root.add(fuelCap);
      }

      // Retrovisor externo aerodinâmico com seta LED âmbar integrada!
      const mirrorArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.13, 0.032, 0.042)), sh.darkTrimMat);
      mirrorArm.position.set(sx + side * 0.055, beltY + 0.055, cabFrontZ + 0.26);
      const mirrorCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.072, 12, 8)), bodyMat);
      mirrorCap.scale.set(1.22, 0.72, 0.68);
      mirrorCap.position.set(sx + side * 0.145, beltY + 0.08, cabFrontZ + 0.26);
      const mirrorLed = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.11, 0.014, 0.016)),
        trackMat(new THREE.MeshBasicMaterial({ color: 0xf59e0b }))
      );
      mirrorLed.position.set(sx + side * 0.155, beltY + 0.08, cabFrontZ + 0.214);
      const mirrorGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.12, 0.068)), sh.chromeMat);
      mirrorGlass.position.set(sx + side * 0.145, beltY + 0.08, cabFrontZ + 0.308);
      root.add(trim, handleRecess, handle, doorSeam, frontSeam, mirrorArm, mirrorCap, mirrorLed, mirrorGlass);
    });

    // Assoalho rebaixado escuro formando cavidade oca real da cabine!
    const cabinFloor = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dims.wid - 0.34, 0.08, dims.len - 0.45)),
      sh.carpetMat
    );
    cabinFloor.position.set(0, sillY + 0.03, 0);
    cabinFloor.receiveShadow = true;
    root.add(cabinFloor);

    // Console central escuro entre os bancos + alavanca de câmbio
    const consoleBox = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.24, 0.28, 1.05)),
      sh.darkTrimMat
    );
    consoleBox.position.set(0, sillY + 0.18, dims.cabZ - 0.18);
    const gearStick = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.012, 0.015, 0.22, 8)), sh.chromeMat);
    gearStick.position.set(0, sillY + 0.38, dims.cabZ - 0.36);
    const gearKnob = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.032, 10, 8)), sh.darkTrimMat);
    gearKnob.position.set(0, sillY + 0.49, dims.cabZ - 0.36);
    root.add(consoleBox, gearStick, gearKnob);

    // Capô central superior inclinado corretamente (-0.11 desce até a grade em -Z!)
    const hoodLen = Math.max(0.55, cabFrontZ - -dims.len / 2);
    const hoodTop = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dims.wid - 0.08, 0.075, hoodLen + 0.02)),
      bodyMat
    );
    hoodTop.position.set(0, beltY - 0.03 - Math.sin(0.11) * (hoodLen / 2), -dims.len / 2 + hoodLen / 2 + 0.01);
    hoodTop.rotation.x = -0.11;
    hoodTop.castShadow = true;
    hoodTop.receiveShadow = true;
    root.add(hoodTop);

    // Parede corta-fogo sob o para-brisa + preenchimento do cofre do motor
    const engineBlock = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dims.wid - 0.36, beltY - sillY - 0.22, hoodLen - 0.16)),
      sh.darkTrimMat
    );
    engineBlock.position.set(0, sillY + (beltY - sillY - 0.22) / 2, -dims.len / 2 + hoodLen / 2 + 0.06);
    root.add(engineBlock);

    // Para-choque dianteiro na cor do carro + grade inferior tipo colmeia + faróis de milha
    const frontBumper = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dims.wid + 0.02, 0.26, 0.18)),
      bodyMat
    );
    frontBumper.position.set(0, sillY + 0.13, -dims.len / 2 + 0.04);
    const lowerGrille = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dims.wid * 0.56, 0.14, 0.05)),
      sh.grilleMat
    );
    lowerGrille.position.set(0, sillY + 0.1, -dims.len / 2 - 0.04);
    const upperGrille = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dims.wid * 0.44, 0.18, 0.05)),
      sh.grilleMat
    );
    upperGrille.position.set(0, beltY - 0.24, -dims.len / 2 - 0.02);
    const badge = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 14)),
      sh.chromeMat
    );
    badge.rotation.x = Math.PI / 2;
    badge.position.set(0, beltY - 0.24, -dims.len / 2 - 0.052);
    root.add(frontBumper, lowerGrille, upperGrille, badge);

    // Faróis de milha embutidos no para-choque dianteiro
    const fogGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.03, 12));
    [-dims.wid * 0.36, dims.wid * 0.36].forEach((fx) => {
      const fog = new THREE.Mesh(fogGeo, sh.fogLightMat);
      fog.rotation.x = Math.PI / 2;
      fog.position.set(fx, sillY + 0.11, -dims.len / 2 - 0.045);
      root.add(fog);
    });

    // ===== 2. PORTA-MALAS DETALHADO (FORRO, ESTEPE, TRIÂNGULO, PISTÕES) =====
    const trunkZ = dims.len / 2 - trunkLen / 2;
    const trunkFloor = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dims.wid - 0.34, 0.08, trunkLen)),
      sh.carpetMat
    );
    trunkFloor.position.set(0, sillY + 0.18, trunkZ);
    root.add(trunkFloor);

    // Paredes laterais internas forradas (caixas de roda revestidas) + soleira de proteção
    const trunkSideGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.34, trunkLen - 0.08));
    [-dims.wid / 2 + 0.24, dims.wid / 2 - 0.24].forEach((sx) => {
      const sideWall = new THREE.Mesh(trunkSideGeo, sh.carpetMat);
      sideWall.position.set(sx, sillY + 0.36, trunkZ);
      root.add(sideWall);
    });
    const scuffPlate = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dims.wid - 0.36, 0.045, 0.12)),
      sh.darkTrimMat
    );
    scuffPlate.position.set(0, sillY + 0.23, dims.len / 2 - 0.12);
    root.add(scuffPlate);

    // Borda do compartimento do estepe + chave de roda + triângulo vermelho no canto!
    const spareCover = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.02, 16)),
      sh.darkTrimMat
    );
    spareCover.position.set(0, sillY + 0.222, trunkZ - 0.02);
    const triMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 }));
    const warnTri = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.11, 0.018, 6, 3)), triMat);
    warnTri.rotation.x = Math.PI / 2;
    warnTri.rotation.z = Math.PI / 6;
    warnTri.position.set(dims.wid / 2 - 0.42, sillY + 0.24, trunkZ + 0.18);
    const jackBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.08, 0.26)), sh.darkTrimMat);
    jackBox.position.set(-dims.wid / 2 + 0.42, sillY + 0.26, trunkZ + 0.16);
    root.add(spareCover, warnTri, jackBox);

    // Divisória traseira mais baixa + pequena luminária interna protegida da mala
    const bulkheadH = Math.max(0.28, (beltY - sillY) * 0.62);
    const rearBulkhead = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dims.wid - 0.32, bulkheadH, 0.08)),
      sh.carpetMat
    );
    rearBulkhead.position.set(0, sillY + 0.18 + bulkheadH / 2, trunkFrontZ);
    const trunkBulbMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x334155 }));
    const trunkBulb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.026, 0.06)), trunkBulbMat);
    trunkBulb.position.set(0, sillY + 0.18 + bulkheadH - 0.05, trunkFrontZ + 0.05);
    root.add(rearBulkhead, trunkBulb);

    // Pistões a gás (aparecem quando o porta-malas abre!)
    const strutGroup = new THREE.Group();
    const strutGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.44, 6));
    [-dims.wid / 2 + 0.22, dims.wid / 2 - 0.22].forEach((sx) => {
      const strut = new THREE.Mesh(strutGeo, sh.chromeMat);
      strut.position.set(sx, beltY + 0.18, trunkFrontZ + 0.28);
      strut.rotation.x = 0.48;
      strutGroup.add(strut);
    });
    strutGroup.visible = false;
    root.add(strutGroup);

    const rearBumper = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dims.wid + 0.02, 0.28, 0.16)),
      bodyMat
    );
    rearBumper.position.set(0, sillY + 0.14, dims.len / 2 - 0.04);
    const rearDiffuser = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dims.wid * 0.72, 0.11, 0.05)),
      sh.darkTrimMat
    );
    rearDiffuser.position.set(0, sillY + 0.06, dims.len / 2 + 0.03);
    root.add(rearBumper, rearDiffuser);

    const exhaust = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.22, 12)),
      sh.chromeMat
    );
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(-dims.wid * 0.32, sillY + 0.05, dims.len / 2 + 0.05);
    root.add(exhaust);

    const smokePuffs = [];
    const puffGeo = trackGeo(new THREE.SphereGeometry(0.07, 8, 8));
    for (let s = 0; s < 3; s++) {
      const pMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x9aa4b2,
          transparent: true,
          opacity: 0.12,
          depthWrite: false,
        })
      );
      const puff = new THREE.Mesh(puffGeo, pMat);
      puff.position.set(exhaust.position.x, exhaust.position.y, exhaust.position.z + 0.12 + s * 0.22);
      puff.userData.phase = s / 3;
      root.add(puff);
      smokePuffs.push(puff);
    }

    // Luz interna compartilhada (cabine OU porta-malas!) criada logo abaixo na seção da cabine

    const trunkItemGroup = buildTrunkItem(
      vehicleCase.trunkItem,
      sh,
      pulsingLeds,
      disposableMats,
      disposableGeos,
      disposableTexs
    );
    trunkItemGroup.position.set(0, sillY + 0.24, trunkZ);
    tagInspectable(trunkItemGroup, 'trunk', inspectTargets);
    root.add(trunkItemGroup);

    // Hitbox dedicada para o vão do porta-malas (facilita abrir/fechar olhando de trás!)
    const trunkZone = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dims.wid - 0.34, 0.65, trunkLen + 0.1)),
      sh.invisibleMat
    );
    trunkZone.position.set(0, sillY + 0.45, trunkZ);
    trunkZone.userData.inspectPart = 'trunk';
    inspectTargets.push(trunkZone);
    root.add(trunkZone);

    // Dobradiça e tampa traseira calculadas sob medida p/ Hatch, Sedan, SUV e Furgão (vedação 100% sem frestas!)
    const lidHingeZ = Math.min(cabRearZ - 0.02, dims.len / 2 - 0.34);
    const lidDeckLen = Math.max(0.34, dims.len / 2 - lidHingeZ);
    const trunkPivot = new THREE.Group();
    trunkPivot.position.set(0, beltY, lidHingeZ);
    const lidTop = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dims.wid - 0.2, 0.068, lidDeckLen)),
      bodyMat
    );
    lidTop.position.set(0, 0.0, lidDeckLen / 2);
    lidTop.castShadow = true;
    // Face vertical traseira desce até sobrepor o para-choque e fecha 100% a largura entre os para-lamas!
    const lidLipH = Math.max(0.28, (beltY - sillY) - 0.13);
    const lidLip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dims.wid - 0.18, lidLipH, 0.085)),
      bodyMat
    );
    lidLip.position.set(0, -lidLipH / 2 + 0.02, lidDeckLen - 0.02);
    const lidChromeStrip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dims.wid * 0.44, 0.03, 0.024)),
      sh.chromeMat
    );
    lidChromeStrip.position.set(0, -0.06, lidDeckLen + 0.024);
    const rearBadge = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.034, 0.034, 0.022, 12)),
      sh.chromeMat
    );
    rearBadge.rotation.x = Math.PI / 2;
    rearBadge.position.set(0, -0.12, lidDeckLen + 0.025);
    // Refletores vermelhos ("olho de gato") embutidos no para-choque traseiro
    const reflMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xb91c1c }));
    [-dims.wid * 0.34, dims.wid * 0.34].forEach((rx) => {
      const refl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.028, 0.018)), reflMat);
      refl.position.set(rx, sillY + 0.1, dims.len / 2 + 0.044);
      root.add(refl);
    });
    // Forro interno escuro sob a tampa da mala
    const lidLiner = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dims.wid - 0.28, 0.02, Math.max(0.22, lidDeckLen - 0.06))),
      sh.carpetMat
    );
    lidLiner.position.set(0, -0.036, lidDeckLen / 2);
    trunkPivot.add(lidTop, lidLip, lidChromeStrip, rearBadge, lidLiner);
    tagInspectable(trunkPivot, 'trunk', inspectTargets);
    root.add(trunkPivot);

    // ===== 3. CABINE AERODINÂMICA =====
    const roofY = beltY + dims.cabH;
    const roofShorten = modelId === 'van' ? 0.18 : 0.42;
    const roofLen = dims.cabLen - roofShorten;
    const roofCenterZ = dims.cabZ + roofShorten * 0.18;

    const roof = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dims.wid - 0.24, 0.09, roofLen)),
      bodyMat
    );
    roof.position.set(0, roofY, roofCenterZ);
    roof.castShadow = true;
    root.add(roof);

    if (modelId === 'suv') {
      const railGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.06, roofLen * 0.85));
      [-dims.wid / 2 + 0.22, dims.wid / 2 - 0.22].forEach((rx) => {
        const rail = new THREE.Mesh(railGeo, sh.darkTrimMat);
        rail.position.set(rx, roofY + 0.07, roofCenterZ);
        root.add(rail);
      });
    } else {
      const fin = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.04, 0.13, 4)), bodyMat);
      fin.position.set(0, roofY + 0.08, roofCenterZ + roofLen * 0.35);
      fin.rotation.x = -0.35;
      root.add(fin);
    }

    const frontRoofZ = roofCenterZ - roofLen / 2;
    const rearRoofZ = roofCenterZ + roofLen / 2;
    const aSlopeZ = frontRoofZ - cabFrontZ;
    const aLen = Math.hypot(dims.cabH, aSlopeZ);
    const aAngle = Math.atan2(aSlopeZ, dims.cabH);
    const cSlopeZ = cabRearZ - rearRoofZ;
    const cLen = Math.hypot(dims.cabH, cSlopeZ);
    const cAngle = -Math.atan2(cSlopeZ, dims.cabH);

    const aPillarGeo = trackGeo(new THREE.BoxGeometry(0.09, aLen + 0.04, 0.09));
    const bPillarGeo = trackGeo(new THREE.BoxGeometry(0.07, dims.cabH, 0.1));
    const cPillarGeo = trackGeo(new THREE.BoxGeometry(0.11, cLen + 0.04, 0.13));

    [-dims.wid / 2 + 0.13, dims.wid / 2 - 0.13].forEach((px) => {
      const aPillar = new THREE.Mesh(aPillarGeo, bodyMat);
      aPillar.position.set(px, beltY + dims.cabH / 2, (cabFrontZ + frontRoofZ) / 2);
      aPillar.rotation.x = aAngle;

      const bPillar = new THREE.Mesh(bPillarGeo, sh.darkTrimMat);
      bPillar.position.set(px, beltY + dims.cabH / 2, dims.cabZ + 0.25);

      const cPillar = new THREE.Mesh(cPillarGeo, bodyMat);
      cPillar.position.set(px, beltY + dims.cabH / 2, (cabRearZ + rearRoofZ) / 2);
      cPillar.rotation.x = cAngle;
      root.add(aPillar, bPillar, cPillar);
    });

    // Conjunto do para-brisa alinhado EXATAMENTE ao ângulo das colunas A (zero inversão!)
    const windshieldGroup = new THREE.Group();
    windshieldGroup.position.set(0, beltY + dims.cabH / 2, (cabFrontZ + frontRoofZ) / 2);
    windshieldGroup.rotation.x = aAngle;

    const windshield = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(dims.wid - 0.3, aLen - 0.02)),
      sh.frontGlassMat
    );
    windshieldGroup.add(windshield);

    // Adesivo PBR no para-brisa (colado dentro do mesmo plano inclinado!)
    const stickerTex = makeStickerTexture(vehicleCase.sticker);
    if (stickerTex) {
      disposableTexs.push(stickerTex);
      const stickerMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: stickerTex,
          roughness: 0.32,
          metalness: 0.05,
          emissive: 0xffffff,
          emissiveMap: stickerTex,
          emissiveIntensity: 0.16,
          side: THREE.DoubleSide,
        })
      );
      const stickerMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.42, 0.28)), stickerMat);
      stickerMesh.position.set(dims.wid / 2 - 0.42, aLen * 0.22, -0.022);
      stickerMesh.rotation.y = Math.PI;
      tagInspectable(stickerMesh, 'sticker', inspectTargets);
      windshieldGroup.add(stickerMesh);
    }
    root.add(windshieldGroup);

    const wiperGeo = trackGeo(new THREE.BoxGeometry(0.48, 0.02, 0.02));
    [-0.32, 0.22].forEach((wx) => {
      const wiper = new THREE.Mesh(wiperGeo, sh.darkTrimMat);
      wiper.position.set(wx, beltY + 0.04, cabFrontZ - 0.01);
      wiper.rotation.z = 0.12;
      root.add(wiper);
    });

    const rearGlass = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(dims.wid - 0.32, cLen - 0.02)),
      sh.rearGlassMat
    );
    rearGlass.position.set(0, beltY + dims.cabH / 2, (cabRearZ + rearRoofZ) / 2);
    rearGlass.rotation.x = cAngle;
    root.add(rearGlass);

    // Vidros laterais móveis
    const sideWinLen = Math.max(1.1, roofLen + 0.18);
    const sideWinGeo = trackGeo(new THREE.BoxGeometry(0.032, dims.cabH - 0.06, sideWinLen));
    const leftWindow = new THREE.Mesh(sideWinGeo, sh.tintGlassMat);
    const rightWindow = new THREE.Mesh(sideWinGeo, sh.tintGlassMat);
    const winUpY = beltY + dims.cabH / 2;
    const winDownY = beltY - dims.cabH / 2 + 0.07;
    leftWindow.position.set(-dims.wid / 2 + 0.12, winUpY, roofCenterZ);
    rightWindow.position.set(dims.wid / 2 - 0.12, winUpY, roofCenterZ);
    tagInspectable(leftWindow, 'driver', inspectTargets);
    tagInspectable(rightWindow, 'driver', inspectTargets);
    root.add(leftWindow, rightWindow);

    // ===== 4. INTERIOR DETALHADO, CONSOLE, VOLANTE & MOTORISTA =====
    const dash = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dims.wid - 0.3, 0.29, 0.44)),
      sh.darkTrimMat
    );
    dash.position.set(0, beltY - 0.08, cabFrontZ + 0.25);

    // Cobertura (cowl) do painel de instrumentos
    const gaugeCowl = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.56, 0.06, 0.26)),
      sh.darkTrimMat
    );
    gaugeCowl.position.set(-0.44, beltY + 0.085, cabFrontZ + 0.34);

    // Tela de instrumentos + GPS multimídia (posição livre sem colidir com saídas de ar!)
    const dashScreen = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.86, 0.2)), sh.dashScreenMat);
    dashScreen.position.set(-0.18, beltY - 0.02, cabFrontZ + 0.475);

    // Saídas de ar-condicionado fora da tela (esquerda e direita do painel)
    const ventGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.055, 0.025));
    [-0.69, 0.36, 0.56].forEach((vx) => {
      const vent = new THREE.Mesh(ventGeo, sh.grilleMat);
      vent.position.set(vx, beltY + 0.01, cabFrontZ + 0.474);
      const ventTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.125, 0.01, 0.026)), sh.chromeMat);
      ventTrim.position.set(vx, beltY + 0.01, cabFrontZ + 0.476);
      root.add(vent, ventTrim);
    });

    // Porta-luvas + puxador cromado
    const gloveDoor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.14, 0.02)), sh.seatMat);
    gloveDoor.position.set(0.44, beltY - 0.14, cabFrontZ + 0.468);
    const gloveHandle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.018, 0.026)), sh.chromeMat);
    gloveHandle.position.set(0.32, beltY - 0.10, cabFrontZ + 0.478);

    // Pedaleira (acelerador, freio, embreagem) + tapetes
    [-0.56, -0.46, -0.36].forEach((px) => {
      const pedal = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.045, 0.075, 0.018)), sh.chromeMat);
      pedal.position.set(px, sillY + 0.12, cabFrontZ + 0.24);
      pedal.rotation.x = 0.5;
      root.add(pedal);
    });
    const matGeo = trackGeo(new THREE.BoxGeometry(0.44, 0.018, 0.46));
    [-0.44, 0.44].forEach((mx) => {
      const floorMat = new THREE.Mesh(matGeo, sh.carpetMat);
      floorMat.position.set(mx, sillY + 0.052, cabFrontZ + 0.44);
      root.add(floorMat);
    });

    // Botões giratórios do A/C + porta-copos + freio de mão no console central
    [-0.07, 0, 0.07].forEach((dx) => {
      const dial = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.019, 0.019, 0.024, 10)), sh.chromeMat);
      dial.rotation.x = Math.PI / 2;
      dial.position.set(dx, sillY + 0.34, cabFrontZ + 0.476);
      root.add(dial);
    });
    const cupGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.04, 0.04, 10));
    [-0.05, 0.05].forEach((cx) => {
      const cup = new THREE.Mesh(cupGeo, sh.grilleMat);
      cup.position.set(cx, sillY + 0.325, dims.cabZ - 0.14);
      root.add(cup);
    });
    const handbrake = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.045, 0.26)), sh.darkTrimMat);
    handbrake.position.set(0.06, sillY + 0.35, dims.cabZ + 0.06);
    handbrake.rotation.x = -0.35;
    const hbBtn = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 8)), sh.chromeMat);
    hbBtn.rotation.x = Math.PI / 2 - 0.35;
    hbBtn.position.set(0.06, sillY + 0.39, dims.cabZ - 0.055);

    // Apoio de braço central
    const armrest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.14, 0.36)), sh.seatMat);
    armrest.position.set(0, sillY + 0.36, dims.cabZ + 0.22);

    root.add(dash, gaugeCowl, dashScreen, gloveDoor, gloveHandle, handbrake, hbBtn, armrest);

    // Distância ergonômica fixa entre volante e assento (elimina braços esticados!)
    const frontSeatZ = cabFrontZ + 0.94;
    const seatBaseY = beltY - 0.44;
    const backrestGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.54, 0.095));
    const cushionGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.11, 0.44));
    const headrestGeo = trackGeo(new THREE.BoxGeometry(0.21, 0.145, 0.075));
    const postGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 8));
    [-0.44, 0.44].forEach((sx) => {
      const cushion = new THREE.Mesh(cushionGeo, sh.seatMat);
      cushion.position.set(sx, seatBaseY, frontSeatZ);
      const backrest = new THREE.Mesh(backrestGeo, sh.seatMat);
      backrest.position.set(sx, seatBaseY + 0.3, frontSeatZ + 0.21);
      backrest.rotation.x = -0.16;
      // Hastes cromadas do encosto de cabeça
      [-0.06, 0.06].forEach((px) => {
        const post = new THREE.Mesh(postGeo, sh.chromeMat);
        post.position.set(sx + px, seatBaseY + 0.6, frontSeatZ + 0.255);
        root.add(post);
      });
      const headrest = new THREE.Mesh(headrestGeo, sh.seatMat);
      headrest.position.set(sx, seatBaseY + 0.67, frontSeatZ + 0.26);
      root.add(cushion, backrest, headrest);
    });

    // Banco traseiro inteiriço com 2 encostos de cabeça (bem atrás dos bancos dianteiros)
    const rearBenchZ = Math.max(frontSeatZ + 0.86, dims.cabZ + Math.min(0.86, dims.cabLen * 0.32));
    const rearCushion = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dims.wid - 0.44, 0.12, 0.42)),
      sh.seatMat
    );
    rearCushion.position.set(0, seatBaseY + 0.02, rearBenchZ);
    const rearBack = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dims.wid - 0.44, 0.5, 0.095)),
      sh.seatMat
    );
    rearBack.position.set(0, seatBaseY + 0.32, rearBenchZ + 0.19);
    rearBack.rotation.x = -0.14;
    root.add(rearCushion, rearBack);
    [-0.4, 0.4].forEach((hx) => {
      const rHead = new THREE.Mesh(headrestGeo, sh.seatMat);
      rHead.position.set(hx, seatBaseY + 0.63, rearBenchZ + 0.23);
      root.add(rHead);
    });

    // Forros internos das portas dianteiras (apoio de braço + maçaneta cromada)
    [-1, 1].forEach((side) => {
      const px = side * (dims.wid / 2 - 0.17);
      const innerArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.065, 0.62)), sh.darkTrimMat);
      innerArm.position.set(px, beltY - 0.24, frontSeatZ - 0.08);
      const innerHandle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.03, 0.11)), sh.chromeMat);
      innerHandle.position.set(px - side * 0.025, beltY - 0.12, frontSeatZ - 0.24);
      root.add(innerArm, innerHandle);
    });

    // Para-sóis dobrados sob o teto dianteiro
    [-0.38, 0.38].forEach((vx) => {
      const visor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.025, 0.16)), sh.darkTrimMat);
      visor.position.set(vx, roofY - 0.06, frontRoofZ + 0.18);
      visor.rotation.x = 0.08;
      root.add(visor);
    });

    // Retrovisor interno + pinheirinho cheirinho pendurado!
    const mirrorStem = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.08, 0.022)), sh.darkTrimMat);
    mirrorStem.position.set(0, roofY - 0.08, frontRoofZ + 0.12);
    const mirrorBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.065, 0.03)), sh.darkTrimMat);
    mirrorBox.position.set(0, roofY - 0.125, frontRoofZ + 0.12);
    const mirrorGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.19, 0.048)), sh.chromeMat);
    mirrorGlass.position.set(0, roofY - 0.125, frontRoofZ + 0.137);
    const airFreshPivot = new THREE.Group();
    airFreshPivot.position.set(0, roofY - 0.155, frontRoofZ + 0.12);
    const freshString = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.006, 0.08, 0.006)), sh.chromeMat);
    freshString.position.set(0, -0.04, 0);
    const pineMat = trackMat(new THREE.MeshStandardMaterial({ color: vehicleCase.isGringo ? 0xfacc15 : 0x16a34a, roughness: 0.7 }));
    const freshPine = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.036, 0.085, 3)), pineMat);
    freshPine.position.set(0, -0.1, 0);
    airFreshPivot.add(freshString, freshPine);
    root.add(mirrorStem, mirrorBox, mirrorGlass, airFreshPivot);

    // Posição do volante relativa ao motorista (3 raios + coluna + haste de seta!)
    const steeringPos = new THREE.Vector3(-0.44, beltY + 0.04, cabFrontZ + 0.48);
    const steeringGroup = new THREE.Group();
    steeringGroup.position.copy(steeringPos);
    steeringGroup.rotation.x = 0.35;
    const wheelRim = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.155, 0.022, 10, 22)),
      sh.darkTrimMat
    );
    const wheelHub = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.034, 12)),
      sh.darkTrimMat
    );
    wheelHub.rotation.x = Math.PI / 2;
    const wheelEmblem = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.038, 10)),
      sh.chromeMat
    );
    wheelEmblem.rotation.x = Math.PI / 2;
    const redStripe = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.024, 0.048, 0.048)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0xef4444 }))
    );
    redStripe.position.set(0, 0.155, 0);
    const spoke = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.028, 0.02)), sh.chromeMat);
    const spokeBot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.14, 0.02)), sh.chromeMat);
    spokeBot.position.set(0, -0.075, 0);
    const colShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.034, 0.038, 0.18, 10)), sh.darkTrimMat);
    colShaft.rotation.x = Math.PI / 2;
    colShaft.position.set(0, 0, -0.09);
    const stalkL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.014, 0.014)), sh.darkTrimMat);
    stalkL.position.set(-0.08, 0.01, -0.05);
    const stalkR = stalkL.clone();
    stalkR.position.x = 0.08;
    steeringGroup.add(wheelRim, wheelHub, wheelEmblem, redStripe, spoke, spokeBot, colShaft, stalkL, stalkR);
    root.add(steeringGroup);

    // Botão pisca-alerta vermelho iluminado no console + garrafinha d'água no porta-copos
    const hazardBtn = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.048, 0.034, 0.02)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0xef4444 }))
    );
    hazardBtn.position.set(0.02, beltY + 0.07, cabFrontZ + 0.468);
    const bottle = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.16, 8)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.72, roughness: 0.15 }))
    );
    bottle.position.set(-0.05, sillY + 0.405, dims.cabZ - 0.14);
    const bottleCap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.025, 8)),
      trackMat(new THREE.MeshLambertMaterial({ color: 0x0284c7 }))
    );
    bottleCap.position.set(-0.05, sillY + 0.495, dims.cabZ - 0.14);
    root.add(hazardBtn, bottle, bottleCap);

    // Suporte de celular no painel (encaixado firmemente no topo do dash + inspecionável com [E]!)
    // Mostra rota válida, rota perdida (App/Gringo) OU mensagem/rota suspeita de infiltrado!
    if (vehicleCase.phoneMode && vehicleCase.phoneMode !== 'none') {
      const suctionBase = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.038, 0.044, 0.022, 10)),
        sh.darkTrimMat
      );
      suctionBase.position.set(-0.04, beltY + 0.072, cabFrontZ + 0.35);
      const mountArm = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.012, 0.014, 0.105, 8)),
        sh.darkTrimMat
      );
      mountArm.position.set(-0.04, beltY + 0.125, cabFrontZ + 0.36);
      mountArm.rotation.x = 0.18;

      const phoneCase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.195, 0.018)), sh.darkTrimMat);
      phoneCase.position.set(-0.04, beltY + 0.205, cabFrontZ + 0.385);
      phoneCase.rotation.y = -0.56; // Virado pro motorista e legível da janela!
      phoneCase.rotation.x = -0.08;

      const pMode = vehicleCase.phoneMode;
      const pNote = vehicleCase.phoneNote;
      const dashPhoneTex = PM.World.makeCanvasTexture(144, 240, (ctx, w, h) => {
        if (pMode === 'suspicious' && pNote) {
          ctx.fillStyle = '#1f070a';
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = '#991b1b';
          ctx.fillRect(0, 0, w, 40);
          ctx.fillStyle = '#fef08a';
          ctx.font = 'bold 14px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('⚠️ ' + pNote.title, w / 2, 25);
          ctx.fillStyle = '#7f1d1d';
          ctx.fillRect(10, 56, w - 20, 62);
          ctx.fillStyle = '#fecaca';
          ctx.font = 'bold 12px monospace';
          ctx.fillText(pNote.line1, w / 2, 82);
          ctx.fillText(pNote.line2, w / 2, 104);
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(22, 195);
          ctx.lineTo(72, 148);
          ctx.lineTo(118, 162);
          ctx.stroke();
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(72, 148, 8, 0, Math.PI * 2);
          ctx.fill();
        } else if (pMode === 'app') {
          ctx.fillStyle = '#0c1f35';
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(0, 0, w, 38);
          ctx.fillStyle = '#facc15';
          ctx.font = 'bold 13px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('APP • RECALCULANDO', w / 2, 24);
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(24, 182);
          ctx.quadraticCurveTo(108, 122, 68, 56);
          ctx.stroke();
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(68, 56, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#111827';
          ctx.fillRect(8, 190, w - 16, 40);
          ctx.fillStyle = '#4ade80';
          ctx.font = 'bold 17px monospace';
          ctx.fillText('R$ 24,50', w / 2, 216);
        } else if (pMode === 'gringo') {
          ctx.fillStyle = '#0f2933';
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = '#b45309';
          ctx.fillRect(0, 0, w, 38);
          ctx.fillStyle = '#fef08a';
          ctx.font = 'bold 14px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('WRONG TURN!', w / 2, 24);
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(30, 185);
          ctx.lineTo(100, 120);
          ctx.lineTo(50, 62);
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 13px sans-serif';
          ctx.fillText('COPACABANA →', w / 2, 214);
        } else {
          ctx.fillStyle = '#0b2220';
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = '#14532d';
          ctx.fillRect(0, 0, w, 38);
          ctx.fillStyle = '#bbf7d0';
          ctx.font = 'bold 14px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('VILA DO SOL ✓', w / 2, 24);
          ctx.strokeStyle = '#22c55e';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(34, 185);
          ctx.quadraticCurveTo(72, 124, 72, 62);
          ctx.stroke();
          ctx.fillStyle = '#4ade80';
          ctx.beginPath();
          ctx.arc(72, 62, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#e2e8f0';
          ctx.font = 'bold 12px sans-serif';
          ctx.fillText('ROTA NORMAL', w / 2, 214);
        }
      });
      disposableTexs.push(dashPhoneTex);
      const phoneScreen = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(0.098, 0.18)),
        trackMat(new THREE.MeshBasicMaterial({ map: dashPhoneTex }))
      );
      phoneScreen.position.set(0, 0, 0.0105);
      phoneCase.add(phoneScreen);
      if (pMode === 'suspicious') {
        const alertDotMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff2222 }));
        const alertDot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.011, 6, 6)), alertDotMat);
        alertDot.position.set(0.04, 0.082, 0.012);
        phoneCase.add(alertDot);
        pulsingLeds.push(alertDotMat);
      }

      const usbCord = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.0045, 0.0045, 0.14, 5)),
        sh.darkTrimMat
      );
      usbCord.position.set(-0.04, beltY + 0.08, cabFrontZ + 0.42);
      usbCord.rotation.x = 0.42;

      tagInspectable(phoneCase, 'phone', inspectTargets);
      root.add(suctionBase, mountArm, phoneCase, usbCord);
    }

    if (vehicleCase.isAppDriver) {
      // Kit Uber (pacotinho de balinhas + garrafinha no banco do carona)
      const candyBag = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.16, 0.06, 0.2)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.5 }))
      );
      candyBag.position.set(0.42, seatBaseY + 0.09, frontSeatZ - 0.02);
      candyBag.rotation.y = 0.4;
      root.add(candyBag);
    }

    // Passageiros traseiros detalhados e animados (1 ou 2 em carros de app / gringos!)
    const passengers = [];
    const paxCount = vehicleCase.passengerCount || (vehicleCase.hasPassenger ? 1 : 0);
    if (paxCount > 0) {
      const paxPresets = [
        { skin: '#c68642', shirt: 0x7c3aed, pants: 0x1e293b, hair: 0x18181b, hasBun: true, hasGlasses: false, holdsPhone: true, lookYaw: 0.48 },
        { skin: '#e0ac69', shirt: 0x0284c7, pants: 0x111827, hair: 0x3b2618, hasBun: false, hasGlasses: true, holdsPhone: false, lookYaw: 0.32 },
        { skin: '#f1c27d', shirt: 0xf97316, pants: 0x1f2937, hair: 0x78350f, hasBun: false, hasGlasses: true, holdsPhone: true, lookYaw: 0.42 },
      ];
      const seatsX = paxCount >= 2 ? [0.4, -0.38] : [0.4];
      seatsX.forEach((sx, idx) => {
        const preset = paxPresets[(idx + (vehicleCase.isGringo ? 2 : 0)) % paxPresets.length];
        const pax = buildPassenger(preset, sh, disposableMats, disposableGeos, disposableTexs);
        pax.position.set(sx, seatBaseY + 0.02, rearBenchZ - 0.04);
        root.add(pax);
        passengers.push(pax);
      });
    }

    const driverBasePos = new THREE.Vector3(-0.44, seatBaseY + 0.02, frontSeatZ - 0.02);
    const steeringTargetLocal = new THREE.Vector3().subVectors(steeringPos, driverBasePos);
    const driver = buildDriver(
      vehicleCase.driverAppearance,
      sh,
      disposableMats,
      disposableGeos,
      disposableTexs,
      steeringTargetLocal
    );
    driver.position.copy(driverBasePos);
    root.add(driver);

    const driverZone = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.45, dims.cabH + 0.08, 0.92)),
      sh.invisibleMat
    );
    driverZone.position.set(-dims.wid / 2, beltY + dims.cabH / 2, dims.cabZ - 0.16);
    driverZone.userData.inspectPart = 'driver';
    inspectTargets.push(driverZone);
    root.add(driverZone);

    // 1 ÚNICA PointLight interna curta (sempre visible=true p/ ZERO recompilação de shader no WebGL!)
    const cabinBulbMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x334155 }));
    const cabinBulb = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.22, 0.032, 0.13)),
      cabinBulbMat
    );
    cabinBulb.position.set(0, roofY - 0.055, roofCenterZ - 0.1);
    root.add(cabinBulb);
    const interiorLight = new THREE.PointLight(0xffeec2, 0, 3.6);
    interiorLight.position.set(-0.22, roofY - 0.14, roofCenterZ - 0.12);
    interiorLight.visible = true;
    root.add(interiorLight);

    // ===== 5. FARÓIS PROJETORES MULTI-CÂMARA COM DRL LED & LENTE TRANSLÚCIDA =====
    const headlightMeshes = [];
    const headlightBeams = [];
    const housingGeo = trackGeo(new THREE.BoxGeometry(0.37, 0.175, 0.08));
    const opticPanelGeo = trackGeo(new THREE.BoxGeometry(0.34, 0.15, 0.028));
    const lensGeo = trackGeo(new THREE.BoxGeometry(0.355, 0.162, 0.018));
    const coneGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.9, 5.4, 16, 1, true));

    [-dims.wid / 2 + 0.34, dims.wid / 2 - 0.34].forEach((hx) => {
      const hy = beltY - 0.24;
      const hz = -dims.len / 2 - 0.005;
      const housing = new THREE.Mesh(housingGeo, sh.housingMat);
      housing.position.set(hx, hy, hz + 0.01);
      const reflector = new THREE.Mesh(opticPanelGeo, sh.headlightMatOff);
      reflector.position.set(hx, hy, hz - 0.022);
      if (hx > 0) reflector.scale.x = -1; // Simetria espelhada da fita DRL!
      tagInspectable(reflector, 'lights', inspectTargets);
      const lens = new THREE.Mesh(lensGeo, sh.headlightLensMat);
      lens.position.set(hx, hy, hz - 0.04);
      tagInspectable(lens, 'lights', inspectTargets);
      root.add(housing, reflector, lens);
      headlightMeshes.push(reflector);

      // +Math.PI/2 aponta a boca estreita (0.14m) no farol e abre o facho (0.9m) para frente (-Z), levemente inclinado para o asfalto
      const cone = new THREE.Mesh(coneGeo, sh.beamMat);
      cone.rotation.x = Math.PI / 2 - 0.06;
      cone.position.set(hx, hy - 0.16, -dims.len / 2 - 2.74);
      root.add(cone);
      headlightBeams.push(cone);
    });

    const headlightSpot = new THREE.SpotLight(0xfff5cf, 0, 24, Math.PI / 3.8, 0.52);
    headlightSpot.position.set(0, beltY - 0.2, -dims.len / 2 - 0.15);
    const spotTarget = new THREE.Object3D();
    spotTarget.position.set(0, 0.1, -dims.len / 2 - 9);
    root.add(spotTarget);
    headlightSpot.target = spotTarget;
    root.add(headlightSpot);

    // Pisca-alerta & lanternas traseiras
    const blinkerMeshes = [];
    const blGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.11, 0.06));
    [
      [-dims.wid / 2 + 0.12, beltY - 0.24, -dims.len / 2 - 0.02],
      [dims.wid / 2 - 0.12, beltY - 0.24, -dims.len / 2 - 0.02],
      [-dims.wid / 2 + 0.13, beltY - 0.22, dims.len / 2 + 0.02],
      [dims.wid / 2 - 0.13, beltY - 0.22, dims.len / 2 + 0.02],
    ].forEach(([bx, by, bz]) => {
      const bl = new THREE.Mesh(blGeo, sh.blinkerMatOff);
      bl.position.set(bx, by, bz);
      tagInspectable(bl, 'lights', inspectTargets);
      root.add(bl);
      blinkerMeshes.push(bl);
    });

    const tailHousingGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.16, 0.048));
    const tailGeo = trackGeo(new THREE.BoxGeometry(0.35, 0.11, 0.024));
    const revGeo = trackGeo(new THREE.BoxGeometry(0.15, 0.028, 0.026));
    const revMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }));
    [-dims.wid / 2 + 0.35, dims.wid / 2 - 0.35].forEach((tx) => {
      const tHouse = new THREE.Mesh(tailHousingGeo, sh.housingMat);
      tHouse.position.set(tx, beltY - 0.22, dims.len / 2 + 0.014);
      const tail = new THREE.Mesh(tailGeo, sh.tailMat);
      tail.position.set(tx, beltY - 0.205, dims.len / 2 + 0.034);
      const rev = new THREE.Mesh(revGeo, revMat);
      rev.position.set(tx, beltY - 0.268, dims.len / 2 + 0.035);
      root.add(tHouse, tail, rev);
    });
    // Terceira luz de freio (brake light) no topo do vidro traseiro
    const thirdBrake = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.38, 0.035, 0.025)),
      sh.tailMat
    );
    thirdBrake.position.set(0, roofY - 0.06, rearRoofZ + 0.02);
    root.add(thirdBrake);

    // Placas Mercosul com moldura preta
    const plateTex = makePlateTexture(vehicleCase.plate);
    disposableTexs.push(plateTex);
    const plateMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: plateTex,
        roughness: 0.32,
        metalness: 0.12,
        emissive: 0xffffff,
        emissiveMap: plateTex,
        emissiveIntensity: 0.1,
      })
    );
    const plateFrameGeo = trackGeo(new THREE.BoxGeometry(0.73, 0.26, 0.022));
    const plateGeo = trackGeo(new THREE.PlaneGeometry(0.68, 0.22));

    const frontFrame = new THREE.Mesh(plateFrameGeo, sh.darkTrimMat);
    frontFrame.position.set(0, sillY + 0.15, -dims.len / 2 - 0.052);
    const frontPlate = new THREE.Mesh(plateGeo, plateMat);
    frontPlate.position.set(0, sillY + 0.15, -dims.len / 2 - 0.066);
    frontPlate.rotation.y = Math.PI;
    tagInspectable(frontPlate, 'plate', inspectTargets);

    const rearFrame = new THREE.Mesh(plateFrameGeo, sh.darkTrimMat);
    rearFrame.position.set(0, sillY + 0.22, dims.len / 2 + 0.044);
    const rearPlate = new THREE.Mesh(plateGeo, plateMat);
    rearPlate.position.set(0, sillY + 0.22, dims.len / 2 + 0.058);
    // Micro LEDs brancos iluminando a placa traseira Mercosul!
    const pLedGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.016, 0.018));
    const pLedMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf1f5f9 }));
    [-0.16, 0.16].forEach((px) => {
      const pLed = new THREE.Mesh(pLedGeo, pLedMat);
      pLed.position.set(px, sillY + 0.36, dims.len / 2 + 0.055);
      root.add(pLed);
    });
    tagInspectable(rearPlate, 'plate', inspectTargets);
    root.add(frontFrame, frontPlate, rearFrame, rearPlate);

    // ===== 6. 4 CAIXAS DE RODA INTERNAS + RODAS COM PNEU FOSCO, DISCO E PINÇA =====
    const wheels = [];
    const wellGeo = trackGeo(
      new THREE.CylinderGeometry(dims.wheelY + 0.05, dims.wheelY + 0.05, 0.34, 16, 1, true, 0, Math.PI)
    );
    wellGeo.rotateZ(Math.PI / 2);

    const tireGeo = trackGeo(new THREE.CylinderGeometry(dims.wheelY, dims.wheelY, 0.23, 24));
    const discGeo = trackGeo(new THREE.CylinderGeometry(dims.wheelY * 0.56, dims.wheelY * 0.56, 0.05, 16));
    const caliperGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.12, 0.07));
    const hubGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 12));
    const lugGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 6));
    const rimRingGeo = trackGeo(new THREE.TorusGeometry(dims.wheelY * 0.64, 0.02, 8, 22));
    const spokeGeo = trackGeo(new THREE.BoxGeometry(0.018, dims.wheelY * 0.6, 0.032));
    const wheelAoGeo = trackGeo(new THREE.PlaneGeometry(0.55, 0.85));

    const wheelOffsets = [
      [-dims.wid / 2 + 0.04, zWheelFront],
      [dims.wid / 2 - 0.04, zWheelFront],
      [-dims.wid / 2 + 0.04, zWheelRear],
      [dims.wid / 2 - 0.04, zWheelRear],
    ];

    wheelOffsets.forEach(([wx, wz]) => {
      const isLeft = wx < 0;

      // Caixa de roda escura interna (evita ver através do carro!)
      const well = new THREE.Mesh(wellGeo, sh.wheelWellMat);
      well.position.set(wx + (isLeft ? 0.06 : -0.06), dims.wheelY, wz);
      root.add(well);

      // Contact AO individual sob cada pneu
      const wAO = new THREE.Mesh(wheelAoGeo, sh.wheelShadowMat);
      wAO.rotation.x = -Math.PI / 2;
      wAO.position.set(wx, 0.026, wz);
      root.add(wAO);

      const wg = new THREE.Group();
      const tire = new THREE.Mesh(tireGeo, sh.tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      wg.add(tire);

      const outX = isLeft ? -0.118 : 0.118;
      // Disco de freio interno + pinça de freio vermelha visível atrás dos raios
      const disc = new THREE.Mesh(discGeo, sh.discMat);
      disc.rotation.z = Math.PI / 2;
      disc.position.x = outX * 0.72;
      wg.add(disc);

      const caliper = new THREE.Mesh(caliperGeo, sh.caliperMat);
      caliper.position.set(outX * 0.8, dims.wheelY * 0.18, dims.wheelY * 0.38);
      wg.add(caliper);

      const hub = new THREE.Mesh(hubGeo, sh.alloyMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.x = outX;
      wg.add(hub);

      const rimRing = new THREE.Mesh(rimRingGeo, sh.alloyMat);
      rimRing.rotation.y = Math.PI / 2;
      rimRing.position.x = outX;
      wg.add(rimRing);

      // 5 raios finos + 5 porcas cromadas
      for (let sp = 0; sp < 5; sp++) {
        const angle = (sp * Math.PI * 2) / 5;
        const spokeMesh = new THREE.Mesh(spokeGeo, sh.alloyMat);
        spokeMesh.position.set(
          outX,
          Math.cos(angle) * dims.wheelY * 0.31,
          Math.sin(angle) * dims.wheelY * 0.31
        );
        spokeMesh.rotation.x = -angle;
        wg.add(spokeMesh);

        const lug = new THREE.Mesh(lugGeo, sh.chromeMat);
        lug.rotation.z = Math.PI / 2;
        lug.position.set(outX, Math.cos(angle) * 0.032, Math.sin(angle) * 0.032);
        wg.add(lug);
      }

      wg.position.set(wx, dims.wheelY, wz);
      root.add(wg);
      wheels.push(wg);
    });

    // Faixa Azul + Luminoso de Táxi Carioca
    if (modelId === 'sedan' && vehicleCase.color.name === 'Amarelo Táxi') {
      const blueStripe = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(dims.wid + 0.012, 0.08, dims.len * 0.44)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0x173ea6, roughness: 0.35 }))
      );
      blueStripe.position.set(0, beltY - 0.16, 0.05);
      const taxiSign = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.46, 0.15, 0.17)),
        trackMat(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.75, 1.55, 0.7) }))
      );
      taxiSign.position.set(0, roofY + 0.12, roofCenterZ - 0.15);
      root.add(blueStripe, taxiSign);
    }

    let currentWinY = vehicleCase.state.windowsDown ? winDownY : winUpY;
    leftWindow.position.y = currentWinY;
    rightWindow.position.y = currentWinY;
    let currentTrunkAngle = 0;
    let blinkTimer = 0;
    let blinkOn = false;
    let eyeBlinkTimer = 1.5 + Math.random() * 2.5;
    let lastInteriorMode = '';

    function applyInteriorLightMode() {
      const st = vehicleCase.state;
      const mode = st.trunkOpen && currentTrunkAngle < -0.25 ? 'trunk' : st.cabinLightOn ? 'cabin' : 'off';
      if (mode === lastInteriorMode) return;
      lastInteriorMode = mode;

      if (mode === 'trunk') {
        trunkBulbMat.color.setRGB(1.4, 1.3, 1.0);
        interiorLight.distance = 2.4;
        interiorLight.position.set(0, sillY + 0.56, trunkZ - 0.2);
        interiorLight.intensity = 1.25;
      } else if (mode === 'cabin') {
        trunkBulbMat.color.setHex(0x334155);
        interiorLight.distance = 3.6;
        interiorLight.position.set(-0.22, roofY - 0.14, roofCenterZ - 0.12);
        interiorLight.intensity = 1.85;
      } else {
        trunkBulbMat.color.setHex(0x334155);
        interiorLight.intensity = 0;
      }
      strutGroup.visible = currentTrunkAngle < -0.2;
    }

    function syncLights() {
      const st = vehicleCase.state;
      headlightMeshes.forEach(
        (m) => (m.material = st.headlightsOn ? sh.headlightMatOn : sh.headlightMatOff)
      );
      headlightBeams.forEach((b) => (b.visible = st.headlightsOn));
      // Mantém SpotLight sempre visible=true e controla apenas intensity (ZERO lag/recompilação de shader!)
      headlightSpot.visible = true;
      headlightSpot.intensity = st.headlightsOn ? 2.4 : 0;

      if (st.cabinLightOn) {
        cabinBulbMat.color.setRGB(1.5, 1.35, 0.85);
      } else {
        cabinBulbMat.color.setHex(0x334155);
      }

      lastInteriorMode = '';
      applyInteriorLightMode();

      if (!st.hazardsOn) {
        blinkerMeshes.forEach((m) => (m.material = sh.blinkerMatOff));
      }
    }

    syncLights();

    function update(dt, nowMs, speedZ, playerDist) {
      const st = vehicleCase.state;
      let movingParts = false;

      const targetWinY = st.windowsDown ? winDownY : winUpY;
      currentWinY += (targetWinY - currentWinY) * Math.min(1, dt * 6);
      leftWindow.position.y = currentWinY;
      rightWindow.position.y = currentWinY;

      const targetTrunkAngle = st.trunkOpen ? -1.28 : 0;
      const prevTrunk = currentTrunkAngle;
      currentTrunkAngle += (targetTrunkAngle - currentTrunkAngle) * Math.min(1, dt * 5.5);
      trunkPivot.rotation.x = currentTrunkAngle;
      if (Math.abs(currentTrunkAngle - prevTrunk) > 0.008) movingParts = true;

      // Atualiza luz interna apenas quando o estado realmente muda (ZERO stutter!)
      applyInteriorLightMode();
      const showStruts = currentTrunkAngle < -0.2;
      if (strutGroup.visible !== showStruts) strutGroup.visible = showStruts;

      if (st.hazardsOn) {
        blinkTimer += dt;
        if (blinkTimer >= 0.45) {
          blinkTimer = 0;
          blinkOn = !blinkOn;
          blinkerMeshes.forEach(
            (m) => (m.material = blinkOn ? sh.blinkerMatOn : sh.blinkerMatOff)
          );
          if (blinkOn && playerDist < 6.5 && Math.abs(speedZ) < 0.2) {
            PM.Audio.blinkerTick();
          }
        }
      }

      if (driver.userData.headGroup) {
        driver.userData.headGroup.rotation.y = 0.78 + Math.sin(nowMs * 0.0016) * 0.06;
        driver.userData.headGroup.rotation.x = Math.cos(nowMs * 0.0021) * 0.03;
      }
      if (driver.userData.eyesGroup) {
        eyeBlinkTimer -= dt;
        if (eyeBlinkTimer <= 0) {
          driver.userData.eyesGroup.scale.y = 0.12;
          if (eyeBlinkTimer <= -0.11) {
            driver.userData.eyesGroup.scale.y = 1.0;
            eyeBlinkTimer = 2.2 + Math.random() * 3.0;
          }
        }
      }

      // Animação dos passageiros traseiros (olhando preocupados, respirando e piscando!)
      for (let i = 0; i < passengers.length; i++) {
        const pd = passengers[i].userData;
        const pt = nowMs * 0.001 + pd.seed;
        pd.upper.position.y = 0.15 + Math.sin(pt * 2.1) * 0.008;
        pd.headGroup.rotation.y = pd.baseYaw + Math.sin(pt * 0.95) * 0.24;
        pd.headGroup.rotation.x = -0.12 + Math.cos(pt * 1.3) * 0.08;
        pd.blinkTimer -= dt;
        if (pd.blinkTimer <= 0) {
          pd.eyesGroup.scale.y = 0.12;
          if (pd.blinkTimer <= -0.1) {
            pd.eyesGroup.scale.y = 1.0;
            pd.blinkTimer = 2.0 + Math.random() * 2.8;
          }
        }
      }

      for (let i = 0; i < smokePuffs.length; i++) {
        const puff = smokePuffs[i];
        puff.userData.phase = (puff.userData.phase + dt * 0.72) % 1;
        const p = puff.userData.phase;
        puff.position.z = exhaust.position.z + 0.08 + p * 0.72;
        puff.position.y = exhaust.position.y + p * 0.26;
        const sc = 0.6 + p * 1.35;
        puff.scale.set(sc, sc, sc);
        puff.material.opacity = (1 - p) * 0.12;
      }

      if (pulsingLeds.length > 0) {
        const on = Math.sin(nowMs * 0.012) > 0;
        for (let i = 0; i < pulsingLeds.length; i++) {
          pulsingLeds[i].color.setRGB(on ? 2.4 : 0.25, 0.08, 0.08);
        }
      }

      if (Math.abs(speedZ) > 0.01) {
        const rot = (speedZ * dt) / dims.wheelY;
        for (let i = 0; i < wheels.length; i++) {
          wheels[i].rotation.x += rot;
        }
      }

      // Balanço sutil do pinheirinho no retrovisor
      airFreshPivot.rotation.z = Math.sin(nowMs * 0.0028) * (0.08 + Math.min(0.32, Math.abs(speedZ) * 0.03));

      return movingParts;
    }

    function setCharred() {
      bodyMat.color.setHex(0x161412);
      bodyMat.roughness = 0.96;
      bodyMat.metalness = 0.05;
      vehicleCase.state.headlightsOn = false;
      vehicleCase.state.hazardsOn = false;
      vehicleCase.state.cabinLightOn = false;
      syncLights();
      interiorLight.intensity = 0;
      lastInteriorMode = 'off';
      blinkerMeshes.forEach((m) => (m.material = sh.blinkerMatOff));
    }

    function dispose() {
      for (let i = 0; i < disposableGeos.length; i++) disposableGeos[i].dispose();
      for (let i = 0; i < disposableMats.length; i++) disposableMats[i].dispose();
      for (let i = 0; i < disposableTexs.length; i++) disposableTexs[i].dispose();
      disposableGeos.length = 0;
      disposableMats.length = 0;
      disposableTexs.length = 0;
    }

    return {
      root,
      data: vehicleCase,
      inspectTargets,
      syncLights,
      setCharred,
      update,
      dispose,
      dims,
    };
  }

  return {
    create,
  };
})();
