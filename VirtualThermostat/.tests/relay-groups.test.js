let nextAccessoryId;

const relayGroups = ['heatingRelay', 'coolingRelay', 'floorHeatingRelay'];

function addRelay(hub, name, value = false, type = HS.Switch) {
  const accessory = hub.addAccessory({
    id: nextAccessoryId++,
    name,
    room: 'Испытательная комната',
    services: [
      { type, characteristics: [{ type: HC.On, value }] },
      { type: HS.AccessoryInformation, characteristics: [{ type: HC.C_Online, value: true }] },
    ],
  });
  const service = accessory.getService(type);
  return {
    accessory,
    uuid: service.getUUID(),
    on: accessory.char(type, HC.On),
    online: accessory.char(HS.AccessoryInformation, HC.C_Online),
  };
}

function addRelayGroups(hub) {
  const options = {};
  const groups = relayGroups.map(group => Array.from({ length: 5 }, (_, index) => {
    const field = index === 0 ? group : group + (index + 1);
    const relay = addRelay(hub, field, false, index % 2 === 0 ? HS.Switch : HS.Outlet);
    options[field] = relay.uuid;
    return relay;
  }));
  return { groups, options };
}

function expectGroupValues(groups, values) {
  expect(groups.map(group => group.map(relay => relay.on.getValue())))
    .toEqual(values.map(value => Array(5).fill(value)));
}

function attachThermostat(ctx, options, settings = {}) {
  const {
    currentState = 1, targetState = 1, temperature = 20, heaterCooler = false,
  } = settings;
  const serviceType = heaterCooler ? HS.HeaterCooler : HS.Thermostat;
  const currentType = heaterCooler ? HC.CurrentHeaterCoolerState : HC.CurrentHeatingCoolingState;
  const targetType = heaterCooler ? HC.TargetHeaterCoolerState : HC.TargetHeatingCoolingState;
  const characteristics = [
    { type: currentType, value: currentState },
    { type: targetType, value: targetState },
    { type: HC.CurrentTemperature, value: temperature },
    { type: heaterCooler ? HC.HeatingThresholdTemperature : HC.TargetTemperature, value: 22 },
  ];
  if (heaterCooler) characteristics.push({ type: HC.Active, value: 1 });
  const thermostat = ctx.hub.addAccessory({
    id: nextAccessoryId++,
    name: 'Термостат',
    room: 'Испытательная комната',
    services: [{ type: serviceType, characteristics }],
  });
  const current = thermostat.char(serviceType, currentType);
  const target = thermostat.char(serviceType, targetType);
  const temp = thermostat.char(serviceType, HC.CurrentTemperature);
  const variables = {};
  function run(source = current, value = source.getValue(), runOptions = options, context) {
    source.setValueSilent(value);
    ctx.scenario.run({ source, value, options: runOptions, variables, context });
  }
  return {
    current, target, temp, run,
    active: heaterCooler ? thermostat.char(serviceType, HC.Active) : undefined,
  };
}

describe('Группы реле', () => {
  beforeEach(() => {
    nextAccessoryId = 100;
  });

  it('объявляет 12 дополнительных полей выбора реле', ({ scenario }) => {
    const { options } = scenario.info();
    const labels = [[/нагрев/i, /heat/i], [/охлажд/i, /cool/i], [/пол/i, /floor/i]];
    const numbers = [2, 3, 4, 5];
    const fields = relayGroups.flatMap(group => numbers.map(number => group + number));
    expect(fields.filter(field => Object.hasOwn(options, field))).toEqual(fields);

    relayGroups.forEach((group, index) => {
      const [ru, en] = labels[index];
      for (const number of numbers) {
        const option = options[group + number];
        expect(option).toMatchObject({ type: 'String', formType: 'list', value: '' });
        expect(option.values).toEqual(options[group].values);
        expect(option.values[0].value).toBe('');
        expect(ru.test(option.name.ru)).toBe(true);
        expect(en.test(option.name.en)).toBe(true);
        expect(option.name.ru).toContain(String(number));
        expect(option.name.en).toContain(String(number));
      }
    });
  });

  it('сразу переключает все пять реле каждой группы с её настройкой инверсии', ctx => {
    const { groups, options } = addRelayGroups(ctx.hub);
    const thermostat = attachThermostat(ctx, {
      ...options, heatingRelayInvert: true, floorHeatingRelayInvert: true,
    }, { targetState: 3 });

    for (const group of groups) for (const relay of group) relay.on.setValueSilent(true);
    thermostat.run(thermostat.current, 1);
    expectGroupValues(groups, [false, false, false]);
    thermostat.run(thermostat.current, 2);
    expectGroupValues(groups, [true, true, true]);
    thermostat.run(thermostat.current, 0);
    expectGroupValues(groups, [true, false, true]);
  });

  it('часовой таймер работает с одним floorHeatingRelay5', ctx => {
    ctx.time.set('2026-11-30T12:10:00Z');
    const floor = addRelay(ctx.hub, 'Пол №5');
    const thermostat = attachThermostat(ctx, { floorHeatingRelay5: floor.uuid, floorHeatingMode: 15 });

    thermostat.run();
    expect(floor.on.getValue()).toBe(true);
    ctx.time.advance('299s');
    expect(floor.on.getValue()).toBe(true);
    ctx.time.advance('1s');
    expect(floor.on.getValue()).toBe(false);
    ctx.time.advance('45m');
    expect(floor.on.getValue()).toBe(true);
  });

  it('находит пятое реле пола, временно отсутствовавшее при запуске', ctx => {
    ctx.time.set('2026-11-30T12:10:00Z');
    const floor = addRelay(ctx.hub, 'Временно отсутствующее реле пола');
    const thermostat = attachThermostat(ctx, { floorHeatingRelay5: floor.uuid, floorHeatingMode: 15 });
    const hub = ctx.hub.raw;
    const getAccessory = hub.getAccessory;
    hub.getAccessory = function (id) {
      return Number(id) === floor.accessory.id ? undefined : getAccessory.call(this, id);
    };
    try {
      thermostat.run();
      expect(floor.on.getValue()).toBe(false);
    } finally {
      hub.getAccessory = getAccessory;
    }

    ctx.time.advance('1m');
    const afterTimer = floor.on.getValue();
    floor.on.setValue(false);
    floor.online.setValue(false);
    floor.online.setValue(true);
    const afterReconnect = floor.on.getValue();
    ctx.time.advance('4m');
    expect([afterTimer, afterReconnect, floor.on.getValue()]).toEqual([true, true, false]);
  });

  it('обрабатывает дополнительные поля при пустых первых полях и пропусках', ctx => {
    const heat2 = addRelay(ctx.hub, 'Нагрев №2');
    const heat5 = addRelay(ctx.hub, 'Нагрев №5');
    const cool4 = addRelay(ctx.hub, 'Охлаждение №4', true);
    const floor3 = addRelay(ctx.hub, 'Пол №3');
    const thermostat = attachThermostat(ctx, {
      heatingRelay: '', heatingRelay2: heat2.uuid, heatingRelay4: '', heatingRelay5: heat5.uuid,
      coolingRelay4: cool4.uuid, floorHeatingRelay: '', floorHeatingRelay3: floor3.uuid,
      coolingRelayInvert: true,
    }, { targetState: 3 });

    thermostat.run();
    expect([heat2, heat5, cool4, floor3].map(relay => relay.on.getValue()))
      .toEqual([true, true, true, true]);
    thermostat.run(thermostat.current, 2);
    expect([heat2, heat5, cool4, floor3].map(relay => relay.on.getValue()))
      .toEqual([false, false, false, false]);
  });

  it('объединяет часовой и комфортный прогрев для дополнительных реле пола', ctx => {
    ctx.time.set('2026-11-30T12:10:00Z');
    const heat = addRelay(ctx.hub, 'Нагрев №2');
    const floor2 = addRelay(ctx.hub, 'Пол №2');
    const floor4 = addRelay(ctx.hub, 'Пол №4');
    const thermostat = attachThermostat(ctx, {
      heatingRelay2: heat.uuid, floorHeatingRelay2: floor2.uuid, floorHeatingRelay4: floor4.uuid,
      floorHeatingMode: 15, comfortFloor: 30,
    });
    const outputs = () => [heat, floor2, floor4].map(relay => relay.on.getValue());

    thermostat.run();
    expect(outputs()).toEqual([true, true, true]);
    ctx.time.advance('5m');
    expect(outputs()).toEqual([true, true, true]);
    thermostat.run(thermostat.current, 0);
    expect(outputs()).toEqual([false, true, true]);

    thermostat.run(thermostat.temp, 25);
    expect(outputs()).toEqual([false, false, false]);
    thermostat.run(thermostat.temp, 24.9);
    expect(outputs()).toEqual([false, true, true]);

    ctx.time.advance('15m');
    expect(outputs()).toEqual([false, false, false]);
    ctx.time.advance('30m');
    expect(outputs()).toEqual([false, true, true]);
  });

  const offCases = [
    [0, [false, false, false]],
    [1, [true, true, true]],
    [2, [false, false, false]],
    [3, [true, true, true]],
  ];

  for (const [offBehavior, expected] of offCases) {
    it('применяет offBehavior=' + offBehavior + ' ко всем реле', ctx => {
      const { groups, options } = addRelayGroups(ctx.hub);
      const thermostat = attachThermostat(ctx, {
        ...options, offBehavior, heatingRelayInvert: true, floorHeatingRelayInvert: true,
      });
      thermostat.run();
      seedOppositeValues(groups, expected);

      thermostat.run(thermostat.target, 0);
      expectGroupValues(groups, expected);
    });
  }

  it('сохраняет ручные состояния реле до следующего активного режима', ctx => {
    const { groups, options } = addRelayGroups(ctx.hub);
    const thermostat = attachThermostat(ctx, { ...options, offBehavior: 0 });
    thermostat.run();
    thermostat.run(thermostat.target, 0);
    expectGroupValues(groups, [false, false, false]);

    for (const group of groups) {
      group[1].on.setValue(true);
      group[4].on.setValue(true);
    }
    thermostat.run(thermostat.target, -1);
    thermostat.run(thermostat.temp, 19);
    ctx.time.advance('1h');
    expect(groups.map(group => group.map(relay => relay.on.getValue())))
      .toEqual(groups.map(() => [false, true, false, false, true]));

    thermostat.run(thermostat.target, 1);
    expectGroupValues(groups, [true, false, true]);
    thermostat.run(thermostat.target, 0);
    expectGroupValues(groups, [false, false, false]);
  });

  const failureCases = [
    [0, [true, false, true]],
    [1, [false, false, false]],
    [2, [true, true, true]],
    [4, [false, true, false]],
  ];

  for (const [failureBehavior, expected] of failureCases) {
    it('применяет failureBehavior=' + failureBehavior + ' ко всем реле', ctx => {
      ctx.time.set('2026-11-30T12:01:00Z');
      const { groups, options } = addRelayGroups(ctx.hub);
      const sensor = addSensor(ctx.hub);
      const thermostat = attachThermostat(ctx, {
        ...options, sensor: sensor.uuid, failureBehavior, failureTimeout: 15,
        floorHeatingMode: 45, comfortFloor: 30, offBehavior: 1,
        heatingRelayInvert: true, floorHeatingRelayInvert: true,
      });

      thermostat.run(thermostat.target, 1);
      ctx.time.advance('14m');
      seedOppositeValues(groups, expected);
      ctx.time.advance('15m');
      expectGroupValues(groups, expected);
      expect(thermostat.target.getValue()).toBe(failureBehavior === 0 ? 0 : 1);
    });
  }

  it('failureBehavior=3 сохраняет разные состояния реле при отказе', ctx => {
    ctx.time.set('2026-11-30T12:01:00Z');
    const { groups, options } = addRelayGroups(ctx.hub);
    const sensor = addSensor(ctx.hub);
    const thermostat = attachThermostat(ctx, {
      ...options, sensor: sensor.uuid, failureBehavior: 3, failureTimeout: 15,
      floorHeatingMode: 45, comfortFloor: 30,
    });
    thermostat.run(thermostat.target, 1);
    ctx.time.advance('29m');
    expect(ctx.logs.byLevel('error').some(entry => JSON.stringify(entry).includes(sensor.name)))
      .toBe(true);

    const manual = [true, false, false, true, false];
    for (const group of groups) group.forEach((relay, index) => relay.on.setValue(manual[index]));
    const readOutputs = () => groups.map(group => group.map(relay => relay.on.getValue()));
    const expected = groups.map(() => manual);
    thermostat.run(thermostat.current, 2);
    expect(readOutputs()).toEqual(expected);
    ctx.time.advance('15m');
    expect(readOutputs()).toEqual(expected);
  });

  for (const [group, currentState] of [
    ['heatingRelay', 1], ['coolingRelay', 2], ['floorHeatingRelay', 1],
  ]) {
    it('пересчитывает группу при возвращении в сеть ' + group + '5', ctx => {
      const first = addRelay(ctx.hub, group + '2');
      const fifth = addRelay(ctx.hub, group + '5');
      const unrelated = addRelay(ctx.hub, 'Постороннее устройство');
      const thermostat = attachThermostat(ctx, {
        [group + '2']: first.uuid, [group + '5']: fifth.uuid,
      }, { currentState, targetState: 3 });
      thermostat.run();
      thermostat.run();
      expect([first.on.getValue(), fifth.on.getValue()]).toEqual([true, true]);

      const writes = trackWrites(fifth.on);
      first.on.setValue(false);
      fifth.on.setValue(false);
      writes.length = 0;
      unrelated.online.setValue(false);
      unrelated.online.setValue(true);
      expect([first.on.getValue(), fifth.on.getValue()]).toEqual([false, false]);
      expect(writes).toEqual([]);

      fifth.online.setValue(false);
      expect([first.on.getValue(), fifth.on.getValue()]).toEqual([false, false]);
      fifth.online.setValue(true);
      expect([first.on.getValue(), fifth.on.getValue()]).toEqual([true, true]);
      expect(writes).toEqual([true]);
    });
  }

  it('игнорирует C_Online аксессуаров из полей с некорректным UUID сервиса', ctx => {
    const selected = addRelay(ctx.hub, 'Выбранное реле');
    const missingService = addRelay(ctx.hub, 'UUID без сервиса');
    const emptyService = addRelay(ctx.hub, 'Пустой ID сервиса');
    const invalidService = addRelay(ctx.hub, 'Нечисловой ID сервиса');
    const thermostat = attachThermostat(ctx, {
      heatingRelay: selected.uuid,
      heatingRelay2: missingService.accessory.getUUID(),
      heatingRelay3: emptyService.accessory.getUUID() + '.',
      heatingRelay4: invalidService.accessory.getUUID() + '.abc',
    });
    thermostat.run();
    expect(selected.on.getValue()).toBe(true);

    selected.on.setValue(false);
    const writes = trackWrites(selected.on);
    for (const unrelated of [missingService, emptyService, invalidService]) {
      unrelated.online.setValue(false);
      unrelated.online.setValue(true);
    }
    expect(writes).toEqual([]);
    expect(selected.on.getValue()).toBe(false);

    selected.online.setValue(false);
    selected.online.setValue(true);
    expect(writes).toEqual([true]);
    expect(selected.on.getValue()).toBe(true);
  });

  it('управляет разными реле одного аксессуара', ctx => {
    const accessory = ctx.hub.addAccessory({
      id: nextAccessoryId++,
      name: 'Двухканальное реле',
      room: 'Испытательная комната',
      services: [
        { type: HS.AccessoryInformation, characteristics: [{ type: HC.C_Online, value: true }] },
        { type: HS.Switch, characteristics: [{ type: HC.On, value: false }] },
        { type: HS.Outlet, characteristics: [{ type: HC.On, value: false }] },
      ],
    });
    const switchOn = accessory.char(HS.Switch, HC.On);
    const outletOn = accessory.char(HS.Outlet, HC.On);
    const online = accessory.char(HS.AccessoryInformation, HC.C_Online);
    const thermostat = attachThermostat(ctx, {
      heatingRelay2: accessory.getService(HS.Switch).getUUID(),
      heatingRelay5: accessory.getService(HS.Outlet).getUUID(),
    });
    thermostat.run();
    expect([switchOn.getValue(), outletOn.getValue()]).toEqual([true, true]);

    online.setValue(false);
    switchOn.setValue(false);
    outletOn.setValue(false);
    online.setValue(true);
    expect([switchOn.getValue(), outletOn.getValue()]).toEqual([true, true]);
  });

  it('при повторном выборе UUID пишет в реле один раз за решение', ctx => {
    const relay = addRelay(ctx.hub, 'Общее реле нагрева');
    const writes = trackWrites(relay.on);
    const thermostat = attachThermostat(ctx, {
      heatingRelay: relay.uuid, heatingRelay2: relay.uuid, heatingRelay5: relay.uuid,
    });

    thermostat.run();
    expect(writes).toEqual([true]);
    thermostat.run(thermostat.current, 0);
    expect(writes).toEqual([true, false]);
  });

  it('продолжает переключение группы после отсутствующего, офлайн и неисправного выхода', ctx => {
    const offline = addRelay(ctx.hub, 'Офлайн-выход');
    offline.online.setValueSilent(false);
    const broken = addRelay(ctx.hub, 'Выход с ошибкой записи');
    let failedWrites = 0;
    broken.on.setValue = () => {
      failedWrites++;
      throw new Error('Тестовый сбой записи');
    };
    const healthy = addRelay(ctx.hub, 'Доступный выход');
    const thermostat = attachThermostat(ctx, {
      heatingRelay: '9999.9999', heatingRelay2: offline.uuid, heatingRelay3: broken.uuid,
      heatingRelay4: 'ошибочный UUID', heatingRelay5: healthy.uuid,
    });

    thermostat.run();
    expect(failedWrites).toBe(1);
    expect(healthy.on.getValue()).toBe(true);
    expect(ctx.logs.byLevel('error').some(entry => JSON.stringify(entry).includes('Офлайн-выход')))
      .toBe(true);
    thermostat.run(thermostat.current, 0);
    expect(healthy.on.getValue()).toBe(false);
  });

  it('продолжает работу при устаревшем объекте сервиса первого реле', ctx => {
    const removed = addRelay(ctx.hub, 'Удалённый сервис');
    const second = addRelay(ctx.hub, 'Доступный выход №2');
    const fifth = addRelay(ctx.hub, 'Доступный выход №5');
    const removedService = removed.accessory.getService(HS.Switch);
    const fail = () => { throw new Error('removed'); };
    removedService.getCharacteristic = fail;
    removedService.getAccessory = fail;
    const thermostat = attachThermostat(ctx, {
      heatingRelay: removed.uuid, heatingRelay2: second.uuid, heatingRelay5: fifth.uuid,
    });

    thermostat.run();
    expect([second.on.getValue(), fifth.on.getValue()]).toEqual([true, true]);
    thermostat.run(thermostat.current, 0);
    expect([second.on.getValue(), fifth.on.getValue()]).toEqual([false, false]);
  });

  it('пересохранение отключает старые подписки и часовой таймер пола', ctx => {
    ctx.time.set('2026-11-30T12:10:00Z');
    const oldFloor = addRelay(ctx.hub, 'Старый выход пола');
    const newFloor = addRelay(ctx.hub, 'Новый выход пола');
    const thermostat = attachThermostat(ctx, {
      floorHeatingRelay5: oldFloor.uuid, floorHeatingMode: 15,
    });
    thermostat.run(thermostat.current, 1, undefined, 'HUB[OnStart]');
    expect(oldFloor.on.getValue()).toBe(true);

    ctx.scenario.run({
      source: thermostat.current, value: 1, variables: {}, context: 'HUB[OnStart]',
      options: { floorHeatingRelay5: newFloor.uuid, floorHeatingMode: 40 },
    });
    expect(newFloor.on.getValue()).toBe(true);
    const oldWrites = trackWrites(oldFloor.on);
    const newWrites = trackWrites(newFloor.on);
    oldFloor.on.setValueSilent(false);
    newFloor.on.setValueSilent(false);
    oldFloor.online.setValue(false);
    oldFloor.online.setValue(true);
    expect(oldWrites).toEqual([]);
    expect(newWrites).toEqual([]);
    expect([oldFloor.on.getValue(), newFloor.on.getValue()]).toEqual([false, false]);

    oldFloor.on.setValueSilent(true);
    newFloor.on.setValueSilent(true);
    ctx.time.advance('5m');
    expect(oldWrites).toEqual([]);
    expect([oldFloor.on.getValue(), newFloor.on.getValue()]).toEqual([true, true]);

    ctx.time.advance('25m');
    expect(newFloor.on.getValue()).toBe(false);
    expect(oldFloor.on.getValue()).toBe(true);
  });

  it('HeaterCooler переключает группы по нативным состояниям и Active', ctx => {
    const { groups, options } = addRelayGroups(ctx.hub);
    const thermostat = attachThermostat(ctx, options, {
      heaterCooler: true, currentState: 2, targetState: 0,
    });

    thermostat.run();
    expectGroupValues(groups, [true, false, true]);
    thermostat.run(thermostat.current, 3);
    expectGroupValues(groups, [false, true, false]);
    thermostat.run(thermostat.active, 0);
    expectGroupValues(groups, [false, false, false]);
  });
});

function seedOppositeValues(groups, expected) {
  groups.forEach((group, index) => {
    for (const relay of group) relay.on.setValueSilent(!expected[index]);
  });
}

function trackWrites(characteristic) {
  const writes = [];
  const setValue = characteristic.setValue.bind(characteristic);
  characteristic.setValue = value => {
    writes.push(value);
    return setValue(value);
  };
  return writes;
}

function addSensor(hub) {
  const name = 'Внешний датчик температуры';
  const accessory = hub.addAccessory({
    id: nextAccessoryId++,
    name,
    room: 'Испытательная комната',
    services: [
      { type: HS.AccessoryInformation, characteristics: [{ type: HC.C_Online, value: true }] },
      { type: HS.TemperatureSensor, characteristics: [{ type: HC.CurrentTemperature, value: 20 }] },
    ],
  });
  return { name, uuid: accessory.getService(HS.TemperatureSensor).getUUID() };
}
