// Проверяем связку trigger → global на устройствах симулятора.
function accessory(hub, id, type, key, initial) {
  return hub.addAccessory({
    id, name: String(id), room: 'Прихожая',
    services: [
      { id: 1, type: HS.AccessoryInformation, characteristics: [{ type: HC.C_Online, value: true }] },
      { id: 2, type, characteristics: [{ type: key, value: initial }] },
    ],
  }).char(type, key);
}

function triggerFrom(scenario, source, options) {
  const values = {};
  const defaults = scenario.info().options;
  for (const key of Object.keys(defaults)) values[key] = defaults[key].value;
  const variables = {};
  return (value) => scenario.run({source, value, options: {...values, ...options}, variables, context: ''});
}

describe('Кнопка и глобальный сценарий', () => {
  it('Любое второе нажатие подтверждает, только разрешённое первое запускает', ({ hub, scenario, time }) => {
    const lamp = accessory(hub, 1, HS.Lightbulb, HC.On, true);
    const button = accessory(hub, 2, HS.StatelessProgrammableSwitch, HC.ProgrammableSwitchEvent, 0);
    const press = triggerFrom(scenario, button, { singlePress: true, confirmTurnOff: true, turnBackOn: true });
    press(2);
    press(0);
    expect(lamp.getValue()).toBe(true);
    time.tick(10001);
    press(1);
    expect(lamp.getValue()).toBe(true);
    press(0);
    expect(lamp.getValue()).toBe(true);
    time.tick(9999);
    press(2);
    expect(lamp.getValue()).toBe(false);
    press(0);
    time.tick(6000);
    expect(lamp.getValue()).toBe(true);
  });

  it('Возврат не включает сам выключатель-триггер', ({ hub, scenario }) => {
    const lamp = accessory(hub, 1, HS.Lightbulb, HC.On, true);
    const control = accessory(hub, 2, HS.Switch, HC.On, true);
    const press = triggerFrom(scenario, control, { turnBackOn: true });
    press(true);
    expect(lamp.getValue()).toBe(false);
    expect(control.getValue()).toBe(false);
    press(true);
    expect(lamp.getValue()).toBe(true);
    expect(control.getValue()).toBe(false);
  });
});

describe('Охранная система', () => {
  function alarm(hub, scenario, options) {
    const target = accessory(hub, 2, HS.SecuritySystem, HC.SecuritySystemTargetState, 3);
    return triggerFrom(scenario, target, options);
  }

  it('Повторная постановка в охрану не возвращает свет', ({ hub, scenario, time }) => {
    const lamp = accessory(hub, 1, HS.Lightbulb, HC.On, true);
    const arm = alarm(hub, scenario, { turnBackOn: true, turnBackOnTime: 30 });
    arm(1);
    arm(2);
    arm(1);
    expect(lamp.getValue()).toBe(false);
    arm(3);
    time.tick(6000);
    expect(lamp.getValue()).toBe(true);
  });

  it('Повторная постановка не отменяет отсчёт, снятие отменяет', ({ hub, scenario, time }) => {
    const lamp = accessory(hub, 1, HS.Lightbulb, HC.On, true);
    const arm = alarm(hub, scenario, { turnOffDelay: 5 });
    arm(1);
    arm(3);
    time.tick(6000);
    expect(lamp.getValue()).toBe(true);
    arm(1);
    time.tick(3000);
    arm(1);
    time.tick(2000);
    expect(lamp.getValue()).toBe(false);
    arm(0);
    lamp.setValue(true);
    time.tick(6000);
    expect(lamp.getValue()).toBe(true);
  });

  it('При возвращении свет включается, закрытые ворота остаются закрытыми', ({ hub, scenario }) => {
    const lamp = accessory(hub, 1, HS.Lightbulb, HC.On, true);
    const door = accessory(hub, 3, HS.GarageDoorOpener, HC.TargetDoorState, 0);
    const arm = alarm(hub, scenario, { turnBackOn: true, additionalDevices: '3' });
    arm(1);
    expect(door.getValue()).toBe(1);
    arm(0);
    expect([lamp.getValue(), door.getValue()]).toEqual([true, 1]);
  });

  it('Старая глобальная версия без управления таймерами не получает команду при снятии', ({ hub, scenario, variables, logs }) => {
    const lamp = accessory(hub, 1, HS.Lightbulb, HC.On, true);
    const arm = alarm(hub, scenario, {});
    // Версия 1.0 игнорирует все дополнительные параметры, в том числе forceCancel.
    const off = variables.global.masterSwitch;
    variables.global.masterSwitch = () => off({});
    delete variables.global.masterSwitchCancel;
    delete variables.global.masterSwitchStatus;
    delete variables.global.masterSwitchTurnBackOn;
    arm(3);
    expect(lamp.getValue()).toBe(true);
    expect(logs.byLevel('error').length).toBeGreaterThan(0);
  });
});

it('Повторное нажатие до первого отложенного выключения отменяет уход', ({hub, scenario, time}) => {
  const lamp = accessory(hub, 1, HS.Lightbulb, HC.On, true);
  const button = accessory(hub, 2, HS.StatelessProgrammableSwitch, HC.ProgrammableSwitchEvent, 0);
  const press = triggerFrom(scenario, button, {
    singlePress: true, turnBackOn: true, delayedDevices: '1', delayedTurnOffTime: 5000,
  });
  press(0);
  time.tick(1000);
  press(0);
  time.tick(12000);
  expect(lamp.getValue()).toBe(true);
});
