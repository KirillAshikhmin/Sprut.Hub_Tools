// ============================================================================
// BLACK-BOX приёмочные тесты сценария DayNight (логическая часть).
//
// Тесты написаны ОТ СПЕЦИФИКАЦИИ (.tests/SPEC.md), БЕЗ обращения к исходному
// коду сценария (source/**), его README или иным артефактам реализации.
// Каждый describe соответствует разделу SPEC.md, каждый it — одному
// утверждению из него (номер раздела указан в заголовке).
//
// §18 «Неспецифицированные зоны» и §19 «Соглашения стенда» тестами не
// оформляются: §19 — это инструкции по эмуляции окружения.
//
// Соглашения стенда (SPEC §19):
//   • первый run на свежих variables {} — старт; внешнее изменение
//     привязанной характеристики эмулируется setValue + повторным run;
//   • время виртуальное, задачи выполняют time.advance / cron.tickNow;
//   • момент задачи читается из cron.listScheduled().nextAtMs;
//   • uuid сервиса — строка "idАксессуара.idСервиса".
//
// Все тесты, где не проверяется именно солнечный путь, используют
// фиксированные времена, поэтому не зависят от реальных часов.
// ============================================================================

// ---- Общие хелперы ---------------------------------------------------------

// Значения по умолчанию из SPEC §4.1.
function baseOptions(overrides) {
  const options = {
    latitude: 55.7558,
    longitude: 37.6173,
    elevation: 156,
    sunriseOffset: 0,
    sunsetOffset: 0,
    useCivilTwilight: false,
    fixedOnTime: '',
    fixedOffTime: '',
    allowManualControl: false,
    changeServiceName: false,
    gateAutoSwitch: '',
    gateBehavior: 'dayOn-blockOff',
  };
  if (overrides) {
    for (const key in overrides) options[key] = overrides[key];
  }
  return options;
}

// Опции без смещений и сумерек на экваторе (SPEC §17).
function equatorOptions(overrides) {
  const options = {
    latitude: 0,
    longitude: 0,
    elevation: 0,
    sunriseOffset: 0,
    sunsetOffset: 0,
    useCivilTwilight: false,
    fixedOnTime: '',
    fixedOffTime: '',
    allowManualControl: false,
    changeServiceName: false,
    gateAutoSwitch: '',
    gateBehavior: 'dayOn-blockOff',
  };
  if (overrides) {
    for (const key in overrides) options[key] = overrides[key];
  }
  return options;
}

// Опции с фиксированным расписанием 08:00/20:00 (детерминированный путь).
function fixedOptions(overrides) {
  return baseOptions(Object.assign({ fixedOnTime: '08:00', fixedOffTime: '20:00' }, overrides || {}));
}

function addSwitch(hub, id, on, name) {
  return hub.addAccessory({
    id: id,
    name: name || ('Свет ' + id),
    room: 'Комната',
    services: [{
      type: HS.Switch,
      name: name || ('Свет ' + id),
      characteristics: [{ type: HC.On, value: !!on }],
    }],
  });
}

function addFan(hub, id, active) {
  return hub.addAccessory({
    id: id,
    name: 'Вентилятор ' + id,
    room: 'Комната',
    services: [{
      type: HS.Fan,
      characteristics: [{ type: HC.Active, value: active ? 1 : 0 }],
    }],
  });
}

function addLightbulb(hub, id, on) {
  return hub.addAccessory({
    id: id,
    name: 'Лампа ' + id,
    room: 'Комната',
    services: [{
      type: HS.Lightbulb,
      characteristics: [
        { type: HC.On, value: !!on },
        { type: HC.Brightness, value: 10 },
      ],
    }],
  });
}

function targetChar(acc) { return acc.char(HS.Switch, HC.On); }
function gateChar(acc) { return acc.char(HS.Switch, HC.On); }
function gateUuid(acc) { return acc.getService(HS.Switch).getUUID(); }

function boot(scenario, ch, vars, options, context) {
  scenario.run({
    source: ch,
    value: ch.getValue(),
    variables: vars,
    options: options,
    context: context === undefined ? '' : context,
  });
}

// Внешнее изменение привязанной характеристики (приложение/сцена/голос):
// запись значения + повторный run, как предписывает SPEC §19.4.
function externalSet(scenario, ch, vars, options, value) {
  ch.setValue(value);
  scenario.run({ source: ch, value: value, variables: vars, options: options, context: '' });
}

// Новый экземпляр сценария на отдельном устройстве: время, аксессуар,
// свежие variables {} — старт (SPEC §19.1).
function instanceAt(hub, scenario, time, iso, id, initialOn, options, name) {
  time.set(iso);
  const acc = addSwitch(hub, id, initialOn, name);
  const ch = targetChar(acc);
  const vars = {};
  boot(scenario, ch, vars, options);
  return { acc: acc, ch: ch, vars: vars, service: acc.getService(HS.Switch) };
}

// Моменты активных cron-задач, по возрастанию.
function activeMoments(cron) {
  return cron.listScheduled().map((e) => e.nextAtMs).sort((a, b) => a - b);
}

// Моменты задач, добавленных именно этим run (для сравнения двух экземпляров).
function newScheduleMoments(scenario, ch, options, cron) {
  const before = cron.listScheduled().map((e) => e.id);
  scenario.run({ source: ch, value: ch.getValue(), variables: {}, options: options, context: '' });
  return cron.listScheduled()
    .filter((e) => before.indexOf(e.id) < 0)
    .map((e) => e.nextAtMs)
    .sort((a, b) => a - b);
}

// Идентификация момента по сдвигу (SPEC §17 «Идентификация моментов»):
// ровно один из двух моментов должен сдвинуться на deltaMs, второй — остаться.
// Возвращает { moved, movedTo, still } или null. Порядок моментов не используется.
function identifyShift(base, shifted, deltaMs) {
  for (let i = 0; i < base.length; i++) {
    for (let j = 0; j < shifted.length; j++) {
      if (shifted[j] - base[i] !== deltaMs) continue;
      const otherBase = base[1 - i];
      const otherShifted = shifted[1 - j];
      if (otherBase === otherShifted) {
        return { moved: base[i], movedTo: shifted[j], still: otherBase };
      }
    }
  }
  return null;
}

// То же, но сравнение по времени суток: нужно для смещений, которые сдвигают
// момент через полночь и меняют дату ближайшего наступления (SPEC §7.3).
function identifyShiftByClock(base, shifted, deltaMinutes) {
  const norm = (m) => ((m % 1440) + 1440) % 1440;
  for (let i = 0; i < base.length; i++) {
    for (let j = 0; j < shifted.length; j++) {
      const delta = norm(minutesOfDay(shifted[j]) - minutesOfDay(base[i]));
      if (delta !== norm(deltaMinutes)) continue;
      const otherBase = base[1 - i];
      const otherShifted = shifted[1 - j];
      if (minutesOfDay(otherBase) === minutesOfDay(otherShifted)) {
        return { moved: base[i], movedTo: shifted[j], still: otherBase };
      }
    }
  }
  return null;
}

// Два прогона с одинаковым стартом на разных аксессуарах и свежих variables
// (SPEC §17: «отдельные экземпляры»). momentsA — задачи первого прогона,
// momentsB — только задачи второго (фильтр по новым id).
function runPair(hub, scenario, time, cron, iso, idA, optionsA, idB, optionsB) {
  time.set(iso);

  const accA = addSwitch(hub, idA, false, 'Прогон A');
  const chA = targetChar(accA);
  const varsA = {};
  boot(scenario, chA, varsA, optionsA);
  const momentsA = activeMoments(cron);

  const before = cron.listScheduled().map((e) => e.id);
  const accB = addSwitch(hub, idB, false, 'Прогон B');
  const chB = targetChar(accB);
  const varsB = {};
  boot(scenario, chB, varsB, optionsB);
  const momentsB = cron.listScheduled()
    .filter((e) => before.indexOf(e.id) < 0)
    .map((e) => e.nextAtMs)
    .sort((a, b) => a - b);

  return { chA: chA, varsA: varsA, momentsA: momentsA, chB: chB, varsB: varsB, momentsB: momentsB };
}

function localMs(year, month, day, hour, minute) {
  return new Date(year, month - 1, day, hour, minute, 0, 0).getTime();
}

// Локальная ISO-строка без суффикса Z — для time.set (SPEC §19.3).
function localIso(ms) {
  const d = new Date(ms);
  const pad = (n) => (n < 10 ? '0' + n : String(n));
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
    'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':00';
}

// Минуты от локальной полуночи — для сравнения «результирующего времени».
function minutesOfDay(ms) {
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes();
}

// Сдвиг по времени суток по модулю 24 часов: 0 <= delta < 1440.
// Позволяет сравнивать моменты, один из которых перешёл через полночь.
function clockDeltaMinutes(from, to) {
  return ((minutesOfDay(to) - minutesOfDay(from)) % 1440 + 1440) % 1440;
}

// Счётчик записей в характеристику — для проверки §11.2 и §14.5.
function spyWrites(ch) {
  const calls = [];
  const original = ch.setValue;
  ch.setValue = function (value) {
    calls.push(value);
    return original.call(ch, value);
  };
  return calls;
}

// ============================================================================

describe('§1 Файлы сценария — info-контракт единственного LOGIC-файла', () => {
  it('name, description, version и author заполнены', ({ scenario }) => {
    const info = scenario.info();
    expect(typeof info.name).toBe('string');
    expect(info.name.length).toBeGreaterThan(0);
    expect(typeof info.description).toBe('string');
    expect(info.description.length).toBeGreaterThan(0);
    expect(typeof info.version).toBe('string');
    expect(info.version.length).toBeGreaterThan(0);
    expect(typeof info.author).toBe('string');
    expect(info.author.length).toBeGreaterThan(0);
  });

  it('onStart === true — trigger вызывается при запуске и сохранении', ({ scenario }) => {
    expect(scenario.info().onStart).toBe(true);
  });

  it('sourceServices — ровно 14 типов из §3', ({ scenario }) => {
    const services = scenario.info().sourceServices;
    const expected = [
      'Switch', 'Outlet', 'Fan', 'FanBasic', 'Lightbulb', 'Faucet',
      'C_PetFeeder', 'Valve', 'HeaterCooler', 'AirPurifier',
      'IrrigationSystem', 'Television', 'HumidifierDehumidifier', 'CameraControl',
    ];
    expect(services).toHaveLength(expected.length);
    for (const type of expected) {
      expect(services).toContain(type);
    }
  });

  it('sourceCharacteristics — ровно On и Active', ({ scenario }) => {
    const chars = scenario.info().sourceCharacteristics;
    expect(chars).toHaveLength(2);
    expect(chars).toContain('On');
    expect(chars).toContain('Active');
  });

  it('compute не объявлена — сценарий только реагирует на события', ({ scenario }) => {
    expect(scenario.global('compute')).toBeUndefined();
  });

  it('info содержит options и variables (метаданные редактирования)', ({ scenario }) => {
    const info = scenario.info();
    expect(typeof info.options).toBe('object');
    expect(typeof info.variables).toBe('object');
  });
});

describe('§2 Назначение и общая модель — устройство следует расписанию день/ночь', () => {
  it('при фиксированном расписании 08:00–20:00 устройство переключается задачами', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T07:30:00', 1, false, fixedOptions());

    expect(target.ch.getValue()).toBe(false);     // ночь -> выключено (полярность «Днём вкл»)
    time.advance('30m');                          // задача включения 08:00
    expect(target.ch.getValue()).toBe(true);      // день -> включено
    time.advance('12h');                          // задача отключения 20:00
    expect(target.ch.getValue()).toBe(false);
  });
});

describe('§3 Привязка и триггеры', () => {
  it('для On включено = true, выключено = false (день/ночь)', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const day = instanceAt(hub, scenario, time, '2024-03-20T12:00:00', 1, false, fixedOptions());
    expect(day.ch.getValue()).toBe(true);

    time.set('2024-03-20T23:00:00');
    const night = addSwitch(hub, 2, true, 'Ночной свет');
    const nightChar = targetChar(night);
    boot(scenario, nightChar, {}, fixedOptions());
    expect(nightChar.getValue()).toBe(false);
  });

  it('для Active включено = 1, выключено = 0 (Fan)', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    time.set('2024-03-20T12:00:00');
    const fan = addFan(hub, 1, 0);
    const active = fan.char(HS.Fan, HC.Active);
    boot(scenario, active, {}, fixedOptions());
    expect(active.getValue()).toBe(1);

    time.set('2024-03-20T23:00:00');
    const fan2 = addFan(hub, 2, 1);
    const active2 = fan2.char(HS.Fan, HC.Active);
    boot(scenario, active2, {}, fixedOptions());
    expect(active2.getValue()).toBe(0);
  });

  it('событие от характеристики другого типа игнорируется: нет записи и нет задач', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    time.set('2024-03-20T12:00:00');
    const lamp = addLightbulb(hub, 1, false);
    const brightness = lamp.char(HS.Lightbulb, HC.Brightness);
    scenario.run({ source: brightness, value: 10, variables: {}, options: fixedOptions(), context: '' });

    expect(lamp.char(HS.Lightbulb, HC.On).getValue()).toBe(false);
    expect(cron.listScheduled()).toHaveLength(0);
  });

  it('изменение, сделанное самим сценарием (контекст LOGIC… <- C… <- LOGIC…), игнорируется', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T07:30:00', 1, false, fixedOptions());

    target.ch.setValue(true);   // имитация значения, которое увидел бы trigger
    scenario.run({
      source: target.ch,
      value: true,
      variables: target.vars,
      options: fixedOptions(),
      context: 'LOGIC[1] <- C[On] <- LOGIC[1]',
    });
    expect(target.ch.getValue()).toBe(true);    // собственное изменение не откатывается

    // Контроль: то же внешнее значение с обычным контекстом откатывается (§11.4).
    externalSet(scenario, target.ch, target.vars, fixedOptions(), true);
    expect(target.ch.getValue()).toBe(false);
  });
});

describe('§4 Опции и переменные', () => {
  it('§4.1 координаты: latitude 55.7558 (−90…90), longitude 37.6173 (−180…180), elevation 156 (0…8848)', ({ scenario }) => {
    const options = scenario.info().options;
    expect(options.latitude.type).toBe('Double');
    expect(options.latitude.value).toBe(55.7558);
    expect(options.latitude.minValue).toBe(-90);
    expect(options.latitude.maxValue).toBe(90);
    expect(options.longitude.type).toBe('Double');
    expect(options.longitude.value).toBe(37.6173);
    expect(options.longitude.minValue).toBe(-180);
    expect(options.longitude.maxValue).toBe(180);
    expect(options.elevation.type).toBe('Integer');
    expect(options.elevation.value).toBe(156);
    expect(options.elevation.minValue).toBe(0);
    expect(options.elevation.maxValue).toBe(8848);
  });

  it('§4.1 смещения: sunriseOffset и sunsetOffset по 0, диапазон −1440…1440', ({ scenario }) => {
    const options = scenario.info().options;
    expect(options.sunriseOffset.type).toBe('Integer');
    expect(options.sunriseOffset.value).toBe(0);
    expect(options.sunriseOffset.minValue).toBe(-1440);
    expect(options.sunriseOffset.maxValue).toBe(1440);
    expect(options.sunsetOffset.type).toBe('Integer');
    expect(options.sunsetOffset.value).toBe(0);
    expect(options.sunsetOffset.minValue).toBe(-1440);
    expect(options.sunsetOffset.maxValue).toBe(1440);
  });

  it('§4.1 флаги: useCivilTwilight, allowManualControl, changeServiceName по умолчанию false', ({ scenario }) => {
    const options = scenario.info().options;
    expect(options.useCivilTwilight.type).toBe('Boolean');
    expect(options.useCivilTwilight.value).toBe(false);
    expect(options.allowManualControl.type).toBe('Boolean');
    expect(options.allowManualControl.value).toBe(false);
    expect(options.changeServiceName.type).toBe('Boolean');
    expect(options.changeServiceName.value).toBe(false);
  });

  it('§4.1 фиксированные времена: fixedOnTime и fixedOffTime по умолчанию пустые строки', ({ scenario }) => {
    const options = scenario.info().options;
    expect(options.fixedOnTime.type).toBe('String');
    expect(options.fixedOnTime.value).toBe('');
    expect(options.fixedOffTime.type).toBe('String');
    expect(options.fixedOffTime.value).toBe('');
  });

  it('§4.1/§13.1 разрешение автоматики: gateAutoSwitch пустой, gateBehavior "dayOn-blockOff", четыре значения', ({ scenario }) => {
    const options = scenario.info().options;
    expect(options.gateAutoSwitch.type).toBe('String');
    expect(options.gateAutoSwitch.value).toBe('');
    expect(options.gateBehavior.type).toBe('String');
    expect(options.gateBehavior.value).toBe('dayOn-blockOff');

    const values = options.gateBehavior.values.map((v) => v.value);
    expect(values).toContain('dayOn-blockOn');
    expect(values).toContain('dayOn-blockOff');
    expect(values).toContain('dayOff-blockOn');
    expect(values).toContain('dayOff-blockOff');
  });

  it('§4.2 сценарий сам ведёт поля переменных; свежего {} достаточно', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T07:30:00', 1, false, fixedOptions());
    const vars = target.vars;

    expect(vars.turnOnTask).toBeDefined();
    expect(vars.turnOffTask).toBeDefined();
    expect(vars.lastOnSchedule).toBeDefined();
    expect(vars.lastOffSchedule).toBeDefined();
    expect(vars.initialState).toBeDefined();
    expect(vars.options).toBeDefined();
    expect(vars.subGen).toBeDefined();
    expect(vars.gateSubscribed).toBeDefined();
  });
});

describe('§5 Расписание день/ночь — обычный случай 08:00–20:00', () => {
  it('§5.2 07:59 — ночь, устройство выключено', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T07:59:00', 1, true, fixedOptions());
    expect(target.ch.getValue()).toBe(false);
  });

  it('§5.2 08:00 — день, устройство включено', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T08:00:00', 1, false, fixedOptions());
    expect(target.ch.getValue()).toBe(true);
  });

  it('§5.2 19:59 — ещё день, устройство включено', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T19:59:00', 1, false, fixedOptions());
    expect(target.ch.getValue()).toBe(true);
  });

  it('§5.2 20:00 — уже ночь, устройство выключено', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T20:00:00', 1, true, fixedOptions());
    expect(target.ch.getValue()).toBe(false);
  });
});

describe('§5.3 Расписание день/ночь — переход через полночь 18:00–06:00', () => {
  it('в 12:00 — ночь, устройство выключено', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const options = baseOptions({ fixedOnTime: '18:00', fixedOffTime: '06:00' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T12:00:00', 1, true, options);
    expect(target.ch.getValue()).toBe(false);
  });

  it('в 18:00 — день, устройство включено', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const options = baseOptions({ fixedOnTime: '18:00', fixedOffTime: '06:00' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T18:00:00', 1, false, options);
    expect(target.ch.getValue()).toBe(true);
  });

  it('в 23:59 — день, устройство включено', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const options = baseOptions({ fixedOnTime: '18:00', fixedOffTime: '06:00' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T23:59:00', 1, false, options);
    expect(target.ch.getValue()).toBe(true);
  });

  it('в 03:00 — день, устройство включено', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const options = baseOptions({ fixedOnTime: '18:00', fixedOffTime: '06:00' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T03:00:00', 1, false, options);
    expect(target.ch.getValue()).toBe(true);
  });

  it('в 06:00 — ночь, устройство выключено', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const options = baseOptions({ fixedOnTime: '18:00', fixedOffTime: '06:00' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T06:00:00', 1, true, options);
    expect(target.ch.getValue()).toBe(false);
  });
});

describe('§5.4 Равные времена включения и отключения — дня нет никогда', () => {
  it('«Днём вкл»: в 10:00 и в 15:00 устройство выключено', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const options = baseOptions({ fixedOnTime: '10:00', fixedOffTime: '10:00' });
    const at10 = instanceAt(hub, scenario, time, '2024-03-20T10:00:00', 1, true, options);
    expect(at10.ch.getValue()).toBe(false);
    const at15 = instanceAt(hub, scenario, time, '2024-03-20T15:00:00', 2, true, options);
    expect(at15.ch.getValue()).toBe(false);
  });

  it('«Днём выкл»: при равных временах устройство всегда включено', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const options = baseOptions({
      fixedOnTime: '10:00', fixedOffTime: '10:00', gateBehavior: 'dayOff-blockOff',
    });
    const target = instanceAt(hub, scenario, time, '2024-03-20T15:00:00', 1, false, options);
    expect(target.ch.getValue()).toBe(true);
  });
});

describe('§5.5 Сравнение по минутам — секунды не важны', () => {
  it('07:59:59 — ночь, 08:00:00 и 08:00:30 — день', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const before = instanceAt(hub, scenario, time, '2024-03-20T07:59:59', 1, true, fixedOptions());
    expect(before.ch.getValue()).toBe(false);

    const exact = instanceAt(hub, scenario, time, '2024-03-20T08:00:00', 2, false, fixedOptions());
    expect(exact.ch.getValue()).toBe(true);

    const after = instanceAt(hub, scenario, time, '2024-03-20T08:00:30', 3, false, fixedOptions());
    expect(after.ch.getValue()).toBe(true);
  });
});

describe('§6 Источники времени включения/отключения', () => {
  it('§6.1 фиксированное время включения приоритетнее восхода (10:00 — ещё ночь)', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const options = equatorOptions({ fixedOnTime: '12:00', fixedOffTime: '14:00' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T10:00:00', 1, true, options);
    expect(target.ch.getValue()).toBe(false);   // по солнцу уже день, но фиксированное вкл в 12:00
  });

  it('§6.1 фиксированное время отключения приоритетнее заката (13:00 вкл, 15:00 выкл)', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const options = equatorOptions({ fixedOnTime: '12:00', fixedOffTime: '14:00' });
    const at13 = instanceAt(hub, scenario, time, '2024-03-20T13:00:00', 1, false, options);
    expect(at13.ch.getValue()).toBe(true);
    const at15 = instanceAt(hub, scenario, time, '2024-03-20T15:00:00', 2, true, options);
    expect(at15.ch.getValue()).toBe(false);
  });

  it('§6.3/§10.3 одно фиксированное время + валидные координаты: смешанное расписание допустимо (фикс. вкл + солнечный выкл)', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    time.set('2024-03-20T00:30:00');
    const solarAcc = addSwitch(hub, 1, false, 'Только солнце');
    const solar = newScheduleMoments(scenario, targetChar(solarAcc), equatorOptions(), cron);

    const mixedAcc = addSwitch(hub, 2, false, 'Смешанное');
    const mixed = newScheduleMoments(
      scenario, targetChar(mixedAcc), equatorOptions({ fixedOnTime: '08:00' }), cron
    );

    expect(mixed).toContain(localMs(2024, 3, 20, 8, 0));          // включение — фиксированное
    expect(mixed.filter((m) => solar.indexOf(m) >= 0)).toHaveLength(1); // отключение — солнечное
  });

  it('§6.3/§10.3 одно фиксированное время отключения + валидные координаты: смешанное расписание допустимо (солнечный вкл + фикс. выкл)', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    time.set('2024-03-20T00:30:00');
    const solarAcc = addSwitch(hub, 1, false, 'Только солнце');
    const solar = newScheduleMoments(scenario, targetChar(solarAcc), equatorOptions(), cron);

    const mixedAcc = addSwitch(hub, 2, false, 'Смешанное');
    const mixed = newScheduleMoments(
      scenario, targetChar(mixedAcc), equatorOptions({ fixedOffTime: '20:00' }), cron
    );

    expect(mixed).toContain(localMs(2024, 3, 20, 20, 0));         // отключение — фиксированное
    expect(mixed.filter((m) => solar.indexOf(m) >= 0)).toHaveLength(1); // включение — солнечное
  });

  it('§6.3 одно фиксированное + невалидные координаты для второго времени: нет записи и нет задач', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    const options = baseOptions({ latitude: 91, fixedOnTime: '08:00', fixedOffTime: '' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T03:00:00', 1, true, options);
    expect(target.ch.getValue()).toBe(true);   // если бы выключило — сработало бы неверное расписание
    expect(cron.listScheduled()).toHaveLength(0);
  });

  it('§6.4 часы ≥ 24 не применяются: нет записи и нет задач', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    const options = equatorOptions({ fixedOnTime: '25:00', fixedOffTime: '20:00' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T03:00:00', 1, true, options);
    expect(target.ch.getValue()).toBe(true);
    expect(cron.listScheduled()).toHaveLength(0);
  });

  it('§6.4 минуты ≥ 60 не применяются: нет записи и нет задач', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    const options = equatorOptions({ fixedOnTime: '08:00', fixedOffTime: '20:60' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T03:00:00', 1, true, options);
    expect(target.ch.getValue()).toBe(true);
    expect(cron.listScheduled()).toHaveLength(0);
  });

  it('§6.4 неразбираемое время не применяется: нет записи и нет задач', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    const options = equatorOptions({ fixedOnTime: 'abc', fixedOffTime: '20:00' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T03:00:00', 1, true, options);
    expect(target.ch.getValue()).toBe(true);
    expect(cron.listScheduled()).toHaveLength(0);
  });

  it('§6.4 формат Ч:ММ с одной цифрой часа допустим: 8:05 включается', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const options = baseOptions({ fixedOnTime: '8:05', fixedOffTime: '20:00' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T07:30:00', 1, true, options);
    expect(target.ch.getValue()).toBe(false);
    time.advance('35m');   // 08:05
    expect(target.ch.getValue()).toBe(true);
  });
});

describe('§7 Смещения в минутах', () => {
  it('§7.1 положительный sunriseOffset сдвигает включение позже ровно на смещение, закат не трогает', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    time.set('2024-03-20T00:30:00');
    const baseAcc = addSwitch(hub, 1, false, 'База');
    const base = newScheduleMoments(scenario, targetChar(baseAcc), equatorOptions(), cron);

    const shiftedAcc = addSwitch(hub, 2, false, 'Смещение');
    const shifted = newScheduleMoments(scenario, targetChar(shiftedAcc), equatorOptions({ sunriseOffset: 60 }), cron);

    // Включение — сдвинувшийся момент, отключение — оставшийся на месте.
    const shift = identifyShift(base, shifted, 3600000);
    expect(shift).not.toBeNull();
    expect(shift.movedTo - shift.moved).toBe(3600000);   // +60 минут
    expect(shifted).toContain(shift.still);              // закат без изменений
  });

  it('§7.1 отрицательный sunsetOffset сдвигает отключение раньше ровно на смещение, восход не трогает', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    time.set('2024-03-20T00:30:00');
    const baseAcc = addSwitch(hub, 1, false, 'База');
    const base = newScheduleMoments(scenario, targetChar(baseAcc), equatorOptions(), cron);

    const shiftedAcc = addSwitch(hub, 2, false, 'Смещение');
    const shifted = newScheduleMoments(scenario, targetChar(shiftedAcc), equatorOptions({ sunsetOffset: -60 }), cron);

    // Отключение — сдвинувшийся момент, включение — оставшийся на месте.
    const shift = identifyShift(base, shifted, -3600000);
    expect(shift).not.toBeNull();
    expect(shift.movedTo - shift.moved).toBe(-3600000);  // −60 минут
    expect(shifted).toContain(shift.still);              // восход без изменений
  });

  it('§7.2 смещения не действуют на фиксированные времена', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    time.set('2024-03-20T07:30:00');
    const baseAcc = addSwitch(hub, 1, false, 'База');
    const base = newScheduleMoments(scenario, targetChar(baseAcc), fixedOptions(), cron);

    const offsetAcc = addSwitch(hub, 2, false, 'Смещение');
    const offset = newScheduleMoments(
      scenario,
      targetChar(offsetAcc),
      fixedOptions({ sunriseOffset: 120, sunsetOffset: -120 }),
      cron
    );

    expect(offset).toEqual(base);
  });

  it('§7.3 смещение выносит момент за границы суток, и расписание считается от результирующего времени', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    time.set('2024-03-20T00:30:00');
    const solarAcc = addSwitch(hub, 1, false, 'База');
    const base = newScheduleMoments(scenario, targetChar(solarAcc), equatorOptions(), cron);

    const shiftedAcc = addSwitch(hub, 2, false, 'Сдвиг');
    const shifted = newScheduleMoments(
      scenario, targetChar(shiftedAcc), equatorOptions({ sunsetOffset: 600 }), cron
    );

    // Отключение — сдвинувшийся на +600 минут момент, включение — оставшийся.
    // Сравнение по времени суток: смещение переводит момент через полночь.
    const shift = identifyShiftByClock(base, shifted, 600);
    expect(shift).not.toBeNull();
    const shiftedOff = shift.movedTo;
    expect(shifted).toContain(shiftedOff);
    expect(shifted).toContain(shift.still);      // восход не изменён

    // За полчаса до сдвинутого отключения ещё «день» (интервал через полночь)...
    const beforeOff = instanceAt(
      hub, scenario, time, localIso(shiftedOff - 30 * 60000), 3, false,
      equatorOptions({ sunsetOffset: 600 })
    );
    expect(beforeOff.ch.getValue()).toBe(true);

    // ...а через полчаса — уже «ночь».
    const afterOff = instanceAt(
      hub, scenario, time, localIso(shiftedOff + 30 * 60000), 4, true,
      equatorOptions({ sunsetOffset: 600 })
    );
    expect(afterOff.ch.getValue()).toBe(false);
  });
});

describe('§8 Гражданские сумерки', () => {
  it('§8.1 useCivilTwilight: включение раньше восхода, отключение позже заката', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    time.set('2024-03-20T00:30:00');

    // Идентифицируем включение/отключение базового прогона по сдвигу sunriseOffset.
    const baseAcc = addSwitch(hub, 1, false, 'База');
    const base = newScheduleMoments(scenario, targetChar(baseAcc), equatorOptions(), cron);
    const baseProbeAcc = addSwitch(hub, 2, false, 'База + смещение');
    const baseProbe = newScheduleMoments(
      scenario, targetChar(baseProbeAcc), equatorOptions({ sunriseOffset: 60 }), cron
    );
    const baseIds = identifyShift(base, baseProbe, 3600000);
    expect(baseIds).not.toBeNull();

    // То же для сумерек: включение/отключение определяются сдвигом, не порядком.
    const twilightAcc = addSwitch(hub, 3, false, 'Сумерки');
    const twilight = newScheduleMoments(
      scenario,
      targetChar(twilightAcc),
      equatorOptions({ useCivilTwilight: true }),
      cron
    );
    const twilightProbeAcc = addSwitch(hub, 4, false, 'Сумерки + смещение');
    const twilightProbe = newScheduleMoments(
      scenario,
      targetChar(twilightProbeAcc),
      equatorOptions({ useCivilTwilight: true, sunriseOffset: 60 }),
      cron
    );
    const twilightIds = identifyShift(twilight, twilightProbe, 3600000);
    expect(twilightIds).not.toBeNull();

    // Сравнение по времени суток (по модулю суток): сумерки сдвигают включение
    // раньше (эквивалент отрицательного сдвига), отключение — позже. Абсолютные
    // моменты могут относиться к разным датам при переходе через полночь.
    expect(clockDeltaMinutes(baseIds.moved, twilightIds.moved)).toBeGreaterThan(720);

    const offDelta = clockDeltaMinutes(baseIds.still, twilightIds.still);
    expect(offDelta).toBeGreaterThan(0);
    expect(offDelta).toBeLessThan(720);
  });

  it('§8.2 сумерки не действуют на фиксированные времена', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    time.set('2024-03-20T07:30:00');
    const baseAcc = addSwitch(hub, 1, false, 'База');
    const base = newScheduleMoments(scenario, targetChar(baseAcc), fixedOptions(), cron);

    const twilightAcc = addSwitch(hub, 2, false, 'Сумерки');
    const twilight = newScheduleMoments(
      scenario,
      targetChar(twilightAcc),
      fixedOptions({ useCivilTwilight: true }),
      cron
    );

    expect(twilight).toEqual(base);
  });
});

describe('§9 Полярный день и полярная ночь (широта 90°)', () => {
  const polar = { latitude: 90, longitude: 0, elevation: 0 };

  it('§9.1 в июне на широте 90° — полярный день: устройство включено', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const target = instanceAt(
      hub, scenario, time, '2024-06-21T12:00:00', 1, false,
      equatorOptions(polar)
    );
    expect(target.ch.getValue()).toBe(true);
  });

  it('§9.1 в декабре на широте 90° — полярная ночь: устройство выключено', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const target = instanceAt(
      hub, scenario, time, '2024-12-21T12:00:00', 1, true,
      equatorOptions(polar)
    );
    expect(target.ch.getValue()).toBe(false);
  });

  it('§9.2 полярный день — «день» в любое время суток (00:30, 12:00, 23:59)', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const options = equatorOptions(polar);
    const early = instanceAt(hub, scenario, time, '2024-06-21T00:30:00', 1, false, options);
    expect(early.ch.getValue()).toBe(true);
    const noon = instanceAt(hub, scenario, time, '2024-06-21T12:00:00', 2, false, options);
    expect(noon.ch.getValue()).toBe(true);
    const late = instanceAt(hub, scenario, time, '2024-06-21T23:59:00', 3, false, options);
    expect(late.ch.getValue()).toBe(true);
  });

  it('§9.2 полярная ночь — «ночь» в любое время суток (00:30, 12:00, 23:59)', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const options = equatorOptions(polar);
    const early = instanceAt(hub, scenario, time, '2024-12-21T00:30:00', 1, true, options);
    expect(early.ch.getValue()).toBe(false);
    const noon = instanceAt(hub, scenario, time, '2024-12-21T12:00:00', 2, true, options);
    expect(noon.ch.getValue()).toBe(false);
    const late = instanceAt(hub, scenario, time, '2024-12-21T23:59:00', 3, true, options);
    expect(late.ch.getValue()).toBe(false);
  });

  it('§9.3 полярность «Днём выкл» применяется к полярному дню и ночи', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const polarDayOff = instanceAt(
      hub, scenario, time, '2024-06-21T12:00:00', 1, true,
      equatorOptions(Object.assign({ gateBehavior: 'dayOff-blockOff' }, polar))
    );
    expect(polarDayOff.ch.getValue()).toBe(false);

    const polarNightOn = instanceAt(
      hub, scenario, time, '2024-12-21T12:00:00', 2, false,
      equatorOptions(Object.assign({ gateBehavior: 'dayOff-blockOn' }, polar))
    );
    expect(polarNightOn.ch.getValue()).toBe(true);
  });

  it('§9.3 запрет автоматики применяется к полярному состоянию', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });

    const dayGate = addSwitch(hub, 3, false, 'Разрешение дня');
    const dayTarget = instanceAt(
      hub, scenario, time, '2024-06-21T12:00:00', 1, true,
      equatorOptions(Object.assign({
        gateAutoSwitch: gateUuid(dayGate),
        gateBehavior: 'dayOn-blockOff',
      }, polar))
    );
    expect(dayTarget.ch.getValue()).toBe(false);   // полярный день, но автоматика запрещена -> принудительно выкл

    const nightGate = addSwitch(hub, 4, false, 'Разрешение ночи');
    const nightTarget = instanceAt(
      hub, scenario, time, '2024-12-21T12:00:00', 2, false,
      equatorOptions(Object.assign({
        gateAutoSwitch: gateUuid(nightGate),
        gateBehavior: 'dayOn-blockOn',
      }, polar))
    );
    expect(nightTarget.ch.getValue()).toBe(true);  // полярная ночь, автоматика запрещена -> принудительно вкл
  });

  it('§9.4 ежедневная проверка полярного периода запланирована на ближайшую полночь', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    time.set('2024-06-21T12:00:00');
    const juneAcc = addSwitch(hub, 1, false, 'Июнь');
    const june = newScheduleMoments(scenario, targetChar(juneAcc), equatorOptions(polar), cron);
    expect(june).toContain(localMs(2024, 6, 22, 0, 0));

    time.set('2024-12-21T12:00:00');
    const decemberAcc = addSwitch(hub, 2, false, 'Декабрь');
    const december = newScheduleMoments(scenario, targetChar(decemberAcc), equatorOptions(polar), cron);
    expect(december).toContain(localMs(2024, 12, 22, 0, 0));
  });
});

describe('§10 Валидация настроек', () => {
  // Во всех случаях проверки ниже «если бы сработало» состояние изменилось бы:
  // 03:00 на экваторе — ночь, а начальное значение устройства true.
  function expectNoop(hub, scenario, time, cron, logs, options) {
    hub.addRoom({ name: 'Комната' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T03:00:00', 1, true, options);
    expect(target.ch.getValue()).toBe(true);
    expect(cron.listScheduled()).toHaveLength(0);
    expect(logs.byLevel('error').length).toBeGreaterThan(0);
  }

  it('§10.1 координаты отсутствуют — нет записи, нет задач, ошибка в лог', ({ hub, scenario, time, cron, logs }) => {
    const options = equatorOptions();
    delete options.latitude;
    expectNoop(hub, scenario, time, cron, logs, options);
  });

  it('§10.1 координаты — не числа — нет записи, нет задач, ошибка в лог', ({ hub, scenario, time, cron, logs }) => {
    expectNoop(hub, scenario, time, cron, logs, equatorOptions({ latitude: 'abc' }));
  });

  it('§10.1 широта вне диапазона (91) — нет записи, нет задач, ошибка в лог', ({ hub, scenario, time, cron, logs }) => {
    expectNoop(hub, scenario, time, cron, logs, equatorOptions({ latitude: 91 }));
  });

  it('§10.1 долгота вне диапазона (181) — нет записи, нет задач, ошибка в лог', ({ hub, scenario, time, cron, logs }) => {
    expectNoop(hub, scenario, time, cron, logs, equatorOptions({ longitude: 181 }));
  });

  it('§10.1 координата NaN — нет записи, нет задач, ошибка в лог', ({ hub, scenario, time, cron, logs }) => {
    expectNoop(hub, scenario, time, cron, logs, equatorOptions({ latitude: NaN }));
  });

  it('§10.2 невалидные координаты при фиксированных временах не мешают работе', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    const target = instanceAt(
      hub, scenario, time, '2024-03-20T12:00:00', 1, false,
      baseOptions({ latitude: 91, longitude: 181, fixedOnTime: '08:00', fixedOffTime: '20:00' })
    );
    expect(target.ch.getValue()).toBe(true);
    expect(cron.listScheduled()).toHaveLength(2);   // задачи на включение и отключение запланированы
  });
});

describe('§11 Установка состояния', () => {
  it('§11.1 полярность «Днём вкл»: день -> включено, ночь -> выключено', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const day = instanceAt(hub, scenario, time, '2024-03-20T12:00:00', 1, false, fixedOptions());
    expect(day.ch.getValue()).toBe(true);
    const night = instanceAt(hub, scenario, time, '2024-03-20T23:00:00', 2, true, fixedOptions());
    expect(night.ch.getValue()).toBe(false);
  });

  it('§11.1 полярность «Днём выкл»: день -> выключено, ночь -> включено', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const options = fixedOptions({ gateBehavior: 'dayOff-blockOff' });
    const day = instanceAt(hub, scenario, time, '2024-03-20T12:00:00', 1, true, options);
    expect(day.ch.getValue()).toBe(false);
    const night = instanceAt(hub, scenario, time, '2024-03-20T23:00:00', 2, false, options);
    expect(night.ch.getValue()).toBe(true);
  });

  it('§11.2 если целевое состояние совпадает с текущим — запись не выполняется', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    time.set('2024-03-20T12:00:00');
    const acc = addSwitch(hub, 1, true, 'Свет');
    const ch = targetChar(acc);
    const writes = spyWrites(ch);

    boot(scenario, ch, {}, fixedOptions());
    expect(ch.getValue()).toBe(true);
    expect(writes).toHaveLength(0);
  });

  it('§11.3 на старте устройство приводится к целевому состоянию независимо от allowManualControl', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const target = instanceAt(
      hub, scenario, time, '2024-03-20T12:00:00', 1, false,
      fixedOptions({ allowManualControl: true })
    );
    expect(target.ch.getValue()).toBe(true);
  });

  it('§11.4 allowManualControl = false: внешнее выключение днём откатывается', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T12:00:00', 1, false, fixedOptions());
    expect(target.ch.getValue()).toBe(true);
    externalSet(scenario, target.ch, target.vars, fixedOptions(), false);
    expect(target.ch.getValue()).toBe(true);
  });

  it('§11.4 allowManualControl = false: внешнее включение ночью откатывается', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T23:00:00', 1, true, fixedOptions());
    expect(target.ch.getValue()).toBe(false);
    externalSet(scenario, target.ch, target.vars, fixedOptions(), true);
    expect(target.ch.getValue()).toBe(false);
  });

  it('§11.5 allowManualControl = true: ручное состояние держится до следующего события расписания', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const target = instanceAt(
      hub, scenario, time, '2024-03-20T12:00:00', 1, false,
      fixedOptions({ allowManualControl: true })
    );
    expect(target.ch.getValue()).toBe(true);

    externalSet(scenario, target.ch, target.vars, fixedOptions({ allowManualControl: true }), false);
    expect(target.ch.getValue()).toBe(false);      // ручное выключение не откатывается

    time.advance('8h');                            // 20:00 — задача отключения (цель тоже «выкл»)
    expect(target.ch.getValue()).toBe(false);

    time.advance('12h');                           // 08:00 следующего дня — задача включения
    expect(target.ch.getValue()).toBe(true);       // следующее событие вернуло устройство к расписанию
  });
});

describe('§12 Разрешение автоматики — выбор выключателя', () => {
  it('§12.2 выключатель не выбран — автоматика разрешена (день вкл, ночь выкл)', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const day = instanceAt(hub, scenario, time, '2024-03-20T12:00:00', 1, false, fixedOptions());
    expect(day.ch.getValue()).toBe(true);
    const night = instanceAt(hub, scenario, time, '2024-03-20T23:00:00', 2, true, fixedOptions());
    expect(night.ch.getValue()).toBe(false);
  });

  it('§12.2 выбранный сервис недоступен (uuid не существует) — автоматика разрешена', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const target = instanceAt(
      hub, scenario, time, '2024-03-20T12:00:00', 1, false,
      fixedOptions({ gateAutoSwitch: '999.99' })
    );
    expect(target.ch.getValue()).toBe(true);
  });

  it('§12.3 выключатель включён — автоматика разрешена', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const gate = addSwitch(hub, 2, true, 'Разрешение');
    const target = instanceAt(
      hub, scenario, time, '2024-03-20T23:00:00', 1, true,
      fixedOptions({ gateAutoSwitch: gateUuid(gate) })
    );
    expect(target.ch.getValue()).toBe(false);   // ночь по расписанию
  });

  it('§12.4 выключатель выключен — автоматика запрещена, состояние принудительное', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const gate = addSwitch(hub, 2, false, 'Разрешение');
    const target = instanceAt(
      hub, scenario, time, '2024-03-20T12:00:00', 1, true,
      fixedOptions({ gateAutoSwitch: gateUuid(gate) })
    );
    expect(target.ch.getValue()).toBe(false);   // «dayOn-blockOff»: при запрете принудительно выкл
  });
});

describe('§13 Поведение (gateBehavior) — таблица четырёх значений', () => {
  it('§13 dayOn-blockOn: разрешено — по расписанию, запрещено — принудительно вкл', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });

    const allowedGate = addSwitch(hub, 3, true, 'Разрешение 1');
    const allowed = instanceAt(
      hub, scenario, time, '2024-03-20T23:00:00', 1, true,
      fixedOptions({ gateAutoSwitch: gateUuid(allowedGate), gateBehavior: 'dayOn-blockOn' })
    );
    expect(allowed.ch.getValue()).toBe(false);   // автоматика разрешена, ночь -> выкл

    const blockedGate = addSwitch(hub, 4, false, 'Разрешение 2');
    const blocked = instanceAt(
      hub, scenario, time, '2024-03-20T12:00:00', 2, false,
      fixedOptions({ gateAutoSwitch: gateUuid(blockedGate), gateBehavior: 'dayOn-blockOn' })
    );
    expect(blocked.ch.getValue()).toBe(true);    // автоматика запрещена -> принудительно вкл
  });

  it('§13.1 dayOn-blockOff (значение по умолчанию): разрешено — по расписанию, запрещено — принудительно выкл', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });

    const allowedGate = addSwitch(hub, 3, true, 'Разрешение 1');
    const allowed = instanceAt(
      hub, scenario, time, '2024-03-20T12:00:00', 1, false,
      fixedOptions({ gateAutoSwitch: gateUuid(allowedGate) })
    );
    expect(allowed.ch.getValue()).toBe(true);    // день -> вкл

    const blockedGate = addSwitch(hub, 4, false, 'Разрешение 2');
    const blocked = instanceAt(
      hub, scenario, time, '2024-03-20T12:00:00', 2, true,
      fixedOptions({ gateAutoSwitch: gateUuid(blockedGate) })
    );
    expect(blocked.ch.getValue()).toBe(false);   // запрет -> принудительно выкл
  });

  it('§13 dayOff-blockOn: разрешено — по расписанию, запрещено — принудительно вкл', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });

    const allowedGate = addSwitch(hub, 3, true, 'Разрешение 1');
    const allowed = instanceAt(
      hub, scenario, time, '2024-03-20T12:00:00', 1, true,
      fixedOptions({ gateAutoSwitch: gateUuid(allowedGate), gateBehavior: 'dayOff-blockOn' })
    );
    expect(allowed.ch.getValue()).toBe(false);   // день + «Днём выкл» -> выкл

    const blockedGate = addSwitch(hub, 4, false, 'Разрешение 2');
    const blocked = instanceAt(
      hub, scenario, time, '2024-03-20T12:00:00', 2, false,
      fixedOptions({ gateAutoSwitch: gateUuid(blockedGate), gateBehavior: 'dayOff-blockOn' })
    );
    expect(blocked.ch.getValue()).toBe(true);    // запрет -> принудительно вкл
  });

  it('§13 dayOff-blockOff: разрешено — по расписанию, запрещено — принудительно выкл', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });

    const allowedGate = addSwitch(hub, 3, true, 'Разрешение 1');
    const allowed = instanceAt(
      hub, scenario, time, '2024-03-20T23:00:00', 1, false,
      fixedOptions({ gateAutoSwitch: gateUuid(allowedGate), gateBehavior: 'dayOff-blockOff' })
    );
    expect(allowed.ch.getValue()).toBe(true);    // ночь + «Днём выкл» -> вкл

    const blockedGate = addSwitch(hub, 4, false, 'Разрешение 2');
    const blocked = instanceAt(
      hub, scenario, time, '2024-03-20T23:00:00', 2, true,
      fixedOptions({ gateAutoSwitch: gateUuid(blockedGate), gateBehavior: 'dayOff-blockOff' })
    );
    expect(blocked.ch.getValue()).toBe(false);   // запрет -> принудительно выкл
  });

  it('§13.2 неизвестное значение трактуется как значение по умолчанию (dayOn-blockOff)', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const gate = addSwitch(hub, 2, false, 'Разрешение');
    const target = instanceAt(
      hub, scenario, time, '2024-03-20T12:00:00', 1, false,
      fixedOptions({ gateAutoSwitch: gateUuid(gate), gateBehavior: 'какое-то-неизвестное' })
    );
    expect(target.ch.getValue()).toBe(false);   // как dayOn-blockOff; dayOn-blockOn дал бы «вкл»
  });

  it('§13.3 полярность действует без выбранного выключателя: «Днём выкл» — день выкл, ночь вкл', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const options = fixedOptions({ gateBehavior: 'dayOff-blockOff' });
    const day = instanceAt(hub, scenario, time, '2024-03-20T12:00:00', 1, true, options);
    expect(day.ch.getValue()).toBe(false);
    const night = instanceAt(hub, scenario, time, '2024-03-20T23:00:00', 2, false, options);
    expect(night.ch.getValue()).toBe(true);
  });
});

describe('§14 Подписка на выключатель разрешения', () => {
  it('§14.1/§14.2 изменение выбранного выключателя применяется сразу, без повторного trigger', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const gate = addSwitch(hub, 2, false, 'Разрешение');
    const target = instanceAt(
      hub, scenario, time, '2024-03-20T12:00:00', 1, true,
      fixedOptions({ gateAutoSwitch: gateUuid(gate) })
    );
    expect(target.ch.getValue()).toBe(false);   // запрет -> принудительно выкл

    gateChar(gate).setValue(true);              // подписка срабатывает синхронно
    expect(target.ch.getValue()).toBe(true);    // автоматика разрешена -> день -> вкл
  });

  it('§14.2 выключение разрешения сразу применяет принудительное состояние', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const gate = addSwitch(hub, 2, true, 'Разрешение');
    const target = instanceAt(
      hub, scenario, time, '2024-03-20T12:00:00', 1, false,
      fixedOptions({ gateAutoSwitch: gateUuid(gate) })
    );
    expect(target.ch.getValue()).toBe(true);    // разрешено, день -> вкл

    gateChar(gate).setValue(false);
    expect(target.ch.getValue()).toBe(false);   // запрет -> принудительно выкл
  });

  it('§14.2 переключение разрешения применяется независимо от allowManualControl', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const gate = addSwitch(hub, 2, true, 'Разрешение');
    const options = fixedOptions({ gateAutoSwitch: gateUuid(gate), allowManualControl: true });
    const target = instanceAt(hub, scenario, time, '2024-03-20T12:00:00', 1, false, options);
    expect(target.ch.getValue()).toBe(true);

    externalSet(scenario, target.ch, target.vars, options, false);
    expect(target.ch.getValue()).toBe(false);   // ручное выключение разрешено

    gateChar(gate).setValue(false);
    expect(target.ch.getValue()).toBe(false);   // принудительно выкл
    gateChar(gate).setValue(true);
    expect(target.ch.getValue()).toBe(true);    // включение разрешения вернуло расписание
  });

  it('§14.3 изменения посторонних выключателей игнорируются', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const gate = addSwitch(hub, 2, false, 'Выбранный');
    const stray = addSwitch(hub, 3, false, 'Посторонний');
    const target = instanceAt(
      hub, scenario, time, '2024-03-20T12:00:00', 1, true,
      fixedOptions({ gateAutoSwitch: gateUuid(gate) })
    );
    expect(target.ch.getValue()).toBe(false);   // запрет -> принудительно выкл

    gateChar(stray).setValue(true);             // посторонний не должен включать автоматику
    expect(target.ch.getValue()).toBe(false);
  });

  it('§14.4 выключатель не выбран — события выключателей не меняют состояние устройства', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const stray = addSwitch(hub, 2, false, 'Посторонний');
    const options = fixedOptions({ allowManualControl: true });
    const target = instanceAt(hub, scenario, time, '2024-03-20T12:00:00', 1, false, options);
    expect(target.ch.getValue()).toBe(true);

    externalSet(scenario, target.ch, target.vars, options, false);
    expect(target.ch.getValue()).toBe(false);   // ручное состояние держится

    gateChar(stray).setValue(true);
    expect(target.ch.getValue()).toBe(false);   // событие выключателя не применило расписание
  });

  it('§14.5 событие выбранного выключателя не вызывает цикла: одна запись на переключение', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const gate = addSwitch(hub, 2, false, 'Разрешение');
    const target = instanceAt(
      hub, scenario, time, '2024-03-20T12:00:00', 1, false,
      fixedOptions({ gateAutoSwitch: gateUuid(gate) })
    );
    expect(target.ch.getValue()).toBe(false);

    const writes = spyWrites(target.ch);
    gateChar(gate).setValue(true);
    expect(target.ch.getValue()).toBe(true);
    expect(writes).toHaveLength(1);
  });
});

describe('§15 Имя сервиса', () => {
  it('§15.1 changeServiceName = false — имя сервиса не меняется', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const target = instanceAt(
      hub, scenario, time, '2024-03-20T07:30:00', 1, false,
      fixedOptions({ changeServiceName: false }), 'Мой свет'
    );
    expect(target.service.getName()).toBe('Мой свет');
    time.advance('750m');   // 20:00 — смена день/ночь не должна трогать имя
    expect(target.service.getName()).toBe('Мой свет');
  });

  it('§15.2/§15.3 changeServiceName = true — «День»/«Ночь» по расписанию, имя обновляется задачей', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const target = instanceAt(
      hub, scenario, time, '2024-03-20T07:30:00', 1, false,
      fixedOptions({ changeServiceName: true }), 'Мой свет'
    );
    expect(target.service.getName()).toBe('Ночь');

    time.advance('30m');      // задача включения 08:00
    expect(target.service.getName()).toBe('День');

    time.advance('12h');      // задача отключения 20:00
    expect(target.service.getName()).toBe('Ночь');
  });

  it('§15.2 при «Днём выкл» и запрете автоматики имя отражает расписание, а не состояние', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const gate = addSwitch(hub, 2, false, 'Разрешение');
    const target = instanceAt(
      hub, scenario, time, '2024-03-20T12:00:00', 1, true,
      fixedOptions({
        changeServiceName: true,
        gateAutoSwitch: gateUuid(gate),
        gateBehavior: 'dayOff-blockOff',
      }), 'Мой свет'
    );
    expect(target.ch.getValue()).toBe(false);        // принудительно выкл
    expect(target.service.getName()).toBe('День');   // но по расписанию день
  });
});

describe('§16 Задачи расписания и запрет автоматики', () => {
  it('§16.1 задачи планируются ровно на моменты включения и отключения (секунды = 0)', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T07:30:00', 1, false, fixedOptions());
    expect(target.ch.getValue()).toBe(false);
    expect(activeMoments(cron)).toEqual([
      localMs(2024, 3, 20, 8, 0),
      localMs(2024, 3, 20, 20, 0),
    ]);
  });

  it('§16.2 задача включает устройство в свой момент (в т.ч. переход через полночь)', ({ hub, scenario, time }) => {
    hub.addRoom({ name: 'Комната' });
    const options = baseOptions({ fixedOnTime: '18:00', fixedOffTime: '06:00' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T17:00:00', 1, true, options);
    expect(target.ch.getValue()).toBe(false);   // ночь до 18:00

    time.advance('1h');       // 18:00 — задача включения
    expect(target.ch.getValue()).toBe(true);
    time.advance('359m');    // 23:59 — день продолжается
    expect(target.ch.getValue()).toBe(true);
    time.advance('181m');     // 03:00 — день после полуночи
    expect(target.ch.getValue()).toBe(true);
    time.advance('3h');       // 06:00 — задача отключения
    expect(target.ch.getValue()).toBe(false);
  });

  it('§16.3 при запрещённой автоматике задача срабатывает, но состояние не меняется', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    const gate = addSwitch(hub, 2, false, 'Разрешение');
    const target = instanceAt(
      hub, scenario, time, '2024-03-20T07:30:00', 1, false,
      fixedOptions({ gateAutoSwitch: gateUuid(gate) })
    );
    expect(target.ch.getValue()).toBe(false);    // принудительное выкл

    time.advance('30m');      // 08:00 — задача включения приходит, но автоматика запрещена
    expect(target.ch.getValue()).toBe(false);    // состояние осталось принудительным

    // Задача не исчезла, а перенеслась на следующий день — значит, она реально сработала.
    expect(activeMoments(cron)).toContain(localMs(2024, 3, 21, 8, 0));
  });

  it('§16.4 при неизменном расписании повторные вызовы не плодят дубли', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T07:30:00', 1, false, fixedOptions());
    const first = activeMoments(cron);

    boot(scenario, target.ch, target.vars, fixedOptions());   // повторный вызов с теми же опциями

    expect(activeMoments(cron)).toEqual(first);
    expect(activeMoments(cron)).toHaveLength(2);
  });

  it('§16.4 при изменении расписания старые задачи заменяются новыми', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    const target = instanceAt(hub, scenario, time, '2024-03-20T07:30:00', 1, false, fixedOptions());
    expect(activeMoments(cron)).toEqual([
      localMs(2024, 3, 20, 8, 0),
      localMs(2024, 3, 20, 20, 0),
    ]);

    // Изменение расписания — повторный вызов с новыми опциями на тех же variables.
    boot(scenario, target.ch, target.vars, baseOptions({ fixedOnTime: '09:00', fixedOffTime: '21:00' }));

    expect(activeMoments(cron)).toEqual([
      localMs(2024, 3, 20, 9, 0),
      localMs(2024, 3, 20, 21, 0),
    ]);
  });
});

describe('§17 Солнечные инварианты (без фиксированных времён)', () => {
  // Экватор, равноденствие 20.03.2024, старт — локальная полночь (SPEC §17).
  // Момент включения/отключения идентифицируется по сдвигу при изменении
  // sunriseOffset (SPEC §17 «Идентификация моментов»); порядок моментов
  // в пределах суток НЕ используется.
  const MIDNIGHT = '2024-03-20T00:00:00';

  it('§17.1 ровно два момента, разница между включением и отключением больше 6 часов', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    const pair = runPair(
      hub, scenario, time, cron, MIDNIGHT,
      1, equatorOptions(),
      2, equatorOptions({ sunriseOffset: 60 })
    );
    expect(pair.momentsA).toHaveLength(2);

    // Включение — сдвинувшийся на +60 момент, отключение — второй.
    const shift = identifyShift(pair.momentsA, pair.momentsB, 3600000);
    expect(shift).not.toBeNull();
    expect(Math.abs(shift.moved - shift.still)).toBeGreaterThan(6 * 3600000);
  });

  it('§17.1 через 1 час после запланированного включения — день, устройство включено', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    const pair = runPair(
      hub, scenario, time, cron, MIDNIGHT,
      1, equatorOptions(),
      2, equatorOptions({ sunriseOffset: 60 })
    );
    const shift = identifyShift(pair.momentsA, pair.momentsB, 3600000);
    expect(shift).not.toBeNull();

    time.advance(shift.moved - time.now() + 3600000);
    expect(pair.chA.getValue()).toBe(true);
  });

  it('§17.1 через 1 час после запланированного отключения — ночь, устройство выключено', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    const pair = runPair(
      hub, scenario, time, cron, MIDNIGHT,
      1, equatorOptions(),
      2, equatorOptions({ sunriseOffset: 60 })
    );
    const shift = identifyShift(pair.momentsA, pair.momentsB, 3600000);
    expect(shift).not.toBeNull();

    time.advance(shift.still - time.now() + 3600000);
    expect(pair.chA.getValue()).toBe(false);
  });

  it('§17.2 sunriseOffset = 120 сдвигает включение ровно на 120 минут, отключение не меняется', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    const pair = runPair(
      hub, scenario, time, cron, MIDNIGHT,
      1, equatorOptions(),
      2, equatorOptions({ sunriseOffset: 120 })
    );
    expect(pair.momentsA).toHaveLength(2);
    expect(pair.momentsB).toHaveLength(2);

    // Сдвинувшийся момент — включение; второй (без сдвига) — отключение.
    const shift = identifyShift(pair.momentsA, pair.momentsB, 120 * 60000);
    expect(shift).not.toBeNull();
    expect(shift.movedTo - shift.moved).toBe(120 * 60000);
    expect(pair.momentsB).toContain(shift.still);   // отключение не изменилось
  });

  it('§17.2 через 1 час после смещённого момента включения — день, устройство включено', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    const pair = runPair(
      hub, scenario, time, cron, MIDNIGHT,
      1, equatorOptions(),
      2, equatorOptions({ sunriseOffset: 120 })
    );
    const shift = identifyShift(pair.momentsA, pair.momentsB, 120 * 60000);
    expect(shift).not.toBeNull();

    // Смещённое включение принадлежит прогону B — проверяем его устройство.
    time.advance(shift.movedTo - time.now() + 3600000);
    expect(pair.chB.getValue()).toBe(true);
  });

  it('§17.3 useCivilTwilight сдвигает задачу включения раньше, а отключения — позже', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    time.set(MIDNIGHT);

    // Базовые моменты: включение/отключение — по сдвигу sunriseOffset.
    const baseAcc = addSwitch(hub, 1, false, 'База');
    const base = newScheduleMoments(scenario, targetChar(baseAcc), equatorOptions(), cron);
    const baseProbeAcc = addSwitch(hub, 2, false, 'База + смещение');
    const baseProbe = newScheduleMoments(
      scenario, targetChar(baseProbeAcc), equatorOptions({ sunriseOffset: 60 }), cron
    );
    const baseIds = identifyShift(base, baseProbe, 3600000);
    expect(baseIds).not.toBeNull();

    // То же для сумерек: включение/отключение определяются сдвигом, не порядком.
    const twilightAcc = addSwitch(hub, 3, false, 'Сумерки');
    const twilight = newScheduleMoments(
      scenario, targetChar(twilightAcc), equatorOptions({ useCivilTwilight: true }), cron
    );
    const twilightProbeAcc = addSwitch(hub, 4, false, 'Сумерки + смещение');
    const twilightProbe = newScheduleMoments(
      scenario, targetChar(twilightProbeAcc),
      equatorOptions({ useCivilTwilight: true, sunriseOffset: 60 }), cron
    );
    const twilightIds = identifyShift(twilight, twilightProbe, 3600000);
    expect(twilightIds).not.toBeNull();

    // Сравнение по времени суток (по модулю суток): включение раньше
    // (эквивалент отрицательного сдвига), отключение позже. Абсолютные моменты
    // могут относиться к разным датам при переходе через полночь.
    expect(clockDeltaMinutes(baseIds.moved, twilightIds.moved)).toBeGreaterThan(720);

    const offDelta = clockDeltaMinutes(baseIds.still, twilightIds.still);
    expect(offDelta).toBeGreaterThan(0);
    expect(offDelta).toBeLessThan(720);
  });

  it('§17.4 sunriseOffset = +60 сдвигает включение ровно на 60 минут позже, отключение не меняется', ({ hub, scenario, time, cron }) => {
    hub.addRoom({ name: 'Комната' });
    time.set(MIDNIGHT);
    const baseAcc = addSwitch(hub, 1, false, 'База');
    const base = newScheduleMoments(scenario, targetChar(baseAcc), equatorOptions(), cron);

    const shiftedAcc = addSwitch(hub, 2, false, 'Сдвиг');
    const shifted = newScheduleMoments(
      scenario, targetChar(shiftedAcc), equatorOptions({ sunriseOffset: 60 }), cron
    );

    const shift = identifyShift(base, shifted, 3600000);
    expect(shift).not.toBeNull();
    expect(shift.movedTo - shift.moved).toBe(60 * 60 * 1000);
    expect(shifted).toContain(shift.still);   // отключение не изменилось
  });
});
