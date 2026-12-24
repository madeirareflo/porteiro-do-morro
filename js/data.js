/* ==========================================================================
   PORTEIRO DO MORRO — Dados, Regras por Turno e Gerador de Casos
   ========================================================================== */
window.PM = window.PM || {};

PM.Data = (function () {
  const VALID_STREETS = [
    'Rua do Campo',
    'Beco da Padaria',
    'Ladeira do Mirante',
    'Travessa das Flores',
    'Largo da Caixa d’Água',
    'Rua do Bar do Zé',
    'Beco da Quadra',
  ];

  const FAKE_STREETS = [
    'Avenida Atlântica Sul',
    'Rua das Acácias',
    'Beco do Gelo',
    'Travessa do Porto',
    'Alameda dos Ipês',
    'Rua do Teleférico Antigo',
  ];

  const KNOWN_RESIDENTS = [
    'Dona Cida',
    'Seu Jorge da Padaria',
    'Tia Marilene',
    'Carlinhos da Oficina',
    'Dona Neide',
    'Seu Valdir',
    'Bia do Salão',
  ];

  const FIRST_NAMES = [
    'Marcos', 'Thiago', 'Rafael', 'Bruno', 'Leandro', 'Diego', 'Fábio', 'Rodrigo',
    'Renato', 'Anderson', 'Vinícius', 'Lucas', 'Marcelo', 'Gustavo', 'Eduardo',
    'Carla', 'Juliana', 'Camila', 'Patrícia', 'Vanessa', 'Fernanda', 'Aline',
  ];

  const LAST_NAMES = [
    'Silva', 'Oliveira', 'Souza', 'Santos', 'Pereira', 'Costa', 'Rodrigues',
    'Almeida', 'Nascimento', 'Lima', 'Araújo', 'Ferreira', 'Ribeiro', 'Mendes',
  ];

  const GRINGO_NAMES = [
    'John Miller', 'Sarah Jenkins', 'Mike Carter', 'Emma Wilson',
    'David Brooks', 'Chloe Taylor', 'Liam O’Connor', 'Sophie Martin',
    'Mark Thompson', 'Hannah Davis',
  ];

  const GRINGO_SPEECHES = [
    'Oh, sorry amigo! Where is Copacabana beach? My GPS sent me straight up this hill...',
    'Excuse me! Is this the way to Christ the Redeemer? We are totally lost!',
    'Hi friend! Onde fica a praia de Ipanema? Our Uber canceled and we followed Google Maps!',
    'Hey boss! We are tourists looking for Pão de Açúcar... wrong turn?',
  ];

  const GRINGO_DESTINATIONS = [
    'Copacabana Beach (Turista)',
    'Cristo Redentor (Perdido)',
    'Praia de Ipanema (GPS errado)',
    'Pão de Açúcar (Turista)',
  ];

  const GRINGO_TRUNK_ITEMS = [
    { id: 'luggage', label: 'Mala de Viagem com Adesivos + Chapéu de Praia', illegal: false },
    { id: 'backpack', label: 'Mochila de Trilha + Mapa Turístico do Rio', illegal: false },
  ];

  const GRINGO_SHIRTS = [
    { name: 'Floral Azul', hex: '#0ea5e9', floral: true },
    { name: 'Floral Coral', hex: '#f43f5e', floral: true },
    { name: 'Floral Amarela', hex: '#facc15', floral: true },
    { name: 'Floral Verde', hex: '#10b981', floral: true },
  ];

  const APP_SPEECHES = [
    'Putz chefe, desculpa! Tô fazendo corrida de app e o Waze me jogou aqui! (Passageiro atrás: "Moço, eu só pedi pra Botafogo!")',
    'Calma patrão! Sou motorista de aplicativo, o cliente lá atrás marcou o pino errado e caí na subida!',
    'Foi mal, meu cria! O GPS mandou cortar caminho pela Vila do Sol... (Passageiro atrás: "Pelo amor de Deus, dá ré logo!")',
    'Eita, errei a entrada! O app mandou virar aqui pra escapar do trânsito na avenida...',
  ];

  const SUSPICIOUS_PHONE_NOTES = [
    { title: 'CHAT RIVAL', line1: 'JÁ TÔ NA CANCELA', line2: 'MANDA LOCALIZAÇÃO' },
    { title: 'MISSÃO SIGILOSA', line1: 'FILMAR GUARITA', line2: 'NÃO PARAR NO POSTO' },
    { title: 'GPS CLANDESTINO', line1: 'PONTO DE ESCUTA', line2: 'ALVO: VILA DO SOL' },
  ];

  const APP_DESTINATIONS = [
    'Botafogo (Corrida de App — GPS errou)',
    'Centro do Rio (App — Rota errada)',
    'Tijuca (App — Waze desviou)',
    'Barra da Tijuca (App — Pino errado)',
  ];

  const APP_TRUNK_ITEMS = [
    { id: 'groceries', label: 'Mochila Térmica + Kit Água/Balas do App', illegal: false },
    { id: 'empty', label: 'Porta-malas com Cabo Chupeta e Guarda-Chuva', illegal: false },
  ];

  const CAR_MODELS = [
    { id: 'hatch', label: 'Hatch Popular' },
    { id: 'sedan', label: 'Sedan' },
    { id: 'suv', label: 'SUV' },
    { id: 'van', label: 'Furgão / Van' },
  ];

  const CAR_COLORS = [
    { name: 'Prata', hex: 0xcbd5e1 },
    { name: 'Branco', hex: 0xf1f5f9 },
    { name: 'Preto', hex: 0x1e293b },
    { name: 'Vermelho', hex: 0xb91c1c },
    { name: 'Azul', hex: 0x1d4ed8 },
    { name: 'Verde', hex: 0x15803d },
    { name: 'Amarelo Táxi', hex: 0xeab308 },
    { name: 'Vinho', hex: 0x7f1d1d },
  ];

  const SHIRT_COLORS = [
    { name: 'Branca', hex: '#f1f5f9' },
    { name: 'Azul', hex: '#2563eb' },
    { name: 'Vermelha', hex: '#dc2626' },
    { name: 'Preta', hex: '#1e293b' },
    { name: 'Amarela', hex: '#eab308' },
    { name: 'Verde', hex: '#16a34a' },
  ];

  const SKIN_TONES = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#6b3e26'];

  const LEGIT_TRUNK_ITEMS = [
    { id: 'groceries', label: 'Sacolas de Supermercado', illegal: false },
    { id: 'gas', label: 'Botijão de Gás Azul', illegal: false },
    { id: 'pizza', label: 'Caixas de Pizza / Entrega', illegal: false },
    { id: 'speaker', label: 'Caixa de Som de Churrasco', illegal: false },
    { id: 'drinks', label: 'Engradado de Refrigerante', illegal: false },
    { id: 'empty', label: 'Porta-malas vazio', illegal: false },
  ];

  const ILLEGAL_TRUNK_ITEMS = [
    { id: 'spy_case', label: 'Maleta de Escuta Clandestina (LED vermelho)', illegal: true },
    { id: 'drone', label: 'Drone Espião Tático Preto', illegal: true },
    { id: 'cloned_plates', label: 'Pilha de Placas Clonadas', illegal: true },
    { id: 'rival_radio', label: 'Rádio Codificado de Equipe Rival', illegal: true },
  ];

  const DAY_CONFIGS = [
    {
      day: 1,
      title: 'Turno 1 — Entardecer Tranquilo',
      carsCount: 5,
      briefing:
        'Primeiro turno na cancela da Vila do Sol! Todo carro precisa estar com FAROL APAGADO, PISCA-ALERTA LIGADO, VIDROS ABAIXADOS e LUZ INTERNA ACESA. Se algum morador esquecer, dê a ordem pelo interfone antes de liberar. Cuidado com infiltrados que recusam as regras ou erram o endereço!',
      rules: [
        'Farol APAGADO e Pisca-Alerta LIGADO.',
        'Vidros ABAIXADOS e Luz Interna ACESA.',
        'Peça o documento e confira se a PLACA e a FOTO batem com o carro e o motorista.',
        'Visitantes precisam citar uma RUA VÁLIDA da Vila do Sol.',
        'Confira o CELULAR no painel (rotas erradas ou mensagens suspeitas!).',
        'Turistas gringos e carros de APP perdidos devem ser BARRADOS.',
      ],
      allowedFlaws: ['refuse_protocol', 'fake_address', 'plate_mismatch', 'contraband_trunk', 'lost_gringo', 'lost_app_driver', 'suspicious_phone'],
      wantedCount: 0,
    },
    {
      day: 2,
      title: 'Turno 2 — Alerta no Rádio',
      carsCount: 6,
      briefing:
        'Atenção no rádio! Recebemos denúncia de carros suspeitos rondando a subida e usando adesivos vencidos ou falsos. Confira o BOLETIM DE ALERTA na prancheta, o CELULAR no painel, o ADESIVO no para-brisa e o PORTA-MALAS!',
      rules: [
        'Todas as regras de luzes e vidros do Turno 1.',
        'Confira o BOLETIM DE ALERTA no rádio (placas proibidas).',
        'Quem diz ser MORADOR precisa ter adesivo verde "VILA DO SOL 2026" válido.',
        'Olhe o CELULAR no painel e o PORTA-MALAS atrás de pistas suspeitas.',
        'Turistas GRINGOS e carros de APP perdidos devem ser BARRADOS para retornarem à avenida.',
      ],
      allowedFlaws: [
        'refuse_protocol',
        'contraband_trunk',
        'plate_mismatch',
        'radio_wanted',
        'fake_sticker',
        'fake_address',
        'lost_gringo',
        'lost_app_driver',
        'suspicious_phone',
      ],
      wantedCount: 1,
    },
    {
      day: 3,
      title: 'Turno 3 — Noite de Operação',
      carsCount: 7,
      briefing:
        'Movimento intenso hoje! Os infiltrados estão bem disfarçados: alguns obedecem todas as luzes mas usam documentos de outra pessoa, escondem equipamentos no porta-malas ou deixam mensagens suspeitas abertas no celular do painel!',
      rules: [
        'Protocolo completo: farol apagado, pisca ligado, vidros baixos, luz interna acesa.',
        'Compare o ROSTO/ROUPA/BONÉ/ÓCULOS do motorista 3D com a FOTO do documento!',
        'Verifique PLACA, ADESIVO, ENDEREÇO, CELULAR no painel e BOLETIM DE ALERTA.',
        'Abra o PORTA-MALAS para checar equipamentos clandestinos.',
        'Turistas GRINGOS e carros de APP perdidos devem ser BARRADOS com segurança.',
      ],
      allowedFlaws: [
        'contraband_trunk',
        'plate_mismatch',
        'radio_wanted',
        'fake_sticker',
        'fake_address',
        'fake_photo',
        'refuse_protocol',
        'lost_gringo',
        'lost_app_driver',
        'suspicious_phone',
      ],
      wantedCount: 2,
    },
  ];

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function randomPlate() {
    const letters = 'ABCDEFGHJKLMNPRSTUVWXYZ';
    const L = () => letters[Math.floor(Math.random() * letters.length)];
    const D = () => Math.floor(Math.random() * 10);
    // Padrão Mercosul RJ: ex RJP4K82
    return `${L()}${L()}${L()}${D()}${L()}${D()}${D()}`;
  }

  function mutatePlate(plate) {
    const chars = plate.split('');
    const idx = Math.random() > 0.5 ? 6 : 3;
    const oldDigit = parseInt(chars[idx], 10);
    chars[idx] = String((oldDigit + 1 + Math.floor(Math.random() * 7)) % 10);
    return chars.join('');
  }

  function randomAppearance() {
    return {
      skin: pick(SKIN_TONES),
      shirt: pick(SHIRT_COLORS),
      hasCap: Math.random() > 0.45,
      capColor: pick(['#1e293b', '#dc2626', '#1d4ed8', '#eab308', '#15803d', '#f8fafc']),
      hasGlasses: Math.random() > 0.52,
      hasBeard: Math.random() > 0.48,
      hairColor: pick(['#111827', '#3f2e21', '#5c4033', '#78350f']),
    };
  }

  function makeDifferentAppearance(orig) {
    const alt = randomAppearance();
    // Garante diferenças muito perceptíveis entre motorista real e foto do documento
    alt.hasCap = !orig.hasCap;
    alt.hasGlasses = !orig.hasGlasses;
    alt.hasBeard = !orig.hasBeard;
    const otherShirts = SHIRT_COLORS.filter((s) => s.name !== orig.shirt.name);
    alt.shirt = pick(otherShirts);
    return alt;
  }

  function getDayConfig(dayNumber) {
    if (dayNumber <= DAY_CONFIGS.length) {
      return DAY_CONFIGS[dayNumber - 1];
    }
    return {
      day: dayNumber,
      title: `Turno ${dayNumber} — Plantão Extra (Infinito)`,
      carsCount: 7,
      briefing:
        'Plantão extra na cancela! Todas as regras estão ativas e os disfarces estão no nível máximo. Confira luzes, vidros, documento, rosto, placa, adesivo, endereço e porta-malas!',
      rules: DAY_CONFIGS[2].rules,
      allowedFlaws: DAY_CONFIGS[2].allowedFlaws,
      wantedCount: 2,
    };
  }

  function generateWantedList(count) {
    const list = [];
    for (let i = 0; i < count; i++) {
      list.push({
        plate: randomPlate(),
        model: pick(CAR_MODELS),
        color: pick(CAR_COLORS),
        note: pick([
          'Visto rondando o acesso principal sem identificação.',
          'Denúncia de veículo clonado tentando infiltrar a subida.',
          'Motorista fugiu de abordagem no posto anterior.',
        ]),
      });
    }
    return list;
  }

  function generateShiftQueue(dayNumber) {
    const config = getDayConfig(dayNumber);
    const wantedList = generateWantedList(config.wantedCount);
    const queue = [];

    // Garante equilíbrio (~45% a 55% de infiltrados)
    const enemyTarget = Math.max(2, Math.floor(config.carsCount * 0.5));
    const roles = [];
    for (let i = 0; i < config.carsCount; i++) {
      roles.push(i < enemyTarget);
    }
    // Embaralha roles (mantendo o 1º carro do Dia 1 sempre como morador para ensinar o fluxo)
    for (let i = roles.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [roles[i], roles[j]] = [roles[j], roles[i]];
    }
    if (dayNumber === 1) {
      roles[0] = false;
      if (!roles.slice(1).includes(true)) roles[1] = true;
    }

    let wantedUsedIndex = 0;

    for (let i = 0; i < config.carsCount; i++) {
      const isEnemy = roles[i];
      const name = `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;
      let model = pick(CAR_MODELS);
      let color = pick(CAR_COLORS);
      let plate = randomPlate();
      let docPlate = plate;

      const driverAppearance = randomAppearance();
      let docAppearance = { ...driverAppearance, shirt: { ...driverAppearance.shirt } };

      const claimType = pick(['resident', 'visitor', 'delivery']);
      let street = pick(VALID_STREETS);
      const residentRef = pick(KNOWN_RESIDENTS);

      // Adesivo no para-brisa: moradores têm válido; visitantes/entregadores normalmente sem adesivo
      let sticker = claimType === 'resident' ? 'valid' : 'none';

      // Estado inicial das luzes e vidros (mesmo moradores podem esquecer 1 ou 2 coisas!)
      let headlightsOn = Math.random() < 0.35;
      let hazardsOn = Math.random() < 0.72;
      let windowsDown = Math.random() < 0.65;
      let cabinLightOn = Math.random() < 0.7;

      let trunkItem = pick(LEGIT_TRUNK_ITEMS);
      let flawType = null;
      let flawReason = '';
      let refusesLightOrder = false;
      let refusesWindowOrder = false;
      let refusesTrunkOrder = false;

      if (isEnemy) {
        let pool = [...config.allowedFlaws];
        if (wantedList.length === 0 || wantedUsedIndex >= wantedList.length) {
          pool = pool.filter((f) => f !== 'radio_wanted');
        }
        // Se for dia 2+ e houver procurado ainda não usado, priorizar em algum carro
        if (wantedUsedIndex < wantedList.length && (i === config.carsCount - 2 || Math.random() < 0.45)) {
          flawType = 'radio_wanted';
        } else {
          flawType = pick(pool);
        }

        if (flawType === 'refuse_protocol') {
          if (Math.random() < 0.5) {
            headlightsOn = true;
            hazardsOn = false;
            refusesLightOrder = true;
            flawReason = 'Recusou-se a apagar o farol e ligar o pisca-alerta (protocolo obrigatório).';
          } else {
            windowsDown = false;
            cabinLightOn = false;
            refusesWindowOrder = true;
            flawReason = 'Recusou-se a abaixar os vidros escuros e acender a luz interna.';
          }
        } else if (flawType === 'contraband_trunk') {
          trunkItem = pick(ILLEGAL_TRUNK_ITEMS);
          // Às vezes tenta desconversar mas abre, ou abre direto com item suspeito
          flawReason = `Escondia item proibido no porta-malas: ${trunkItem.label}.`;
        } else if (flawType === 'plate_mismatch') {
          docPlate = mutatePlate(plate);
          flawReason = `Placa do carro (${plate}) não bate com a placa do documento (${docPlate}).`;
        } else if (flawType === 'radio_wanted') {
          const wanted = wantedList[wantedUsedIndex++];
          plate = wanted.plate;
          docPlate = wanted.plate;
          model = wanted.model;
          color = wanted.color;
          flawReason = `Veículo procurado no Boletim de Alerta do Rádio (Placa ${plate}).`;
        } else if (flawType === 'fake_sticker') {
          sticker = pick(['expired', 'fake', 'none']);
          flawReason =
            sticker === 'expired'
              ? 'Disse ser morador, mas o adesivo no para-brisa está VENCIDO (2023).'
              : sticker === 'fake'
              ? 'Disse ser morador, mas o adesivo no para-brisa é FALSIFICADO ("Vila do Mar").'
              : 'Disse ser morador com adesivo no vidro, mas o carro NÃO tem adesivo.';
        } else if (flawType === 'fake_address') {
          street = pick(FAKE_STREETS);
          sticker = 'none';
          flawReason = `Citou um endereço que NÃO existe na Vila do Sol ("${street}").`;
        } else if (flawType === 'fake_photo') {
          docAppearance = makeDifferentAppearance(driverAppearance);
          flawReason = 'A foto no documento NÃO corresponde à aparência do motorista no volante.';
        } else if (flawType === 'lost_gringo') {
          driverAppearance.skin = '#f5cfa0';
          driverAppearance.shirt = pick(GRINGO_SHIRTS);
          driverAppearance.hasCap = true;
          driverAppearance.capColor = pick(['#f8fafc', '#fde047', '#38bdf8', '#fb923c']);
          driverAppearance.hasGlasses = true;
          driverAppearance.hasBeard = false;
          driverAppearance.hairColor = pick(['#eab308', '#d97706', '#a16207']);
          driverAppearance.isGringo = true;
          docAppearance = { ...driverAppearance, shirt: { ...driverAppearance.shirt } };
          sticker = 'none';
          street = pick(GRINGO_DESTINATIONS);
          trunkItem = pick(GRINGO_TRUNK_ITEMS);
          model = pick([CAR_MODELS[0], CAR_MODELS[1], CAR_MODELS[2]]);
          color = pick([CAR_COLORS[0], CAR_COLORS[1], CAR_COLORS[4]]);
          headlightsOn = true;
          hazardsOn = false;
          windowsDown = true;
          cabinLightOn = false;
          flawReason = 'Turista gringo perdido! Não tem autorização para subir o morro — barre para voltar à avenida.';
        } else if (flawType === 'lost_app_driver') {
          sticker = 'app';
          street = pick(APP_DESTINATIONS);
          trunkItem = pick(APP_TRUNK_ITEMS);
          model = pick([CAR_MODELS[0], CAR_MODELS[1]]);
          color = pick([CAR_COLORS[0], CAR_COLORS[1], CAR_COLORS[2]]);
          headlightsOn = true;
          hazardsOn = true;
          windowsDown = true;
          cabinLightOn = true;
          flawReason = 'Carro de aplicativo perdido (GPS mandou subir a comunidade) — barre para retornar à avenida!';
        } else if (flawType === 'suspicious_phone') {
          flawReason = 'Celular no painel exibindo mensagem/rota suspeita de infiltrado!';
        }
      }

      const isGringo = flawType === 'lost_gringo';
      const isAppDriver = flawType === 'lost_app_driver';
      const isSuspiciousPhone = flawType === 'suspicious_phone';
      const phoneNote = isSuspiciousPhone ? pick(SUSPICIOUS_PHONE_NOTES) : null;
      const phoneMode = isSuspiciousPhone
        ? 'suspicious'
        : isAppDriver
        ? 'app'
        : isGringo
        ? 'gringo'
        : Math.random() < 0.58
        ? 'valid'
        : 'none';
      const displayName = isGringo ? pick(GRINGO_NAMES) : name;

      // Garante coerência da fala de acordo com o claim/flaw
      const effectiveClaim = isGringo
        ? 'tourist'
        : isAppDriver
        ? 'app_driver'
        : flawType === 'fake_sticker'
        ? 'resident'
        : flawType === 'fake_address'
        ? 'visitor'
        : claimType;

      let speech = '';
      if (isGringo) {
        speech = pick(GRINGO_SPEECHES);
      } else if (isAppDriver) {
        speech = pick(APP_SPEECHES);
      } else if (effectiveClaim === 'resident') {
        speech = pick([
          `Coé, meu cria! Sou morador ali da ${street}, selo tá certinho no vidro. Tô voltando do corre, na moral!`,
          `Qual é, chefia! Moro na ${street} há tempão, já é? Pode conferir o adesivo aí, tranquilão.`,
          `Fala patrão! Daquele jeito, subindo pra casa na ${street}. Sem caô, tá tudo certo no para-brisa!`,
          `E aí, irmão! Só na atividade voltando pra ${street}. Confere o selo verde aí e libera nois.`,
        ]);
      } else if (effectiveClaim === 'delivery') {
        speech = pick([
          `Salve, chefe! Vim largar uma entrega pra ${residentRef}, lá na ${street}. Papo reto, rapidão!`,
          `Coé parceiro! Entrega maneirinha na ${street}, casa da ${residentRef}. Mó rolê achar vaga hoje!`,
          `Boa noite, patrão! Tô no corre das entregas, encomenda certinha da ${residentRef} na ${street}.`,
        ]);
      } else {
        speech = pick([
          `Boa noite, chefia! Vim dar um pulo na casa de ${residentRef}, ali na ${street}. De boa!`,
          `Opa, tranquilão? Tô indo trocar ideia com ${residentRef} lá na ${street}, sem neurose.`,
          `Qual é, irmão! Visita rápida pra ${residentRef} na ${street}. Tudo nos conformes, tá ligado?`,
        ]);
      }

      // Chance aleatória de um carro infiltrado (não gringo e não app perdido) tentar furar a cancela à força!
      const willBreach = isEnemy && !isGringo && !isAppDriver && Math.random() < 0.34;
      const hasPassenger = isAppDriver || (isGringo && Math.random() < 0.7);
      const passengerCount = isAppDriver ? (Math.random() < 0.5 ? 2 : 1) : hasPassenger ? 1 : 0;

      const greeting = isGringo
        ? pick(['Hello? Excuse me, my GPS sent me here...', 'Hi friend! Is this road to Copacabana?'])
        : isAppDriver
        ? pick(['Opa chefe! O Waze jogou minha corrida de app aqui...', 'Calma patrão! Errei a entrada seguindo o GPS!'])
        : pick([
            'Boa noite, chefe! Posso subir?',
            'Coé, chefia! Tranquilão? Posso entrar?',
            'Salve, irmão! Subindo aí, beleza?',
          ]);

      // Se for morador legítimo com adesivo, força sticker valid se claim === resident
      if (!isEnemy && effectiveClaim === 'resident') {
        sticker = 'valid';
      }

      const vehicleCase = {
        id: `car_${dayNumber}_${i}`,
        index: i + 1,
        total: config.carsCount,
        isEnemy,
        isGringo,
        isAppDriver,
        hasPassenger,
        passengerCount,
        phoneMode,
        phoneNote,
        willBreach,
        flawType,
        flawReason,
        driverName: displayName,
        claimType: effectiveClaim,
        street,
        residentRef,
        greeting,
        speech,
        model,
        color,
        plate,
        docPlate,
        sticker, // 'valid' | 'expired' | 'fake' | 'none'
        driverAppearance,
        docAppearance,
        trunkItem,
        // Estado vivo (mutável durante a inspeção)
        state: {
          headlightsOn,
          hazardsOn,
          windowsDown,
          cabinLightOn,
          trunkOpen: false,
          docShown: false,
          refusesLightOrder,
          refusesWindowOrder,
          refusesTrunkOrder,
        },
      };

      queue.push(vehicleCase);
    }

    return {
      config,
      wantedList,
      queue,
    };
  }

  return {
    VALID_STREETS,
    getDayConfig,
    generateShiftQueue,
  };
})();
