// Приёмочные тесты по SPEC §17: проверяются только публичные эффекты сценария.
describe('VirtualThermostat — floor heating', () => {
  function fixture(ctx, config = {}) {
    const { hub, scenario, time } = ctx;
    const base = config.id || 700;
    const room = `Floor ${base}`;
    hub.addRoom({ name: room });
    function accessory(id, name, type, characteristics) {
      return hub.addAccessory({
        id, name, room,
        services: [
          { type: HS.AccessoryInformation, characteristics: [{ type: HC.C_Online, value: true }] },
          { type, characteristics },
        ],
      });
    }
    const characteristics = [
      { type: HC.TargetTemperature, value: config.target === undefined ? 22 : config.target },
      { type: HC.TargetHeatingCoolingState, value: config.mode === undefined ? 1 : config.mode },
      { type: HC.CurrentHeatingCoolingState, value: config.current === undefined ? 1 : config.current },
    ];
    if (!config.noTemperature) characteristics.unshift({
      type: HC.CurrentTemperature, value: config.temp === undefined ? 20 : config.temp,
    });
    if (config.heat !== undefined) characteristics.push({ type: HC.HeatingThresholdTemperature, value: config.heat });
    if (config.cool !== undefined) characteristics.push({ type: HC.CoolingThresholdTemperature, value: config.cool });
    if (config.fan !== undefined) characteristics.push({ type: HC.C_FanSpeed, value: config.fan });
    const thermostat = accessory(base, 'Thermostat', HS.Thermostat, characteristics);
    const main = accessory(base + 1, 'Main heating', HS.Switch, [{ type: HC.On, value: false }]);
    const floorType = config.floorType || HS.Switch;
    const floor = accessory(base + 2, 'Floor heating', floorType, [{ type: HC.On, value: false }]);
    const sensor = accessory(base + 3, 'Temperature sensor', HS.TemperatureSensor, [
      { type: HC.CurrentTemperature, value: config.sensorTemp === undefined ? 20 : config.sensorTemp },
    ]);
    const options = Object.assign({
      sensor: config.external ? sensor.getService(HS.TemperatureSensor).getUUID() : '',
      heatingRelay: config.noMain ? '' : main.getService(HS.Switch).getUUID(),
      coolingRelay: '', heatingRelayInvert: false, coolingRelayInvert: false,
      emulateThermostat: false, hysteresis: 0.5, offBehavior: 0,
      failureBehavior: 0, failureTimeout: 240, fanTempStep: 0.5,
      fanSpeedManualLock: true, debug: false,
      floorHeatingRelay: floor.getService(floorType).getUUID(),
      floorHeatingRelayInvert: false, floorHeatingMode: 0, comfortFloor: 0,
    }, config.options);
    const rig = {
      options, variables: {}, thermostat, floor,
      floorOn: floor.char(floorType, HC.On),
      mainOn: main.char(HS.Switch, HC.On),
      sensorTemp: sensor.char(HS.TemperatureSensor, HC.CurrentTemperature),
      floorOnline: floor.char(HS.AccessoryInformation, HC.C_Online),
      char(type) { return thermostat.char(HS.Thermostat, type); },
      run(type = HC.CurrentHeatingCoolingState) {
        const source = rig.char(type);
        scenario.run({ source, value: source.getValue(), variables: rig.variables, options: rig.options });
      },
      change(type, value) {
        rig.char(type).setValue(value);
        rig.run(type);
      },
      resave(patch) {
        rig.variables = {};
        rig.options = Object.assign({}, rig.options, patch);
        rig.run();
      },
    };
    if (config.at !== false) time.set(config.at || '2026-02-10T12:00:00');
    return rig;
  }

  function observeFloor(ctx, rig) {
    const transitions = [];
    ctx.hub.raw.subscribeWithCondition('', '', [HS.Switch, HS.Outlet], [HC.On], (source, value) => {
      if (source.getUUID() === rig.floorOn.getUUID()) transitions.push(value);
    });
    return transitions;
  }

  it('publishes floor relay, hourly mode and comfort defaults', ({ scenario }) => {
    const options = scenario.info().options;
    expect(options.floorHeatingRelay).toMatchObject({ type: 'String', value: '', formType: 'list' });
    expect(options.floorHeatingRelayInvert).toMatchObject({ type: 'Boolean', value: false });
    expect(options.floorHeatingMode).toMatchObject({ type: 'Integer', value: 0, formType: 'list' });
    expect(options.floorHeatingMode.values.map(item => item.value)).toEqual([0, 15, 40, 45]);
    expect(options.comfortFloor).toMatchObject({ type: 'Integer', value: 0, formType: 'list' });
    expect(options.comfortFloor.values.map(item => item.value)).toEqual([0, 5, 10, 15, 20, 25, 30]);
    expect(options.comfortFloorMaxDelta).toMatchObject({ type: 'Double', value: 3, minValue: 0, maxValue: 30 });
  });

  it('parallel floor heat follows logical demand despite inverted main relay', ctx => {
    const rig = fixture(ctx, { options: { heatingRelayInvert: true } });
    rig.run();
    expect(rig.mainOn.getValue()).toBe(false);
    expect(rig.floorOn.getValue()).toBe(true);
    rig.change(HC.CurrentHeatingCoolingState, 0);
    expect(rig.mainOn.getValue()).toBe(true);
    expect(rig.floorOn.getValue()).toBe(false);
  });

  it('floor inversion applies independently of the main heating relay', ctx => {
    const rig = fixture(ctx, { options: { floorHeatingRelayInvert: true } });
    rig.run();
    expect(rig.mainOn.getValue()).toBe(true);
    expect(rig.floorOn.getValue()).toBe(false);
    rig.change(HC.CurrentHeatingCoolingState, 0);
    expect(rig.mainOn.getValue()).toBe(false);
    expect(rig.floorOn.getValue()).toBe(true);
  });

  for (const minutes of [15, 40, 45]) {
    it(`${minutes} minute window closes and reopens at calendar boundaries without events`, ctx => {
      const rig = fixture(ctx, { options: { floorHeatingMode: minutes, comfortFloor: 5 } });
      rig.run();
      expect(rig.floorOn.getValue()).toBe(true);
      ctx.time.advance(`${minutes - 1}m`);
      ctx.time.advance('59s');
      expect(rig.floorOn.getValue()).toBe(true);
      ctx.time.advance('1s');
      expect(rig.floorOn.getValue()).toBe(false);
      ctx.time.advance(`${59 - minutes}m`);
      ctx.time.advance('59s');
      expect(rig.floorOn.getValue()).toBe(false);
      ctx.time.advance('1s');
      expect(rig.floorOn.getValue()).toBe(true);
    });
  }

  it('an unselected floor leaves existing heating control and the unused relay alone', ctx => {
    const rig = fixture(ctx, { options: { floorHeatingRelay: '' } });
    rig.run();
    expect(rig.mainOn.getValue()).toBe(true);
    expect(rig.floorOn.getValue()).toBe(false);
    rig.floorOn.setValue(true);
    rig.change(HC.CurrentHeatingCoolingState, 0);
    ctx.time.advance('1h');
    expect(rig.mainOn.getValue()).toBe(false);
    expect(rig.floorOn.getValue()).toBe(true);
  });

  it('an Outlet can heat the floor with no main relay and omitted mode and comfort options', ctx => {
    const rig = fixture(ctx, { floorType: HS.Outlet, noMain: true });
    delete rig.options.floorHeatingMode;
    delete rig.options.comfortFloor;
    delete rig.options.floorHeatingRelayInvert;
    rig.run();
    expect(rig.floorOn.getValue()).toBe(true);
    ctx.time.advance('1h');
    expect(rig.floorOn.getValue()).toBe(true);
    rig.change(HC.CurrentHeatingCoolingState, 0);
    expect(rig.floorOn.getValue()).toBe(false);
  });

  it('the first fan-speed event initializes floor heating and its calendar timer', ctx => {
    const rig = fixture(ctx, {
      noMain: true, fan: 1, options: { floorHeatingMode: 15 },
    });
    rig.run(HC.C_FanSpeed);
    expect(rig.floorOn.getValue()).toBe(true);
    ctx.time.advance('15m');
    expect(rig.floorOn.getValue()).toBe(false);
  });

  for (const startMinute of [10, 20]) {
    it(`starting at minute ${startMinute} preserves the calendar phase of a 15 minute window`, ctx => {
      const rig = fixture(ctx, {
        at: `2026-02-10T12:${startMinute}:00`, options: { floorHeatingMode: 15 },
      });
      rig.run();
      expect(rig.floorOn.getValue()).toBe(startMinute < 15);
      if (startMinute < 15) {
        ctx.time.advance('4m');
        ctx.time.advance('59s');
        expect(rig.floorOn.getValue()).toBe(true);
        ctx.time.advance('1s');
        expect(rig.floorOn.getValue()).toBe(false);
        ctx.time.advance('45m');
      } else {
        ctx.time.advance('40m');
      }
      expect(rig.floorOn.getValue()).toBe(true);
    });
  }

  it('repeated thermostat events never extend or restart an hourly window', ctx => {
    const rig = fixture(ctx, { options: { floorHeatingMode: 15 } });
    rig.run();
    ctx.time.advance('14m');
    rig.change(HC.TargetTemperature, 23);
    rig.change(HC.CurrentTemperature, 20.1);
    rig.run();
    ctx.time.advance('1m');
    expect(rig.floorOn.getValue()).toBe(false);
    ctx.time.advance('5m');
    rig.change(HC.TargetTemperature, 24);
    expect(rig.floorOn.getValue()).toBe(false);
    ctx.time.advance('40m');
    expect(rig.floorOn.getValue()).toBe(true);
  });

  it('comfort permits target and just below +3 degrees, but rejects exactly +3 and above', ctx => {
    ctx.time.set('2026-02-10T12:02:00');
    for (const [index, temp] of [22, 24.9, 25, 25.1].entries()) {
      const rig = fixture(ctx, {
        id: 800 + index * 10, at: false, temp, current: 0, options: { comfortFloor: 5 },
      });
      rig.floorOn.setValue(true);
      rig.run();
      expect(rig.floorOn.getValue()).toBe(temp < 25);
      expect(rig.mainOn.getValue()).toBe(false);
      expect(rig.char(HC.CurrentHeatingCoolingState).getValue()).toBe(0);
    }
  });

  it('comfort falls back to the +3 degree threshold when the max delta option is missing', ctx => {
    ctx.time.set('2026-02-10T12:02:00');
    for (const [index, temp] of [24.9, 25].entries()) {
      const rig = fixture(ctx, {
        id: 830 + index * 10, at: false, temp, current: 0, options: { comfortFloor: 5 },
      });
      delete rig.options.comfortFloorMaxDelta;
      rig.floorOn.setValue(true);
      rig.run();
      expect(rig.floorOn.getValue()).toBe(temp < 25);
    }
  });

  it('a configured max delta moves the comfort cutoff above the target', ctx => {
    ctx.time.set('2026-02-10T12:02:00');
    const wide = fixture(ctx, {
      id: 850, at: false, temp: 27, current: 0,
      options: { comfortFloor: 5, comfortFloorMaxDelta: 10 },
    });
    wide.run();
    expect(wide.floorOn.getValue()).toBe(true);
    wide.change(HC.CurrentTemperature, 32);
    expect(wide.floorOn.getValue()).toBe(false);
    wide.change(HC.CurrentTemperature, 31.9);
    expect(wide.floorOn.getValue()).toBe(true);
    const narrow = fixture(ctx, {
      id: 860, at: false, temp: 23, current: 0,
      options: { comfortFloor: 5, comfortFloorMaxDelta: 1 },
    });
    narrow.run();
    expect(narrow.floorOn.getValue()).toBe(false);
    narrow.change(HC.CurrentTemperature, 22.9);
    expect(narrow.floorOn.getValue()).toBe(true);
  });

  it('comfort max delta accepts fractional values', ctx => {
    ctx.time.set('2026-02-10T12:02:00');
    for (const [index, temp] of [22.4, 22.5].entries()) {
      const rig = fixture(ctx, {
        id: 870 + index * 10, at: false, temp, current: 0,
        options: { comfortFloor: 5, comfortFloorMaxDelta: 0.5 },
      });
      rig.floorOn.setValue(true);
      rig.run();
      expect(rig.floorOn.getValue()).toBe(temp < 22.5);
    }
  });

  it('comfort stops after five minutes and returns next hour without activating thermostat or fan', ctx => {
    const rig = fixture(ctx, {
      at: '2026-02-10T12:04:00', temp: 22, current: 0, fan: 1,
      options: { floorHeatingMode: 15, comfortFloor: 5 },
    });
    function expectState(floor) {
      expect(rig.floorOn.getValue()).toBe(floor);
      expect(rig.mainOn.getValue()).toBe(false);
      expect(rig.char(HC.CurrentHeatingCoolingState).getValue()).toBe(0);
      expect(rig.char(HC.C_FanSpeed).getValue()).toBe(1);
    }
    rig.run();
    expectState(true);
    ctx.time.advance('59s');
    expectState(true);
    ctx.time.advance('1s');
    expectState(false);
    ctx.time.advance('55m');
    expectState(true);
    ctx.time.advance('5m');
    expectState(false);
  });

  it('a temperature rise cuts comfort off immediately at target plus three', ctx => {
    const rig = fixture(ctx, { temp: 24.9, current: 0, options: { comfortFloor: 5 } });
    rig.run();
    expect(rig.floorOn.getValue()).toBe(true);
    rig.change(HC.CurrentTemperature, 25);
    expect(rig.floorOn.getValue()).toBe(false);
    rig.change(HC.CurrentTemperature, 24.9);
    expect(rig.floorOn.getValue()).toBe(true);
  });

  it('comfort is available in Heat, Auto and Eco while the current state is idle', ctx => {
    ctx.time.set('2026-02-10T12:02:00');
    for (const [index, mode] of [1, 3, -3].entries()) {
      const rig = fixture(ctx, {
        id: 800 + index * 10, at: false, mode, temp: 22, current: 0,
        options: { comfortFloor: 5 },
      });
      rig.run();
      expect(rig.floorOn.getValue()).toBe(true);
      expect(rig.char(HC.CurrentHeatingCoolingState).getValue()).toBe(0);
    }
  });

  it('comfort stays off when no current temperature is available', ctx => {
    const rig = fixture(ctx, {
      noTemperature: true, current: 0, options: { comfortFloor: 5 },
    });
    rig.floorOn.setValue(true);
    rig.run();
    expect(rig.floorOn.getValue()).toBe(false);
  });

  it('target cooling or a current cooling state forbids both ordinary and comfort heat', ctx => {
    ctx.time.set('2026-02-10T12:02:00');
    for (const [index, states] of [[2, 0], [2, 1], [2, 2], [1, 2], [3, 2]].entries()) {
      const rig = fixture(ctx, {
        id: 800 + index * 10, at: false, mode: states[0], current: states[1],
        options: { comfortFloor: 5 },
      });
      rig.floorOn.setValue(true);
      rig.run();
      expect(rig.floorOn.getValue()).toBe(false);
    }
  });

  it('passive Off, Fan and Dry apply offBehavior once and preserve manual control across ticks', ctx => {
    ctx.time.set('2026-02-10T12:02:00');
    const rigs = [0, 1, 2, 3].map((offBehavior, index) => {
      const rig = fixture(ctx, {
        id: 800 + index * 10, at: false,
        options: { floorHeatingMode: 15, comfortFloor: 5, offBehavior },
      });
      rig.run();
      rig.change(HC.TargetHeatingCoolingState, [0, -1, -2, 0][index]);
      const applied = offBehavior === 1 || offBehavior === 2;
      expect(rig.floorOn.getValue()).toBe(applied);
      rig.floorOn.setValue(!applied);
      rig.change(HC.TargetHeatingCoolingState, [-1, -2, 0, -2][index]);
      expect(rig.floorOn.getValue()).toBe(!applied);
      return { rig, applied };
    });
    ctx.time.advance('58m');
    for (const { rig, applied } of rigs) expect(rig.floorOn.getValue()).toBe(!applied);
    ctx.time.advance('1h');
    for (const { rig, applied } of rigs) {
      expect(rig.floorOn.getValue()).toBe(!applied);
      rig.change(HC.TargetHeatingCoolingState, 1);
      expect(rig.floorOn.getValue()).toBe(true);
      rig.change(HC.TargetHeatingCoolingState, 0);
      expect(rig.floorOn.getValue()).toBe(applied);
    }
  });

  for (const failureBehavior of [0, 1, 2, 3, 4]) {
    it(`sensor failure ${failureBehavior} overrides timers and recovery restores the current phase`, ctx => {
      const rig = fixture(ctx, {
        at: '2026-02-10T12:01:00', external: true,
        options: {
          floorHeatingMode: 15, comfortFloor: 5, failureTimeout: 15,
          failureBehavior, offBehavior: 1, heatingRelayInvert: true,
        },
      });
      rig.run();
      ctx.time.advance('28m');
      ctx.time.advance('59s');
      const expected = failureBehavior === 1 || failureBehavior === 4;
      const beforeFailure = failureBehavior === 3 || !expected;
      rig.floorOn.setValue(beforeFailure);
      ctx.time.advance('1s');
      expect(rig.floorOn.getValue()).toBe(failureBehavior === 3 ? beforeFailure : expected);
      if (failureBehavior === 0) expect(rig.char(HC.TargetHeatingCoolingState).getValue()).toBe(0);
      if (failureBehavior === 3) rig.floorOn.setValue(false);
      ctx.time.advance('31m');
      expect(rig.floorOn.getValue()).toBe(expected);
      ctx.time.advance('14m');
      expect(rig.floorOn.getValue()).toBe(expected);
      rig.sensorTemp.setValue(20.1);
      expect(rig.char(HC.TargetHeatingCoolingState).getValue()).toBe(1);
      expect(rig.floorOn.getValue()).toBe(false);
    });
  }

  for (const thresholds of [
    { label: 'both thresholds', heat: 20, cool: 26, temp: 22.9, cutoff: 23 },
    { label: 'missing heating threshold', cool: 26, temp: 26.9, cutoff: 27 },
    { label: 'missing cooling threshold', heat: 20, temp: 26.9, cutoff: 27 },
  ]) {
    it(`Auto comfort uses the correct target with ${thresholds.label}`, ctx => {
      const rig = fixture(ctx, {
        mode: 3, current: 0, target: 24, temp: thresholds.temp,
        heat: thresholds.heat, cool: thresholds.cool, options: { comfortFloor: 5 },
      });
      rig.run();
      expect(rig.floorOn.getValue()).toBe(true);
      rig.change(HC.CurrentTemperature, thresholds.cutoff);
      expect(rig.floorOn.getValue()).toBe(false);
      if (thresholds.heat !== undefined && thresholds.cool !== undefined) {
        rig.change(HC.HeatingThresholdTemperature, 21);
        expect(rig.floorOn.getValue()).toBe(true);
      }
    });
  }

  it('external sensor values immediately update ordinary and comfort floor decisions', ctx => {
    const heating = fixture(ctx, {
      external: true, temp: 30, sensorTemp: 21, current: 0,
      options: { emulateThermostat: true, floorHeatingMode: 15 },
    });
    heating.run();
    expect(heating.floorOn.getValue()).toBe(true);
    heating.sensorTemp.setValue(22);
    expect(heating.floorOn.getValue()).toBe(false);
    heating.run(HC.CurrentTemperature);
    expect(heating.char(HC.CurrentHeatingCoolingState).getValue()).toBe(0);
    heating.sensorTemp.setValue(21);
    expect(heating.floorOn.getValue()).toBe(true);
    const comfort = fixture(ctx, {
      id: 800, at: false, external: true, temp: 30, sensorTemp: 22, current: 0,
      options: { comfortFloor: 5 },
    });
    comfort.run();
    expect(comfort.floorOn.getValue()).toBe(true);
    comfort.sensorTemp.setValue(25);
    expect(comfort.floorOn.getValue()).toBe(false);
    comfort.sensorTemp.setValue(24.9);
    expect(comfort.floorOn.getValue()).toBe(true);
  });

  it('a floor-only relay immediately resynchronizes on online recovery in either phase', ctx => {
    const rig = fixture(ctx, {
      noMain: true, at: '2026-02-10T12:02:00', options: { floorHeatingMode: 15 },
    });
    rig.run();
    rig.floorOnline.setValue(false);
    rig.floorOn.setValue(false);
    rig.floorOnline.setValue(true);
    expect(rig.floorOn.getValue()).toBe(true);
    ctx.time.advance('13m');
    rig.floorOnline.setValue(false);
    rig.floorOn.setValue(true);
    rig.floorOnline.setValue(true);
    expect(rig.floorOn.getValue()).toBe(false);
  });

  it('two thermostats keep independent floor schedules', ctx => {
    const first = fixture(ctx, {
      at: '2026-02-10T12:10:00', options: { floorHeatingMode: 15 },
    });
    const second = fixture(ctx, { id: 800, at: false, options: { floorHeatingMode: 40 } });
    first.run();
    second.run();
    ctx.time.advance('5m');
    expect(first.floorOn.getValue()).toBe(false);
    expect(second.floorOn.getValue()).toBe(true);
    ctx.time.advance('25m');
    expect(first.floorOn.getValue()).toBe(false);
    expect(second.floorOn.getValue()).toBe(false);
    ctx.time.advance('20m');
    expect(first.floorOn.getValue()).toBe(true);
    expect(second.floorOn.getValue()).toBe(true);
  });

  it('resaving with fresh variables and changed options invalidates the old window', ctx => {
    const rig = fixture(ctx, {
      at: '2026-02-10T12:10:00', options: { floorHeatingMode: 15 },
    });
    rig.run();
    rig.resave({ floorHeatingMode: 45 });
    ctx.time.advance('5m');
    expect(rig.floorOn.getValue()).toBe(true);
    ctx.time.advance('30m');
    expect(rig.floorOn.getValue()).toBe(false);
    ctx.time.advance('15m');
    expect(rig.floorOn.getValue()).toBe(true);
  });

  it('resaving with no floor selected leaves no stale task controlling the old relay', ctx => {
    const rig = fixture(ctx, {
      at: '2026-02-10T12:10:00', options: { floorHeatingMode: 15 },
    });
    rig.run();
    rig.resave({ floorHeatingRelay: '' });
    rig.floorOn.setValue(true);
    ctx.time.advance('5m');
    expect(rig.floorOn.getValue()).toBe(true);
    rig.floorOn.setValue(false);
    ctx.time.advance('45m');
    expect(rig.floorOn.getValue()).toBe(false);
  });

  it('emulated heating demand preserves the dead zone and uses fresh targets', ctx => {
    const rig = fixture(ctx, {
      temp: 21.5, current: 0, options: { emulateThermostat: true },
    });
    rig.run();
    expect(rig.floorOn.getValue()).toBe(true);
    rig.change(HC.CurrentTemperature, 21.8);
    expect(rig.floorOn.getValue()).toBe(true);
    rig.change(HC.CurrentTemperature, 22);
    expect(rig.floorOn.getValue()).toBe(false);
    rig.change(HC.CurrentTemperature, 21.8);
    expect(rig.floorOn.getValue()).toBe(false);
    rig.change(HC.TargetTemperature, 23);
    expect(rig.floorOn.getValue()).toBe(true);
    rig.change(HC.TargetTemperature, 21);
    expect(rig.floorOn.getValue()).toBe(false);
  });

  it('inverted comfort and timed heat honor physical states at their boundaries', ctx => {
    const comfort = fixture(ctx, {
      temp: 22, current: 0, options: { floorHeatingRelayInvert: true, comfortFloor: 5 },
    });
    const timed = fixture(ctx, {
      id: 800, at: false, options: { floorHeatingRelayInvert: true, floorHeatingMode: 15 },
    });
    comfort.run();
    timed.run();
    expect(comfort.floorOn.getValue()).toBe(false);
    expect(timed.floorOn.getValue()).toBe(false);
    ctx.time.advance('5m');
    expect(comfort.floorOn.getValue()).toBe(true);
    expect(timed.floorOn.getValue()).toBe(false);
    ctx.time.advance('10m');
    expect(timed.floorOn.getValue()).toBe(true);
    ctx.time.advance('45m');
    expect(comfort.floorOn.getValue()).toBe(false);
    expect(timed.floorOn.getValue()).toBe(false);
  });

  it('inverted floor offBehavior keeps physical off/on exceptions and inverts logical heat/cool', ctx => {
    ctx.time.set('2026-02-10T12:02:00');
    for (const [offBehavior, expected] of [[0, false], [1, true], [2, false], [3, true]]) {
      const rig = fixture(ctx, {
        id: 800 + offBehavior * 10, at: false,
        options: { floorHeatingRelayInvert: true, offBehavior },
      });
      rig.run();
      rig.floorOn.setValue(!expected);
      rig.change(HC.TargetHeatingCoolingState, 0);
      expect(rig.floorOn.getValue()).toBe(expected);
    }
  });

  it('floor inversion applies to every logical failure action and preserves do-nothing', ctx => {
    ctx.time.set('2026-02-10T12:01:00');
    const rigs = [0, 1, 2, 3, 4].map(failureBehavior => {
      const rig = fixture(ctx, {
        id: 800 + failureBehavior * 10, at: false, external: true,
        options: {
          floorHeatingRelayInvert: true, floorHeatingMode: 15,
          failureTimeout: 15, failureBehavior, offBehavior: 0,
        },
      });
      rig.run();
      return { rig, failureBehavior };
    });
    ctx.time.advance('28m');
    ctx.time.advance('59s');
    for (const { rig, failureBehavior } of rigs) {
      rig.floorOn.setValue(failureBehavior === 1 || failureBehavior === 4);
    }
    ctx.time.advance('1s');
    for (const { rig, failureBehavior } of rigs) {
      expect(rig.floorOn.getValue()).toBe(failureBehavior === 0 || failureBehavior === 2);
    }
    ctx.time.advance('45m');
    for (const { rig, failureBehavior } of rigs) {
      expect(rig.floorOn.getValue()).toBe(failureBehavior === 0 || failureBehavior === 2);
    }
  });

  it('every comfort duration uses exact calendar boundaries and overlaps ordinary heating as one window', ctx => {
    ctx.time.set('2026-02-10T12:00:00');
    const durations = [0, 5, 10, 15, 20, 25, 30];
    const rigs = durations.map((comfortFloor, index) => {
      const rig = fixture(ctx, {
        id: 900 + index * 10, at: false, temp: 22, current: 0,
        options: { floorHeatingMode: 15, comfortFloor },
      });
      rig.run();
      return rig;
    });
    const overlap = fixture(ctx, {
      id: 1000, at: false, temp: 22, current: 1,
      options: { floorHeatingMode: 15, comfortFloor: 30 },
    });
    overlap.run();
    expect(rigs.map(rig => rig.floorOn.getValue())).toEqual(durations.map(duration => duration > 0));
    expect(overlap.floorOn.getValue()).toBe(true);
    for (const boundary of [5, 10, 15, 20, 25, 30]) {
      ctx.time.advance('4m');
      ctx.time.advance('59s');
      expect(rigs.map(rig => rig.floorOn.getValue())).toEqual(durations.map(duration => duration >= boundary));
      expect(overlap.floorOn.getValue()).toBe(true);
      ctx.time.advance('1s');
      expect(rigs.map(rig => rig.floorOn.getValue())).toEqual(durations.map(duration => duration > boundary));
      expect(overlap.floorOn.getValue()).toBe(boundary < 30);
    }
    ctx.time.advance('15m');
    expect(overlap.floorOn.getValue()).toBe(false);
    ctx.time.advance('15m');
    expect(rigs.map(rig => rig.floorOn.getValue())).toEqual(durations.map(duration => duration > 0));
    expect(overlap.floorOn.getValue()).toBe(true);
  });

  it('external sensor startup never pulses comfort on using a stale thermostat temperature', ctx => {
    const rig = fixture(ctx, {
      at: '2026-02-10T12:01:00', external: true, temp: 22, sensorTemp: 25, current: 0,
      options: { comfortFloor: 5 },
    });
    const transitions = observeFloor(ctx, rig);
    rig.run();
    expect(rig.char(HC.CurrentTemperature).getValue()).toBe(25);
    expect(rig.floorOn.getValue()).toBe(false);
    expect(transitions).not.toContain(true);
  });

  it('external sensor recovery never pulses comfort on before copying the fresh reading', ctx => {
    const rig = fixture(ctx, {
      at: '2026-02-10T11:31:00', external: true, temp: 22, sensorTemp: 22, current: 0,
      options: { comfortFloor: 5, failureBehavior: 0, failureTimeout: 15 },
    });
    rig.run();
    ctx.time.advance('30m');
    expect(rig.char(HC.TargetHeatingCoolingState).getValue()).toBe(0);
    expect(rig.floorOn.getValue()).toBe(false);
    const transitions = observeFloor(ctx, rig);
    rig.sensorTemp.setValue(25);
    expect(rig.char(HC.CurrentTemperature).getValue()).toBe(25);
    expect(rig.char(HC.TargetHeatingCoolingState).getValue()).toBe(1);
    expect(rig.floorOn.getValue()).toBe(false);
    expect(transitions).not.toContain(true);
  });

  it('external sensor replacement ignores old sensor events after resaving', ctx => {
    const rig = fixture(ctx, {
      at: '2026-02-10T12:01:00', external: true, temp: 20, sensorTemp: 20,
      options: { emulateThermostat: true, floorHeatingMode: 15 },
    });
    const replacement = ctx.hub.addAccessory({
      id: 800, name: 'Replacement temperature sensor', room: 'Floor 700',
      services: [
        { type: HS.AccessoryInformation, characteristics: [{ type: HC.C_Online, value: true }] },
        { type: HS.TemperatureSensor, characteristics: [{ type: HC.CurrentTemperature, value: 25 }] },
      ],
    });
    rig.run();
    expect(rig.floorOn.getValue()).toBe(true);
    rig.resave({ sensor: replacement.getService(HS.TemperatureSensor).getUUID() });
    expect(rig.char(HC.CurrentTemperature).getValue()).toBe(25);
    expect(rig.floorOn.getValue()).toBe(false);
    const floorTransitions = observeFloor(ctx, rig);
    const temperatures = [];
    ctx.hub.raw.subscribeWithCondition('', '', [HS.Thermostat], [HC.CurrentTemperature], (source, value) => {
      if (source.getUUID() === rig.char(HC.CurrentTemperature).getUUID()) temperatures.push(value);
    });
    rig.sensorTemp.setValue(19);
    ctx.time.advance('1m');
    expect(rig.char(HC.CurrentTemperature).getValue()).toBe(25);
    expect(rig.floorOn.getValue()).toBe(false);
    expect(temperatures).toHaveLength(0);
    expect(floorTransitions).not.toContain(true);
  });

  it('a zero comfort max delta permits heat only strictly below the target', ctx => {
    ctx.time.set('2026-02-10T12:02:00');
    const rig = fixture(ctx, {
      at: false, temp: 21.9, current: 0,
      options: { comfortFloor: 5, comfortFloorMaxDelta: 0 },
    });
    rig.run();
    expect(rig.floorOn.getValue()).toBe(true);
    rig.change(HC.CurrentTemperature, 22);
    expect(rig.floorOn.getValue()).toBe(false);
    rig.change(HC.CurrentTemperature, 22.1);
    expect(rig.floorOn.getValue()).toBe(false);
    rig.change(HC.CurrentTemperature, 21.9);
    expect(rig.floorOn.getValue()).toBe(true);
  });

  it('a comfort max delta of 30 permits +29.9 degrees and stops exactly at +30', ctx => {
    ctx.time.set('2026-02-10T12:02:00');
    const rig = fixture(ctx, {
      at: false, temp: 51.9, current: 0,
      options: { comfortFloor: 5, comfortFloorMaxDelta: 30 },
    });
    rig.run();
    expect(rig.floorOn.getValue()).toBe(true);
    rig.change(HC.CurrentTemperature, 52);
    expect(rig.floorOn.getValue()).toBe(false);
    rig.change(HC.CurrentTemperature, 52.1);
    expect(rig.floorOn.getValue()).toBe(false);
    rig.change(HC.CurrentTemperature, 51.9);
    expect(rig.floorOn.getValue()).toBe(true);
  });

  it('invalid comfort max delta values fall back to the three degree default', ctx => {
    ctx.time.set('2026-02-10T12:02:00');
    const deltas = [-1, 31, '', null];
    for (const [index, delta] of deltas.entries()) {
      for (const [tempIndex, temp] of [24.9, 25].entries()) {
        const rig = fixture(ctx, {
          id: 900 + index * 10 + tempIndex, at: false, temp, current: 0,
          options: { comfortFloor: 5, comfortFloorMaxDelta: delta },
        });
        rig.floorOn.setValue(true);
        rig.run();
        expect(rig.floorOn.getValue()).toBe(temp < 25);
      }
    }
  });

  it('comfort with a fractional target and delta stops at their exact sum', ctx => {
    ctx.time.set('2026-02-10T12:02:00');
    for (const [index, temp] of [22.9, 23, 23.1].entries()) {
      const rig = fixture(ctx, {
        id: 1000 + index * 10, at: false, temp, target: 22.5, current: 0,
        options: { comfortFloor: 5, comfortFloorMaxDelta: 0.5 },
      });
      rig.floorOn.setValue(true);
      rig.run();
      expect(rig.floorOn.getValue()).toBe(temp < 23);
    }
  });

  it('a comfort window that already passed at startup stays off until the next hour', ctx => {
    const rig = fixture(ctx, {
      at: '2026-02-10T12:20:00', temp: 22, current: 0, options: { comfortFloor: 5 },
    });
    rig.run();
    expect(rig.floorOn.getValue()).toBe(false);
    ctx.time.advance('39m');
    expect(rig.floorOn.getValue()).toBe(false);
    ctx.time.advance('1m');
    expect(rig.floorOn.getValue()).toBe(true);
  });

  it('a comfort window is active when startup falls inside it and ends on the calendar boundary', ctx => {
    const rig = fixture(ctx, {
      at: '2026-02-10T12:01:00', temp: 22, current: 0, options: { comfortFloor: 5 },
    });
    rig.run();
    expect(rig.floorOn.getValue()).toBe(true);
    ctx.time.advance('3m');
    ctx.time.advance('59s');
    expect(rig.floorOn.getValue()).toBe(true);
    ctx.time.advance('1s');
    expect(rig.floorOn.getValue()).toBe(false);
  });

  it('repeated thermostat events never extend or restart a comfort window', ctx => {
    const rig = fixture(ctx, {
      at: '2026-02-10T12:01:00', temp: 22, current: 0, options: { comfortFloor: 5 },
    });
    rig.run();
    expect(rig.floorOn.getValue()).toBe(true);
    ctx.time.advance('3m');
    rig.change(HC.TargetTemperature, 23);
    rig.change(HC.CurrentTemperature, 22.1);
    rig.run();
    expect(rig.floorOn.getValue()).toBe(true);
    ctx.time.advance('1m');
    expect(rig.floorOn.getValue()).toBe(false);
    ctx.time.advance('1m');
    expect(rig.floorOn.getValue()).toBe(false);
    ctx.time.advance('54m');
    expect(rig.floorOn.getValue()).toBe(true);
  });

  it('an unknown floorHeatingMode value behaves like the default continuous mode', ctx => {
    const heated = fixture(ctx, { at: '2026-02-10T12:00:00', options: { floorHeatingMode: 30 } });
    heated.run();
    expect(heated.floorOn.getValue()).toBe(true);
    ctx.time.advance('31m');
    expect(heated.floorOn.getValue()).toBe(true);
    ctx.time.advance('14m');
    expect(heated.floorOn.getValue()).toBe(true);
    ctx.time.advance('1m');
    expect(heated.floorOn.getValue()).toBe(true);
    const idle = fixture(ctx, {
      id: 800, at: false, current: 0, temp: 22, options: { floorHeatingMode: 30 },
    });
    idle.run();
    expect(idle.floorOn.getValue()).toBe(false);
    ctx.time.advance('5m');
    expect(idle.floorOn.getValue()).toBe(false);
  });

  it('an unknown comfortFloor value disables comfort like the default zero', ctx => {
    const rig = fixture(ctx, {
      at: '2026-02-10T12:02:00', temp: 22, current: 0, options: { comfortFloor: 7 },
    });
    rig.floorOn.setValue(true);
    rig.run();
    expect(rig.floorOn.getValue()).toBe(false);
    ctx.time.advance('5m');
    expect(rig.floorOn.getValue()).toBe(false);
    ctx.time.advance('53m');
    expect(rig.floorOn.getValue()).toBe(false);
    const heated = fixture(ctx, { id: 800, at: false, temp: 20, options: { comfortFloor: 7 } });
    heated.run();
    expect(heated.floorOn.getValue()).toBe(true);
  });
});
