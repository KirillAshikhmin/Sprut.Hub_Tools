// ============================================================================
// BLACK-BOX приёмочные тесты логического сценария «Мастер-выключатель».
//
// Тесты написаны ТОЛЬКО от спецификации поведения (пункты 2.1-2.6),
// БЕЗ чтения исходников сценария. Глобальные функции masterSwitch /
// masterSwitchTurnBackOn подменяются шпионами: проверяются факт вызова
// и переданные параметры. Падающий тест означает расхождение между
// спецификацией и фактическим поведением (либо ошибку окружения теста).
//
// Нумерация describe соответствует разделам спецификации.
// ============================================================================

// ─────────────────────────── Хелперы окружения ───────────────────────────

// Полный набор опций логического сценария с дефолтами из п. 2.2.
function baseOptions(overrides) {
  const o = {
    singlePress: false,
    doublePress: false,
    longPress: false,
    lightbulbs: true,
    switches: true,
    outlets: false,
    hidden: false,
    confirmTurnOff: false,
    turnOffDelay: 0,
    turnBackOn: false,
    turnBackOnTime: 5,
    roomName: '',
    excludeRoomsNames: '',
    excludeAccessoriesId: '',
    additionalDevices: '',
    interval: 0,
    turnOffOrder: '',
    verifyTurnOff: true,
    delayedDevices: '',
    delayedTurnOffTime: 0,
    debug: false,
  };
  if (overrides) {
    for (const k in overrides) o[k] = overrides[k];
  }
  return o;
}

// Шпион вместо global.masterSwitch: возвращает массив параметров вызовов.
function spyMasterSwitch(variables) {
  const calls = [];
  variables.global.masterSwitch = function (params) {
    calls.push(params);
  };
  return calls;
}

// Шпион вместо global.masterSwitchTurnBackOn с заданным результатом.
function spyTurnBackOn(variables, result) {
  const calls = [];
  variables.global.masterSwitchTurnBackOn = function (scenarioId, debug) {
    calls.push([scenarioId, debug]);
    return result;
  };
  return calls;
}

// Аксессуар-триггер с одним сервисом нужного типа.
// cfg: { id, type, char, value, sid? }
function addTrigger(hub, cfg) {
  return hub.addAccessory({
    id: cfg.id,
    name: 'Триггер ' + cfg.id,
    room: 'Тест',
    services: [
      {
        id: cfg.id * 100 + 1,
        type: HS.AccessoryInformation,
        characteristics: [{ type: HC.C_Online, value: true }],
      },
      {
        id: cfg.sid !== undefined ? cfg.sid : cfg.id * 100 + 2,
        type: cfg.type,
        characteristics: [{ type: cfg.char, value: cfg.value }],
      },
    ],
  });
}

function addSwitchTrigger(hub, id) {
  return addTrigger(hub, { id: id, type: HS.Switch, char: HC.On, value: false });
}

function addButton(hub, id, sid) {
  return addTrigger(hub, { id: id, sid: sid, type: HS.StatelessProgrammableSwitch, char: HC.ProgrammableSwitchEvent, value: 0 });
}

function addPulseMeter(hub, id) {
  return addTrigger(hub, { id: id, type: HS.C_PulseMeter, char: HC.C_PulseCount, value: 0 });
}

function addContactSensor(hub, id) {
  return addTrigger(hub, { id: id, type: HS.ContactSensor, char: HC.ContactSensorState, value: 0 });
}

function addSecurity(hub, id) {
  return addTrigger(hub, { id: id, type: HS.SecuritySystem, char: HC.SecuritySystemTargetState, value: 0 });
}

// Запуск trigger() сценария от имени характеристики устройства-триггера.
function fire(scenario, acc, hsType, hcType, value, options) {
  scenario.run({
    source: acc.char(hsType, hcType),
    value: value,
    variables: {},
    options: options,
    context: '',
  });
}

// ============================================================================

describe('2.1. Триггеры: что запускает выключение', () => {
  it('выключатель: значение true запускает выключение', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const sw = addSwitchTrigger(hub, 10);
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions());
    expect(calls).toHaveLength(1);
  });

  it('выключатель: значение false ничего не делает', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const sw = addSwitchTrigger(hub, 11);
    fire(scenario, sw, HS.Switch, HC.On, false, baseOptions());
    expect(calls).toHaveLength(0);
  });

  it('кнопка: одиночное нажатие (0) запускает только при singlePress: true', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const btn = addButton(hub, 12);
    fire(scenario, btn, HS.StatelessProgrammableSwitch, HC.ProgrammableSwitchEvent, 0, baseOptions({ singlePress: true }));
    expect(calls).toHaveLength(1);
    fire(scenario, btn, HS.StatelessProgrammableSwitch, HC.ProgrammableSwitchEvent, 0, baseOptions({ singlePress: false }));
    expect(calls).toHaveLength(1);
  });

  it('кнопка: двойное нажатие (1) запускает только при doublePress: true', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const btn = addButton(hub, 13);
    fire(scenario, btn, HS.StatelessProgrammableSwitch, HC.ProgrammableSwitchEvent, 1, baseOptions({ doublePress: true }));
    expect(calls).toHaveLength(1);
    fire(scenario, btn, HS.StatelessProgrammableSwitch, HC.ProgrammableSwitchEvent, 1, baseOptions({ doublePress: false }));
    expect(calls).toHaveLength(1);
  });

  it('кнопка: долгое нажатие (2) запускает только при longPress: true', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const btn = addButton(hub, 14);
    fire(scenario, btn, HS.StatelessProgrammableSwitch, HC.ProgrammableSwitchEvent, 2, baseOptions({ longPress: true }));
    expect(calls).toHaveLength(1);
    fire(scenario, btn, HS.StatelessProgrammableSwitch, HC.ProgrammableSwitchEvent, 2, baseOptions({ longPress: false }));
    expect(calls).toHaveLength(1);
  });

  it('опции нажатий независимы: включённые singlePress и longPress не реагируют на двойное', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const btn = addButton(hub, 15);
    const opts = baseOptions({ singlePress: true, longPress: true });
    fire(scenario, btn, HS.StatelessProgrammableSwitch, HC.ProgrammableSwitchEvent, 1, opts);
    expect(calls).toHaveLength(0);
    fire(scenario, btn, HS.StatelessProgrammableSwitch, HC.ProgrammableSwitchEvent, 0, opts);
    expect(calls).toHaveLength(1);
    fire(scenario, btn, HS.StatelessProgrammableSwitch, HC.ProgrammableSwitchEvent, 2, opts);
    expect(calls).toHaveLength(2);
  });

  it('счётчик импульсов: значение > 0 запускает, 0 — ничего', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const meter = addPulseMeter(hub, 16);
    fire(scenario, meter, HS.C_PulseMeter, HC.C_PulseCount, 5, baseOptions());
    expect(calls).toHaveLength(1);
    fire(scenario, meter, HS.C_PulseMeter, HC.C_PulseCount, 0, baseOptions());
    expect(calls).toHaveLength(1);
  });

  it('датчик касания: значение 1 запускает, 0 — ничего', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const contact = addContactSensor(hub, 17);
    fire(scenario, contact, HS.ContactSensor, HC.ContactSensorState, 1, baseOptions());
    expect(calls).toHaveLength(1);
    fire(scenario, contact, HS.ContactSensor, HC.ContactSensorState, 0, baseOptions());
    expect(calls).toHaveLength(1);
  });

  it('охранная система: значение 1 («Не дома») запускает выключение (forceCancel: false)', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const security = addSecurity(hub, 18);
    fire(scenario, security, HS.SecuritySystem, HC.SecuritySystemTargetState, 1, baseOptions());
    expect(calls).toHaveLength(1);
    expect(calls[0].forceCancel).toBe(false);
  });

  it('охранная система: значение 0 («Дома») — отмена (forceCancel: true)', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const security = addSecurity(hub, 19);
    fire(scenario, security, HS.SecuritySystem, HC.SecuritySystemTargetState, 0, baseOptions());
    expect(calls).toHaveLength(1);
    expect(calls[0].forceCancel).toBe(true);
  });

  it('охранная система: значение 3 («Снято с охраны») — отмена (forceCancel: true)', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const security = addSecurity(hub, 20);
    fire(scenario, security, HS.SecuritySystem, HC.SecuritySystemTargetState, 3, baseOptions());
    expect(calls).toHaveLength(1);
    expect(calls[0].forceCancel).toBe(true);
  });

  it('охранная система: значение 2 («Ночь») — ничего не делает', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const security = addSecurity(hub, 21);
    fire(scenario, security, HS.SecuritySystem, HC.SecuritySystemTargetState, 2, baseOptions());
    expect(calls).toHaveLength(0);
  });
});

describe('2.3. Преобразование опций в параметры masterSwitch', () => {
  it('строковые списки уходят массивами строк: excludeRooms, excludeAccessories, additionalDevices, turnOffOrder, delayedDevices', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const sw = addSwitchTrigger(hub, 30);
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({
      excludeRoomsNames: 'Кухня, Спальня',
      excludeAccessoriesId: '130, 188.15',
      additionalDevices: '77, 88.19',
      turnOffOrder: '130, 188.15',
      delayedDevices: '55',
    }));
    expect(calls).toHaveLength(1);
    expect(calls[0].excludeRooms).toEqual(['Кухня', 'Спальня']);
    expect(calls[0].excludeAccessories).toEqual(['130', '188.15']);
    expect(calls[0].additionalDevices).toEqual(['77', '88.19']);
    expect(calls[0].turnOffOrder).toEqual(['130', '188.15']);
    expect(calls[0].delayedDevices).toEqual(['55']);
  });

  it('элементы списков тримятся, пустые выбрасываются, дубликаты удаляются', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const sw = addSwitchTrigger(hub, 31);
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({
      excludeAccessoriesId: ' 130 ,, 130 ,   , 188 ',
    }));
    expect(calls[0].excludeAccessories).toEqual(['130', '188']);
  });

  it('roomName переходит в rooms: [roomName], пустая строка и пробелы — в rooms: []', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const sw = addSwitchTrigger(hub, 32);
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({ roomName: 'Кухня' }));
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({ roomName: '' }));
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({ roomName: '   ' }));
    expect(calls[0].rooms).toEqual(['Кухня']);
    expect(calls[1].rooms).toEqual([]);
    expect(calls[2].rooms).toEqual([]);
  });

  it('булевы опции lightbulbs/switches/outlets/hidden/verifyTurnOff передаются как есть', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const sw = addSwitchTrigger(hub, 33);
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({
      lightbulbs: false,
      switches: false,
      outlets: true,
      hidden: true,
      verifyTurnOff: false,
    }));
    expect(calls[0].lightbulbs).toBe(false);
    expect(calls[0].switches).toBe(false);
    expect(calls[0].outlets).toBe(true);
    expect(calls[0].hidden).toBe(true);
    expect(calls[0].verifyTurnOff).toBe(false);
  });

  it('числовые опции interval/delayedTurnOffTime/turnOffDelay/turnBackOnTime в допустимых диапазонах передаются как есть', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    spyTurnBackOn(variables, false);
    const sw = addSwitchTrigger(hub, 34);
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({
      interval: 500,
      delayedTurnOffTime: 2000,
      turnOffDelay: 60,
      turnBackOn: true,
      turnBackOnTime: 10,
    }));
    expect(calls).toHaveLength(1);
    expect(calls[0].interval).toBe(500);
    expect(calls[0].delayedTurnOffTime).toBe(2000);
    expect(calls[0].turnOffDelay).toBe(60);
    expect(calls[0].turnBackOn).toBe(true);
    expect(calls[0].turnBackOnTime).toBe(10);
  });

  it('confirmTurnOff передаётся true, если триггер — кнопка', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const btn = addButton(hub, 35);
    fire(scenario, btn, HS.StatelessProgrammableSwitch, HC.ProgrammableSwitchEvent, 0, baseOptions({ singlePress: true, confirmTurnOff: true }));
    expect(calls).toHaveLength(1);
    expect(calls[0].confirmTurnOff).toBe(true);
  });

  it('confirmTurnOff всегда false для не-кнопочных источников, даже если опция включена', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const opts = baseOptions({ confirmTurnOff: true });
    fire(scenario, addSwitchTrigger(hub, 36), HS.Switch, HC.On, true, opts);
    fire(scenario, addPulseMeter(hub, 37), HS.C_PulseMeter, HC.C_PulseCount, 3, opts);
    fire(scenario, addContactSensor(hub, 38), HS.ContactSensor, HC.ContactSensorState, 1, opts);
    fire(scenario, addSecurity(hub, 39), HS.SecuritySystem, HC.SecuritySystemTargetState, 1, opts);
    expect(calls).toHaveLength(4);
    expect(calls[0].confirmTurnOff).toBe(false);
    expect(calls[1].confirmTurnOff).toBe(false);
    expect(calls[2].confirmTurnOff).toBe(false);
    expect(calls[3].confirmTurnOff).toBe(false);
  });

  it('scenarioId = "scenario-" + UUID сервиса-триггера', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const btn = addButton(hub, 100, 13);
    fire(scenario, btn, HS.StatelessProgrammableSwitch, HC.ProgrammableSwitchEvent, 0, baseOptions({ singlePress: true }));
    const uuid = btn.getService(HS.StatelessProgrammableSwitch).getUUID();
    expect(uuid).toBe('100.13');
    expect(calls[0].scenarioId).toBe('scenario-' + uuid);
  });

  it('при обычном запуске forceCancel = false', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const sw = addSwitchTrigger(hub, 40);
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions());
    expect(calls[0].forceCancel).toBe(false);
  });

  it('debug передаётся как есть', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const sw = addSwitchTrigger(hub, 41);
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({ debug: true }));
    expect(calls[0].debug).toBe(true);
  });
});

describe('2.4. Отмена и включение обратно (turnBackOn)', () => {
  it('при turnBackOn: true сначала вызывается masterSwitchTurnBackOn(scenarioId, debug); при успехе masterSwitch не вызывается', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const restoreCalls = spyTurnBackOn(variables, true);
    const sw = addSwitchTrigger(hub, 50);
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({ turnBackOn: true, debug: true }));
    expect(restoreCalls).toHaveLength(1);
    const uuid = sw.getService(HS.Switch).getUUID();
    expect(restoreCalls[0][0]).toBe('scenario-' + uuid);
    expect(restoreCalls[0][1]).toBe(true);
    expect(calls).toHaveLength(0);
  });

  it('если masterSwitchTurnBackOn вернула false — masterSwitch вызывается как обычно', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const restoreCalls = spyTurnBackOn(variables, false);
    const sw = addSwitchTrigger(hub, 51);
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({ turnBackOn: true }));
    expect(restoreCalls).toHaveLength(1);
    expect(calls).toHaveLength(1);
  });

  it('при turnBackOn: false функция masterSwitchTurnBackOn не вызывается', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const restoreCalls = spyTurnBackOn(variables, true);
    const sw = addSwitchTrigger(hub, 52);
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({ turnBackOn: false }));
    expect(restoreCalls).toHaveLength(0);
    expect(calls).toHaveLength(1);
  });

  it('отмена от охраны (0) при turnBackOn: true и успешном восстановлении — masterSwitch не вызывается вовсе', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const restoreCalls = spyTurnBackOn(variables, true);
    const security = addSecurity(hub, 53);
    fire(scenario, security, HS.SecuritySystem, HC.SecuritySystemTargetState, 0, baseOptions({ turnBackOn: true }));
    expect(restoreCalls).toHaveLength(1);
    expect(calls).toHaveLength(0);
  });

  it('отмена от охраны (0) при неуспешном восстановлении — masterSwitch с forceCancel: true', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    spyTurnBackOn(variables, false);
    const security = addSecurity(hub, 54);
    fire(scenario, security, HS.SecuritySystem, HC.SecuritySystemTargetState, 0, baseOptions({ turnBackOn: true }));
    expect(calls).toHaveLength(1);
    expect(calls[0].forceCancel).toBe(true);
  });

  it('если masterSwitchTurnBackOn не существует — исключений нет, masterSwitch вызывается', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    delete variables.global.masterSwitchTurnBackOn;
    const sw = addSwitchTrigger(hub, 55);
    expect(() => {
      fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({ turnBackOn: true }));
    }).not.toThrow();
    expect(calls).toHaveLength(1);
  });
});

describe('2.5. Валидация опций в логическом сценарии', () => {
  it('interval вне [0, 60000] подменяется на 0, граничное значение проходит', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const sw = addSwitchTrigger(hub, 60);
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({ interval: 70000 }));
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({ interval: -1 }));
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({ interval: 60000 }));
    expect(calls[0].interval).toBe(0);
    expect(calls[1].interval).toBe(0);
    expect(calls[2].interval).toBe(60000);
  });

  it('delayedTurnOffTime вне [0, 300000] подменяется на 0, граничное значение проходит', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const sw = addSwitchTrigger(hub, 61);
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({ delayedTurnOffTime: 400000 }));
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({ delayedTurnOffTime: 300000 }));
    expect(calls[0].delayedTurnOffTime).toBe(0);
    expect(calls[1].delayedTurnOffTime).toBe(300000);
  });

  it('turnOffDelay вне [0, 3600] подменяется на 0, граничное значение проходит', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    const sw = addSwitchTrigger(hub, 62);
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({ turnOffDelay: 4000 }));
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({ turnOffDelay: -10 }));
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({ turnOffDelay: 3600 }));
    expect(calls[0].turnOffDelay).toBe(0);
    expect(calls[1].turnOffDelay).toBe(0);
    expect(calls[2].turnOffDelay).toBe(3600);
  });

  it('turnBackOnTime вне [5, 3600] подменяется на 5, граничные значения проходят', ({ hub, scenario, variables }) => {
    const calls = spyMasterSwitch(variables);
    spyTurnBackOn(variables, false);
    const sw = addSwitchTrigger(hub, 63);
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({ turnBackOn: true, turnBackOnTime: 2 }));
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({ turnBackOn: true, turnBackOnTime: 4000 }));
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({ turnBackOn: true, turnBackOnTime: 5 }));
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({ turnBackOn: true, turnBackOnTime: 3600 }));
    expect(calls[0].turnBackOnTime).toBe(5);
    expect(calls[1].turnBackOnTime).toBe(5);
    expect(calls[2].turnBackOnTime).toBe(5);
    expect(calls[3].turnBackOnTime).toBe(3600);
  });

  it('при подстановке дефолта пишется warn в лог', ({ hub, scenario, variables, logs }) => {
    spyMasterSwitch(variables);
    const sw = addSwitchTrigger(hub, 64);
    fire(scenario, sw, HS.Switch, HC.On, true, baseOptions({ interval: -1, debug: true }));
    expect(logs.byLevel('warn').length).toBeGreaterThan(0);
  });
});

describe('2.6. Устойчивость', () => {
  it('если global.masterSwitch не существует — error в лог, исключение наружу не летит', ({ hub, scenario, variables, logs }) => {
    delete variables.global.masterSwitch;
    const sw = addSwitchTrigger(hub, 70);
    expect(() => {
      fire(scenario, sw, HS.Switch, HC.On, true, baseOptions());
    }).not.toThrow();
    expect(logs.byLevel('error').length).toBeGreaterThan(0);
  });

  it('если global.masterSwitch бросает исключение — оно ловится, error в лог', ({ hub, scenario, variables, logs }) => {
    variables.global.masterSwitch = function () {
      throw new Error('boom');
    };
    const sw = addSwitchTrigger(hub, 71);
    expect(() => {
      fire(scenario, sw, HS.Switch, HC.On, true, baseOptions());
    }).not.toThrow();
    expect(logs.byLevel('error').length).toBeGreaterThan(0);
  });
});
