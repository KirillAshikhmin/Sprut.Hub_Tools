// Тесты глобального сценария TurnOffAllLight/source/MasterSwitch.js.
//
// Покрытие — от README:
//  - функции парсинга/валидации (masterSwitchFunctionsFactory);
//  - базовое выключение по типам устройств и комнатам;
//  - исключения аксессуаров и отдельных каналов (регрессия бага v1.x:
//    исключение одного канала исключало весь аксессуар);
//  - additionalDevices для «нестандартных» типов устройств;
//  - последовательное выключение, turnOffOrder, verifyTurnOff;
//  - отложенное выключение delayedDevices/delayedTurnOffTime;
//  - новые функции v2.0: confirmTurnOff, turnOffDelay, turnBackOn, forceCancel.

// --- Хелперы -----------------------------------------------------------------

function accInfoService() {
  return { type: HS.AccessoryInformation, characteristics: [{ type: HC.C_Online, value: true }] };
}

function makeLightbulb(hub, id, room, on) {
  return hub.addAccessory({
    id, name: `Лампа ${id}`, room,
    services: [
      accInfoService(),
      { id: id * 10, type: HS.Lightbulb, characteristics: [{ type: HC.On, value: on !== false }] },
    ],
  });
}

function makeSwitchDevice(hub, id, room, on) {
  return hub.addAccessory({
    id, name: `Выключатель ${id}`, room,
    services: [
      accInfoService(),
      { id: id * 10, type: HS.Switch, characteristics: [{ type: HC.On, value: on !== false }] },
    ],
  });
}

function makeOutlet(hub, id, room, on) {
  return hub.addAccessory({
    id, name: `Розетка ${id}`, room,
    services: [
      accInfoService(),
      { id: id * 10, type: HS.Outlet, characteristics: [{ type: HC.On, value: on !== false }] },
    ],
  });
}

// Двухканальное реле: каналы имеют UUID `${id}.${id*10+1}` и `${id}.${id*10+2}`
function makeDualRelay(hub, id, room) {
  return hub.addAccessory({
    id, name: `Реле ${id}`, room,
    services: [
      accInfoService(),
      { id: id * 10 + 1, type: HS.Switch, name: 'Канал 1', characteristics: [{ type: HC.On, value: true }] },
      { id: id * 10 + 2, type: HS.Switch, name: 'Канал 2', characteristics: [{ type: HC.On, value: true }] },
    ],
  });
}

function onValue(acc, hs) {
  return acc.char(hs, HC.On).getValue();
}

// --- Функции парсинга и валидации (бывший встроенный тест 1) -------------------

describe('masterSwitchFunctionsFactory — парсинг и валидация', () => {
  let fns;

  beforeEach(({ scenario, hub }) => {
    hub.addRoom({ name: 'Тест' });
    fns = scenario.call('masterSwitchFunctionsFactory', []);
  });

  it('parseAccessoriesToObject: смесь чисел и точечных id', () => {
    const r = fns.parseAccessoriesToObject([130, '188', 200.15, '300.20']);
    expect(r['130']).toBeDefined();
    expect(r['130'].size).toBe(0);
    expect(r['200']).toBeDefined();
    expect(r['200'].size).toBe(1);
    expect(r['200'].has('200.15')).toBeTruthy();
  });

  it('parseAccessoriesToObject: null → пустой объект', () => {
    const r = fns.parseAccessoriesToObject(null);
    expect(Object.keys(r).length).toBe(0);
  });

  it('parseAccessoriesToObject: дублирующиеся сервисы одного аксессуара агрегируются', () => {
    const r = fns.parseAccessoriesToObject([130.13, 130.15]);
    expect(r['130'].size).toBe(2);
  });

  it('validatePositiveInteger: корректные и некорректные значения', () => {
    expect(fns.validatePositiveInteger(500, 'interval', false)).toBe(500);
    expect(fns.validatePositiveInteger(-50, 'interval', false)).toBe(0);
    expect(fns.validatePositiveInteger('abc', 'interval', false)).toBe(0);
  });

  it('validateIntegerRange: вне диапазона → значение по умолчанию', () => {
    expect(fns.validateIntegerRange(10, 0, 3600, 0, 'turnOffDelay', false)).toBe(10);
    expect(fns.validateIntegerRange(-1, 0, 3600, 0, 'turnOffDelay', false)).toBe(0);
    expect(fns.validateIntegerRange(4000, 0, 3600, 0, 'turnOffDelay', false)).toBe(0);
    expect(fns.validateIntegerRange('abc', 5, 3600, 5, 'turnBackOnTime', false)).toBe(5);
  });

  it('parseAccessoryItem: распознаёт id с точкой и без', () => {
    const a = fns.parseAccessoryItem(130);
    expect(a.accessoryId).toBe(130);
    expect(a.serviceId).toBeNull();
    const b = fns.parseAccessoryItem(130.15);
    expect(b.serviceId).toBe('130.15');
  });

  it('getArrayFromValue: оборачивает скаляры в массив', () => {
    expect(fns.getArrayFromValue([1, 2, 3], 'number').length).toBe(3);
    expect(fns.getArrayFromValue('test', 'string')[0]).toBe('test');
  });

  it('mergeAccessoryObjects: объединяет сеты сервисов', () => {
    const merged = fns.mergeAccessoryObjects(
      { '130': new Set(['130.13']) },
      { '130': new Set(['130.15']), '200': new Set([]) }
    );
    expect(merged['130'].size).toBe(2);
    expect(merged['200']).toBeDefined();
  });

  it('dedupeDevices: убирает дубликаты по UUID сервиса', ({ hub }) => {
    const lamp = makeLightbulb(hub, 9, 'Тест');
    const service = lamp.getService(HS.Lightbulb);
    const device = { room: null, accessory: lamp, service };
    expect(fns.dedupeDevices([device, device, device]).length).toBe(1);
  });
});

// --- Базовое выключение (бывший встроенный тест 2) ------------------------------

describe('Базовое выключение', () => {
  it('выключает лампы и выключатели, розетки по умолчанию не трогает', ({ hub, scenario }) => {
    const lamp = makeLightbulb(hub, 1, 'Гостиная');
    const sw = makeSwitchDevice(hub, 2, 'Гостиная');
    const outlet = makeOutlet(hub, 3, 'Кухня');

    scenario.call('masterSwitch', [{ verifyTurnOff: false }]);

    expect(onValue(lamp, HS.Lightbulb)).toBe(false);
    expect(onValue(sw, HS.Switch)).toBe(false);
    expect(onValue(outlet, HS.Outlet)).toBe(true);
  });

  it('outlets=true выключает и розетки', ({ hub, scenario }) => {
    const outlet = makeOutlet(hub, 3, 'Кухня');
    scenario.call('masterSwitch', [{ outlets: true, verifyTurnOff: false }]);
    expect(onValue(outlet, HS.Outlet)).toBe(false);
  });

  it('rooms ограничивает выключение выбранной комнатой', ({ hub, scenario }) => {
    const lampLiving = makeLightbulb(hub, 1, 'Гостиная');
    const lampKitchen = makeLightbulb(hub, 2, 'Кухня');

    scenario.call('masterSwitch', [{ rooms: ['Кухня'], verifyTurnOff: false }]);

    expect(onValue(lampLiving, HS.Lightbulb)).toBe(true);
    expect(onValue(lampKitchen, HS.Lightbulb)).toBe(false);
  });

  it('excludeRooms не выключает устройства в исключённой комнате', ({ hub, scenario }) => {
    const lampLiving = makeLightbulb(hub, 1, 'Гостиная');
    const lampHall = makeLightbulb(hub, 2, 'Коридор');

    scenario.call('masterSwitch', [{ excludeRooms: ['Коридор'], verifyTurnOff: false }]);

    expect(onValue(lampLiving, HS.Lightbulb)).toBe(false);
    expect(onValue(lampHall, HS.Lightbulb)).toBe(true);
  });

  it('несуществующая комната в rooms → warn в debug-режиме', ({ hub, scenario, logs }) => {
    makeLightbulb(hub, 1, 'Гостиная');
    scenario.call('masterSwitch', [{ rooms: ['Несуществующая'], debug: true, verifyTurnOff: false }]);
    expect(logs.containing('не найдена').length).toBeGreaterThan(0);
  });

  it('скрытый сервис не выключается без hidden=true', ({ hub, scenario }) => {
    const hiddenLamp = hub.addAccessory({
      id: 4, name: 'Скрытая лампа', room: 'Гостиная',
      services: [
        accInfoService(),
        { id: 40, type: HS.Lightbulb, visible: false, characteristics: [{ type: HC.On, value: true }] },
      ],
    });

    scenario.call('masterSwitch', [{ verifyTurnOff: false }]);
    expect(onValue(hiddenLamp, HS.Lightbulb)).toBe(true);

    scenario.call('masterSwitch', [{ hidden: true, verifyTurnOff: false }]);
    expect(onValue(hiddenLamp, HS.Lightbulb)).toBe(false);
  });

  it('оффлайн-устройство не трогаем', ({ hub, scenario }) => {
    const offline = hub.addAccessory({
      id: 5, name: 'Оффлайн лампа', room: 'Гостиная',
      services: [
        { type: HS.AccessoryInformation, characteristics: [{ type: HC.C_Online, value: false }] },
        { id: 50, type: HS.Lightbulb, characteristics: [{ type: HC.On, value: true }] },
      ],
    });

    scenario.call('masterSwitch', [{ verifyTurnOff: false }]);
    expect(onValue(offline, HS.Lightbulb)).toBe(true);
  });
});

describe('Массивы из другого сценария Nashorn', () => {
  // В чужом контексте доступны длина и индексы, а итератор недоступен даже после slice().
  class ForeignArray extends Array {}
  ForeignArray.prototype[Symbol.iterator] = undefined;

  it('пустые списки комнат из логики выключают свет во всём доме', ({ hub, scenario }) => {
    const lamp = makeLightbulb(hub, 1, 'Кухня');
    scenario.call('masterSwitch', [{ rooms: new ForeignArray(), excludeRooms: new ForeignArray() }]);
    expect(onValue(lamp, HS.Lightbulb)).toBe(false);
  });

  it('сохраняет выбор комнат, исключение канала и задержку явно добавленной лампы', ({ hub, scenario, time }) => {
    const relay = makeDualRelay(hub, 3, 'Кухня');
    const hall = makeLightbulb(hub, 4, 'Коридор');
    const extra = makeLightbulb(hub, 5, 'Спальня');
    scenario.call('masterSwitch', [{
      rooms: ForeignArray.of('Кухня', 'Коридор'),
      excludeRooms: ForeignArray.of('Коридор'),
      excludeAccessories: ForeignArray.of('3.31'),
      additionalDevices: ForeignArray.of('5'),
      delayedDevices: ForeignArray.of('5.50'),
      delayedTurnOffTime: 1000,
    }]);
    expect(relay.getService(31).getCharacteristic(HC.On).getValue()).toBe(true);
    expect(relay.getService(32).getCharacteristic(HC.On).getValue()).toBe(false);
    expect(onValue(hall, HS.Lightbulb)).toBe(true);
    expect(onValue(extra, HS.Lightbulb)).toBe(true);
    time.tick(1000);
    expect(onValue(extra, HS.Lightbulb)).toBe(false);
  });
});

// --- Исключения устройств (бывший встроенный тест 3 + регрессия бага) -----------

describe('Исключения устройств (excludeAccessories)', () => {
  it('число исключает весь аксессуар', ({ hub, scenario }) => {
    const lamp = makeLightbulb(hub, 1, 'Гостиная');
    const sw = makeSwitchDevice(hub, 2, 'Гостиная');

    scenario.call('masterSwitch', [{ excludeAccessories: [1], verifyTurnOff: false }]);

    expect(onValue(lamp, HS.Lightbulb)).toBe(true);
    expect(onValue(sw, HS.Switch)).toBe(false);
  });

  it('регрессия v1.x: исключение одного канала НЕ исключает весь аксессуар', ({ hub, scenario }) => {
    const relay = makeDualRelay(hub, 3, 'Кухня'); // каналы 3.31 и 3.32

    scenario.call('masterSwitch', [{ excludeAccessories: ['3.31'], verifyTurnOff: false }]);

    const channel1 = relay.getService(31).getCharacteristic(HC.On).getValue();
    const channel2 = relay.getService(32).getCharacteristic(HC.On).getValue();
    expect(channel1).toBe(true);   // исключённый канал остался включён
    expect(channel2).toBe(false);  // второй канал того же реле выключился
  });

  it('строковый id аксессуара тоже работает', ({ hub, scenario }) => {
    const lamp = makeLightbulb(hub, 1, 'Гостиная');
    scenario.call('masterSwitch', [{ excludeAccessories: ['1'], verifyTurnOff: false }]);
    expect(onValue(lamp, HS.Lightbulb)).toBe(true);
  });
});

// --- Дополнительные устройства (бывшие встроенные тесты 2 и 4) ------------------

describe('Дополнительные устройства (additionalDevices)', () => {
  it('термостат выключается через TargetHeatingCoolingState=0', ({ hub, scenario }) => {
    const thermostat = hub.addAccessory({
      id: 6, name: 'Термостат', room: 'Гостиная',
      services: [
        accInfoService(),
        { id: 60, type: HS.Thermostat, characteristics: [{ type: HC.TargetHeatingCoolingState, value: 2 }] },
      ],
    });

    scenario.call('masterSwitch', [{ lightbulbs: false, switches: false, additionalDevices: [6], verifyTurnOff: false }]);
    expect(thermostat.char(HS.Thermostat, HC.TargetHeatingCoolingState).getValue()).toBe(0);
  });

  it('очиститель воздуха: Active=0 и TargetAirPurifierState=0', ({ hub, scenario }) => {
    const purifier = hub.addAccessory({
      id: 7, name: 'Очиститель', room: 'Спальня',
      services: [
        accInfoService(),
        {
          id: 70, type: HS.AirPurifier,
          characteristics: [
            { type: HC.Active, value: 1 },
            { type: HC.TargetAirPurifierState, value: 2 },
          ],
        },
      ],
    });

    scenario.call('masterSwitch', [{ additionalDevices: [7], verifyTurnOff: false }]);
    expect(purifier.char(HS.AirPurifier, HC.Active).getValue()).toBe(0);
    expect(purifier.char(HS.AirPurifier, HC.TargetAirPurifierState).getValue()).toBe(0);
  });

  it('гаражные ворота ЗАКРЫВАЮТСЯ (TargetDoorState=1), а не открываются', ({ hub, scenario }) => {
    const garage = hub.addAccessory({
      id: 8, name: 'Ворота', room: 'Двор',
      services: [
        accInfoService(),
        { id: 80, type: HS.GarageDoorOpener, characteristics: [{ type: HC.TargetDoorState, value: 0 }] },
      ],
    });

    scenario.call('masterSwitch', [{ additionalDevices: [8], verifyTurnOff: false }]);
    expect(garage.char(HS.GarageDoorOpener, HC.TargetDoorState).getValue()).toBe(1);
  });

  it('динамик глушится (Mute=true)', ({ hub, scenario }) => {
    const speaker = hub.addAccessory({
      id: 9, name: 'Динамик', room: 'Гостиная',
      services: [
        accInfoService(),
        { id: 90, type: HS.Speaker, characteristics: [{ type: HC.Mute, value: false }] },
      ],
    });

    scenario.call('masterSwitch', [{ additionalDevices: [9], verifyTurnOff: false }]);
    expect(speaker.char(HS.Speaker, HC.Mute).getValue()).toBe(true);
  });

  it('канальный формат "N.S" выключает только указанный сервис', ({ hub, scenario }) => {
    const relay = makeDualRelay(hub, 3, 'Кухня'); // каналы 3.31 и 3.32

    scenario.call('masterSwitch', [{ lightbulbs: false, switches: false, additionalDevices: ['3.31'], verifyTurnOff: false }]);

    expect(relay.getService(31).getCharacteristic(HC.On).getValue()).toBe(false);
    expect(relay.getService(32).getCharacteristic(HC.On).getValue()).toBe(true);
  });
});

// --- Последовательное выключение и порядок (бывший встроенный тест 5) ------------

describe('Последовательное выключение (interval) и порядок (turnOffOrder)', () => {
  it('interval>0: устройства выключаются по очереди с заданным шагом', ({ hub, scenario, time }) => {
    const lamp1 = makeLightbulb(hub, 1, 'Гостиная');
    const lamp2 = makeLightbulb(hub, 2, 'Гостиная');

    scenario.call('masterSwitch', [{ interval: 1000, verifyTurnOff: false }]);

    // Первое устройство выключается сразу, второе — через интервал
    const offCount = [onValue(lamp1, HS.Lightbulb), onValue(lamp2, HS.Lightbulb)].filter(v => v === false).length;
    expect(offCount).toBe(1);

    time.tick(1000);
    expect(onValue(lamp1, HS.Lightbulb)).toBe(false);
    expect(onValue(lamp2, HS.Lightbulb)).toBe(false);
  });

  it('turnOffOrder задаёт приоритетный порядок выключения', ({ hub, scenario, time }) => {
    const lamp1 = makeLightbulb(hub, 1, 'Гостиная');
    const lamp2 = makeLightbulb(hub, 2, 'Гостиная');

    scenario.call('masterSwitch', [{ interval: 1000, turnOffOrder: [2], verifyTurnOff: false }]);

    // Приоритетная лампа 2 выключается первой
    expect(onValue(lamp2, HS.Lightbulb)).toBe(false);
    expect(onValue(lamp1, HS.Lightbulb)).toBe(true);

    time.tick(1000);
    expect(onValue(lamp1, HS.Lightbulb)).toBe(false);
  });
});

// --- Отложенное выключение (бывший встроенный тест 6) ---------------------------

describe('Отложенное выключение (delayedDevices/delayedTurnOffTime)', () => {
  it('отложенное устройство исключается из основного выключения и гаснет позже', ({ hub, scenario, time }) => {
    const lamp = makeLightbulb(hub, 1, 'Гостиная');
    const hallLamp = makeLightbulb(hub, 2, 'Коридор');

    scenario.call('masterSwitch', [{ delayedDevices: [2], delayedTurnOffTime: 10000, verifyTurnOff: false }]);

    expect(onValue(lamp, HS.Lightbulb)).toBe(false);
    expect(onValue(hallLamp, HS.Lightbulb)).toBe(true); // ещё горит

    time.tick(10000);
    expect(onValue(hallLamp, HS.Lightbulb)).toBe(false); // погасла через 10 секунд
  });
});

// --- Повторное выключение (README: verifyTurnOff, бывший тест 5/7) ---------------

describe('Повторное выключение (verifyTurnOff)', () => {
  it('через 5 секунд довыключает то, что снова включилось', ({ hub, scenario, time }) => {
    const lamp = makeLightbulb(hub, 1, 'Гостиная');

    scenario.call('masterSwitch', [{ verifyTurnOff: true }]);
    expect(onValue(lamp, HS.Lightbulb)).toBe(false);

    // Кто-то снова включил лампу до повторной проверки
    lamp.char(HS.Lightbulb, HC.On).setValue(true);

    time.tick(5000);
    expect(onValue(lamp, HS.Lightbulb)).toBe(false);
  });

  it('verifyTurnOff=false — повторной проверки нет', ({ hub, scenario, time }) => {
    const lamp = makeLightbulb(hub, 1, 'Гостиная');

    scenario.call('masterSwitch', [{ verifyTurnOff: false }]);
    lamp.char(HS.Lightbulb, HC.On).setValue(true);

    time.runAllTimers();
    expect(onValue(lamp, HS.Lightbulb)).toBe(true);
  });
});

// --- Валидация и граничные случаи (бывшие встроенные тесты 1/7/8) ----------------

describe('Валидация параметров masterSwitch', () => {
  it('masterSwitch(null) → error, устройства не трогаются', ({ hub, scenario, logs }) => {
    const lamp = makeLightbulb(hub, 1, 'Гостиная');
    scenario.call('masterSwitch', [null]);
    expect(logs.byLevel('error').length).toBeGreaterThan(0);
    expect(onValue(lamp, HS.Lightbulb)).toBe(true);
  });

  it('некорректные типы параметров не приводят к ошибкам', ({ hub, scenario, logs }) => {
    makeLightbulb(hub, 1, 'Гостиная');
    scenario.call('masterSwitch', [{ rooms: 'не массив', excludeRooms: 123, interval: 'не число', verifyTurnOff: false }]);
    expect(logs.byLevel('error').length).toBe(0);
  });

  it('отрицательный interval → warn в debug-режиме', ({ hub, scenario, logs }) => {
    makeLightbulb(hub, 1, 'Гостиная');
    scenario.call('masterSwitch', [{ interval: -100, debug: true, verifyTurnOff: false }]);
    expect(logs.byLevel('warn').length).toBeGreaterThan(0);
  });

  it('массовое выключение: 10 устройств одним вызовом', ({ hub, scenario }) => {
    const lamps = [];
    for (let i = 1; i <= 10; i++) {
      lamps.push(makeLightbulb(hub, 100 + i, 'Гостиная'));
    }
    scenario.call('masterSwitch', [{ verifyTurnOff: false }]);
    for (const lamp of lamps) {
      expect(onValue(lamp, HS.Lightbulb)).toBe(false);
    }
  });
});

// --- v2.0: подтверждение отключения (README §«Подтверждение отключения») ---------

describe('confirmTurnOff — подтверждение повторным вызовом в течение 10 секунд', () => {
  it('первый вызов не выключает, повторный в окне — выключает', ({ hub, scenario }) => {
    const lamp = makeLightbulb(hub, 1, 'Гостиная');

    scenario.call('masterSwitch', [{ confirmTurnOff: true, scenarioId: 's1', verifyTurnOff: false }]);
    expect(onValue(lamp, HS.Lightbulb)).toBe(true); // ждём подтверждения

    scenario.call('masterSwitch', [{ confirmTurnOff: true, scenarioId: 's1', verifyTurnOff: false }]);
    expect(onValue(lamp, HS.Lightbulb)).toBe(false); // подтверждено
  });

  it('после истечения окна 10 секунд подтверждение сбрасывается', ({ hub, scenario, time }) => {
    const lamp = makeLightbulb(hub, 1, 'Гостиная');

    scenario.call('masterSwitch', [{ confirmTurnOff: true, scenarioId: 's1', verifyTurnOff: false }]);
    time.tick(10001); // окно подтверждения истекло

    scenario.call('masterSwitch', [{ confirmTurnOff: true, scenarioId: 's1', verifyTurnOff: false }]);
    expect(onValue(lamp, HS.Lightbulb)).toBe(true); // это снова «первый» вызов
  });
});

// --- v2.0: задержка отключения (README §«Задержка отключения») -------------------

describe('turnOffDelay — задержка отключения с отменой повторным вызовом', () => {
  it('выключение происходит через заданную задержку', ({ hub, scenario, time }) => {
    const lamp = makeLightbulb(hub, 1, 'Гостиная');

    scenario.call('masterSwitch', [{ turnOffDelay: 5, scenarioId: 's1', verifyTurnOff: false }]);
    expect(onValue(lamp, HS.Lightbulb)).toBe(true); // ещё не время

    time.tick(4000);
    expect(onValue(lamp, HS.Lightbulb)).toBe(true);

    time.tick(1000);
    expect(onValue(lamp, HS.Lightbulb)).toBe(false); // через 5 секунд выключилось
  });

  it('повторный вызов во время задержки отменяет отключение', ({ hub, scenario, time }) => {
    const lamp = makeLightbulb(hub, 1, 'Гостиная');

    scenario.call('masterSwitch', [{ turnOffDelay: 5, scenarioId: 's1', verifyTurnOff: false }]);
    time.tick(2000);
    scenario.call('masterSwitch', [{ turnOffDelay: 5, scenarioId: 's1', verifyTurnOff: false }]); // отмена

    time.runAllTimers();
    expect(onValue(lamp, HS.Lightbulb)).toBe(true); // так и не выключилось
  });

  it('устройства собираются в момент срабатывания: лампа, включённая во время задержки, тоже гаснет', ({ hub, scenario, time }) => {
    const lamp = makeLightbulb(hub, 1, 'Гостиная', false); // изначально выключена

    scenario.call('masterSwitch', [{ turnOffDelay: 5, scenarioId: 's1', verifyTurnOff: false }]);
    lamp.char(HS.Lightbulb, HC.On).setValue(true); // включили во время задержки

    time.tick(5000);
    expect(onValue(lamp, HS.Lightbulb)).toBe(false);
  });
});

// --- v2.0: включение обратно (README §«Включение обратно отключённых устройств») --

describe('turnBackOn — включение устройств обратно в окне turnBackOnTime', () => {
  it('masterSwitchTurnBackOn возвращает прежние значения и отвечает true', ({ hub, scenario }) => {
    const lamp = makeLightbulb(hub, 1, 'Гостиная');
    const thermostat = hub.addAccessory({
      id: 6, name: 'Термостат', room: 'Гостиная',
      services: [
        accInfoService(),
        { id: 60, type: HS.Thermostat, characteristics: [{ type: HC.TargetHeatingCoolingState, value: 2 }] },
      ],
    });

    scenario.call('masterSwitch', [{
      turnBackOn: true, turnBackOnTime: 30, scenarioId: 's1',
      additionalDevices: [6], verifyTurnOff: false,
    }]);
    expect(onValue(lamp, HS.Lightbulb)).toBe(false);
    expect(thermostat.char(HS.Thermostat, HC.TargetHeatingCoolingState).getValue()).toBe(0);

    const restored = scenario.call('masterSwitchTurnBackOn', ['s1']);
    expect(restored).toBe(true);
    expect(onValue(lamp, HS.Lightbulb)).toBe(true);
    expect(thermostat.char(HS.Thermostat, HC.TargetHeatingCoolingState).getValue()).toBe(2); // прежний режим
  });

  it('без активного снапшота возвращает false', ({ scenario }) => {
    expect(scenario.call('masterSwitchTurnBackOn', ['s1'])).toBe(false);
  });

  it('повторный вызов после восстановления возвращает false', ({ hub, scenario }) => {
    makeLightbulb(hub, 1, 'Гостиная');
    scenario.call('masterSwitch', [{ turnBackOn: true, turnBackOnTime: 30, scenarioId: 's1', verifyTurnOff: false }]);
    expect(scenario.call('masterSwitchTurnBackOn', ['s1'])).toBe(true);
    expect(scenario.call('masterSwitchTurnBackOn', ['s1'])).toBe(false);
  });

  it('после истечения окна устройства остаются выключенными', ({ hub, scenario, time }) => {
    const lamp = makeLightbulb(hub, 1, 'Гостиная');

    scenario.call('masterSwitch', [{ turnBackOn: true, turnBackOnTime: 30, scenarioId: 's1', verifyTurnOff: false }]);
    time.tick(30001); // окно включения обратно истекло

    expect(scenario.call('masterSwitchTurnBackOn', ['s1'])).toBe(false);
    expect(onValue(lamp, HS.Lightbulb)).toBe(false);
  });

  it('включение обратно отменяет повторную проверку verifyTurnOff', ({ hub, scenario, time }) => {
    const lamp = makeLightbulb(hub, 1, 'Гостиная');

    scenario.call('masterSwitch', [{ turnBackOn: true, turnBackOnTime: 30, scenarioId: 's1', verifyTurnOff: true }]);
    expect(scenario.call('masterSwitchTurnBackOn', ['s1'])).toBe(true);
    expect(onValue(lamp, HS.Lightbulb)).toBe(true);

    time.runAllTimers(); // повторная проверка не должна выключить лампу снова
    expect(onValue(lamp, HS.Lightbulb)).toBe(true);
  });

  it('вызов без scenarioId находит активный снапшот', ({ hub, scenario }) => {
    const lamp = makeLightbulb(hub, 1, 'Гостиная');
    scenario.call('masterSwitch', [{ turnBackOn: true, turnBackOnTime: 30, scenarioId: 's1', verifyTurnOff: false }]);
    expect(scenario.call('masterSwitchTurnBackOn', [])).toBe(true);
    expect(onValue(lamp, HS.Lightbulb)).toBe(true);
  });
});

// --- v2.0: принудительная отмена (forceCancel) -----------------------------------

describe('forceCancel — принудительная отмена отложенных действий', () => {
  it('отменяет отключение, ожидающее задержку', ({ hub, scenario, time }) => {
    const lamp = makeLightbulb(hub, 1, 'Гостиная');

    scenario.call('masterSwitch', [{ turnOffDelay: 30, scenarioId: 's1', verifyTurnOff: false }]);
    scenario.call('masterSwitch', [{ forceCancel: true, scenarioId: 's1' }]);

    time.runAllTimers();
    expect(onValue(lamp, HS.Lightbulb)).toBe(true);
  });

  it('сбрасывает ожидание подтверждения', ({ hub, scenario }) => {
    const lamp = makeLightbulb(hub, 1, 'Гостиная');

    scenario.call('masterSwitch', [{ confirmTurnOff: true, scenarioId: 's1', verifyTurnOff: false }]); // окно открыто
    scenario.call('masterSwitch', [{ forceCancel: true, scenarioId: 's1' }]); // сброс

    scenario.call('masterSwitch', [{ confirmTurnOff: true, scenarioId: 's1', verifyTurnOff: false }]);
    expect(onValue(lamp, HS.Lightbulb)).toBe(true); // снова «первый» вызов, а не подтверждение
  });

  it('forceCancel сам по себе ничего не выключает', ({ hub, scenario, time }) => {
    const lamp = makeLightbulb(hub, 1, 'Гостиная');
    scenario.call('masterSwitch', [{ forceCancel: true, scenarioId: 's1' }]);
    time.runAllTimers();
    expect(onValue(lamp, HS.Lightbulb)).toBe(true);
  });
});

// --- v2.0: комбинация подтверждения и задержки ------------------------------------

describe('Комбинация confirmTurnOff + turnOffDelay', () => {
  it('подтверждение запускает задержку, после задержки — выключение', ({ hub, scenario, time }) => {
    const lamp = makeLightbulb(hub, 1, 'Гостиная');
    const params = { confirmTurnOff: true, turnOffDelay: 10, scenarioId: 's1', verifyTurnOff: false };

    scenario.call('masterSwitch', [params]); // первый вызов — ждём подтверждения
    scenario.call('masterSwitch', [params]); // подтверждение — запускается задержка
    expect(onValue(lamp, HS.Lightbulb)).toBe(true);

    time.tick(10000);
    expect(onValue(lamp, HS.Lightbulb)).toBe(false);
  });

  it('третий вызов во время задержки отменяет отключение', ({ hub, scenario, time }) => {
    const lamp = makeLightbulb(hub, 1, 'Гостиная');
    const params = { confirmTurnOff: true, turnOffDelay: 10, scenarioId: 's1', verifyTurnOff: false };

    scenario.call('masterSwitch', [params]);
    scenario.call('masterSwitch', [params]);
    time.tick(3000);
    scenario.call('masterSwitch', [params]); // отмена во время задержки

    time.runAllTimers();
    expect(onValue(lamp, HS.Lightbulb)).toBe(true);
  });
});
