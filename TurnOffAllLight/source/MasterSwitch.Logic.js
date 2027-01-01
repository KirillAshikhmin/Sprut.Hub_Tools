// Выносим название и описание в переменные для использования в info и options
let scenarioName = {
  ru: "Мастер-выключатель",
  en: "Master switch"
};

let scenarioDescription = {
  ru: "Подключает мастер-выключатель к кнопке, выключателю, датчику, счётчику импульсов или охране. Сначала установите глобальный сценарий MasterSwitch.json версии 2.1. «Не дома» выключает устройства, «Дома» и «Снято с охраны» отменяют ожидание и при включённом возврате восстанавливают прежние значения.",
  en: "Connect a button, switch, sensor, pulse meter or security system to the master switch. Install MasterSwitch.json v2.1 first. Away turns devices off. Home and Disarmed cancel pending actions and optionally restore prior values."
};

/*
 * info - Обязательное поле, описывающее сценарий.
 * Считывается хабом в момент загрузки или сохранения сценария.
 * В коде обращаться к этому объекту запрещено, считать данные с него тоже не получится.
 * Необходимо использовать только значения, которые приходят в функции compute или trigger.
 */
info = {
  name: scenarioName.ru, // Название сценария
  description: scenarioDescription.ru, // Описание функционала сценария
  version: "2.1", // Номер версии сценария
  author: "@BOOMikru", // Автор сценария
  onStart: false, // Не запускать при старте хаба
  sourceServices: [HS.Switch, HS.StatelessProgrammableSwitch, HS.C_PulseMeter, HS.ContactSensor, HS.SecuritySystem], // Список устройств, на изменение характеристик которых будет реагировать сценарий
  sourceCharacteristics: [HC.On, HC.ProgrammableSwitchEvent, HC.C_PulseCount, HC.ContactSensorState, HC.SecuritySystemTargetState], // Список характеристик, на изменение которых будет реагировать сценарий

  // Опции для сценария. Отображаются в интерфейсе хаба в настройках логики для каждого устройства.
  // У каждого устройства опции индивидуальные.
  options: {
    desc: {
      name: {
        en: "DESCRIPTION",
        ru: "ОПИСАНИЕ"
      },
      desc: scenarioDescription,
      type: "String",
      value: "",
      formType: "status"
    },

    // Реагировать на одиночное нажатие кнопки
    singlePress: {
      type: "Boolean",
      value: false,
      name: { ru: "Одиночное нажатие", en: "Single press" },
      desc: { ru: "Реагировать на одиночное нажатие кнопки", en: "React to single button press" }
    },

    // Реагировать на двойное нажатие кнопки
    doublePress: {
      type: "Boolean",
      value: false,
      name: { ru: "Двойное нажатие", en: "Double press" },
      desc: { ru: "Реагировать на двойное нажатие кнопки", en: "React to double button press" }
    },

    // Реагировать на долгое нажатие кнопки
    longPress: {
      type: "Boolean",
      value: false,
      name: { ru: "Долгое нажатие", en: "Long press" },
      desc: { ru: "Реагировать на долгое нажатие кнопки", en: "React to long button press" }
    },

    // Отключать лампочки
    lightbulbs: {
      type: "Boolean",
      value: true,
      name: { ru: "Отключать лампочки", en: "Turn off lightbulbs" }
    },

    // Отключать выключатели
    switches: {
      type: "Boolean",
      value: true,
      name: { ru: "Отключать выключатели", en: "Turn off switches" }
    },

    // Отключать розетки
    outlets: {
      type: "Boolean",
      value: false,
      name: { ru: "Отключать розетки", en: "Turn off outlets" }
    },

    // Отключать скрытые устройства
    hidden: {
      type: "Boolean",
      value: false,
      name: { ru: "Отключать скрытые устройства", en: "Turn off hidden devices" }
    },

    // Подтверждать отключение
    confirmTurnOff: {
      type: "Boolean",
      value: false,
      name: { ru: "Подтверждать отключение", en: "Confirm turn off" },
      desc: { ru: "Только для кнопок. После выбранного нажатия подтвердите выключение любым нажатием в течение 10 секунд.", en: "Buttons only. Confirm with any second press within 10 seconds." }
    },

    // Задержка отключения
    turnOffDelay: {
      type: "Integer",
      value: 0,
      minValue: 0,
      maxValue: 3600,
      step: 1,
      name: { ru: "Задержка отключения (сек)", en: "Turn off delay (sec)" },
      desc: { ru: "Сколько секунд ждать до выключения. Повторное срабатывание отменяет ожидание. Для охраны отменой служит возвращение домой или снятие с охраны.", en: "Seconds before turning off. Trigger again to cancel, or select Home or Disarmed on the security system." }
    },

    // Включать обратно отключённые устройства
    turnBackOn: {
      type: "Boolean",
      value: false,
      name: { ru: "Возвращать прежние значения", en: "Restore previous values" },
      desc: { ru: "Повторное срабатывание или снятие с охраны возвращает прежние значения. Ворота останутся закрытыми. Автоматического включения нет.", en: "Trigger again or disarm to restore prior values. Garage doors stay closed. No automatic turn-on." }
    },

    // Время включения обратно
    turnBackOnTime: {
      type: "Integer",
      value: 5,
      minValue: 5,
      maxValue: 3600,
      step: 1,
      name: { ru: "Окно возврата (сек)", en: "Restore window (sec)" },
      desc: { ru: "Сколько секунд после последнего выключения можно вернуть устройства. Возврат доступен и в процессе выключения.", en: "Seconds to allow a restore after the last device turns off. Restore is also available during shutdown." }
    },

    // Выбор комнаты для выключения
    roomName: {
      type: "String",
      value: "",
      formType: "list",
      values: getRoomsList(),
      name: { ru: "🏠 Комната", en: "🏠 Room" },
      desc: { ru: "Выберите комнату для выключения устройств.", en: "Select room for turning off devices." }
    },

    // Исключения комнат
    excludeRoomsNames: {
      type: "String",
      value: "",
      maxLength: 500,
      name: { ru: "Комнаты исключения", en: "Exclude rooms" },
      desc: { ru: "Названия комнат через запятую, где не надо выключать устройства", en: "Room names separated by commas where devices should not be turned off" }
    },

    // Исключения аксессуаров и сервисов
    excludeAccessoriesId: {
      type: "String",
      value: "",
      maxLength: 500,
      name: { ru: "Устройства исключения", en: "Exclude accessories" },
      desc: { ru: "ID через запятую. 130 исключает всё устройство, 188.15 — только канал 15. Явное добавление в «Выключить также» имеет приоритет.", en: "Comma-separated IDs. 130 excludes a device, 188.15 excludes channel 15. Explicit additions take priority." }
    },

    // Дополнительные устройства для отключения
    additionalDevices: {
      type: "String",
      value: "",
      maxLength: 500,
      name: { ru: "Выключить также", en: "Additional devices" },
      desc: { ru: "ID устройств и каналов через запятую, например 200, 300.5. Действует независимо от фильтров комнат, типов и исключений. Поддерживает задержку.", en: "Comma-separated IDs, e.g. 200, 300.5. Overrides room, type and exclusion filters. Delays still apply." }
    },

    // Интервал выключения устройств
    interval: {
      type: "Integer",
      value: 0,
      minValue: 0,
      maxValue: 60000,
      step: 100,
      name: { ru: "Выключать по очереди", en: "Turn off sequentially" },
      desc: { ru: "Интервал выключения устройств в миллисекундах (0 = одновременно, >0 = по очереди с указанной задержкой)", en: "Device turn-off interval in milliseconds (0 = simultaneously, >0 = sequentially with specified delay)" }
    },

    // Порядок выключения
    turnOffOrder: {
      type: "String",
      value: "",
      maxLength: 500,
      name: { ru: "Порядок выключения", en: "Turn off order" },
      desc: { ru: "При ненулевом интервале сначала выключить эти устройства или каналы. Укажите ID через запятую, например 42, 123.15.", en: "When the interval is positive, turn these devices or services off first. Enter comma-separated IDs, e.g. 42, 123.15." }
    },

    // Повторять выключение
    verifyTurnOff: {
      type: "Boolean",
      value: true,
      name: { ru: "Повторять выключение", en: "Repeat turn off" },
      desc: { ru: "Повторять выключение через 5 секунд при необходимости", en: "Repeat turn off after 5 seconds if necessary" }
    },

    // Не отключать сразу
    delayedDevices: {
      type: "String",
      value: "",
      maxLength: 500,
      name: { ru: "Не отключать сразу", en: "Delayed devices" },
      desc: { ru: "ID через запятую, например 42, 123.15. Эти устройства выключатся после основной группы, в том числе если добавлены явно. При нулевой задержке список игнорируется.", en: "Comma-separated IDs, e.g. 42, 123.15. Delays even explicitly added devices. Ignored when delay is zero." }
    },

    // Отключить через
    delayedTurnOffTime: {
      type: "Integer",
      value: 0,
      minValue: 0,
      maxValue: 300000,
      step: 1000,
      name: { ru: "Отключить через (мс)", en: "Turn off after (ms)" },
      desc: { ru: "Время в миллисекундах, через которое выключить устройства из поля выше (0 = не использовать отложенное выключение)", en: "Time in milliseconds after which to turn off devices from the field above (0 = do not use delayed turn off)" }
    },

    // Отладка
    debug: {
      type: "Boolean",
      value: false,
      name: { ru: "Отладка", en: "Debug" },
      desc: { ru: "Активация дополнительного логгирования для отладки", en: "Enable additional logging for debugging" }
    }
  },

  variables: {
    // Переменные для хранения состояния (при необходимости)
  }
}


function trigger(source, value, variables, options, context) {
  const service = source.getService();
  const type = service.getType();
  const characteristic = source.getType();
  const serviceId = service.getUUID();
  const scenarioId = "scenario-" + serviceId;
  const security = type === HS.SecuritySystem && characteristic === HC.SecuritySystemTargetState;
  const cancel = security && (value === 0 || value === 3);
  const button = type === HS.StatelessProgrammableSwitch && characteristic === HC.ProgrammableSwitchEvent;
  const confirm = button && options.confirmTurnOff === true;

  // Тип первого нажатия выбирает пользователь. В открытом окне подойдёт любое из трёх.
  const selectedPress = button && ((value === 0 && options.singlePress) ||
    (value === 1 && options.doublePress) || (value === 2 && options.longPress));
  const possibleConfirmation = confirm && (value === 0 || value === 1 || value === 2);
  const shouldStart = selectedPress ||
    (type === HS.Switch && characteristic === HC.On && value === true) ||
    (type === HS.C_PulseMeter && characteristic === HC.C_PulseCount && value > 0) ||
    (type === HS.ContactSensor && characteristic === HC.ContactSensorState && value === 1) ||
    (security && value === 1);
  if (!shouldStart && !cancel && !possibleConfirmation) return;

  // Версия 1.0 воспринимает даже forceCancel как обычную команду выключения.
  if (typeof global.masterSwitch !== "function" || typeof global.masterSwitchStatus !== "function" ||
      typeof global.masterSwitchCancel !== "function") {
    console.error("Мастер-выключатель. Установите глобальный сценарий MasterSwitch.json версии 2.1");
    return;
  }

  try {
    const phase = global.masterSwitchStatus(scenarioId);
    if (!shouldStart && !cancel && phase !== "confirm") return;
    if (options.debug) console.info("Мастер-выключатель " + scenarioId + ", событие " + value + ", этап " + phase);

    // Постановка на охрану — однонаправленная команда. Повтор не отменяет уход
    // и не восстанавливает свет. Ночной режим отфильтрован выше.
    if (security && !cancel && phase !== "idle") return;
    if (options.turnBackOn && (!security || cancel) &&
        typeof global.masterSwitchTurnBackOn === "function" &&
        global.masterSwitchTurnBackOn(scenarioId, options.debug)) return;

    if (!security && options.turnBackOn && phase === "running") {
      // В очереди пока только отложенные устройства. Возвращать ещё нечего.
      global.masterSwitchCancel(scenarioId);
      return;
    }
    if (cancel) {
      global.masterSwitch({ scenarioId: scenarioId, forceCancel: true, debug: options.debug });
      return;
    }

    const room = typeof options.roomName === "string" ? options.roomName.trim() : "";
    global.masterSwitch({
      scenarioId: scenarioId,
      triggerServiceId: serviceId,
      rooms: room ? [room] : [],
      excludeRooms: parseStringToArray(options.excludeRoomsNames),
      excludeAccessories: parseStringToArray(options.excludeAccessoriesId),
      additionalDevices: parseStringToArray(options.additionalDevices),
      lightbulbs: options.lightbulbs,
      switches: options.switches,
      outlets: options.outlets,
      hidden: options.hidden,
      interval: timeOption(options.interval, 0, 60000, "interval"),
      turnOffOrder: parseStringToArray(options.turnOffOrder),
      verifyTurnOff: options.verifyTurnOff,
      delayedDevices: parseStringToArray(options.delayedDevices),
      delayedTurnOffTime: timeOption(options.delayedTurnOffTime, 0, 300000, "delayedTurnOffTime"),
      confirmTurnOff: confirm,
      turnOffDelay: timeOption(options.turnOffDelay, 0, 3600, "turnOffDelay"),
      turnBackOn: options.turnBackOn,
      turnBackOnTime: timeOption(options.turnBackOnTime, 5, 3600, "turnBackOnTime"),
      forceCancel: false,
      debug: options.debug
    });
  } catch (error) {
    console.error("Мастер-выключатель. Ошибка вызова глобального сценария — " + error.message);
  }
}

function timeOption(value, min, max, name) {
  if (value === undefined) return min;
  if (typeof value === "number" && value >= min && value <= max) return value;
  console.warn("Мастер-выключатель. Некорректный " + name + ", используется " + min);
  return min;
}

/**
 * Парсит строку в массив, удаляя пустые элементы и дубликаты
 * @param {string} str - Строка для парсинга
 * @returns {Array} Массив элементов
 */
function parseStringToArray(str) {
  if (!str || typeof str !== 'string' || !str.trim()) {
    return [];
  }

  var items = str.split(',').map(function (item) {
    return item.trim();
  }).filter(function (item) {
    return item.length > 0; // Удаляем пустые элементы
  });

  // Удаляем дубликаты
  return items.filter(function (item, index) {
    return items.indexOf(item) === index;
  });
}

function getRoomsList() {
  let roomsList = [];
  roomsList.push({ name: { ru: "🏠 Весь дом", en: "🏠 Whole house" }, value: "" });

  const rooms = Hub.getRooms();
  rooms.forEach(room => {
    roomsList.push({
      name: { ru: room.getName(), en: room.getName() },
      value: room.getName()
    });
  });

  return roomsList;
}
