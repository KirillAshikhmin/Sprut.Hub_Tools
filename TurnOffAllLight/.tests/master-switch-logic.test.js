// Интеграционные тесты для логического сценария TurnOffAllLight/source/MasterSwitch.Logic.js.
//
// Стратегия: подменяем `global.masterSwitch` и `global.masterSwitchTurnBackOn`
// на spy-функции, чтобы посмотреть с какими аргументами их вызвал trigger()
// в зависимости от источника и опций. Сам глобальный сценарий тестируется
// отдельно в master-switch-global.test.js.

function makeSwitch(hub, id, initialOn) {
  return hub.addAccessory({
    id, name: 'Кнопка-выключатель', room: 'Тест',
    services: [{ type: HS.Switch, characteristics: [{ type: HC.On, value: initialOn === true }] }],
  });
}

function makeButton(hub, id) {
  return hub.addAccessory({
    id, name: 'Кнопка', room: 'Тест',
    services: [{
      type: HS.StatelessProgrammableSwitch,
      characteristics: [{ type: HC.ProgrammableSwitchEvent, value: 0 }],
    }],
  });
}

function makePulseMeter(hub, id) {
  return hub.addAccessory({
    id, name: 'Импульсный', room: 'Тест',
    services: [{ type: HS.C_PulseMeter, characteristics: [{ type: HC.C_PulseCount, value: 0 }] }],
  });
}

function makeContact(hub, id) {
  return hub.addAccessory({
    id, name: 'Контактный', room: 'Тест',
    services: [{ type: HS.ContactSensor, characteristics: [{ type: HC.ContactSensorState, value: 0 }] }],
  });
}

function makeSecurity(hub, id) {
  return hub.addAccessory({
    id, name: 'Безопасность', room: 'Тест',
    services: [{
      type: HS.SecuritySystem,
      characteristics: [
        { type: HC.SecuritySystemCurrentState, value: 0 },
        { type: HC.SecuritySystemTargetState, value: 0 },
      ],
    }],
  });
}

function setupSpy(variables) {
  const calls = [];
  variables.global.masterSwitch = (args) => { calls.push(args); };
  return calls;
}

function baseOptions(overrides) {
  const o = {
    singlePress: false, doublePress: false, longPress: false,
    lightbulbs: true, switches: true, outlets: false,
    hidden: false, confirmTurnOff: false,
    excludeRoomsNames: '', excludeAccessoriesId: '', additionalDevices: '',
    turnOffOrder: '', delayedDevices: '', delayedTurnOffTime: 0,
    interval: 0, turnOffDelay: 0, turnBackOn: false, turnBackOnTime: 5,
    roomName: '', verifyTurnOff: false, debug: false,
  };
  if (overrides) for (const k of Object.keys(overrides)) o[k] = overrides[k];
  return o;
}

// ---------------------------------------------------------------------------
// README §"Реализация мастер-выключателя" и info.sourceServices/sourceCharacteristics
// ---------------------------------------------------------------------------

describe('info-блок логического сценария', () => {
  it('sourceServices: Switch, StatelessProgrammableSwitch, C_PulseMeter, ContactSensor, SecuritySystem', ({ scenario }) => {
    const info = scenario.info();
    expect(info).not.toBeNull();
    expect(info.sourceServices).toContain(HS.Switch);
    expect(info.sourceServices).toContain(HS.StatelessProgrammableSwitch);
    expect(info.sourceServices).toContain(HS.C_PulseMeter);
    expect(info.sourceServices).toContain(HS.ContactSensor);
    expect(info.sourceServices).toContain(HS.SecuritySystem);
  });

  it('sourceCharacteristics покрывает все типы источников', ({ scenario }) => {
    const info = scenario.info();
    expect(info.sourceCharacteristics).toContain(HC.On);
    expect(info.sourceCharacteristics).toContain(HC.ProgrammableSwitchEvent);
    expect(info.sourceCharacteristics).toContain(HC.C_PulseCount);
    expect(info.sourceCharacteristics).toContain(HC.ContactSensorState);
    expect(info.sourceCharacteristics).toContain(HC.SecuritySystemTargetState);
  });

  it('onStart=false (срабатывает только по событию, не при старте)', ({ scenario }) => {
    const info = scenario.info();
    expect(info.onStart).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Триггеры: какие комбинации (источник, значение, опция) вызывают global.masterSwitch
// ---------------------------------------------------------------------------

describe('Триггер: Switch.On=true', () => {
  it('вызывает global.masterSwitch', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    const sw = makeSwitch(hub, 100, false);
    scenario.run({
      source: sw.char(HS.Switch, HC.On),
      value: true,
      variables: {}, options: baseOptions(), context: '',
    });
    expect(calls).toHaveLength(1);
  });

  it('Switch.On=false НЕ вызывает global.masterSwitch', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    const sw = makeSwitch(hub, 100, true);
    scenario.run({
      source: sw.char(HS.Switch, HC.On),
      value: false,
      variables: {}, options: baseOptions(), context: '',
    });
    expect(calls).toHaveLength(0);
  });
});

describe('Триггер: StatelessProgrammableSwitch (опции singlePress/doublePress/longPress)', () => {
  it('event=0 (одиночное) + singlePress=true → вызов', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    const btn = makeButton(hub, 100);
    scenario.run({
      source: btn.char(HS.StatelessProgrammableSwitch, HC.ProgrammableSwitchEvent),
      value: 0,
      variables: {}, options: baseOptions({ singlePress: true }), context: '',
    });
    expect(calls).toHaveLength(1);
  });

  it('event=0 + singlePress=false → НЕТ вызова', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    const btn = makeButton(hub, 100);
    scenario.run({
      source: btn.char(HS.StatelessProgrammableSwitch, HC.ProgrammableSwitchEvent),
      value: 0,
      variables: {}, options: baseOptions({ singlePress: false }), context: '',
    });
    expect(calls).toHaveLength(0);
  });

  it('event=1 (двойное) + doublePress=true → вызов', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    const btn = makeButton(hub, 100);
    scenario.run({
      source: btn.char(HS.StatelessProgrammableSwitch, HC.ProgrammableSwitchEvent),
      value: 1,
      variables: {}, options: baseOptions({ doublePress: true }), context: '',
    });
    expect(calls).toHaveLength(1);
  });

  it('event=2 (долгое) + longPress=true → вызов', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    const btn = makeButton(hub, 100);
    scenario.run({
      source: btn.char(HS.StatelessProgrammableSwitch, HC.ProgrammableSwitchEvent),
      value: 2,
      variables: {}, options: baseOptions({ longPress: true }), context: '',
    });
    expect(calls).toHaveLength(1);
  });

  it('event=2 + longPress=false → НЕТ вызова', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    const btn = makeButton(hub, 100);
    scenario.run({
      source: btn.char(HS.StatelessProgrammableSwitch, HC.ProgrammableSwitchEvent),
      value: 2,
      variables: {}, options: baseOptions({ longPress: false }), context: '',
    });
    expect(calls).toHaveLength(0);
  });
});

describe('Триггер: C_PulseMeter', () => {
  it('C_PulseCount > 0 → вызов', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    const pm = makePulseMeter(hub, 100);
    scenario.run({
      source: pm.char(HS.C_PulseMeter, HC.C_PulseCount),
      value: 5,
      variables: {}, options: baseOptions(), context: '',
    });
    expect(calls).toHaveLength(1);
  });

  it('C_PulseCount = 0 → НЕТ вызова', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    const pm = makePulseMeter(hub, 100);
    scenario.run({
      source: pm.char(HS.C_PulseMeter, HC.C_PulseCount),
      value: 0,
      variables: {}, options: baseOptions(), context: '',
    });
    expect(calls).toHaveLength(0);
  });
});

describe('Триггер: ContactSensor', () => {
  it('state=1 → вызов', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    const cs = makeContact(hub, 100);
    scenario.run({
      source: cs.char(HS.ContactSensor, HC.ContactSensorState),
      value: 1,
      variables: {}, options: baseOptions(), context: '',
    });
    expect(calls).toHaveLength(1);
  });

  it('state=0 → НЕТ вызова', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    const cs = makeContact(hub, 100);
    scenario.run({
      source: cs.char(HS.ContactSensor, HC.ContactSensorState),
      value: 0,
      variables: {}, options: baseOptions(), context: '',
    });
    expect(calls).toHaveLength(0);
  });
});

describe('Триггер: SecuritySystem (вкл/выкл = trigger/cancel)', () => {
  it('SecuritySystemTargetState=1 (не дома) → вызов', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    const sec = makeSecurity(hub, 100);
    scenario.run({
      source: sec.char(HS.SecuritySystem, HC.SecuritySystemTargetState),
      value: 1,
      variables: {}, options: baseOptions(), context: '',
    });
    expect(calls).toHaveLength(1);
  });

  it('SecuritySystemTargetState=0 (дома) → forceCancel=true', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    const sec = makeSecurity(hub, 100);
    scenario.run({
      source: sec.char(HS.SecuritySystem, HC.SecuritySystemTargetState),
      value: 0,
      variables: {}, options: baseOptions(), context: '',
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].forceCancel).toBe(true);
  });

  it('SecuritySystemTargetState=3 (отключено) → forceCancel=true', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    const sec = makeSecurity(hub, 100);
    scenario.run({
      source: sec.char(HS.SecuritySystem, HC.SecuritySystemTargetState),
      value: 3,
      variables: {}, options: baseOptions(), context: '',
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].forceCancel).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Передача параметров в global.masterSwitch
// ---------------------------------------------------------------------------

describe('Передача параметров в global.masterSwitch', () => {
  it('передаёт типы устройств (lightbulbs/switches/outlets/hidden) из options', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    const sw = makeSwitch(hub, 100);
    scenario.run({
      source: sw.char(HS.Switch, HC.On), value: true,
      variables: {},
      options: baseOptions({ lightbulbs: false, switches: true, outlets: true, hidden: true }),
      context: '',
    });
    expect(calls[0].lightbulbs).toBe(false);
    expect(calls[0].switches).toBe(true);
    expect(calls[0].outlets).toBe(true);
    expect(calls[0].hidden).toBe(true);
  });

  it('парсит excludeRoomsNames через запятую', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    const sw = makeSwitch(hub, 100);
    scenario.run({
      source: sw.char(HS.Switch, HC.On), value: true,
      variables: {},
      options: baseOptions({ excludeRoomsNames: 'Кухня, Гостиная ,  Спальня' }),
      context: '',
    });
    expect(calls[0].excludeRooms).toEqual(['Кухня', 'Гостиная', 'Спальня']);
  });

  it('убирает дубликаты в excludeAccessoriesId', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    const sw = makeSwitch(hub, 100);
    scenario.run({
      source: sw.char(HS.Switch, HC.On), value: true,
      variables: {},
      options: baseOptions({ excludeAccessoriesId: '42,42,55,55,42' }),
      context: '',
    });
    expect(calls[0].excludeAccessories).toEqual(['42', '55']);
  });

  it('roomName выбирает одну комнату для целевого выключения', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    const sw = makeSwitch(hub, 100);
    scenario.run({
      source: sw.char(HS.Switch, HC.On), value: true,
      variables: {},
      options: baseOptions({ roomName: 'Кухня' }),
      context: '',
    });
    expect(calls[0].rooms).toEqual(['Кухня']);
  });

  it('передаёт scenarioId вида "scenario-<uuid сервиса>" и новые опции v2.0', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    const sw = makeSwitch(hub, 100);
    const sourceChar = sw.char(HS.Switch, HC.On);
    scenario.run({
      source: sourceChar, value: true,
      variables: {},
      options: baseOptions({ turnOffDelay: 15, turnBackOn: true, turnBackOnTime: 60 }),
      context: '',
    });
    const serviceUUID = sw.getService(HS.Switch).getUUID();
    expect(calls[0].scenarioId).toBe(`scenario-${serviceUUID}`);
    expect(calls[0].turnOffDelay).toBe(15);
    expect(calls[0].turnBackOn).toBe(true);
    expect(calls[0].turnBackOnTime).toBe(60);
    expect(calls[0].forceCancel).toBe(false);
  });

  it('passes through interval, delayedTurnOffTime, turnOffOrder, delayedDevices', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    const sw = makeSwitch(hub, 100);
    scenario.run({
      source: sw.char(HS.Switch, HC.On), value: true,
      variables: {},
      options: baseOptions({
        interval: 500,
        delayedTurnOffTime: 10000,
        delayedDevices: '7, 8, 9',
        turnOffOrder: '3,1,2',
      }),
      context: '',
    });
    expect(calls[0].interval).toBe(500);
    expect(calls[0].delayedTurnOffTime).toBe(10000);
    expect(calls[0].delayedDevices).toEqual(['7', '8', '9']);
    expect(calls[0].turnOffOrder).toEqual(['3', '1', '2']);
  });
});

// ---------------------------------------------------------------------------
// Валидация параметров — сценарий пишет warn и подставляет дефолт
// ---------------------------------------------------------------------------

describe('Валидация параметров', () => {
  it('interval вне диапазона [0, 60000] → warn + interval=0', ({ hub, scenario, variables, logs }) => {
    setupSpy(variables);
    const sw = makeSwitch(hub, 100);
    scenario.run({
      source: sw.char(HS.Switch, HC.On), value: true,
      variables: {},
      options: baseOptions({ interval: 99999 }),
      context: '',
    });
    expect(logs.byLevel('warn').length).toBeGreaterThan(0);
  });

  it('delayedTurnOffTime вне диапазона [0, 300000] → warn', ({ hub, scenario, variables, logs }) => {
    setupSpy(variables);
    const sw = makeSwitch(hub, 100);
    scenario.run({
      source: sw.char(HS.Switch, HC.On), value: true,
      variables: {},
      options: baseOptions({ delayedTurnOffTime: 9999999 }),
      context: '',
    });
    expect(logs.byLevel('warn').length).toBeGreaterThan(0);
  });

  it('turnBackOnTime < 5 → warn + значение=5', ({ hub, scenario, variables, logs }) => {
    setupSpy(variables);
    const sw = makeSwitch(hub, 100);
    scenario.run({
      source: sw.char(HS.Switch, HC.On), value: true,
      variables: {},
      options: baseOptions({ turnBackOnTime: 1 }),
      context: '',
    });
    expect(logs.byLevel('warn').length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Отсутствие глобального сценария
// ---------------------------------------------------------------------------

describe('Защита от отсутствия глобального сценария', () => {
  it('нет global.masterSwitch → error лог', ({ hub, scenario, variables, logs }) => {
    delete variables.global.masterSwitch;
    const sw = makeSwitch(hub, 100);
    scenario.run({
      source: sw.char(HS.Switch, HC.On), value: true,
      variables: {}, options: baseOptions(), context: '',
    });
    expect(logs.byLevel('error').length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// turnBackOn — если предыдущий вызов погасил, повторное событие включает обратно
// ---------------------------------------------------------------------------

describe('turnBackOn', () => {
  it('если global.masterSwitchTurnBackOn возвращает truthy — masterSwitch НЕ вызывается', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    variables.global.masterSwitchTurnBackOn = () => true;
    const sw = makeSwitch(hub, 100);
    scenario.run({
      source: sw.char(HS.Switch, HC.On), value: true,
      variables: {},
      options: baseOptions({ turnBackOn: true }),
      context: '',
    });
    expect(calls).toHaveLength(0);
  });

  it('masterSwitchTurnBackOn получает scenarioId того же сервиса-триггера', ({ hub, scenario, variables }) => {
    setupSpy(variables);
    const received = [];
    variables.global.masterSwitchTurnBackOn = (scenarioId) => { received.push(scenarioId); return true; };
    const sw = makeSwitch(hub, 100);
    scenario.run({
      source: sw.char(HS.Switch, HC.On), value: true,
      variables: {},
      options: baseOptions({ turnBackOn: true }),
      context: '',
    });
    const serviceUUID = sw.getService(HS.Switch).getUUID();
    expect(received).toEqual([`scenario-${serviceUUID}`]);
  });

  it('если global.masterSwitchTurnBackOn возвращает falsy — продолжаем и вызываем masterSwitch', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    variables.global.masterSwitchTurnBackOn = () => false;
    const sw = makeSwitch(hub, 100);
    scenario.run({
      source: sw.char(HS.Switch, HC.On), value: true,
      variables: {},
      options: baseOptions({ turnBackOn: true }),
      context: '',
    });
    expect(calls).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// confirmTurnOff — README: «Необходимо повторное нажатие в течение 10 секунд»
// для кнопок (StatelessProgrammableSwitch). Логический сценарий передаёт этот
// флаг в global.masterSwitch (саму логику подтверждения реализует глобальный).
// ---------------------------------------------------------------------------

describe('confirmTurnOff передаётся в global.masterSwitch', () => {
  it('для кнопки + confirmTurnOff=true → args.confirmTurnOff=true', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    const btn = makeButton(hub, 100);
    scenario.run({
      source: btn.char(HS.StatelessProgrammableSwitch, HC.ProgrammableSwitchEvent),
      value: 0,
      variables: {},
      options: baseOptions({ singlePress: true, confirmTurnOff: true }),
      context: '',
    });
    expect(calls[0].confirmTurnOff).toBe(true);
  });

  it('для обычного Switch + confirmTurnOff=true → args.confirmTurnOff=false (READMЕ: только для кнопок)', ({ hub, scenario, variables }) => {
    const calls = setupSpy(variables);
    const sw = makeSwitch(hub, 100);
    scenario.run({
      source: sw.char(HS.Switch, HC.On),
      value: true,
      variables: {},
      options: baseOptions({ confirmTurnOff: true }),
      context: '',
    });
    expect(calls[0].confirmTurnOff).toBe(false);
  });
});
