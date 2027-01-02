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
        for (const language of ['ru', 'en']) {
          const label = options[group].name[language];
          expect(option.name[language]).toBe(label + ' ' + number);
          expect(option.desc[language]).toContain(label.toLowerCase());
        }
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

  it('при внешнем датчике одно событие отправляет по одной команде четырём реле пола', ctx => {
    ctx.time.set('2027-01-02T12:00:00Z');
    const sensor = addSensor(ctx.hub);
    const floors = [1, 2, 3, 4].map(n => addRelay(ctx.hub, 'Пол №' + n));
    const thermostat = attachThermostat(ctx, {
      sensor: sensor.uuid, emulateThermostat: true, floorHeatingMode: 15,
      floorHeatingRelay: floors[0].uuid, floorHeatingRelay2: floors[1].uuid,
      floorHeatingRelay3: floors[2].uuid, floorHeatingRelay4: floors[3].uuid,
    });
    const writes = floors.map(relay => trackWrites(relay.on));
    thermostat.run();
    expect(writes).toEqual([[true], [true], [true], [true]]);
    sensor.temp.setValue(25);
    expect(writes).toEqual([[true, false], [true, false], [true, false], [true, false]]);
  });

  it('минутный таймер пишет в четыре доступных реле только на границах интервала', ctx => {
    ctx.time.set('2027-01-02T12:00:00Z');
    const floors = [1, 2, 3, 4].map(n => addRelay(ctx.hub, 'Пол №' + n));
    const thermostat = attachThermostat(ctx, {
      floorHeatingMode: 15, floorHeatingRelay: floors[0].uuid, floorHeatingRelay2: floors[1].uuid,
      floorHeatingRelay3: floors[2].uuid, floorHeatingRelay4: floors[3].uuid,
    });
    thermostat.run();
    const writes = floors.map(relay => trackWrites(relay.on));
    ctx.time.advance('60m');
    for (const commands of writes) expect(commands).toEqual([false, true]);
  });

  it('таймер исправляет ручное переключение активного пола с учётом инверсии', ctx => {
    ctx.time.set('2027-01-02T12:00:00Z');
    const floor = addRelay(ctx.hub, 'Пол');
    const thermostat = attachThermostat(ctx, {
      floorHeatingMode: 15, floorHeatingRelay: floor.uuid, floorHeatingRelayInvert: true,
    });
    thermostat.run();
    const writes = trackWrites(floor.on);
    floor.on.setValueSilent(true);
    ctx.time.advance('2m');
    expect(writes).toEqual([false]);
  });

  it('при возвращении реле пола в сеть повторяет команду даже при совпадении состояния', ctx => {
    ctx.time.set('2027-01-02T12:00:00Z');
    const floor = addRelay(ctx.hub, 'Пол');
    floor.online.setValueSilent(false);
    const thermostat = attachThermostat(ctx, { floorHeatingMode: 15, floorHeatingRelay: floor.uuid });
    thermostat.run();
    expect(floor.on.getValue()).toBe(true);
    const writes = trackWrites(floor.on);
    floor.online.setValue(true);
    expect(writes).toEqual([true]);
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

  it('при отключении с offBehavior=2 каждое реле запрашивается у хаба один раз', ctx => {
    const heat = addRelay(ctx.hub, 'Нагрев');
    const cool = addRelay(ctx.hub, 'Охлаждение');
    const thermostat = attachThermostat(ctx, {
      heatingRelay: heat.uuid, coolingRelay: cool.uuid, offBehavior: 2,
    });
    const hub = ctx.hub.raw;
    const lookup = hub.getAccessory.bind(hub);
    const calls = [];
    hub.getAccessory = id => {
      calls.push(String(id));
      return lookup(id);
    };
    thermostat.run(thermostat.target, 0);
    expect(calls.sort()).toEqual([heat.accessory.getUUID(), cool.accessory.getUUID()].sort());
    expect([heat.on.getValue(), cool.on.getValue()]).toEqual([true, false]);
  });

  for (const heaterCooler of [false, true]) {
    const type = heaterCooler ? 'HeaterCooler' : 'Thermostat';
    for (const failureBehavior of [0, 3]) {
      it(type + ' при включении с просроченной температурой сразу применяет failureBehavior=' + failureBehavior, ctx => {
        ctx.time.set('2027-01-02T12:00:00Z');
        const sensor = addSensor(ctx.hub);
        const heat = addRelay(ctx.hub, 'Нагрев');
        const floor = addRelay(ctx.hub, 'Пол');
        const thermostat = attachThermostat(ctx, {
          sensor: sensor.uuid, heatingRelay: heat.uuid, floorHeatingRelay: floor.uuid,
          emulateThermostat: true, failureBehavior, failureTimeout: 15, offBehavior: 0,
        }, { heaterCooler, targetState: 1, currentState: 0 });
        const mode = heaterCooler ? thermostat.active : thermostat.target;
        thermostat.run(mode, 0);
        ctx.time.advance('31m');
        const heatWrites = trackWrites(heat.on);
        const floorWrites = trackWrites(floor.on);
        thermostat.run(mode, 1);
        const expected = failureBehavior === 0 ? [false] : [];
        expect(heatWrites).toEqual(expected);
        expect(floorWrites).toEqual(expected);
        expect(mode.getValue()).toBe(failureBehavior === 0 ? 0 : 1);
        expect(ctx.logs.byLevel('error')).toHaveLength(1);
      });
    }
  }

  it('ошибка переноса температуры сохраняет отказ до следующей успешной записи', ctx => {
    ctx.time.set('2027-01-02T12:00:00Z');
    const sensor = addSensor(ctx.hub);
    const heat = addRelay(ctx.hub, 'Нагрев');
    const thermostat = attachThermostat(ctx, {
      sensor: sensor.uuid, heatingRelay: heat.uuid, failureBehavior: 0, failureTimeout: 15,
    });
    thermostat.run(thermostat.target, 1);
    ctx.time.advance('31m');
    expect([thermostat.target.getValue(), heat.on.getValue()]).toEqual([0, false]);
    const write = thermostat.temp.setValue;
    thermostat.temp.setValue = () => { throw new Error('Сбой записи температуры'); };
    sensor.temp.setValue(25);
    expect([thermostat.target.getValue(), heat.on.getValue()]).toEqual([0, false]);
    ctx.time.advance('15m');
    expect([thermostat.temp.getValue(), thermostat.target.getValue(), heat.on.getValue()])
      .toEqual([20, 0, false]);
    expect(ctx.logs.byLevel('warn')).toHaveLength(0);

    thermostat.temp.setValue = write;
    // Новое сообщение совпадает с последней успешно записанной температурой.
    sensor.temp.setValue(20);
    ctx.time.advance('14m');
    expect([thermostat.temp.getValue(), thermostat.target.getValue(), heat.on.getValue()])
      .toEqual([20, 1, true]);
  });

  it('при аварийном выключении эмуляция снимает запрос нагрева и восстанавливает его по свежим данным', ctx => {
    ctx.time.set('2027-01-02T12:00:00Z');
    const sensor = addSensor(ctx.hub);
    const thermostat = attachThermostat(ctx, {
      sensor: sensor.uuid, failureBehavior: 0, failureTimeout: 15, emulateThermostat: true,
    });
    thermostat.run();
    ctx.time.advance('31m');
    expect([thermostat.target.getValue(), thermostat.current.getValue()]).toEqual([0, 0]);
    sensor.temp.setValue(19);
    expect([thermostat.target.getValue(), thermostat.current.getValue()]).toEqual([1, 1]);
  });

  it('аварийное отключение реле выполняется даже при ошибке записи режима термостата', ctx => {
    ctx.time.set('2027-01-02T12:00:00Z');
    const sensor = addSensor(ctx.hub);
    const heat = addRelay(ctx.hub, 'Нагрев');
    const floor = addRelay(ctx.hub, 'Пол');
    const thermostat = attachThermostat(ctx, {
      sensor: sensor.uuid, heatingRelay: heat.uuid, floorHeatingRelay: floor.uuid,
      failureBehavior: 0, failureTimeout: 15, emulateThermostat: true,
    });
    thermostat.run();
    expect([heat.on.getValue(), floor.on.getValue()]).toEqual([true, true]);
    thermostat.current.setValue = () => { throw new Error('Сбой записи режима'); };
    ctx.time.advance('31m');
    expect([heat.on.getValue(), floor.on.getValue()]).toEqual([false, false]);
    expect(ctx.logs.byLevel('error').some(entry => entry.message.includes('Сбой записи режима'))).toBe(true);
  });

  it('после отказа эмуляция учитывает свежую температуру до первой команды нагрева', ctx => {
    ctx.time.set('2027-01-02T12:00:00Z');
    const sensor = addSensor(ctx.hub);
    const heat = addRelay(ctx.hub, 'Нагрев');
    const floor = addRelay(ctx.hub, 'Пол');
    const thermostat = attachThermostat(ctx, {
      sensor: sensor.uuid, heatingRelay: heat.uuid, floorHeatingRelay: floor.uuid,
      failureBehavior: 0, failureTimeout: 15, emulateThermostat: true,
    });
    thermostat.run(thermostat.target, 1);
    ctx.time.advance('31m');
    const heatWrites = trackWrites(heat.on);
    const floorWrites = trackWrites(floor.on);
    sensor.temp.setValue(25);
    expect(thermostat.target.getValue()).toBe(1);
    expect(heatWrites).toEqual([false]);
    expect(floorWrites).toEqual([false]);
  });

  for (const [failureBehavior, action] of [
    [1, 'нагрева'], [2, 'охлаждения'], [3, 'не меняем'], [4, 'все реле'],
  ]) {
    it('сообщение при смене режима во время отказа описывает действие ' + failureBehavior, ctx => {
      ctx.time.set('2027-01-02T12:00:00Z');
      const sensor = addSensor(ctx.hub);
      const thermostat = attachThermostat(ctx, { sensor: sensor.uuid, failureTimeout: 15, failureBehavior });
      thermostat.run(thermostat.target, 1);
      ctx.time.advance('31m');
      ctx.logs.clear();
      thermostat.run(thermostat.target, 2);
      const errors = ctx.logs.byLevel('error');
      expect(errors).toHaveLength(1);
      expect(errors[0].message).toContain(action);
      expect(errors[0].message).not.toContain('сброшен');
      expect(thermostat.target.getValue()).toBe(2);
    });
  }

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

  it('повторяет ошибку реле пола через 60 минут, сохраняя ежеминутное управление', ctx => {
    ctx.time.set('2027-01-01T23:50:00Z');
    const floor = addRelay(ctx.hub, 'Пол №4');
    floor.online.setValueSilent(false);
    const thermostat = attachThermostat(ctx, { floorHeatingRelay4: floor.uuid, floorHeatingMode: 15 });

    thermostat.run();
    expect(ctx.logs.byLevel('error').length).toBe(1);
    expect(ctx.logs.byLevel('error')[0].message).toContain('не в сети');
    ctx.time.advance('10m');
    expect(floor.on.getValue()).toBe(true);
    ctx.time.advance('15m');
    expect(floor.on.getValue()).toBe(false);
    ctx.time.advance('34m');
    ctx.time.advance('59s');
    thermostat.run(thermostat.temp, 21);
    expect(ctx.logs.byLevel('error').length).toBe(1);
    ctx.time.advance('1s');
    expect(ctx.logs.byLevel('error').length).toBe(2);
    ctx.time.advance('1m');
    expect(ctx.logs.byLevel('error').length).toBe(2);
  });

  it('не запрашивает имя отключённого реле, пока повторное сообщение подавлено', ctx => {
    ctx.time.set('2027-01-02T12:00:00Z');
    const relay = addRelay(ctx.hub, 'Пол');
    relay.online.setValueSilent(false);
    const thermostat = attachThermostat(ctx, { floorHeatingRelay: relay.uuid, floorHeatingMode: 15 });
    thermostat.run();
    const service = relay.accessory.getService(HS.Switch);
    let reads = 0;
    const getName = service.getName.bind(service);
    service.getName = () => {
      reads++;
      return getName();
    };
    ctx.time.advance('59m');
    expect(reads).toBe(0);
    ctx.time.advance('1m');
    expect(reads).toBe(1);
  });

  it('считает час отдельно для каждого реле и сохраняет интервал при восстановлении связи', ctx => {
    const heat = addRelay(ctx.hub, 'Нагрев');
    const cool = addRelay(ctx.hub, 'Охлаждение');
    const thermostat = attachThermostat(ctx, { heatingRelay: heat.uuid, coolingRelay: cool.uuid });
    heat.online.setValueSilent(false);
    thermostat.run();
    ctx.time.advance('5m');
    cool.online.setValue(false);
    thermostat.run(thermostat.temp, 21);
    heat.on.setValueSilent(false);
    heat.online.setValue(true);
    expect(heat.on.getValue()).toBe(true);
    heat.online.setValue(false);
    thermostat.run();
    const errors = () => ctx.logs.byLevel('error').map(entry => entry.message);
    expect(errors().length).toBe(2);
    expect(errors()[0]).toContain(heat.uuid);
    expect(errors()[1]).toContain(cool.uuid);
    ctx.time.advance('55m');
    thermostat.run();
    expect(errors().length).toBe(3);
    expect(errors()[2]).toContain(heat.uuid);
  });

  it('различает реле одной группы и термостаты, управляющие одним реле', ctx => {
    const first = addRelay(ctx.hub, 'Пол №1');
    const second = addRelay(ctx.hub, 'Пол №2');
    first.online.setValueSilent(false);
    second.online.setValueSilent(false);
    const a = attachThermostat(ctx, { floorHeatingRelay: first.uuid, floorHeatingRelay2: second.uuid });
    const b = attachThermostat(ctx, { floorHeatingRelay: first.uuid });

    a.run();
    a.run();
    expect(ctx.logs.byLevel('error').length).toBe(2);
    b.run();
    expect(ctx.logs.byLevel('error').length).toBe(3);
  });

  it('не дублирует ошибку при сбое записи вне сети и сообщает о сбое после подключения', ctx => {
    const heat = addRelay(ctx.hub, 'Нагрев');
    heat.online.setValueSilent(false);
    heat.on.setValue = () => { throw new Error('Сбой записи'); };
    const thermostat = attachThermostat(ctx, { heatingRelay: heat.uuid });

    thermostat.run();
    thermostat.run();
    expect(ctx.logs.byLevel('error').length).toBe(1);
    expect(ctx.logs.byLevel('error')[0].message).toContain('не в сети');
    heat.online.setValue(true);
    expect(ctx.logs.byLevel('error').length).toBe(2);
    expect(ctx.logs.byLevel('error')[1].message).toContain('Сбой записи');
  });

  it('отдельно ограничивает сообщения об удалённых сервисах одного аксессуара', ctx => {
    ctx.time.set('2027-01-02T12:05:00Z');
    const floor = addRelay(ctx.hub, 'Пол');
    const id = floor.accessory.getUUID();
    const thermostat = attachThermostat(ctx, {
      floorHeatingMode: 15, floorHeatingRelay: id + '.9998', floorHeatingRelay2: id + '.9999',
      floorHeatingRelay3: floor.uuid,
    });
    thermostat.run();
    expect(floor.on.getValue()).toBe(true);
    const errors = () => ctx.logs.byLevel('error');
    expect(errors()).toHaveLength(2);
    expect(errors()[0].message).toContain(id + '.9998');
    expect(errors()[1].message).toContain(id + '.9999');
    ctx.time.advance('59m');
    expect(errors()).toHaveLength(2);
    ctx.time.advance('1m');
    expect(errors()).toHaveLength(4);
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
  return {
    name, uuid: accessory.getService(HS.TemperatureSensor).getUUID(),
    temp: accessory.char(HS.TemperatureSensor, HC.CurrentTemperature),
  };
}
