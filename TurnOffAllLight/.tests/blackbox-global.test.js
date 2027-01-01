// ============================================================================
// BLACK-BOX приёмочные тесты глобальных функций masterSwitch / masterSwitchTurnBackOn
// (а также turnOffLight / turnAllOff).
//
// Тесты написаны ТОЛЬКО от спецификации поведения (пункты 1.1-1.16),
// БЕЗ чтения исходников сценария. Падающий тест означает расхождение
// между спецификацией и фактическим поведением (либо ошибку окружения
// самого теста) — см. QA-отчёт.
//
// Нумерация describe соответствует разделам спецификации.
// ============================================================================

// ─────────────────────────── Хелперы окружения ───────────────────────────

// Сервис AccessoryInformation с признаком онлайна: без него masterSwitch
// не видит аксессуар при обходе комнат (п. 1.1).
function infoService(sid, online) {
  return {
    id: sid,
    type: HS.AccessoryInformation,
    characteristics: [{ type: HC.C_Online, value: online !== false }],
  };
}

// Простое включаемое устройство (Lightbulb/Switch/Outlet) с одним сервисом.
// cfg: { id, type?, room?, on?, online?, noInfo?, visible?, sid?, modelId?, name? }
function addDevice(hub, cfg) {
  const services = [];
  if (!cfg.noInfo) services.push(infoService(cfg.id * 100 + 1, cfg.online));
  services.push({
    id: cfg.sid !== undefined ? cfg.sid : cfg.id * 100 + 2,
    type: cfg.type || HS.Lightbulb,
    visible: cfg.visible,
    characteristics: [{ type: HC.On, value: cfg.on !== false }],
  });
  return hub.addAccessory({
    id: cfg.id,
    name: cfg.name || 'Устройство ' + cfg.id,
    room: cfg.room || 'Кухня',
    modelId: cfg.modelId,
    services: services,
  });
}

// Характеристика On устройства, созданного addDevice.
function onChar(acc, type) {
  return acc.char(type || HS.Lightbulb, HC.On);
}

// Двухканальное реле: два сервиса Switch на одном аксессуаре.
// cfg: { id, room?, sid1, sid2 }
function addRelay2(hub, cfg) {
  return hub.addAccessory({
    id: cfg.id,
    name: 'Реле ' + cfg.id,
    room: cfg.room || 'Кухня',
    services: [
      infoService(cfg.id * 100 + 1),
      { id: cfg.sid1, type: HS.Switch, name: 'Канал 1', characteristics: [{ type: HC.On, value: true }] },
      { id: cfg.sid2, type: HS.Switch, name: 'Канал 2', characteristics: [{ type: HC.On, value: true }] },
    ],
  });
}

// Значение On конкретного канала (сервиса) по его числовому id.
function chValue(acc, sid) {
  return acc.getService(sid).getCharacteristic(HC.On).getValue();
}

// Устройство произвольного типа с заданными характеристиками (для additionalDevices).
// cfg: { id, type, chars, room?, sid?, name? }
function addCustom(hub, cfg) {
  return hub.addAccessory({
    id: cfg.id,
    name: cfg.name || 'Устройство ' + cfg.id,
    room: cfg.room || 'Кухня',
    services: [
      infoService(cfg.id * 100 + 1),
      {
        id: cfg.sid !== undefined ? cfg.sid : cfg.id * 100 + 2,
        type: cfg.type,
        characteristics: cfg.chars,
      },
    ],
  });
}

// Сколько из перечисленных характеристик сейчас в значении true.
function countOn(chars) {
  return chars.filter((c) => c.getValue() === true).length;
}

// ============================================================================

describe('1.1. Обход комнат: какие устройства выключаются', () => {
  it('выключает включённые лампы (Lightbulb) и выключатели (Switch) по умолчанию', ({ hub, scenario }) => {
    const lamp = addDevice(hub, { id: 11 });
    const sw = addDevice(hub, { id: 12, type: HS.Switch });
    scenario.call('masterSwitch', [{ verifyTurnOff: false }]);
    expect(onChar(lamp).getValue()).toBe(false);
    expect(onChar(sw, HS.Switch).getValue()).toBe(false);
  });

  it('розетки (Outlet) по умолчанию не трогаются, при outlets: true — выключаются', ({ hub, scenario }) => {
    const outlet = addDevice(hub, { id: 13, type: HS.Outlet });
    scenario.call('masterSwitch', [{ verifyTurnOff: false }]);
    expect(onChar(outlet, HS.Outlet).getValue()).toBe(true);
    scenario.call('masterSwitch', [{ outlets: true, verifyTurnOff: false }]);
    expect(onChar(outlet, HS.Outlet).getValue()).toBe(false);
  });

  it('lightbulbs: false — лампы не трогаются', ({ hub, scenario }) => {
    const lamp = addDevice(hub, { id: 14 });
    const sw = addDevice(hub, { id: 15, type: HS.Switch });
    scenario.call('masterSwitch', [{ lightbulbs: false, verifyTurnOff: false }]);
    expect(onChar(lamp).getValue()).toBe(true);
    expect(onChar(sw, HS.Switch).getValue()).toBe(false);
  });

  it('switches: false — выключатели не трогаются', ({ hub, scenario }) => {
    const lamp = addDevice(hub, { id: 16 });
    const sw = addDevice(hub, { id: 17, type: HS.Switch });
    scenario.call('masterSwitch', [{ switches: false, verifyTurnOff: false }]);
    expect(onChar(lamp).getValue()).toBe(false);
    expect(onChar(sw, HS.Switch).getValue()).toBe(true);
  });

  it('оффлайн-аксессуары и аксессуары без AccessoryInformation пропускаются', ({ hub, scenario }) => {
    const offline = addDevice(hub, { id: 18, online: false });
    const noInfo = addDevice(hub, { id: 19, noInfo: true });
    const normal = addDevice(hub, { id: 20 });
    scenario.call('masterSwitch', [{ verifyTurnOff: false }]);
    expect(onChar(offline).getValue()).toBe(true);
    expect(onChar(noInfo).getValue()).toBe(true);
    expect(onChar(normal).getValue()).toBe(false);
  });

  it('скрытые сервисы по умолчанию не трогаются, при hidden: true — выключаются', ({ hub, scenario }) => {
    const hiddenLamp = addDevice(hub, { id: 21, visible: false });
    scenario.call('masterSwitch', [{ verifyTurnOff: false }]);
    expect(onChar(hiddenLamp).getValue()).toBe(true);
    scenario.call('masterSwitch', [{ hidden: true, verifyTurnOff: false }]);
    expect(onChar(hiddenLamp).getValue()).toBe(false);
  });

  it('аксессуары самого хаба (modelId "Sprut.hub") никогда не трогаются', ({ hub, scenario }) => {
    const hubDevice = addDevice(hub, { id: 22, modelId: 'Sprut.hub' });
    const normal = addDevice(hub, { id: 23 });
    scenario.call('masterSwitch', [{ verifyTurnOff: false }]);
    expect(onChar(hubDevice).getValue()).toBe(true);
    expect(onChar(normal).getValue()).toBe(false);
  });
});

describe('1.2. Выбор комнат', () => {
  it('rooms ограничивает выключение указанными комнатами, пустой массив = весь дом', ({ hub, scenario }) => {
    const kitchen = addDevice(hub, { id: 24, room: 'Кухня' });
    const bedroom = addDevice(hub, { id: 25, room: 'Спальня' });
    scenario.call('masterSwitch', [{ rooms: ['Кухня'], verifyTurnOff: false }]);
    expect(onChar(kitchen).getValue()).toBe(false);
    expect(onChar(bedroom).getValue()).toBe(true);
    scenario.call('masterSwitch', [{ rooms: [], verifyTurnOff: false }]);
    expect(onChar(bedroom).getValue()).toBe(false);
  });

  it('несуществующая комната игнорируется, в debug пишется warn с «не найдена»', ({ hub, scenario, logs }) => {
    const kitchen = addDevice(hub, { id: 26, room: 'Кухня' });
    scenario.call('masterSwitch', [{ rooms: ['Кухня', 'Фантомная'], debug: true, verifyTurnOff: false }]);
    expect(onChar(kitchen).getValue()).toBe(false);
    const warns = logs.byLevel('warn').filter((e) => e.message.includes('не найдена'));
    expect(warns.length).toBeGreaterThan(0);
  });

  it('excludeRooms: устройства исключённых комнат не трогаются', ({ hub, scenario }) => {
    const kitchen = addDevice(hub, { id: 27, room: 'Кухня' });
    const corridor = addDevice(hub, { id: 28, room: 'Коридор' });
    scenario.call('masterSwitch', [{ excludeRooms: ['Коридор'], verifyTurnOff: false }]);
    expect(onChar(kitchen).getValue()).toBe(false);
    expect(onChar(corridor).getValue()).toBe(true);
  });
});

describe('1.3. Форматы ID устройств', () => {
  it('скаляр вместо массива (excludeAccessories: 130) трактуется как массив из одного элемента', ({ hub, scenario }) => {
    const excluded = addDevice(hub, { id: 130 });
    const other = addDevice(hub, { id: 131 });
    scenario.call('masterSwitch', [{ excludeAccessories: 130, verifyTurnOff: false }]);
    expect(onChar(excluded).getValue()).toBe(true);
    expect(onChar(other).getValue()).toBe(false);
  });

  it('число с точкой (130.15) и строка ("130.16") адресуют конкретные сервисы', ({ hub, scenario }) => {
    const relay = addRelay2(hub, { id: 130, sid1: 15, sid2: 16 });
    const lamp = addDevice(hub, { id: 132 });
    scenario.call('masterSwitch', [{ excludeAccessories: [130.15, '130.16'], verifyTurnOff: false }]);
    expect(chValue(relay, 15)).toBe(true);
    expect(chValue(relay, 16)).toBe(true);
    expect(onChar(lamp).getValue()).toBe(false);
  });

  it('мусорные значения в списке ID игнорируются без ошибок, валидные работают', ({ hub, scenario }) => {
    const excluded = addDevice(hub, { id: 133 });
    const other = addDevice(hub, { id: 134 });
    expect(() => {
      scenario.call('masterSwitch', [{ excludeAccessories: ['abc', null, {}, '133'], verifyTurnOff: false }]);
    }).not.toThrow();
    expect(onChar(excluded).getValue()).toBe(true);
    expect(onChar(other).getValue()).toBe(false);
  });
});

describe('1.4. excludeAccessories — исключения', () => {
  it('ID аксессуара исключает весь аксессуар (все его сервисы)', ({ hub, scenario }) => {
    const relay = addRelay2(hub, { id: 140, sid1: 41, sid2: 42 });
    const lamp = addDevice(hub, { id: 143 });
    scenario.call('masterSwitch', [{ excludeAccessories: ['140'], verifyTurnOff: false }]);
    expect(chValue(relay, 41)).toBe(true);
    expect(chValue(relay, 42)).toBe(true);
    expect(onChar(lamp).getValue()).toBe(false);
  });

  it('ID канала "N.S" исключает только этот сервис, другие каналы аксессуара выключаются', ({ hub, scenario }) => {
    const relay = addRelay2(hub, { id: 144, sid1: 45, sid2: 46 });
    scenario.call('masterSwitch', [{ excludeAccessories: ['144.45'], verifyTurnOff: false }]);
    expect(chValue(relay, 45)).toBe(true);
    expect(chValue(relay, 46)).toBe(false);
  });

  it('устройство из additionalDevices выключается несмотря на исключение', ({ hub, scenario }) => {
    const lamp = addDevice(hub, { id: 145 });
    scenario.call('masterSwitch', [{
      excludeAccessories: ['145'],
      additionalDevices: ['145'],
      verifyTurnOff: false,
    }]);
    expect(onChar(lamp).getValue()).toBe(false);
  });
});

describe('1.5. additionalDevices — дополнительные устройства любых типов', () => {
  it('устанавливает выключенные значения всем характеристикам из набора', ({ hub, scenario }) => {
    const thermostat = addCustom(hub, { id: 151, type: HS.Thermostat, chars: [{ type: HC.TargetHeatingCoolingState, value: 3 }] });
    const garage = addCustom(hub, { id: 152, type: HS.GarageDoorOpener, chars: [{ type: HC.TargetDoorState, value: 0 }] });
    const curtain = addCustom(hub, { id: 153, type: HS.WindowCovering, chars: [{ type: HC.TargetPosition, value: 100 }] });
    const speaker = addCustom(hub, { id: 154, type: HS.Speaker, chars: [{ type: HC.Mute, value: false }] });
    const heater = addCustom(hub, { id: 155, type: HS.HeaterCooler, chars: [{ type: HC.TargetHeaterCoolerState, value: 2 }] });
    const humidifier = addCustom(hub, { id: 156, type: HS.HumidifierDehumidifier, chars: [{ type: HC.TargetHumidifierDehumidifierState, value: 1 }] });
    scenario.call('masterSwitch', [{
      additionalDevices: ['151', '152', '153', '154', '155', '156'],
      verifyTurnOff: false,
    }]);
    expect(thermostat.char(HS.Thermostat, HC.TargetHeatingCoolingState).getValue()).toBe(0);
    expect(garage.char(HS.GarageDoorOpener, HC.TargetDoorState).getValue()).toBe(1);
    expect(curtain.char(HS.WindowCovering, HC.TargetPosition).getValue()).toBe(0);
    expect(speaker.char(HS.Speaker, HC.Mute).getValue()).toBe(true);
    expect(heater.char(HS.HeaterCooler, HC.TargetHeaterCoolerState).getValue()).toBe(0);
    expect(humidifier.char(HS.HumidifierDehumidifier, HC.TargetHumidifierDehumidifierState).getValue()).toBe(0);
  });

  it('у сервиса с несколькими характеристиками из набора устанавливаются все (очиститель)', ({ hub, scenario }) => {
    const purifier = addCustom(hub, {
      id: 157,
      type: HS.AirPurifier,
      chars: [
        { type: HC.Active, value: 1 },
        { type: HC.TargetAirPurifierState, value: 1 },
      ],
    });
    scenario.call('masterSwitch', [{ additionalDevices: ['157'], verifyTurnOff: false }]);
    expect(purifier.char(HS.AirPurifier, HC.Active).getValue()).toBe(0);
    expect(purifier.char(HS.AirPurifier, HC.TargetAirPurifierState).getValue()).toBe(0);
  });

  it('ID целого аксессуара берёт все его сервисы с подходящими характеристиками, AccessoryInformation не трогается', ({ hub, scenario }) => {
    const combo = hub.addAccessory({
      id: 158,
      name: 'Комбо',
      room: 'Кухня',
      services: [
        infoService(15801),
        { id: 15802, type: HS.Thermostat, characteristics: [{ type: HC.TargetHeatingCoolingState, value: 2 }] },
        { id: 15803, type: HS.Speaker, characteristics: [{ type: HC.Mute, value: false }] },
      ],
    });
    scenario.call('masterSwitch', [{ additionalDevices: ['158'], verifyTurnOff: false }]);
    expect(combo.char(HS.Thermostat, HC.TargetHeatingCoolingState).getValue()).toBe(0);
    expect(combo.char(HS.Speaker, HC.Mute).getValue()).toBe(true);
    expect(combo.char(HS.AccessoryInformation, HC.C_Online).getValue()).toBe(true);
  });

  it('несуществующий ID в additionalDevices — предупреждение в debug, без ошибок', ({ hub, scenario, logs }) => {
    const lamp = addDevice(hub, { id: 159 });
    expect(() => {
      scenario.call('masterSwitch', [{ additionalDevices: ['9999'], debug: true, verifyTurnOff: false }]);
    }).not.toThrow();
    expect(onChar(lamp).getValue()).toBe(false);
    expect(logs.byLevel('error')).toHaveLength(0);
    expect(logs.byLevel('warn').length).toBeGreaterThan(0);
  });

  it('устройство из обхода комнат и additionalDevices выключается один раз (без дублей)', ({ hub, scenario, time }) => {
    // Лампа 160 найдена и обходом комнат, и указана в additionalDevices.
    // turnOffOrder закрепляет позиции: без дублей лампа 161 выключится через
    // один интервал (второй в очереди), при дублировании — только через два.
    const lamp1 = addDevice(hub, { id: 160 });
    const lamp2 = addDevice(hub, { id: 161 });
    scenario.call('masterSwitch', [{
      additionalDevices: ['160'],
      turnOffOrder: ['160', '161'],
      interval: 1000,
      verifyTurnOff: false,
    }]);
    expect(onChar(lamp1).getValue()).toBe(false);
    expect(onChar(lamp2).getValue()).toBe(true);
    time.tick(1001);
    expect(onChar(lamp2).getValue()).toBe(false);
  });
});

describe('1.6. interval — последовательное выключение', () => {
  it('interval 0 (по умолчанию) — все устройства выключаются синхронно в момент вызова', ({ hub, scenario }) => {
    const chars = [
      onChar(addDevice(hub, { id: 162 })),
      onChar(addDevice(hub, { id: 163 })),
      onChar(addDevice(hub, { id: 164 })),
    ];
    scenario.call('masterSwitch', [{ verifyTurnOff: false }]);
    expect(countOn(chars)).toBe(0);
  });

  it('interval > 0 — первое устройство сразу, каждое следующее через interval мс', ({ hub, scenario, time }) => {
    const chars = [
      onChar(addDevice(hub, { id: 165 })),
      onChar(addDevice(hub, { id: 166 })),
      onChar(addDevice(hub, { id: 167 })),
    ];
    scenario.call('masterSwitch', [{ interval: 1000, verifyTurnOff: false }]);
    expect(countOn(chars)).toBe(2);
    time.tick(999);
    expect(countOn(chars)).toBe(2);
    time.tick(1);
    expect(countOn(chars)).toBe(1);
    time.tick(999);
    expect(countOn(chars)).toBe(1);
    time.tick(1);
    expect(countOn(chars)).toBe(0);
  });

  it('отрицательный interval приводится к 0 (в debug — warn), выключение синхронное', ({ hub, scenario, logs }) => {
    const chars = [onChar(addDevice(hub, { id: 168 })), onChar(addDevice(hub, { id: 169 }))];
    scenario.call('masterSwitch', [{ interval: -100, debug: true, verifyTurnOff: false }]);
    expect(countOn(chars)).toBe(0);
    expect(logs.byLevel('warn').length).toBeGreaterThan(0);
  });

  it('нечисловой interval приводится к 0, выключение синхронное, без исключений', ({ hub, scenario }) => {
    const chars = [onChar(addDevice(hub, { id: 170 })), onChar(addDevice(hub, { id: 171 }))];
    expect(() => {
      scenario.call('masterSwitch', [{ interval: 'abc', verifyTurnOff: false }]);
    }).not.toThrow();
    expect(countOn(chars)).toBe(0);
  });
});

describe('1.7. turnOffOrder — порядок выключения', () => {
  it('устройства из списка выключаются первыми в указанном порядке, затем остальные', ({ hub, scenario, time }) => {
    const a = addDevice(hub, { id: 172 });
    const b = addDevice(hub, { id: 173 });
    const c = addDevice(hub, { id: 174 });
    scenario.call('masterSwitch', [{ interval: 1000, turnOffOrder: ['174', '172'], verifyTurnOff: false }]);
    // t=0: первым выключается 174 (C)
    expect(onChar(c).getValue()).toBe(false);
    expect(onChar(a).getValue()).toBe(true);
    expect(onChar(b).getValue()).toBe(true);
    time.tick(1000);
    // t=1000: вторым — 172 (A)
    expect(onChar(a).getValue()).toBe(false);
    expect(onChar(b).getValue()).toBe(true);
    time.tick(1000);
    // t=2000: затем остальные (B)
    expect(onChar(b).getValue()).toBe(false);
  });

  it('ID целого аксессуара ставит в приоритет все его сервисы', ({ hub, scenario, time }) => {
    const relay = addRelay2(hub, { id: 175, sid1: 51, sid2: 52 });
    const lamp = addDevice(hub, { id: 176 });
    scenario.call('masterSwitch', [{ interval: 1000, turnOffOrder: ['175'], verifyTurnOff: false }]);
    const offAtStart = (chValue(relay, 51) === false ? 1 : 0) + (chValue(relay, 52) === false ? 1 : 0);
    expect(offAtStart).toBe(1);
    expect(onChar(lamp).getValue()).toBe(true);
    time.tick(1000);
    expect(chValue(relay, 51)).toBe(false);
    expect(chValue(relay, 52)).toBe(false);
    expect(onChar(lamp).getValue()).toBe(true);
    time.tick(1000);
    expect(onChar(lamp).getValue()).toBe(false);
  });

  it('ID из turnOffOrder, не найденные среди выключаемых, игнорируются (debug warn)', ({ hub, scenario, time, logs }) => {
    const a = addDevice(hub, { id: 177 });
    const b = addDevice(hub, { id: 178 });
    expect(() => {
      scenario.call('masterSwitch', [{ interval: 1000, turnOffOrder: ['9999'], debug: true, verifyTurnOff: false }]);
    }).not.toThrow();
    expect(countOn([onChar(a), onChar(b)])).toBe(1);
    time.tick(1000);
    expect(countOn([onChar(a), onChar(b)])).toBe(0);
    expect(logs.byLevel('warn').length).toBeGreaterThan(0);
  });
});

describe('1.8. verifyTurnOff — повторная проверка', () => {
  it('через 5 секунд после выключения снова включённые устройства выключаются повторно', ({ hub, scenario, time }) => {
    const lamp = addDevice(hub, { id: 181 });
    scenario.call('masterSwitch', [{}]);
    expect(onChar(lamp).getValue()).toBe(false);
    onChar(lamp).setValue(true);
    time.tick(4999);
    expect(onChar(lamp).getValue()).toBe(true);
    time.tick(2);
    expect(onChar(lamp).getValue()).toBe(false);
  });

  it('проверка однократная: после неё включённое устройство больше не выключается', ({ hub, scenario, time }) => {
    const lamp = addDevice(hub, { id: 182 });
    scenario.call('masterSwitch', [{}]);
    onChar(lamp).setValue(true);
    time.tick(5001);
    expect(onChar(lamp).getValue()).toBe(false);
    onChar(lamp).setValue(true);
    time.tick(600000);
    expect(onChar(lamp).getValue()).toBe(true);
  });

  it('verifyTurnOff: false — повторной проверки нет, включённое обратно устройство остаётся', ({ hub, scenario, time }) => {
    const lamp = addDevice(hub, { id: 183 });
    scenario.call('masterSwitch', [{ verifyTurnOff: false }]);
    expect(onChar(lamp).getValue()).toBe(false);
    onChar(lamp).setValue(true);
    time.tick(60000);
    expect(onChar(lamp).getValue()).toBe(true);
  });

  it('при отложенном выключении проверка выполняется после него, а не после основного', ({ hub, scenario, time }) => {
    const lamp = addDevice(hub, { id: 184 });
    const fan = addDevice(hub, { id: 185, type: HS.Switch, sid: 85 });
    scenario.call('masterSwitch', [{ delayedDevices: ['185'], delayedTurnOffTime: 10000 }]);
    expect(onChar(lamp).getValue()).toBe(false);
    time.tick(1000);
    onChar(lamp).setValue(true);
    // Если бы проверка была через 5 c после ОСНОВНОГО выключения (t=5000),
    // лампа была бы уже выключена. По спецификации — через 5 c после отложенного (t=15000).
    time.tick(4001); // t=5001
    expect(onChar(lamp).getValue()).toBe(true);
    time.tick(9998); // t=14999
    expect(onChar(lamp).getValue()).toBe(true);
    time.tick(2); // t=15001
    expect(onChar(lamp).getValue()).toBe(false);
    expect(onChar(fan, HS.Switch).getValue()).toBe(false);
  });
});

describe('1.9. delayedDevices + delayedTurnOffTime — отложенное выключение', () => {
  it('устройства из delayedDevices выключаются отдельно через delayedTurnOffTime после основного', ({ hub, scenario, time }) => {
    const lamp = addDevice(hub, { id: 191 });
    const fan = addDevice(hub, { id: 192, type: HS.Switch, sid: 92 });
    scenario.call('masterSwitch', [{ delayedDevices: ['192'], delayedTurnOffTime: 10000, verifyTurnOff: false }]);
    expect(onChar(lamp).getValue()).toBe(false);
    expect(onChar(fan, HS.Switch).getValue()).toBe(true);
    time.tick(9999);
    expect(onChar(fan, HS.Switch).getValue()).toBe(true);
    time.tick(2);
    expect(onChar(fan, HS.Switch).getValue()).toBe(false);
  });

  it('delayedTurnOffTime: 0 — отложенное выключение не используется, устройства выключаются со всеми', ({ hub, scenario }) => {
    const lamp = addDevice(hub, { id: 193 });
    const fan = addDevice(hub, { id: 194, type: HS.Switch, sid: 94 });
    scenario.call('masterSwitch', [{ delayedDevices: ['194'], delayedTurnOffTime: 0, verifyTurnOff: false }]);
    expect(onChar(lamp).getValue()).toBe(false);
    expect(onChar(fan, HS.Switch).getValue()).toBe(false);
  });
});

describe('1.10. confirmTurnOff — подтверждение', () => {
  it('первый вызов не выключает, повторный в течение окна — выключает', ({ hub, scenario, time }) => {
    const lamp = addDevice(hub, { id: 201 });
    const params = { confirmTurnOff: true, scenarioId: 'c1', verifyTurnOff: false };
    scenario.call('masterSwitch', [params]);
    expect(onChar(lamp).getValue()).toBe(true);
    time.tick(1000);
    scenario.call('masterSwitch', [params]);
    expect(onChar(lamp).getValue()).toBe(false);
  });

  it('подтверждение на границе окна (9999 мс) ещё действует', ({ hub, scenario, time }) => {
    const lamp = addDevice(hub, { id: 202 });
    const params = { confirmTurnOff: true, scenarioId: 'c2', verifyTurnOff: false };
    scenario.call('masterSwitch', [params]);
    time.tick(9999);
    scenario.call('masterSwitch', [params]);
    expect(onChar(lamp).getValue()).toBe(false);
  });

  it('после истечения окна (10 c) состояние сбрасывается: следующий вызов снова «первый»', ({ hub, scenario, time }) => {
    const lamp = addDevice(hub, { id: 203 });
    const params = { confirmTurnOff: true, scenarioId: 'c3', verifyTurnOff: false };
    scenario.call('masterSwitch', [params]);
    time.tick(10001);
    scenario.call('masterSwitch', [params]);
    expect(onChar(lamp).getValue()).toBe(true);
    time.tick(100);
    scenario.call('masterSwitch', [params]);
    expect(onChar(lamp).getValue()).toBe(false);
  });
});

describe('1.11. turnOffDelay — задержка отключения', () => {
  it('устройства выключаются по истечении задержки, не раньше', ({ hub, scenario, time }) => {
    const lamp = addDevice(hub, { id: 211 });
    scenario.call('masterSwitch', [{ turnOffDelay: 5, scenarioId: 'd1', verifyTurnOff: false }]);
    expect(onChar(lamp).getValue()).toBe(true);
    time.tick(4999);
    expect(onChar(lamp).getValue()).toBe(true);
    time.tick(2);
    expect(onChar(lamp).getValue()).toBe(false);
  });

  it('повторный вызов во время задержки отменяет отключение, следующий вызов запускает заново', ({ hub, scenario, time }) => {
    const lamp = addDevice(hub, { id: 212 });
    const params = { turnOffDelay: 10, scenarioId: 'd2', verifyTurnOff: false };
    scenario.call('masterSwitch', [params]);
    time.tick(2000);
    scenario.call('masterSwitch', [params]); // отмена
    time.tick(100000);
    expect(onChar(lamp).getValue()).toBe(true);
    scenario.call('masterSwitch', [params]); // новый цикл
    time.tick(9999);
    expect(onChar(lamp).getValue()).toBe(true);
    time.tick(2);
    expect(onChar(lamp).getValue()).toBe(false);
  });

  it('confirm + delay: третий вызов во время задержки — отмена, а не новое окно подтверждения', ({ hub, scenario, time }) => {
    const lamp = addDevice(hub, { id: 213 });
    const params = { confirmTurnOff: true, turnOffDelay: 10, scenarioId: 'cd1', verifyTurnOff: false };
    scenario.call('masterSwitch', [params]); // окно подтверждения
    expect(onChar(lamp).getValue()).toBe(true);
    time.tick(1000);
    scenario.call('masterSwitch', [params]); // подтверждение -> запуск задержки
    expect(onChar(lamp).getValue()).toBe(true);
    time.tick(1000);
    scenario.call('masterSwitch', [params]); // отмена
    time.tick(300000);
    expect(onChar(lamp).getValue()).toBe(true);
  });

  it('список устройств собирается в момент срабатывания: включённая во время задержки лампа тоже выключается', ({ hub, scenario, time }) => {
    const lamp1 = addDevice(hub, { id: 214 });
    const lamp2 = addDevice(hub, { id: 215, on: false });
    scenario.call('masterSwitch', [{ turnOffDelay: 10, scenarioId: 'd3', verifyTurnOff: false }]);
    time.tick(2000);
    onChar(lamp2).setValue(true);
    time.tick(8001);
    expect(onChar(lamp1).getValue()).toBe(false);
    expect(onChar(lamp2).getValue()).toBe(false);
  });

  it('turnOffDelay вне диапазона 0-3600 приводится к 0 — выключение сразу', ({ hub, scenario }) => {
    const kitchen = addDevice(hub, { id: 216, room: 'Кухня' });
    const bedroom = addDevice(hub, { id: 217, room: 'Спальня' });
    scenario.call('masterSwitch', [{ turnOffDelay: 3601, rooms: ['Кухня'], scenarioId: 'd4', verifyTurnOff: false }]);
    expect(onChar(kitchen).getValue()).toBe(false);
    scenario.call('masterSwitch', [{ turnOffDelay: -5, rooms: ['Спальня'], scenarioId: 'd5', verifyTurnOff: false }]);
    expect(onChar(bedroom).getValue()).toBe(false);
  });
});

describe('1.12. turnBackOn + turnBackOnTime — включение обратно', () => {
  it('masterSwitchTurnBackOn возвращает устройствам прежние значения и true; снапшот одноразовый', ({ hub, scenario }) => {
    const lamp = addDevice(hub, { id: 221 });
    scenario.call('masterSwitch', [{ turnBackOn: true, scenarioId: 'tb1', verifyTurnOff: false }]);
    expect(onChar(lamp).getValue()).toBe(false);
    expect(scenario.call('masterSwitchTurnBackOn', ['tb1'])).toBe(true);
    expect(onChar(lamp).getValue()).toBe(true);
    expect(scenario.call('masterSwitchTurnBackOn', ['tb1'])).toBe(false);
    expect(onChar(lamp).getValue()).toBe(true);
  });

  it('восстанавливаются прежние значения характеристик (режим термостата), а не просто On', ({ hub, scenario }) => {
    const thermostat = addCustom(hub, { id: 222, type: HS.Thermostat, chars: [{ type: HC.TargetHeatingCoolingState, value: 3 }] });
    scenario.call('masterSwitch', [{ additionalDevices: ['222'], turnBackOn: true, scenarioId: 'tb2', verifyTurnOff: false }]);
    expect(thermostat.char(HS.Thermostat, HC.TargetHeatingCoolingState).getValue()).toBe(0);
    expect(scenario.call('masterSwitchTurnBackOn', ['tb2'])).toBe(true);
    expect(thermostat.char(HS.Thermostat, HC.TargetHeatingCoolingState).getValue()).toBe(3);
  });

  it('восстановление отменяет запланированную проверку verifyTurnOff', ({ hub, scenario, time }) => {
    const lamp = addDevice(hub, { id: 223 });
    scenario.call('masterSwitch', [{ turnBackOn: true, scenarioId: 'tb3' }]); // verifyTurnOff по умолчанию true
    expect(onChar(lamp).getValue()).toBe(false);
    time.tick(1000);
    expect(scenario.call('masterSwitchTurnBackOn', ['tb3'])).toBe(true);
    expect(onChar(lamp).getValue()).toBe(true);
    time.tick(60000);
    expect(onChar(lamp).getValue()).toBe(true);
  });

  it('внутри окна по умолчанию (5 c) восстановление работает', ({ hub, scenario, time }) => {
    const lamp = addDevice(hub, { id: 224 });
    scenario.call('masterSwitch', [{ turnBackOn: true, scenarioId: 'tb4', verifyTurnOff: false }]);
    time.tick(4999);
    expect(scenario.call('masterSwitchTurnBackOn', ['tb4'])).toBe(true);
    expect(onChar(lamp).getValue()).toBe(true);
  });

  it('по истечении окна вызов возвращает false и устройства остаются выключенными', ({ hub, scenario, time }) => {
    const lamp = addDevice(hub, { id: 225 });
    scenario.call('masterSwitch', [{ turnBackOn: true, scenarioId: 'tb5', verifyTurnOff: false }]);
    time.tick(5001);
    expect(scenario.call('masterSwitchTurnBackOn', ['tb5'])).toBe(false);
    expect(onChar(lamp).getValue()).toBe(false);
  });

  it('turnBackOnTime ниже диапазона (2) приводится к 5: восстановление на 3-й секунде работает', ({ hub, scenario, time }) => {
    const lamp = addDevice(hub, { id: 226 });
    scenario.call('masterSwitch', [{ turnBackOn: true, turnBackOnTime: 2, scenarioId: 'tb6', verifyTurnOff: false }]);
    time.tick(3000);
    expect(scenario.call('masterSwitchTurnBackOn', ['tb6'])).toBe(true);
    expect(onChar(lamp).getValue()).toBe(true);
  });

  it('turnBackOnTime выше диапазона (4000) приводится к 5: на 6-й секунде уже false', ({ hub, scenario, time }) => {
    const lamp = addDevice(hub, { id: 227 });
    scenario.call('masterSwitch', [{ turnBackOn: true, turnBackOnTime: 4000, scenarioId: 'tb7', verifyTurnOff: false }]);
    time.tick(6000);
    expect(scenario.call('masterSwitchTurnBackOn', ['tb7'])).toBe(false);
    expect(onChar(lamp).getValue()).toBe(false);
  });

  it('если при выключении ничего не изменилось (всё уже выключено) — вызов возвращает false', ({ hub, scenario }) => {
    addDevice(hub, { id: 228, on: false });
    scenario.call('masterSwitch', [{ turnBackOn: true, scenarioId: 'tb8', verifyTurnOff: false }]);
    expect(scenario.call('masterSwitchTurnBackOn', ['tb8'])).toBe(false);
  });

  it('новое выключение перезаписывает предыдущее «воспоминание»', ({ hub, scenario }) => {
    const kitchen = addDevice(hub, { id: 229, room: 'Кухня' });
    const bedroom = addDevice(hub, { id: 230, room: 'Спальня' });
    scenario.call('masterSwitch', [{ rooms: ['Кухня'], turnBackOn: true, scenarioId: 'tb9', verifyTurnOff: false }]);
    scenario.call('masterSwitch', [{ rooms: ['Спальня'], turnBackOn: true, scenarioId: 'tb9', verifyTurnOff: false }]);
    expect(scenario.call('masterSwitchTurnBackOn', ['tb9'])).toBe(true);
    expect(onChar(bedroom).getValue()).toBe(true);
    expect(onChar(kitchen).getValue()).toBe(false);
  });

  it('без активного воспоминания (в т.ч. при turnBackOn: false) вызов возвращает false', ({ hub, scenario }) => {
    const lamp = addDevice(hub, { id: 231 });
    expect(scenario.call('masterSwitchTurnBackOn', ['нет-такого'])).toBe(false);
    scenario.call('masterSwitch', [{ verifyTurnOff: false }]); // turnBackOn по умолчанию false
    expect(onChar(lamp).getValue()).toBe(false);
    expect(scenario.call('masterSwitchTurnBackOn', [])).toBe(false);
    expect(onChar(lamp).getValue()).toBe(false);
  });
});

describe('1.13. forceCancel — принудительная отмена', () => {
  it('отменяет открытое окно подтверждения', ({ hub, scenario, time }) => {
    const lamp = addDevice(hub, { id: 241 });
    const params = { confirmTurnOff: true, scenarioId: 'fc1', verifyTurnOff: false };
    scenario.call('masterSwitch', [params]);
    scenario.call('masterSwitch', [{ forceCancel: true, scenarioId: 'fc1' }]);
    time.tick(100);
    scenario.call('masterSwitch', [params]); // снова должен считаться «первым»
    expect(onChar(lamp).getValue()).toBe(true);
    time.tick(100);
    scenario.call('masterSwitch', [params]);
    expect(onChar(lamp).getValue()).toBe(false);
  });

  it('отменяет ожидающую задержку отключения', ({ hub, scenario, time }) => {
    const lamp = addDevice(hub, { id: 242 });
    scenario.call('masterSwitch', [{ turnOffDelay: 10, scenarioId: 'fc2', verifyTurnOff: false }]);
    time.tick(1000);
    scenario.call('masterSwitch', [{ forceCancel: true, scenarioId: 'fc2' }]);
    time.tick(300000);
    expect(onChar(lamp).getValue()).toBe(true);
  });

  it('отменяет запланированную повторную проверку verifyTurnOff', ({ hub, scenario, time }) => {
    const lamp = addDevice(hub, { id: 243 });
    scenario.call('masterSwitch', [{ scenarioId: 'fc3' }]);
    expect(onChar(lamp).getValue()).toBe(false);
    time.tick(500);
    scenario.call('masterSwitch', [{ forceCancel: true, scenarioId: 'fc3' }]);
    onChar(lamp).setValue(true);
    time.tick(30000);
    expect(onChar(lamp).getValue()).toBe(true);
  });

  it('устройства не трогаются, ничего не выключается', ({ hub, scenario }) => {
    const lamp = addDevice(hub, { id: 244 });
    expect(() => {
      scenario.call('masterSwitch', [{ forceCancel: true, scenarioId: 'fc4' }]);
    }).not.toThrow();
    expect(onChar(lamp).getValue()).toBe(true);
  });

  it('не стирает «воспоминание» turnBackOn — включить обратно всё ещё можно', ({ hub, scenario }) => {
    const lamp = addDevice(hub, { id: 245 });
    scenario.call('masterSwitch', [{ turnBackOn: true, scenarioId: 'fc5', verifyTurnOff: false }]);
    expect(onChar(lamp).getValue()).toBe(false);
    scenario.call('masterSwitch', [{ forceCancel: true, scenarioId: 'fc5' }]);
    expect(scenario.call('masterSwitchTurnBackOn', ['fc5'])).toBe(true);
    expect(onChar(lamp).getValue()).toBe(true);
  });
});

describe('1.14. scenarioId — изоляция состояния', () => {
  it('подтверждение, открытое сценарием A, не подтверждается вызовом сценария B', ({ hub, scenario, time }) => {
    const lamp = addDevice(hub, { id: 251 });
    scenario.call('masterSwitch', [{ confirmTurnOff: true, scenarioId: 'A', verifyTurnOff: false }]);
    time.tick(100);
    scenario.call('masterSwitch', [{ confirmTurnOff: true, scenarioId: 'B', verifyTurnOff: false }]);
    expect(onChar(lamp).getValue()).toBe(true);
    time.tick(100);
    scenario.call('masterSwitch', [{ confirmTurnOff: true, scenarioId: 'A', verifyTurnOff: false }]);
    expect(onChar(lamp).getValue()).toBe(false);
  });

  it('отмена задержки сценария A не отменяет задержку сценария B', ({ hub, scenario, time }) => {
    const kitchen = addDevice(hub, { id: 252, room: 'Кухня' });
    const bedroom = addDevice(hub, { id: 253, room: 'Спальня' });
    const paramsA = { turnOffDelay: 10, rooms: ['Кухня'], scenarioId: 'A', verifyTurnOff: false };
    const paramsB = { turnOffDelay: 10, rooms: ['Спальня'], scenarioId: 'B', verifyTurnOff: false };
    scenario.call('masterSwitch', [paramsA]); // таймер A на t=10000
    time.tick(1000);
    scenario.call('masterSwitch', [paramsB]); // таймер B на t=11000
    time.tick(1000);
    scenario.call('masterSwitch', [paramsA]); // отмена A
    time.tick(8001); // t=10001: таймер A уже отменён
    expect(onChar(kitchen).getValue()).toBe(true);
    time.tick(1000); // t=11001: таймер B сработал
    expect(onChar(bedroom).getValue()).toBe(false);
    expect(onChar(kitchen).getValue()).toBe(true);
  });

  it('«воспоминания» turnBackOn независимы по scenarioId; вызов без аргумента находит активное', ({ hub, scenario }) => {
    const lamp = addDevice(hub, { id: 254 });
    scenario.call('masterSwitch', [{ turnBackOn: true, scenarioId: 'A', verifyTurnOff: false }]);
    expect(onChar(lamp).getValue()).toBe(false);
    expect(scenario.call('masterSwitchTurnBackOn', ['B'])).toBe(false);
    expect(onChar(lamp).getValue()).toBe(false);
    expect(scenario.call('masterSwitchTurnBackOn', ['A'])).toBe(true);
    expect(onChar(lamp).getValue()).toBe(true);
    scenario.call('masterSwitch', [{ turnBackOn: true, scenarioId: 'A', verifyTurnOff: false }]);
    expect(scenario.call('masterSwitchTurnBackOn', [])).toBe(true);
    expect(onChar(lamp).getValue()).toBe(true);
  });

  it('одинаковые вызовы без scenarioId подтверждают друг друга', ({ hub, scenario, time }) => {
    const lamp = addDevice(hub, { id: 255 });
    scenario.call('masterSwitch', [{ confirmTurnOff: true, verifyTurnOff: false }]);
    expect(onChar(lamp).getValue()).toBe(true);
    time.tick(1000);
    scenario.call('masterSwitch', [{ confirmTurnOff: true, verifyTurnOff: false }]);
    expect(onChar(lamp).getValue()).toBe(false);
  });
});

describe('1.15. Валидация и устойчивость', () => {
  it('global.masterSwitch() выключает лампы и выключатели во всех комнатах и повторяет проверку через 5 секунд', ({ hub, variables, time, logs }) => {
    const lamp = onChar(addDevice(hub, { id: 1, room: 'Кухня' }));
    const sw = onChar(addDevice(hub, { id: 2, room: 'Холл', type: HS.Switch }), HS.Switch);
    const outlet = onChar(addDevice(hub, { id: 3, type: HS.Outlet }), HS.Outlet);
    variables.global.masterSwitch();
    expect([lamp.getValue(), sw.getValue(), outlet.getValue()]).toEqual([false, false, true]);
    lamp.setValue(true);
    time.tick(5000);
    expect([lamp.getValue(), outlet.getValue()]).toEqual([false, true]);
    expect(logs.byLevel('error')).toHaveLength(0);
  });

  it('Явно переданный некорректный аргумент не запускает выключение всего дома', ({ hub, scenario, logs }) => {
    const lamp = addDevice(hub, { id: 256 });
    for (const invalid of [null, undefined, 'строка', []]) {
      expect(() => { scenario.call('masterSwitch', [invalid]); }).not.toThrow();
    }
    expect(onChar(lamp).getValue()).toBe(true);
    expect(logs.byLevel('error')).toHaveLength(4);
  });

  it('некорректные типы полей не приводят к ошибкам и исключениям', ({ hub, scenario, logs }) => {
    addDevice(hub, { id: 257 });
    expect(() => {
      scenario.call('masterSwitch', [{ rooms: 'не массив', excludeRooms: 123, interval: 'abc', verifyTurnOff: false }]);
    }).not.toThrow();
    expect(logs.byLevel('error')).toHaveLength(0);
  });

  it('при debug: false поведение то же (несуществующая комната игнорируется молча)', ({ hub, scenario }) => {
    const kitchen = addDevice(hub, { id: 258, room: 'Кухня' });
    expect(() => {
      scenario.call('masterSwitch', [{ rooms: ['Кухня', 'Фантомная'], debug: false, verifyTurnOff: false }]);
    }).not.toThrow();
    expect(onChar(kitchen).getValue()).toBe(false);
  });
});

describe('1.16. Обратная совместимость', () => {
  it('turnOffLight() выключает лампы и выключатели, но не розетки', ({ hub, scenario }) => {
    const lamp = addDevice(hub, { id: 261 });
    const sw = addDevice(hub, { id: 262, type: HS.Switch });
    const outlet = addDevice(hub, { id: 263, type: HS.Outlet });
    scenario.call('turnOffLight', [[], []]);
    expect(onChar(lamp).getValue()).toBe(false);
    expect(onChar(sw, HS.Switch).getValue()).toBe(false);
    expect(onChar(outlet, HS.Outlet).getValue()).toBe(true);
  });

  it('turnOffLight(excludeRooms, excludeAccessories) применяет исключения', ({ hub, scenario }) => {
    const kitchen = addDevice(hub, { id: 264, room: 'Кухня' });
    const corridor = addDevice(hub, { id: 265, room: 'Коридор' });
    const excluded = addDevice(hub, { id: 266, room: 'Кухня' });
    scenario.call('turnOffLight', [['Коридор'], ['266']]);
    expect(onChar(kitchen).getValue()).toBe(false);
    expect(onChar(corridor).getValue()).toBe(true);
    expect(onChar(excluded).getValue()).toBe(true);
  });

  it('turnAllOff(params) — эквивалент masterSwitch(params)', ({ hub, scenario }) => {
    const kitchen = addDevice(hub, { id: 267, room: 'Кухня' });
    const bedroom = addDevice(hub, { id: 268, room: 'Спальня' });
    scenario.call('turnAllOff', [{ rooms: ['Кухня'], verifyTurnOff: false }]);
    expect(onChar(kitchen).getValue()).toBe(false);
    expect(onChar(bedroom).getValue()).toBe(true);
  });
});

describe('Прямой вызов. Приоритеты списков и задержки', () => {
  for (const exclude of [[130, '130.2'], ['130.2', 130]]) {
    it('Исключение всего реле в ' + JSON.stringify(exclude) + ' сохраняет все каналы', ({ hub, scenario }) => {
      const relay = addRelay2(hub, { id: 130, sid1: 2, sid2: 3 });
      scenario.call('masterSwitch', [{ excludeAccessories: exclude }]);
      expect([chValue(relay, 2), chValue(relay, 3)]).toEqual([true, true]);
    });
  }

  it('Задержка канала не снимает исключение с реле, в том числе при проверке', ({ hub, scenario, time }) => {
    const relay = addRelay2(hub, { id: 130, sid1: 2, sid2: 3 });
    scenario.call('masterSwitch', [{
      excludeAccessories: 130, delayedDevices: '130.2', delayedTurnOffTime: 10000,
    }]);
    time.tick(15000);
    expect([chValue(relay, 2), chValue(relay, 3)]).toEqual([true, true]);
  });

  it('Явно добавленное реле, один канал отложен, второй гаснет сразу', ({ hub, scenario, time }) => {
    const relay = addRelay2(hub, { id: 130, sid1: 2, sid2: 3 });
    scenario.call('masterSwitch', [{
      switches: false, additionalDevices: 130, delayedDevices: '130.2', delayedTurnOffTime: 10000, debug: true,
    }]);
    expect([chValue(relay, 2), chValue(relay, 3)]).toEqual([true, false]);
    time.tick(10000);
    expect(chValue(relay, 2)).toBe(false);
  });

  it('Всё реле отложено, исключён один канал, добавлен другой', ({ hub, scenario, time }) => {
    const relay = addRelay2(hub, { id: 130, sid1: 2, sid2: 3 });
    scenario.call('masterSwitch', [{
      excludeAccessories: '130.2', additionalDevices: '130.3', delayedDevices: 130, delayedTurnOffTime: 1000,
    }]);
    expect([chValue(relay, 2), chValue(relay, 3)]).toEqual([true, true]);
    time.tick(6000);
    expect([chValue(relay, 2), chValue(relay, 3)]).toEqual([true, false]);
  });

  for (const id of [20, '20.2']) {
    it('Вентилятор из двух списков ждёт таймера и повторной проверки, ID ' + id, ({ hub, scenario, time }) => {
      const fan = addCustom(hub, { id: 20, sid: 2, type: HS.Fan, chars: [{ type: HC.Active, value: 1 }] });
      const active = fan.char(HS.Fan, HC.Active);
      scenario.call('masterSwitch', [{ additionalDevices: [id], delayedDevices: [id], delayedTurnOffTime: 10000 }]);
      time.tick(9999);
      expect(active.getValue()).toBe(1);
      time.tick(1);
      expect(active.getValue()).toBe(0);
      active.setValue(1);
      time.tick(4999);
      expect(active.getValue()).toBe(1);
      time.tick(1);
      expect(active.getValue()).toBe(0);
    });
  }

  it('При нулевой задержке список не влияет на розетки и проверку', ({ hub, scenario, time }) => {
    const socket = addDevice(hub, { id: 25, type: HS.Outlet });
    const fan = addCustom(hub, { id: 20, type: HS.Fan, chars: [{ type: HC.Active, value: 1 }] });
    scenario.call('masterSwitch', [{ additionalDevices: [20], delayedDevices: [20, 25], delayedTurnOffTime: 0 }]);
    expect(fan.char(HS.Fan, HC.Active).getValue()).toBe(0);
    time.tick(5000);
    expect(onChar(socket, HS.Outlet).getValue()).toBe(true);
  });

  it('Опечатка в ID не выбирает чужое устройство по числовому префиксу', ({ hub, scenario }) => {
    const socket = addDevice(hub, { id: 25, type: HS.Outlet, sid: 2 });
    scenario.call('masterSwitch', [{ additionalDevices: ['25x', '25.2.3', '25.2a'] }]);
    expect(onChar(socket, HS.Outlet).getValue()).toBe(true);
  });
});

describe('Прямой вызов. Независимые запуски и возврат', () => {
  function lamp(hub, id, room) {
    return onChar(addDevice(hub, { id, room }));
  }

  it('Второй вызов без ID не останавливает очередь и проверку первого', ({ hub, scenario, time }) => {
    const a = lamp(hub, 1, 'A'), b = lamp(hub, 2, 'A'), c = lamp(hub, 3, 'B');
    scenario.call('masterSwitch', [{ rooms: 'A', interval: 1000, turnOffOrder: 2 }]);
    expect([a.getValue(), b.getValue()]).toEqual([true, false]);
    scenario.call('masterSwitch', [{ rooms: 'B' }]);
    time.tick(1000);
    expect([a.getValue(), c.getValue()]).toEqual([false, false]);
    b.setValue(true);
    time.tick(5000);
    expect(b.getValue()).toBe(false);
  });

  it('Две комнаты с задержкой без ID не отменяют друг друга', ({ hub, scenario, time }) => {
    const a = lamp(hub, 1, 'A'), b = lamp(hub, 2, 'B');
    scenario.call('masterSwitch', [{ rooms: 'A', turnOffDelay: 3 }]);
    scenario.call('masterSwitch', [{ rooms: 'B', turnOffDelay: 3 }]);
    time.tick(3000);
    expect([a.getValue(), b.getValue()]).toEqual([false, false]);
  });

  it('Подтверждение одной комнаты не подтверждает другую, порядок полей не важен', ({ hub, scenario }) => {
    const a = lamp(hub, 1, 'A'), b = lamp(hub, 2, 'B');
    scenario.call('masterSwitch', [{ rooms: 'A', confirmTurnOff: true }]);
    scenario.call('masterSwitch', [{ rooms: 'B', confirmTurnOff: true }]);
    expect(b.getValue()).toBe(true);
    scenario.call('masterSwitch', [{ confirmTurnOff: true, rooms: ['A'] }]);
    expect(a.getValue()).toBe(false);
  });

  it('Повторная команда без ID отменяет свою задержку', ({ hub, scenario, time }) => {
    const a = lamp(hub, 1, 'A');
    scenario.call('masterSwitch', [{ rooms: 'A', turnOffDelay: 7 }]);
    scenario.call('masterSwitch', [{ turnOffDelay: 7, rooms: 'A' }]);
    time.tick(8000);
    expect(a.getValue()).toBe(true);
  });

  it('Отмена без ID действует только на последнюю незавершённую команду', ({ hub, scenario, time }) => {
    const a = lamp(hub, 1, 'A'), b = lamp(hub, 2, 'B');
    scenario.call('masterSwitch', [{ rooms: 'A', turnOffDelay: 3, verifyTurnOff: false }]);
    scenario.call('masterSwitch', [{ rooms: 'B', turnOffDelay: 3 }]);
    expect(typeof scenario.global('masterSwitchCancel')).toBe('function');
    expect(scenario.call('masterSwitchCancel', [])).toBe(true);
    time.tick(3000);
    expect([a.getValue(), b.getValue()]).toEqual([false, true]);
    expect(scenario.call('masterSwitchCancel', [])).toBe(false);
  });

  it('Возврат без ID берёт последнюю команду, затем предыдущую', ({ hub, scenario }) => {
    const a = lamp(hub, 1, 'A'), b = lamp(hub, 2, 'B');
    scenario.call('masterSwitch', [{ rooms: 'A', scenarioId: 'A', turnBackOn: true }]);
    scenario.call('masterSwitch', [{ rooms: 'B', scenarioId: 'B', turnBackOn: true }]);
    expect(scenario.call('masterSwitchTurnBackOn', [])).toBe(true);
    expect([a.getValue(), b.getValue()]).toEqual([false, true]);
    expect(scenario.call('masterSwitchTurnBackOn', [])).toBe(true);
    expect(a.getValue()).toBe(true);
  });

  it('Полное окно возврата отсчитывается после очереди и отложенной группы', ({ hub, scenario, time }) => {
    const a = lamp(hub, 1), b = lamp(hub, 2), c = lamp(hub, 3);
    scenario.call('masterSwitch', [{
      interval: 6000, delayedDevices: 3, delayedTurnOffTime: 10000, turnBackOn: true, turnBackOnTime: 5,
    }]);
    time.tick(16000);
    expect([a.getValue(), b.getValue(), c.getValue()]).toEqual([false, false, false]);
    time.tick(4999);
    expect(scenario.call('masterSwitchTurnBackOn', [])).toBe(true);
    time.tick(10000);
    expect([a.getValue(), b.getValue(), c.getValue()]).toEqual([true, true, true]);
  });

  it('Можно вернуть уже погасшие лампы, пока очередь ещё работает', ({ hub, scenario, time }) => {
    const a = lamp(hub, 1), b = lamp(hub, 2);
    scenario.call('masterSwitch', [{ interval: 10000, turnBackOn: true, scenarioId: 'exit' }]);
    time.tick(7000);
    expect(scenario.call('masterSwitchTurnBackOn', ['exit'])).toBe(true);
    time.tick(20000);
    expect([a.getValue(), b.getValue()]).toEqual([true, true]);
  });

  it('Отмена очереди сохраняет уже погасшие лампы для возврата на ограниченное время', ({ hub, scenario, time }) => {
    const a = lamp(hub, 1), b = lamp(hub, 2);
    scenario.call('masterSwitch', [{ interval: 10000, turnBackOn: true, scenarioId: 'exit' }]);
    time.tick(7000);
    scenario.call('masterSwitch', [{ scenarioId: 'exit', forceCancel: true }]);
    expect([a.getValue(), b.getValue()]).toEqual([false, true]);
    time.tick(5100);
    expect(scenario.call('masterSwitchTurnBackOn', ['exit'])).toBe(false);
    expect(time.pendingCount()).toBe(0);
  });

  it('После завершения всех таймеров отменять уже нечего', ({ hub, scenario, time }) => {
    lamp(hub, 1);
    scenario.call('masterSwitch', [{ scenarioId: 'a', turnOffDelay: 3, turnBackOn: true }]);
    expect(typeof scenario.global('masterSwitchStatus')).toBe('function');
    expect(scenario.call('masterSwitchStatus', ['a'])).toBe('delay');
    time.tick(9000);
    expect(scenario.call('masterSwitchStatus', ['a'])).toBe('idle');
    expect(scenario.call('masterSwitchCancel', ['a'])).toBe(false);
  });
});

describe('Жизненный цикл прямых команд', () => {
  it('Возврат без ID берёт последнее фактическое выключение даже после общей задержки', ({ hub, scenario, time }) => {
    const kitchen = onChar(addDevice(hub, { id: 1, room: 'Кухня' }));
    const hall = onChar(addDevice(hub, { id: 2, room: 'Холл' }));
    scenario.call('masterSwitch', [{ rooms: 'Кухня', turnOffDelay: 2, turnBackOn: true }]);
    scenario.call('masterSwitch', [{ rooms: 'Холл', turnBackOn: true }]);
    time.tick(2100);
    scenario.call('masterSwitchTurnBackOn', []);
    expect([kitchen.getValue(), hall.getValue()]).toEqual([true, false]);
  });

  it('Ошибка чтения комнат не оставляет сценарий в running', ({ hub, scenario, logs }) => {
    const lamp = onChar(addDevice(hub, { id: 1 }));
    const getRooms = hub.raw.getRooms;
    hub.raw.getRooms = () => { throw new Error('Временно нет доступа к комнатам'); };
    try {
      scenario.call('masterSwitch', [{ scenarioId: 'exit' }]);
    } finally {
      hub.raw.getRooms = getRooms;
    }
    expect(logs.byLevel('error').length).toBeGreaterThan(0);
    expect(scenario.call('masterSwitchStatus', ['exit'])).toBe('idle');
    scenario.call('masterSwitch', [{ scenarioId: 'exit' }]);
    expect(lamp.getValue()).toBe(false);
  });

  it('Именованная команда не принимает чужое подтверждение после изменения цели', ({ hub, scenario }) => {
    const a = onChar(addDevice(hub, { id: 1, room: 'A' }));
    const b = onChar(addDevice(hub, { id: 2, room: 'B' }));
    scenario.call('masterSwitch', [{ scenarioId: 'exit', rooms: 'A', confirmTurnOff: true }]);
    scenario.call('masterSwitch', [{ scenarioId: 'exit', rooms: 'B', confirmTurnOff: true }]);
    expect([a.getValue(), b.getValue()]).toEqual([true, true]);
    scenario.call('masterSwitch', [{ scenarioId: 'exit', rooms: 'B', confirmTurnOff: true }]);
    expect(b.getValue()).toBe(false);
  });
});
