// Приёмочные тесты HeaterCooler по SPEC §18 через публичный API сценария.
describe('VirtualThermostat — HeaterCooler', () => {
  function fixture(ctx, config = {}) {
    const base = config.id || 900;
    const room = `HeaterCooler ${base}`;
    ctx.hub.addRoom({ name: room });
    function accessory(id, name, type, characteristics) {
      return ctx.hub.addAccessory({
        id, name, room,
        services: [
          { type: HS.AccessoryInformation, characteristics: [{ type: HC.C_Online, value: true }] },
          { type, characteristics },
        ],
      });
    }
    const characteristics = [
      { type: HC.Active, value: config.active === undefined ? 1 : config.active },
      { type: HC.TargetHeaterCoolerState, value: config.target === undefined ? 1 : config.target },
      { type: HC.CurrentHeaterCoolerState, value: config.current === undefined ? 2 : config.current },
      { type: HC.CurrentTemperature, value: config.temp === undefined ? 20 : config.temp },
      { type: HC.RotationSpeed, value: 60 },
    ];
    if (config.heat !== null) characteristics.push({
      type: HC.HeatingThresholdTemperature, value: config.heat === undefined ? 22 : config.heat,
    });
    if (config.cool !== null) characteristics.push({
      type: HC.CoolingThresholdTemperature, value: config.cool === undefined ? 26 : config.cool,
    });
    const device = accessory(base, 'HeaterCooler', HS.HeaterCooler, characteristics);
    const heating = accessory(base + 1, 'Heating relay', HS.Switch, [{ type: HC.On, value: false }]);
    const cooling = accessory(base + 2, 'Cooling relay', HS.Switch, [{ type: HC.On, value: false }]);
    const floor = accessory(base + 3, 'Floor relay', HS.Outlet, [{ type: HC.On, value: false }]);
    const sensorType = config.sensorType || HS.TemperatureSensor;
    const sensor = accessory(base + 4, 'External temperature', sensorType, [{
      type: HC.CurrentTemperature, value: config.sensorTemp === undefined ? 20 : config.sensorTemp,
    }]);
    const options = Object.assign({
      sensor: config.external ? sensor.getService(sensorType).getUUID() : '',
      heatingRelay: heating.getService(HS.Switch).getUUID(),
      coolingRelay: cooling.getService(HS.Switch).getUUID(),
      heatingRelayInvert: false, coolingRelayInvert: false,
      emulateThermostat: false, hysteresis: 0.5,
      offBehavior: 0, failureBehavior: 0, failureTimeout: 240,
      fanTempStep: 0.5, fanSpeedManualLock: true, debug: false,
      floorHeatingRelay: floor.getService(HS.Outlet).getUUID(),
      floorHeatingRelayInvert: false, floorHeatingMode: 0, comfortFloor: 0,
    }, config.options);
    const rig = {
      options, variables: {}, device,
      heatOn: heating.char(HS.Switch, HC.On),
      coolOn: cooling.char(HS.Switch, HC.On),
      floorOn: floor.char(HS.Outlet, HC.On),
      sensorTemp: sensor.char(sensorType, HC.CurrentTemperature),
      char(type) { return device.char(HS.HeaterCooler, type); },
      run(type = HC.CurrentHeaterCoolerState) {
        const source = rig.char(type);
        ctx.scenario.run({ source, value: source.getValue(), variables: rig.variables, options: rig.options });
      },
      change(type, value) {
        rig.char(type).setValue(value);
        rig.run(type);
      },
    };
    if (config.at !== false) ctx.time.set(config.at || '2026-02-10T12:01:00');
    return rig;
  }

  it('publishes both supported services and native HeaterCooler triggers', ({ scenario }) => {
    const info = scenario.info();
    expect(info.sourceServices).toContain(HS.Thermostat);
    expect(info.sourceServices).toContain(HS.HeaterCooler);
    for (const type of [HC.Active, HC.CurrentHeaterCoolerState, HC.TargetHeaterCoolerState]) {
      expect(info.sourceCharacteristics).toContain(type);
    }
  });

  it('own native state drives relays while all device state, thresholds and RotationSpeed stay intact', ctx => {
    const rig = fixture(ctx, { options: { failureTimeout: 15 } });
    for (const current of [2, 3, 1, 0]) {
      rig.change(HC.CurrentHeaterCoolerState, current);
      expect(rig.heatOn.getValue()).toBe(current === 2);
      expect(rig.coolOn.getValue()).toBe(current === 3);
      expect(rig.floorOn.getValue()).toBe(current === 2);
      expect(rig.char(HC.Active).getValue()).toBe(1);
      expect(rig.char(HC.TargetHeaterCoolerState).getValue()).toBe(1);
      expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(current);
      expect(rig.char(HC.HeatingThresholdTemperature).getValue()).toBe(22);
      expect(rig.char(HC.CoolingThresholdTemperature).getValue()).toBe(26);
      expect(rig.char(HC.RotationSpeed).getValue()).toBe(60);
    }
    ctx.time.advance('5h');
    expect(rig.char(HC.Active).getValue()).toBe(1);
    expect(rig.char(HC.TargetHeaterCoolerState).getValue()).toBe(1);
  });

  it('native Auto target zero stays active and follows heating and cooling requests', ctx => {
    const rig = fixture(ctx, { target: 0, current: 2 });
    rig.run();
    expect(rig.heatOn.getValue()).toBe(true);
    expect(rig.floorOn.getValue()).toBe(true);
    expect(rig.char(HC.Active).getValue()).toBe(1);
    expect(rig.char(HC.TargetHeaterCoolerState).getValue()).toBe(0);
    rig.change(HC.CurrentHeaterCoolerState, 3);
    expect(rig.heatOn.getValue()).toBe(false);
    expect(rig.coolOn.getValue()).toBe(true);
    expect(rig.floorOn.getValue()).toBe(false);
    expect(rig.char(HC.TargetHeaterCoolerState).getValue()).toBe(0);
  });

  it('missing optional temperature thresholds do not prevent following native relay requests', ctx => {
    const rig = fixture(ctx, { heat: null, cool: null });
    rig.run();
    expect(rig.heatOn.getValue()).toBe(true);
    expect(rig.floorOn.getValue()).toBe(true);
    rig.change(HC.CurrentHeaterCoolerState, 3);
    expect(rig.heatOn.getValue()).toBe(false);
    expect(rig.coolOn.getValue()).toBe(true);
    expect(rig.floorOn.getValue()).toBe(false);
    expect(rig.char(HC.Active).getValue()).toBe(1);
    expect(rig.char(HC.TargetHeaterCoolerState).getValue()).toBe(1);
    expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(3);
  });

  it('native heating drives all hourly floor windows across 15, 40, 45 and 60 minute boundaries', ctx => {
    ctx.time.set('2026-02-10T12:10:00');
    const rigs = [15, 40, 45].map((floorHeatingMode, index) => {
      const rig = fixture(ctx, { id: 900 + index * 10, at: false, options: { floorHeatingMode } });
      rig.run();
      expect(rig.floorOn.getValue()).toBe(true);
      return rig;
    });
    ctx.time.advance('5m');
    expect(rigs.map(rig => rig.floorOn.getValue())).toEqual([false, true, true]);
    ctx.time.advance('25m');
    expect(rigs.map(rig => rig.floorOn.getValue())).toEqual([false, false, true]);
    ctx.time.advance('5m');
    expect(rigs.map(rig => rig.floorOn.getValue())).toEqual([false, false, false]);
    ctx.time.advance('15m');
    expect(rigs.map(rig => rig.floorOn.getValue())).toEqual([true, true, true]);
    for (const rig of rigs) {
      expect(rig.heatOn.getValue()).toBe(true);
      expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(2);
    }
  });

  it('comfort uses the heating threshold without a cooling threshold and includes the +3 cutoff', ctx => {
    const rig = fixture(ctx, {
      current: 1, temp: 24.9, heat: 22, cool: null, options: { comfortFloor: 5 },
    });
    rig.run();
    expect(rig.floorOn.getValue()).toBe(true);
    expect(rig.heatOn.getValue()).toBe(false);
    expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(1);
    rig.change(HC.CurrentTemperature, 25);
    expect(rig.floorOn.getValue()).toBe(false);
    rig.change(HC.CurrentTemperature, 24.9);
    expect(rig.floorOn.getValue()).toBe(true);
    rig.change(HC.TargetHeaterCoolerState, 2);
    expect(rig.floorOn.getValue()).toBe(false);
    rig.change(HC.TargetHeaterCoolerState, 0);
    expect(rig.floorOn.getValue()).toBe(true);
    ctx.time.advance('4m');
    expect(rig.floorOn.getValue()).toBe(false);
  });

  it('native comfort honors a selected ten-minute duration and restarts next calendar hour', ctx => {
    const rig = fixture(ctx, {
      at: '2026-02-10T12:09:00', target: 0, current: 1, temp: 22,
      options: { comfortFloor: 10 },
    });
    rig.run();
    expect(rig.floorOn.getValue()).toBe(true);
    ctx.time.advance('59s');
    expect(rig.floorOn.getValue()).toBe(true);
    ctx.time.advance('1s');
    expect(rig.floorOn.getValue()).toBe(false);
    ctx.time.advance('50m');
    expect(rig.floorOn.getValue()).toBe(true);
    expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(1);
    expect(rig.char(HC.TargetHeaterCoolerState).getValue()).toBe(0);
  });

  it('comfort cannot use a cooling threshold when the heating threshold is absent', ctx => {
    const rig = fixture(ctx, {
      target: 0, current: 1, heat: null, cool: 26, options: { comfortFloor: 5 },
    });
    rig.floorOn.setValue(true);
    rig.run();
    expect(rig.floorOn.getValue()).toBe(false);
    expect(rig.char(HC.Active).getValue()).toBe(1);
    expect(rig.char(HC.TargetHeaterCoolerState).getValue()).toBe(0);
  });

  it('native floor demand uses its own inversion at calendar boundaries', ctx => {
    const rig = fixture(ctx, {
      at: '2026-02-10T12:10:00', options: { floorHeatingMode: 15, floorHeatingRelayInvert: true },
    });
    rig.run();
    expect(rig.heatOn.getValue()).toBe(true);
    expect(rig.floorOn.getValue()).toBe(false);
    ctx.time.advance('5m');
    expect(rig.heatOn.getValue()).toBe(true);
    expect(rig.floorOn.getValue()).toBe(true);
    ctx.time.advance('45m');
    expect(rig.floorOn.getValue()).toBe(false);
  });

  it('Active zero applies physical offBehavior once and leaves manual relay states across ticks', ctx => {
    ctx.time.set('2026-02-10T12:01:00');
    const expectedStates = [[false, false, false], [true, true, true], [false, true, false], [true, false, true]];
    const rigs = expectedStates.map((expected, offBehavior) => {
      const rig = fixture(ctx, {
        id: 900 + offBehavior * 10, at: false,
        options: {
          offBehavior, heatingRelayInvert: true, coolingRelayInvert: true,
          floorHeatingRelayInvert: true, floorHeatingMode: 15, comfortFloor: 5,
        },
      });
      rig.run();
      rig.change(HC.Active, 0);
      const relays = [rig.heatOn, rig.coolOn, rig.floorOn];
      expect(relays.map(relay => relay.getValue())).toEqual(expected);
      relays.forEach((relay, index) => relay.setValue(!expected[index]));
      rig.change(HC.TargetHeaterCoolerState, 0);
      rig.run(HC.Active);
      expect(relays.map(relay => relay.getValue())).toEqual(expected.map(value => !value));
      return { rig, relays, expected };
    });
    ctx.time.advance('1h');
    for (const { rig, relays, expected } of rigs) {
      expect(relays.map(relay => relay.getValue())).toEqual(expected.map(value => !value));
      expect(rig.char(HC.Active).getValue()).toBe(0);
      expect(rig.char(HC.TargetHeaterCoolerState).getValue()).toBe(0);
      rig.change(HC.Active, 1);
      expect(relays.map(relay => relay.getValue())).toEqual([false, true, false]);
      rig.change(HC.Active, 0);
      expect(relays.map(relay => relay.getValue())).toEqual(expected);
    }
  });

  for (const state of [
    { name: 'Heat', target: 1, temp: 21.8, running: 2 },
    { name: 'Cool', target: 2, temp: 26.2, running: 3 },
  ]) {
    it(`activating ${state.name} in its deadband changes native Inactive to Idle and preserves an existing active request`, ctx => {
      const rig = fixture(ctx, {
        active: 0, current: 0, target: state.target, temp: state.temp,
        options: { emulateThermostat: true, hysteresis: 0.5 },
      });
      rig.run();
      expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(0);
      rig.change(HC.Active, 1);
      expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(1);
      expect(rig.char(HC.Active).getValue()).toBe(1);
      expect(rig.char(HC.TargetHeaterCoolerState).getValue()).toBe(state.target);
      expect(rig.heatOn.getValue()).toBe(false);
      expect(rig.coolOn.getValue()).toBe(false);
      expect(rig.floorOn.getValue()).toBe(false);
      rig.change(HC.CurrentHeaterCoolerState, state.running);
      expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(state.running);
    });
  }

  it('Heat emulation writes native heating and idle values and retains hysteresis', ctx => {
    const rig = fixture(ctx, { current: 1, temp: 21.5, options: { emulateThermostat: true } });
    rig.run();
    expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(2);
    expect(rig.floorOn.getValue()).toBe(true);
    rig.change(HC.CurrentTemperature, 21.8);
    expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(2);
    rig.change(HC.CurrentTemperature, 22);
    expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(1);
    expect(rig.floorOn.getValue()).toBe(false);
    rig.change(HC.CurrentTemperature, 21.8);
    expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(1);
    rig.change(HC.HeatingThresholdTemperature, 23);
    expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(2);
    expect(rig.char(HC.TargetHeaterCoolerState).getValue()).toBe(1);
    expect(rig.char(HC.Active).getValue()).toBe(1);
  });

  it('Cool emulation writes native cooling and idle values without changing the target mode', ctx => {
    const rig = fixture(ctx, { target: 2, current: 1, temp: 26.5, options: { emulateThermostat: true } });
    rig.run();
    expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(3);
    expect(rig.coolOn.getValue()).toBe(true);
    rig.change(HC.CurrentTemperature, 26.2);
    expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(3);
    rig.change(HC.CurrentTemperature, 26);
    expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(1);
    expect(rig.coolOn.getValue()).toBe(false);
    rig.change(HC.CurrentTemperature, 26.2);
    expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(1);
    rig.change(HC.CoolingThresholdTemperature, 25);
    expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(3);
    expect(rig.floorOn.getValue()).toBe(false);
    expect(rig.char(HC.TargetHeaterCoolerState).getValue()).toBe(2);
    expect(rig.char(HC.Active).getValue()).toBe(1);
  });

  it('Auto emulation uses both thresholds and writes native heating, idle and cooling codes', ctx => {
    const rig = fixture(ctx, { target: 0, current: 1, temp: 21.5, options: { emulateThermostat: true } });
    rig.run();
    expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(2);
    rig.change(HC.CurrentTemperature, 23);
    expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(1);
    rig.change(HC.CurrentTemperature, 26.5);
    expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(3);
    expect(rig.coolOn.getValue()).toBe(true);
    expect(rig.char(HC.TargetHeaterCoolerState).getValue()).toBe(0);
    expect(rig.char(HC.Active).getValue()).toBe(1);
  });

  it('Auto emulation with either threshold missing preserves the native current state', ctx => {
    ctx.time.set('2026-02-10T12:01:00');
    for (const [index, config] of [
      { heat: null, cool: 26, current: 2, temp: 30 },
      { heat: 22, cool: null, current: 3, temp: 20 },
    ].entries()) {
      const rig = fixture(ctx, Object.assign({}, config, {
        id: 900 + index * 10, at: false, target: 0, options: { emulateThermostat: true },
      }));
      rig.run();
      expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(config.current);
      expect(rig.char(HC.TargetHeaterCoolerState).getValue()).toBe(0);
      expect(rig.char(HC.Active).getValue()).toBe(1);
    }
  });

  it('emulation uses native Inactive zero when Active is zero and preserves target and thresholds', ctx => {
    const rig = fixture(ctx, { active: 0, current: 2, options: { emulateThermostat: true } });
    rig.run();
    expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(0);
    expect(rig.char(HC.TargetHeaterCoolerState).getValue()).toBe(1);
    expect(rig.char(HC.Active).getValue()).toBe(0);
    expect(rig.heatOn.getValue()).toBe(false);
    rig.change(HC.Active, 1);
    expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(2);
    rig.change(HC.Active, 0);
    expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(0);
    expect(rig.char(HC.HeatingThresholdTemperature).getValue()).toBe(22);
    expect(rig.char(HC.CoolingThresholdTemperature).getValue()).toBe(26);
  });

  it('failure zero disables Active, preserves native Auto and recovers after an initial current-state event', ctx => {
    const rig = fixture(ctx, {
      external: true, target: 0,
      options: { failureTimeout: 15, failureBehavior: 0, offBehavior: 1, floorHeatingMode: 15 },
    });
    rig.run();
    ctx.time.advance('29m');
    expect(rig.char(HC.Active).getValue()).toBe(0);
    expect(rig.char(HC.TargetHeaterCoolerState).getValue()).toBe(0);
    expect(rig.heatOn.getValue()).toBe(false);
    expect(rig.coolOn.getValue()).toBe(false);
    expect(rig.floorOn.getValue()).toBe(false);
    ctx.time.advance('31m');
    expect(rig.char(HC.Active).getValue()).toBe(0);
    expect(rig.floorOn.getValue()).toBe(false);
    rig.sensorTemp.setValue(21);
    expect(rig.char(HC.Active).getValue()).toBe(1);
    expect(rig.char(HC.TargetHeaterCoolerState).getValue()).toBe(0);
    expect(rig.floorOn.getValue()).toBe(true);
  });

  it('a user target change during sensor failure is restored without cancelling forced Active zero', ctx => {
    const rig = fixture(ctx, { external: true, options: { failureTimeout: 15, failureBehavior: 0 } });
    rig.run();
    ctx.time.advance('29m');
    expect(rig.char(HC.Active).getValue()).toBe(0);
    expect(rig.char(HC.TargetHeaterCoolerState).getValue()).toBe(1);
    rig.change(HC.TargetHeaterCoolerState, 2);
    expect(rig.char(HC.Active).getValue()).toBe(0);
    expect(rig.char(HC.TargetHeaterCoolerState).getValue()).toBe(2);
    rig.sensorTemp.setValue(27);
    expect(rig.char(HC.Active).getValue()).toBe(1);
    expect(rig.char(HC.TargetHeaterCoolerState).getValue()).toBe(2);
    expect(rig.floorOn.getValue()).toBe(false);
  });

  it('explicit user Active zero during sensor failure cancels automatic recovery', ctx => {
    const rig = fixture(ctx, { external: true, options: { failureTimeout: 15, failureBehavior: 0 } });
    rig.run();
    ctx.time.advance('29m');
    expect(rig.char(HC.Active).getValue()).toBe(0);
    rig.change(HC.Active, 0);
    rig.sensorTemp.setValue(21);
    expect(rig.char(HC.Active).getValue()).toBe(0);
    expect(rig.char(HC.TargetHeaterCoolerState).getValue()).toBe(1);
    ctx.time.advance('1h');
    rig.sensorTemp.setValue(20);
    expect(rig.char(HC.Active).getValue()).toBe(0);
    expect(rig.floorOn.getValue()).toBe(false);
  });

  it('other sensor failure behaviors change relays without writing native device modes', ctx => {
    ctx.time.set('2026-02-10T12:01:00');
    const states = [[true, false, true], [false, true, false], [true, true, true], [true, true, true]];
    const rigs = states.map((expected, index) => {
      const rig = fixture(ctx, {
        id: 900 + index * 10, at: false, external: true, target: index % 3,
        options: { failureTimeout: 15, failureBehavior: index + 1, floorHeatingMode: 15 },
      });
      rig.run();
      return { rig, expected, index };
    });
    ctx.time.advance('28m');
    ctx.time.advance('59s');
    for (const { rig, expected, index } of rigs) {
      [rig.heatOn, rig.coolOn, rig.floorOn].forEach((relay, position) => {
        relay.setValue(index === 2 ? expected[position] : !expected[position]);
      });
    }
    ctx.time.advance('1s');
    for (const { rig, expected, index } of rigs) {
      expect([rig.heatOn, rig.coolOn, rig.floorOn].map(relay => relay.getValue())).toEqual(expected);
      expect(rig.char(HC.Active).getValue()).toBe(1);
      expect(rig.char(HC.TargetHeaterCoolerState).getValue()).toBe(index % 3);
      expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(2);
    }
  });

  it('another HeaterCooler can supply external temperature readings for immediate comfort decisions', ctx => {
    const rig = fixture(ctx, {
      external: true, sensorType: HS.HeaterCooler, sensorTemp: 25,
      current: 1, temp: 22, options: { comfortFloor: 5 },
    });
    rig.run();
    expect(rig.char(HC.CurrentTemperature).getValue()).toBe(25);
    expect(rig.floorOn.getValue()).toBe(false);
    rig.sensorTemp.setValue(24.9);
    expect(rig.char(HC.CurrentTemperature).getValue()).toBe(24.9);
    expect(rig.floorOn.getValue()).toBe(true);
    expect(rig.char(HC.CurrentHeaterCoolerState).getValue()).toBe(1);
    expect(rig.char(HC.TargetHeaterCoolerState).getValue()).toBe(1);
    expect(rig.char(HC.Active).getValue()).toBe(1);
  });
});
