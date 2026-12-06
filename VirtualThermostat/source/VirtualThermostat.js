let servicesList = getServicesByServiceAndCharacteristicType([HS.Switch, HS.Outlet], [HC.On]);
let sensorsServicesList = getServicesByServiceAndCharacteristicType([HS.TemperatureSensor, HS.Thermostat, HS.HeaterCooler], [HC.CurrentTemperature]);

// Общее описание для карточки сценария и настроек.
let scenarioDescription = {
    ru: "Управляет реле нагрева, охлаждения и тёплого пола через Thermostat или HeaterCooler. Может брать температуру с внешнего датчика и рассчитывать текущий режим либо следовать состоянию комнатного термостата. Пол работает вместе с нагревом или по часовому расписанию. «Комфортный пол» прогревает его и после достижения целевой температуры. Поддерживает нагрев, охлаждение, автоматический режим и выключение. При наличии C_FanSpeed регулирует скорость вентилятора по разнице температур.",
    en: "Controls heating, cooling and floor heating relays through a Thermostat or HeaterCooler. It can use an external temperature sensor and calculate the current state, or follow the room thermostat's own state. The floor runs alongside heating or on an hourly schedule. Comfort floor can warm it after the target temperature is reached. Supports Heat, Cool, Auto and Off modes. Adjusts fan speed to the temperature difference when C_FanSpeed is available."
};

info = {
    name: "🌡️ Виртуальный термостат",
    description: scenarioDescription.ru,
    version: "4.0",
    author: "@BOOMikru",
    onStart: true,

    sourceServices: [HS.Thermostat, HS.HeaterCooler],
    sourceCharacteristics: [HC.CurrentHeatingCoolingState, HC.TargetHeatingCoolingState, HC.Active, HC.CurrentHeaterCoolerState, HC.TargetHeaterCoolerState, HC.CurrentTemperature, HC.TargetTemperature, HC.HeatingThresholdTemperature, HC.CoolingThresholdTemperature, HC.C_FanSpeed],

    options: {
        desc: {
            name: {
                en: "  DESCRIPTION",
                ru: "  ОПИСАНИЕ"
            },
            desc: scenarioDescription,
            type: "String",
            value: "",
            formType: "status"
        },
        sensor: {
            name: {
                en: "Temperature sensor",
                ru: "Датчик температуры"
            },
            desc: {
                ru: "Выберите внешний датчик температуры. Его показания будут записываться на термостат. Оставьте поле пустым, чтобы использовать собственную температуру Thermostat или HeaterCooler.",
                en: "Select an external temperature sensor to copy its readings to the thermostat. Leave this empty to use the Thermostat or HeaterCooler's own temperature."
            },
            type: "String",
            value: "",
            formType: "list",
            values: sensorsServicesList
        },
        heatingRelay: {
            name: {
                en: "Heating relay",
                ru: "Реле нагрева"
            },
            desc: {
                ru: "Выберите выключатель или розетку для нагрева. Реле включается, когда термостат запрашивает нагрев.",
                en: "Select a switch or outlet for heating. The relay turns on when the thermostat requests heat."
            },
            type: "String",
            value: "",
            formType: "list",
            values: servicesList
        },
        heatingRelay2: {
            name: { ru: "Реле нагрева 2", en: "Heating relay 2" },
            desc: {
                ru: "Дополнительное реле нагрева. Получает команды вместе со всей группой и использует её инверсию. Первое поле можно оставить пустым.",
                en: "Additional heating relay. Follows the group commands and inversion setting. The first relay field can be empty."
            },
            type: "String",
            value: "",
            formType: "list",
            values: servicesList
        },
        heatingRelay3: {
            name: { ru: "Реле нагрева 3", en: "Heating relay 3" },
            desc: {
                ru: "Дополнительное реле нагрева. Получает команды вместе со всей группой и использует её инверсию. Первое поле можно оставить пустым.",
                en: "Additional heating relay. Follows the group commands and inversion setting. The first relay field can be empty."
            },
            type: "String",
            value: "",
            formType: "list",
            values: servicesList
        },
        heatingRelay4: {
            name: { ru: "Реле нагрева 4", en: "Heating relay 4" },
            desc: {
                ru: "Дополнительное реле нагрева. Получает команды вместе со всей группой и использует её инверсию. Первое поле можно оставить пустым.",
                en: "Additional heating relay. Follows the group commands and inversion setting. The first relay field can be empty."
            },
            type: "String",
            value: "",
            formType: "list",
            values: servicesList
        },
        heatingRelay5: {
            name: { ru: "Реле нагрева 5", en: "Heating relay 5" },
            desc: {
                ru: "Дополнительное реле нагрева. Получает команды вместе со всей группой и использует её инверсию. Первое поле можно оставить пустым.",
                en: "Additional heating relay. Follows the group commands and inversion setting. The first relay field can be empty."
            },
            type: "String",
            value: "",
            formType: "list",
            values: servicesList
        },
        heatingRelayInvert: {
            name: {
                en: "    Invert heating relay",
                ru: "    Инвертировать реле нагрева"
            },
            desc: {
                ru: "Все выбранные реле нагрева выключаются при запросе нагрева и включаются, когда нагрев не нужен. Подходит, например, для сервоприводов, открытых без питания. Действует при обычной работе и отказе датчика. При отключении термостата варианты «Нагрев» и «Охлаждение» учитывают инверсию, а «Отключить все реле» и «Включить все реле» задают физическое состояние.",
                en: "All selected heating relays turn off when heat is requested and on when it is no longer needed. Use this, for example, with actuators that open without power. Applies during normal operation and sensor failure. The Heat and Cool off behaviors respect inversion; Turn off all relays and Turn on all relays set the physical state."
            },
            type: "Boolean",
            value: false
        },
        floorHeatingRelay: {
            name: {
                en: "Floor heating relay",
                ru: "Реле тёплого пола"
            },
            desc: {
                ru: "Выберите отдельный выключатель или розетку для тёплого пола. Основное реле нагрева можно не выбирать. Инверсия пола настраивается отдельно.",
                en: "Select a separate switch or outlet for floor heating. The main heating relay is optional. Floor relay inversion has its own setting."
            },
            type: "String",
            value: "",
            formType: "list",
            values: servicesList
        },
        floorHeatingRelay2: {
            name: { ru: "Реле тёплого пола 2", en: "Floor heating relay 2" },
            desc: {
                ru: "Дополнительное реле тёплого пола. Получает команды вместе со всей группой и использует её инверсию. Первое поле можно оставить пустым.",
                en: "Additional floor heating relay. Follows the group commands and inversion setting. The first relay field can be empty."
            },
            type: "String",
            value: "",
            formType: "list",
            values: servicesList
        },
        floorHeatingRelay3: {
            name: { ru: "Реле тёплого пола 3", en: "Floor heating relay 3" },
            desc: {
                ru: "Дополнительное реле тёплого пола. Получает команды вместе со всей группой и использует её инверсию. Первое поле можно оставить пустым.",
                en: "Additional floor heating relay. Follows the group commands and inversion setting. The first relay field can be empty."
            },
            type: "String",
            value: "",
            formType: "list",
            values: servicesList
        },
        floorHeatingRelay4: {
            name: { ru: "Реле тёплого пола 4", en: "Floor heating relay 4" },
            desc: {
                ru: "Дополнительное реле тёплого пола. Получает команды вместе со всей группой и использует её инверсию. Первое поле можно оставить пустым.",
                en: "Additional floor heating relay. Follows the group commands and inversion setting. The first relay field can be empty."
            },
            type: "String",
            value: "",
            formType: "list",
            values: servicesList
        },
        floorHeatingRelay5: {
            name: { ru: "Реле тёплого пола 5", en: "Floor heating relay 5" },
            desc: {
                ru: "Дополнительное реле тёплого пола. Получает команды вместе со всей группой и использует её инверсию. Первое поле можно оставить пустым.",
                en: "Additional floor heating relay. Follows the group commands and inversion setting. The first relay field can be empty."
            },
            type: "String",
            value: "",
            formType: "list",
            values: servicesList
        },
        floorHeatingRelayInvert: {
            name: {
                en: "    Invert floor heating relay",
                ru: "    Инвертировать реле тёплого пола"
            },
            desc: {
                ru: "Все выбранные реле пола выключаются при запросе прогрева и включаются, когда прогрев не нужен. Действует при обычном и комфортном прогреве, при отказе датчика и для вариантов «Нагрев» и «Охлаждение» при отключении термостата. Варианты «Отключить все реле» и «Включить все реле» задают физическое состояние без инверсии.",
                en: "All selected floor relays turn off when floor heating is requested and on when it is no longer needed. Applies to regular and comfort heating, sensor failure, and the Heat and Cool off behaviors. Turn off all relays and Turn on all relays set the physical state without inversion."
            },
            type: "Boolean",
            value: false
        },
        floorHeatingMode: {
            name: {
                en: "Floor heating operation",
                ru: "Принцип работы тёплого пола"
            },
            desc: {
                ru: "По умолчанию пол работает всё время, пока термостат запрашивает нагрев. В режимах по времени прогрев разрешён в первые 15, 40 или 45 минут каждого часа по часам хаба, также только при запросе нагрева. Повторные события не начинают интервал заново. При охлаждении пол выключен. Настройки отключения термостата и отказа датчика имеют приоритет над расписанием.",
                en: "By default the floor runs whenever the thermostat requests heat. Timed modes allow heating during the first 15, 40 or 45 minutes of each hour on the hub clock, while heat is requested. Events do not restart the window. The floor is off during cooling. Thermostat off and sensor failure settings override the schedule."
            },
            type: "Integer",
            value: 0,
            formType: "list",
            values: [
                { value: 0, name: { en: "Alongside heating", ru: "Параллельно нагреву" } },
                { value: 15, name: { en: "15 minutes per hour", ru: "15 минут в час" } },
                { value: 40, name: { en: "40 minutes per hour", ru: "40 минут в час" } },
                { value: 45, name: { en: "45 minutes per hour", ru: "45 минут в час" } }
            ]
        },
        comfortFloor: {
            name: {
                en: "Comfort floor",
                ru: "Комфортный пол"
            },
            desc: {
                ru: "Прогревать пол в начале каждого часа от 5 до 30 минут, даже после достижения цели. По умолчанию выключено. Прогрев прекращается при превышении цели на значение опции «Максимум выше цели для комфортного пола»; также запрещён при охлаждении и в пассивных режимах. HeaterCooler использует Порог нагрева. Thermostat использует Целевую температуру, а в Авто с двумя заданными порогами использует Порог нагрева. Комфортный и основной интервалы начинаются вместе, их длительности не складываются.",
                en: "Warm the floor for 5 to 30 minutes at the start of each hour, even after the target is reached. Disabled by default. Comfort heating stops when the target is exceeded by the value of the \"Max above target for comfort floor\" option and is disabled during cooling and in passive modes. HeaterCooler uses the heating threshold. Thermostat uses the target temperature, or the heating threshold in Auto when both thresholds are set. Comfort and regular windows start together; their durations do not add up."
            },
            type: "Integer",
            value: 0,
            formType: "list",
            values: [
                { value: 0, name: { en: "Off", ru: "Выключено" } },
                { value: 5, name: { en: "5 minutes per hour", ru: "5 минут в час" } },
                { value: 10, name: { en: "10 minutes per hour", ru: "10 минут в час" } },
                { value: 15, name: { en: "15 minutes per hour", ru: "15 минут в час" } },
                { value: 20, name: { en: "20 minutes per hour", ru: "20 минут в час" } },
                { value: 25, name: { en: "25 minutes per hour", ru: "25 минут в час" } },
                { value: 30, name: { en: "30 minutes per hour", ru: "30 минут в час" } }
            ]
        },
        comfortFloorMaxDelta: {
            name: {
                en: "Max above target for comfort floor (°C)",
                ru: "Максимум выше цели для комфортного пола (°C)"
            },
            desc: {
                ru: "Комфортный прогрев пола выполняется, пока температура ниже целевой плюс это значение. Дробные значения допускаются. По умолчанию 3 °C.",
                en: "Comfort floor heating runs while the temperature is below the target plus this value. Fractional values are allowed. Default 3 °C."
            },
            type: "Double",
            value: 3,
            minValue: 0,
            maxValue: 30,
            minStep: 0.1
        },
        coolingRelay: {
            name: {
                en: "Cooling relay",
                ru: "Реле охлаждения"
            },
            desc: {
                ru: "Выберите выключатель или розетку для охлаждения. Реле включается, когда термостат запрашивает охлаждение.",
                en: "Select a switch or outlet for cooling. The relay turns on when the thermostat requests cooling."
            },
            type: "String",
            value: "",
            formType: "list",
            values: servicesList
        },
        coolingRelay2: {
            name: { ru: "Реле охлаждения 2", en: "Cooling relay 2" },
            desc: {
                ru: "Дополнительное реле охлаждения. Получает команды вместе со всей группой и использует её инверсию. Первое поле можно оставить пустым.",
                en: "Additional cooling relay. Follows the group commands and inversion setting. The first relay field can be empty."
            },
            type: "String",
            value: "",
            formType: "list",
            values: servicesList
        },
        coolingRelay3: {
            name: { ru: "Реле охлаждения 3", en: "Cooling relay 3" },
            desc: {
                ru: "Дополнительное реле охлаждения. Получает команды вместе со всей группой и использует её инверсию. Первое поле можно оставить пустым.",
                en: "Additional cooling relay. Follows the group commands and inversion setting. The first relay field can be empty."
            },
            type: "String",
            value: "",
            formType: "list",
            values: servicesList
        },
        coolingRelay4: {
            name: { ru: "Реле охлаждения 4", en: "Cooling relay 4" },
            desc: {
                ru: "Дополнительное реле охлаждения. Получает команды вместе со всей группой и использует её инверсию. Первое поле можно оставить пустым.",
                en: "Additional cooling relay. Follows the group commands and inversion setting. The first relay field can be empty."
            },
            type: "String",
            value: "",
            formType: "list",
            values: servicesList
        },
        coolingRelay5: {
            name: { ru: "Реле охлаждения 5", en: "Cooling relay 5" },
            desc: {
                ru: "Дополнительное реле охлаждения. Получает команды вместе со всей группой и использует её инверсию. Первое поле можно оставить пустым.",
                en: "Additional cooling relay. Follows the group commands and inversion setting. The first relay field can be empty."
            },
            type: "String",
            value: "",
            formType: "list",
            values: servicesList
        },
        coolingRelayInvert: {
            name: {
                en: "    Invert cooling relay",
                ru: "    Инвертировать реле охлаждения"
            },
            desc: {
                ru: "Все выбранные реле охлаждения выключаются при запросе охлаждения и включаются, когда охлаждение не нужно. Правила инверсии такие же, как для группы нагрева.",
                en: "All selected cooling relays turn off when cooling is requested and on when it is no longer needed. Follows the same inversion rules as the heating group."
            },
            type: "Boolean",
            value: false
        },
        thermostatLogic: {
            name: {
                en: "  THERMOSTAT LOGIC",
                ru: "  ЛОГИКА ТЕРМОСТАТА"
            },
            type: "String",
            value: "",
            formType: "status"
        },
        emulateThermostat: {
            name: {
                en: "Emulate plain thermostat",
                ru: "Эмуляция обычного термостата"
            },
            desc: {
                ru: "Сценарий рассчитывает текущий режим по выбранному режиму и температурам. Thermostat использует Целевую температуру, в Авто с двумя заданными порогами использует Пороги нагрева и охлаждения. HeaterCooler использует свои пороги и состояния 0/1/2/3; для Авто нужны оба порога. При включённой эмуляции базовый сценарий «Обычный термостат» не нужен. Оставьте эмуляцию выключенной, если текущий режим определяет само устройство. Целевая влажность не поддерживается.",
                en: "Calculates the current state from the selected mode and temperatures. Thermostat uses the target temperature, or both heating and cooling thresholds in Auto when available. HeaterCooler uses its own thresholds and states 0/1/2/3; Auto requires both thresholds. With emulation enabled, the built-in Plain thermostat scenario is unnecessary. Leave emulation off when the device determines its own current state. Target humidity is not supported."
            },
            type: "Boolean",
            value: false
        },
        hysteresis: {
            name: {
                en: "Hysteresis (°C)",
                ru: "Гистерезис (°C)"
            },
            desc: {
                ru: "Разница температур для повторного включения нагрева или охлаждения при эмуляции. Например, при цели 22 °C и гистерезисе 0.5 °C нагрев включается при 21.5 °C и выключается при 22 °C. Охлаждение работает симметрично. По умолчанию 0.5 °C.",
                en: "Temperature difference needed to restart heating or cooling during emulation. With a 22 °C target and 0.5 °C hysteresis, heating starts at 21.5 °C and stops at 22 °C. Cooling follows the opposite pattern. Default 0.5 °C."
            },
            type: "Double",
            value: 0.5,
            minValue: 0.0,
            maxValue: 5.0,
            minStep: 0.1
        },
        off: {
            name: {
                en: "  THERMOSTAT OFF",
                ru: "  ОТКЛЮЧЕНИЕ ТЕРМОСТАТА"
            },
            type: "String",
            value: "",
            formType: "status"
        },
        offBehavior: {
            name: {
                en: "Thermostat off behavior",
                ru: "Поведение при отключении термостата"
            },
            desc: {
                ru: "Действие при переходе Thermostat в Выключено, Вентилятор или Осушитель, а также при выключении HeaterCooler. Применяется один раз. Затем реле доступны для ручного управления до возврата в активный режим.\n• «Отключить все реле»: физически выключить выбранные реле без учёта инверсии. По умолчанию.\n• «Включить все реле»: физически включить выбранные реле без учёта инверсии.\n• «Нагрев»: включить нагрев и пол, выключить охлаждение с учётом инверсии каждого реле.\n• «Охлаждение»: включить охлаждение, выключить нагрев и пол с учётом инверсии каждого реле.",
                en: "Action when Thermostat enters Off, Fan or Dry mode, or HeaterCooler is turned off. Applied once. The relays can then be controlled manually until an active mode resumes.\n• Turn off all relays: physically turn off selected relays, ignoring inversion. Default.\n• Turn on all relays: physically turn on selected relays, ignoring inversion.\n• Heat: turn heating and floor on, cooling off, respecting each relay's inversion.\n• Cool: turn cooling on, heating and floor off, respecting each relay's inversion."
            },
            type: "Integer",
            value: 0,
            formType: "list",
            values: [
                { value: 0, name: { en: "Turn off all relays", ru: "Отключить все реле" } },
                { value: 1, name: { en: "Turn on all relays", ru: "Включить все реле" } },
                { value: 2, name: { en: "Heat", ru: "Нагрев" } },
                { value: 3, name: { en: "Cool", ru: "Охлаждение" } }
            ]
        },
        failure: {
            name: {
                en: "  SENSOR FAILURE",
                ru: "  ОТКАЗ ДАТЧИКА"
            },
            type: "String",
            value: "",
            formType: "status"
        },
        failureBehavior: {
            name: {
                en: "Sensor failure behavior",
                ru: "Поведение при отказе датчика температуры"
            },
            desc: {
                ru: "Действие, если показания выбранного внешнего датчика не обновлялись дольше заданного времени.\n• «Отключить все»: выключить термостат и все выбранные реле. У Thermostat целевой режим станет 0, у HeaterCooler активность станет 0.\n• «Нагрев»: включить нагрев и пол, выключить охлаждение.\n• «Охлаждение»: включить охлаждение, выключить нагрев и пол.\n• «Ничего не делать»: сохранить состояние термостата и реле.\n• «Включить все»: включить все выбранные реле.\nКроме варианта «Отключить все», активность и целевой режим сохраняются. Все команды реле учитывают инверсию. После восстановления датчика возвращается обычное управление; после аварийного выключения также восстанавливается последний выбранный режим.",
                en: "Action when the selected external sensor readings have not updated within the timeout.\n• Turn off all: turn off the thermostat and all selected relays. Sets Thermostat target state to 0, or HeaterCooler Active to 0.\n• Heat: turn heating and floor on, cooling off.\n• Cool: turn cooling on, heating and floor off.\n• Do nothing: keep thermostat and relay states.\n• Turn on all: turn on all selected relays.\nAll options except Turn off all preserve Active and target mode. Every relay command respects inversion. Normal control resumes when the sensor recovers; after a failure shutdown, the last selected mode is also restored."
            },
            type: "Integer",
            value: 0,
            formType: "list",
            values: [
                { value: 0, name: { en: "Turn off all", ru: "Отключить все" } },
                { value: 1, name: { en: "Heat", ru: "Нагрев" } },
                { value: 2, name: { en: "Cool", ru: "Охлаждение" } },
                { value: 3, name: { en: "Do nothing", ru: "Ничего не делать" } },
                { value: 4, name: { en: "Turn on all", ru: "Включить все" } }
            ]
        },
        failureTimeout: {
            name: {
                en: "Failure timeout (minutes)",
                ru: "Время до отказа (минуты)"
            },
            desc: {
                ru: "Сколько минут ждать обновления показаний внешнего датчика до отказа. Минимум 15 минут, шаг 15 минут. По умолчанию 240 минут (4 часа). Проверка выполняется каждые 15 минут.",
                en: "How many minutes to wait for an external sensor update before treating it as failed. Minimum 15 minutes, in steps of 15. Default 240 minutes (4 hours). Checked every 15 minutes."
            },
            type: "Integer",
            value: 240,
            minValue: 15,
            maxValue: 10080,
            minStep: 15
        },
        fan: {
            name: {
                en: "  FAN",
                ru: "  ВЕНТИЛЯТОР"
            },
            type: "String",
            value: "",
            formType: "status"
        },
        fanTempStep: {
            name: {
                en: "Temperature difference for fan",
                ru: "Разница температур для вентилятора"
            },
            desc: {
                ru: "На сколько градусов должна вырасти разница между текущей и целевой температурой для следующей скорости. При шаге 0.5 °C: разница меньше 0.5 даёт скорость 1, от 0.5 до 1 даёт скорость 2, далее по тому же правилу до скорости 5. Нужна характеристика Скорость вентилятора (C_FanSpeed).",
                en: "Temperature difference per fan speed step. With a 0.5 °C step, a difference below 0.5 gives speed 1, from 0.5 to 1 gives speed 2, and so on up to speed 5. Requires the Fan Speed (C_FanSpeed) characteristic."
            },
            type: "Double",
            value: 0.5,
            minValue: 0.1,
            maxValue: 5.0,
            minStep: 0.1
        },
        fanSpeedManualLock: {
            name: {
                en: "Manual fan speed lock",
                ru: "Ручная фиксация скорости вентилятора"
            },
            desc: {
                ru: "Сохранять скорость, выбранную вручную. Чтобы вернуть автоматическое управление, установите Авто (0).",
                en: "Keep the manually selected fan speed. Set Auto (0) to resume automatic control."
            },
            type: "Boolean",
            value: true
        },
        other: {
            name: {
                en: "  OTHER",
                ru: "  ПРОЧЕЕ"
            },
            type: "String",
            value: "",
            formType: "status"
        },
        debug: {
            name: {
                en: "Debug",
                ru: "Отладка"
            },
            desc: {
                ru: "Записывать в журнал изменения температуры и скорости вентилятора, решения по режимам и реле. Предупреждения и ошибки записываются всегда.",
                en: "Log temperature and fan speed changes, mode decisions and relay control. Warnings and errors are always logged."
            },
            type: "Boolean",
            value: false
        }
    },
    variables: {
        lastTemp: undefined,
        lastUpdateTime: undefined,
        subscribed: false,
        subscribe: undefined,
        relaySubscribe: undefined,
        relaySubscribed: false,
        fanSpeedManuallySet: false,
        midnightTask: undefined,
        failureCheckTask: undefined,
        floorHeatingTask: undefined,
        floorHeatingGeneration: undefined,
        floorHeatingOffApplied: false,
        sensorFailed: false,
        // Последний пользовательский режим для восстановления после отказа датчика.
        // Храним внутренний код: Off=0, Heat=1, Cool=2, Auto=3 и расширенные режимы Thermostat.
        lastUserTargetState: undefined,
        // После применения offBehavior реле доступны для ручного управления.
        // Возврат в активный режим сбрасывает этот флаг.
        offBehaviorApplied: false
    }
};

function trigger(source, value, variables, options, context) {
    try {
        const characteristicType = source.getType()
        const service = source.getService()

        // Новое поколение регистрируем даже без выбранного реле, чтобы после
        // пересохранения старые задачи и подписки больше не управляли полом.
        startFloorHeatingCron(service, variables, options)

        logDebug(`trigger: характеристика ${characteristicType}, значение ${value}, контекст ${context}`, source, options.debug)

        // Собственное аварийное выключение не должно заменять пользовательский выбор.
        const heaterCooler = isHeaterCooler(service)
        const targetEvent = heaterCooler
            ? characteristicType === HC.Active || characteristicType === HC.TargetHeaterCoolerState
            : characteristicType === HC.TargetHeatingCoolingState
        const userChangedTarget = targetEvent && !isSelfChangeByContext(context)
        let userTargetState = value
        if (heaterCooler) {
            userTargetState = getTargetState(service)
            // Сохраняем новый выбор во время аварийного Active=0.
            // Включим этот режим после восстановления датчика.
            if (characteristicType === HC.TargetHeaterCoolerState && variables.sensorFailed &&
                variables.lastUserTargetState != null && isThermostatActive(variables.lastUserTargetState)) {
                userTargetState = getRequestedTargetState(service)
            }
        }
        if (userChangedTarget) {
            variables.lastUserTargetState = userTargetState
            if (isThermostatActive(userTargetState)) {
                if (variables.sensorFailed) {
                    logError(`Датчик температуры отказал. Режим будет сброшен в Выключен. После восстановления данных режим вернётся к ${userTargetState}.`, source)
                }
            } else if (variables.sensorFailed) {
                // Пользователь выключил термостат: отслеживание отказа датчика приостанавливаем.
                variables.sensorFailed = false
                logDebug("Термостат выключен пользователем — отслеживание отказа датчика приостановлено", source, options.debug)
            }
        }

        // Сначала переносим актуальную температуру, затем принимаем решения по реле.
        subscribeToTemperatureSensor(source, service, variables, options, context)

        if (characteristicType === HC.C_FanSpeed) {
            handleFanSpeedChange(service, value, variables, options, context)
            updateFloorHeating(service, variables, options)
        } else {
            // Эмуляция записывает текущий режим в кодах выбранного сервиса.
            if (options.emulateThermostat) {
                computeAndSetCurrentState(service, options)
            }
            // Реле пересчитываются при любом событии режима, температуры или порога.
            handleHeatingCoolingLogic(source, options, variables)
            updateFanSpeed(service, variables, options)
        }

        // Подписка на реле
        subscribeToRelayState(service, variables, options)
        // Проверка отказа датчика
        startFailureCheckCron(service, variables, options)

        // При включении проверяем датчик сразу, до ближайшего запуска cron.
        if (userChangedTarget && isThermostatActive(userTargetState)) {
            logDebug("Термостат включён — немедленная проверка датчика", source, options.debug)
            checkSensorFailure(service, variables, options)
        }

    } catch (e) {
        logError("Ошибка выполнения задачи: " + e.message);
    }
}

function handleFanSpeedChange(service, value, variables, options, context) {
    const isSelfChange = isSelfChangeByContext(context)
    const fanSpeedChar = service.getCharacteristic(HC.C_FanSpeed)
    if (isSelfChange) {
        logDebug(`Скорость вентилятора изменена самим сценарием — игнорируем`, fanSpeedChar, options.debug)
        return
    }
    if (value == 0) {
        logDebug(`Пользователь поставил Авто (0) — снимаем фиксацию скорости`, fanSpeedChar, options.debug)
        variables.fanSpeedManuallySet = false
        updateFanSpeed(service, variables, options)
        return
    }
    // Фиксация доступна только вентиляторам с режимом Авто.
    if (fanSpeedChar.getMinValue() > 0) {
        logDebug(`У вентилятора нет режима Авто — флаг ручной фиксации не ставим`, fanSpeedChar, options.debug)
        return
    }
    if (options.fanSpeedManualLock == true) {
        logDebug(`Пользователь установил скорость ${value} вручную — фиксируем`, fanSpeedChar, options.debug)
        variables.fanSpeedManuallySet = true
    }
}

function handleHeatingCoolingLogic(source, options, variables) {
    // При отказе датчика управление реле берёт на себя applyFailureBehavior
    if (variables && variables.sensorFailed) {
        logDebug("Управление реле в режиме 'отказ датчика'", source, options.debug)
        applyFailureBehavior(source.getService(), options, source, variables)
        return
    }

    const service = source.getService()
    updateFloorHeating(service, variables, options)

    const currentState = getCurrentState(service)
    const targetState = getTargetState(service)

    // В пассивном режиме применяем offBehavior один раз, затем отпускаем реле.
    if (isThermostatOff(targetState)) {
        if (variables && variables.offBehaviorApplied) {
            logDebug(`Термостат отключён (target=${targetState}) — поведение уже применено, реле не трогаем`, source, options.debug)
            return
        }
        logDebug(`Целевой режим ${targetState} (Off/Fan/Dry) — поведение при отключении: ${describeOffBehavior(options.offBehavior)}`, source, options.debug)
        applyOffBehavior(options.offBehavior, options, source)
        if (variables) variables.offBehaviorApplied = true
        return
    }

    // Активный режим возвращает автоматическое управление реле.
    if (variables) variables.offBehaviorApplied = false

    // Текущий режим уже приведён к общим кодам 0/1/2.
    if (currentState == 1) {
        logDebug(`Текущий режим = Нагрев → реле нагрева ON, охлаждения OFF`, source, options.debug)
        setHeatingRelay(true, source, options)
        setCoolingRelay(false, source, options)
        return
    }
    if (currentState == 2) {
        logDebug(`Текущий режим = Охлаждение → реле охлаждения ON, нагрева OFF`, source, options.debug)
        setHeatingRelay(false, source, options)
        setCoolingRelay(true, source, options)
        return
    }
    // currentState == 0: зона комфорта в активном режиме → оба реле OFF
    logDebug(`Текущий режим = Выключен (target=${targetState}) → оба реле OFF`, source, options.debug)
    setHeatingRelay(false, source, options)
    setCoolingRelay(false, source, options)
}

// Рассчитывает текущий режим с гистерезисом и записывает его в кодах сервиса.
// Возвращает внутреннее состояние 0/1/2 или undefined, если расчёт оставил прежний режим.
function computeAndSetCurrentState(service, options) {
    const targetStateChar = getTargetStateCharacteristic(service)
    const currentStateChar = getCurrentStateCharacteristic(service)
    const currentTempChar = service.getCharacteristic(HC.CurrentTemperature)
    if (!targetStateChar || !currentStateChar || !currentTempChar) {
        logDebug("Эмуляция термостата: нет нужных характеристик у термостата, пропуск", currentStateChar || targetStateChar || currentTempChar, options.debug)
        return undefined
    }

    const targetState = getTargetState(service)
    const currentState = getCurrentState(service)
    const currentTemp = currentTempChar.getValue()
    if (currentTemp == null) {
        logDebug("Эмуляция термостата: текущая температура null, пропуск", currentTempChar, options.debug)
        return undefined
    }

    const hysteresis = options.hysteresis != null ? options.hysteresis : 0.5
    logDebug(`Эмуляция: target=${targetState}, current=${currentState}, temp=${currentTemp}°C, h=${hysteresis}`, currentStateChar, options.debug)
    let next = decideCurrentState(service, targetState, currentTemp, hysteresis)
    if (next == null && isHeaterCooler(service) && currentStateChar.getValue() == 0 &&
        (targetState == 1 || targetState == 2)) {
        const targetTemp = getTargetTemperature(service, targetState)
        // Включённое устройство в мёртвой зоне переходит из Inactive в Idle.
        if (targetTemp != null && currentTemp !== "" && targetTemp !== "" &&
            isFinite(currentTemp) && isFinite(targetTemp)) next = 0
    }
    if (next == null) {
        logDebug("Эмуляция термостата: состояние не меняем (мёртвая зона или режим без управления)", currentStateChar, options.debug)
        return undefined
    }
    const nextValue = isHeaterCooler(service) ? (targetState == 0 ? 0 : next + 1) : next
    if (nextValue !== currentStateChar.getValue()) {
        currentStateChar.setValue(nextValue)
        logDebug(`Эмуляция термостата: текущий режим → ${next}`, currentStateChar, options.debug)
    } else {
        logDebug(`Эмуляция термостата. Текущий режим совпадает с новым`, options.debug)
    }
    return next
}

// Чистый расчёт по логике «Обычного термостата» (GenericThermostat).
// Возвращает внутреннее состояние 0/1/2; null сохраняет текущий режим.
// Коды режимов: OFF=0, HEAT=1, COOL=2, AUTO=3, ECO=-3, FAN_ONLY=-1, DRY=-2.
//
// В мёртвой зоне null удерживает состояние, записанное в характеристике.
function decideCurrentState(service, targetState, currentTemp, hysteresis) {
    // OFF: всегда выключаем
    if (targetState == 0) return 0

    const deadband = hysteresis
    const targetTemp = getTargetTemperature(service, targetState)

    // COOL: по Целевой температуре. Выключаем при достижении цели, включаем при перегреве на гистерезис.
    if (targetState == 2) {
        if (targetTemp == null) return null
        if (currentTemp <= targetTemp) return 0
        if (currentTemp - targetTemp >= deadband) return 2
        return null // мёртвая зона — состояние не меняем
    }

    // HEAT: симметрично COOL.
    if (targetState == 1) {
        if (targetTemp == null) return null
        if (currentTemp >= targetTemp) return 0
        if (targetTemp - currentTemp >= deadband) return 1
        return null // мёртвая зона — состояние не меняем
    }

    // Auto использует оба порога. Thermostat без одного из них использует Целевую температуру.
    if (targetState == 3) {
        const coolThr = getCharValue(service, HC.CoolingThresholdTemperature)
        const heatThr = getCharValue(service, HC.HeatingThresholdTemperature)
        if (coolThr == null || heatThr == null) {
            // У HeaterCooler нет общей TargetTemperature для подстановки в Авто.
            if (isHeaterCooler(service)) return null
            if (targetTemp == null) return null
            if (currentTemp - targetTemp >= deadband) return 2
            if (targetTemp - currentTemp >= deadband) return 1
            return 0
        }
        if (currentTemp - coolThr >= deadband) return 2
        if (heatThr - currentTemp >= deadband) return 1
        return 0
    }

    // ECO (-3), FAN_ONLY (-1), DRY (-2) и неизвестные режимы сохраняют текущее состояние.
    return null
}

function getCharValue(service, type) {
    const c = service.getCharacteristic(type)
    return c ? c.getValue() : null
}

// Единые внутренние коды: Off=0, Heat=1, Cool=2, Auto=3.
// На устройство всегда записываются его собственные характеристики и коды.
function isHeaterCooler(service) {
    return service.getType() == HS.HeaterCooler
}

function getCurrentStateCharacteristic(service) {
    return service.getCharacteristic(isHeaterCooler(service) ? HC.CurrentHeaterCoolerState : HC.CurrentHeatingCoolingState)
}

function getTargetStateCharacteristic(service) {
    return service.getCharacteristic(isHeaterCooler(service) ? HC.TargetHeaterCoolerState : HC.TargetHeatingCoolingState)
}

function getCurrentState(service) {
    const characteristic = getCurrentStateCharacteristic(service)
    const state = characteristic ? characteristic.getValue() : 0
    if (!isHeaterCooler(service)) return state
    return state == 2 ? 1 : (state == 3 ? 2 : 0)
}

function getRequestedTargetState(service) {
    const characteristic = getTargetStateCharacteristic(service)
    const state = characteristic ? characteristic.getValue() : null
    if (!isHeaterCooler(service)) return state == null ? 0 : state
    if (state == null) return 0
    return state == 0 ? 3 : (state == 1 || state == 2 ? state : 0)
}

function getTargetState(service) {
    if (isHeaterCooler(service) && getCharValue(service, HC.Active) != 1) return 0
    return getRequestedTargetState(service)
}

// Вызывается только при аварийном отключении и восстановлении, не в обычном управлении.
function setTargetState(service, state) {
    if (!isHeaterCooler(service)) {
        const target = getTargetStateCharacteristic(service)
        if (target && target.getValue() !== state) target.setValue(state)
        return
    }
    const active = service.getCharacteristic(HC.Active)
    if (state != 0) {
        const target = getTargetStateCharacteristic(service)
        const nativeState = state == 3 ? 0 : state
        if (target && target.getValue() !== nativeState) target.setValue(nativeState)
    }
    const activeValue = state == 0 ? 0 : 1
    if (active && active.getValue() !== activeValue) active.setValue(activeValue)
}

function getTargetTemperature(service, state) {
    if (!isHeaterCooler(service)) return getCharValue(service, HC.TargetTemperature)
    return getCharValue(service, state == 2 ? HC.CoolingThresholdTemperature : HC.HeatingThresholdTemperature)
}

// Термостат выключен / не управляет климатом (пассивный режим): Выключено / Вентилятор / Осушитель.
function isThermostatOff(targetState) {
    return targetState == 0 || targetState == -1 || targetState == -2
}
// Термостат в активном режиме (греет/охлаждает): Нагрев / Охлаждение / Авто / Эко.
function isThermostatActive(targetState) {
    return !isThermostatOff(targetState)
}

// Пользовательское выключение приостанавливает мониторинг датчика.
// Аварийное выключение при failureBehavior=0 сохраняет последний пользовательский режим.
// До первого выбора, например после перезапуска, используем текущий целевой режим.
function isThermostatOffByUser(service, variables) {
    let target
    if (variables && variables.lastUserTargetState != null) {
        target = variables.lastUserTargetState
    } else {
        target = getTargetState(service)
    }
    return isThermostatOff(target)
}

function subscribeToTemperatureSensor(source, service, variables, options, context) {
    const tempSensor = getDevice(options, "sensor")
    if (!tempSensor) {
        return
    }

    const currentTemperatureCharacteristic = service.getCharacteristic(HC.CurrentTemperature)
    const tempSensorSource = tempSensor.getCharacteristic(HC.CurrentTemperature)
    setValueFromSensor(tempSensorSource, variables, options, currentTemperatureCharacteristic)

    if (!variables.subscribe || variables.subscribed != true) {
        showSubscribeMessage(options, context)
        logDebug(`Создаём подписку на изменения датчика (UUID ${options.sensor})`, source, options.debug)
        let subscribe = Hub.subscribeWithCondition("", "", [HS.TemperatureSensor, HS.Thermostat, HS.HeaterCooler], [HC.CurrentTemperature], function (sensorSource, sensorValue) {
            if (!isCurrentScenarioInstance(service, variables)) return
            let sensorService = sensorSource.getService()
            let isSelected = sensorService.getUUID() == options.sensor
            if (isSelected && currentTemperatureCharacteristic) {
                // Восстанавливаем обычное управление только после записи свежей
                // температуры: старая могла разрешать уже недопустимый прогрев пола.
                setValueFromSensor(sensorSource, variables, options, currentTemperatureCharacteristic)
                recoverFromSensorFailure(service, variables, options, sensorSource)
            }
        })
        variables.subscribe = subscribe
        variables.subscribed = true
    }
    if (!variables.midnightTask) {
        logDebug("Создаём cron задачу полуночного обновления", source, options.debug)
        variables.midnightTask = Cron.schedule("0 0 0 * * *", function () {
            if (!isCurrentScenarioInstance(service, variables)) {
                variables.midnightTask.clear()
                return
            }
            setValueFromSensor(tempSensorSource, variables, options, currentTemperatureCharacteristic)
            logDebug("Полуночное обновление", source, options.debug)
        });
    }
}

function subscribeToRelayState(service, variables, options) {
    const relayOptions = getSelectedRelayOptions(options, "heatingRelay")
        .concat(getSelectedRelayOptions(options, "coolingRelay"), getSelectedRelayOptions(options, "floorHeatingRelay"))

    // Источник для пересчёта реле после восстановления связи.
    const thermostatSource = getCurrentStateCharacteristic(service)

    // Подписываемся по настройкам, даже если сервис ещё недоступен при запуске.
    if (relayOptions.length > 0 && (!variables.relaySubscribe || variables.relaySubscribed != true) && thermostatSource) {
        const accessoryIds = []
        relayOptions.forEach(function (optionName) {
            const id = getAccessoryIdFromUUID(options[optionName])
            if (accessoryIds.indexOf(id) < 0) accessoryIds.push(id)
        })
        logDebug(`Создаём подписку на онлайн-статус реле (${accessoryIds.join(", ")})`, thermostatSource, options.debug)

        let subscribe = Hub.subscribeWithCondition("", "", [HS.AccessoryInformation], [HC.C_Online], function (onlineSource, onlineValue) {
            if (!isCurrentScenarioInstance(service, variables)) return
            if (onlineValue != true) return

            // Получаем идентификатор аксессуара и сравниваем с нашими реле
            const accessoryId = getAccessoryIdFromUUID(onlineSource.getUUID())
            if (accessoryIds.indexOf(accessoryId) >= 0) {
                logDebug(`Реле ${accessoryId} вернулось в сеть — пересчитываем состояние`, thermostatSource, options.debug)
                handleHeatingCoolingLogic(thermostatSource, options, variables)
            }
        })
        variables.relaySubscribe = subscribe
        variables.relaySubscribed = true
    }
}

// 0: параллельно нагреву, остальные значения: длительность окна в начале часа.
function getFloorHeatingMinutes(options) {
    const minutes = Number(options.floorHeatingMode)
    return minutes == 15 || minutes == 40 || minutes == 45 ? minutes : 0
}

function getComfortFloorMinutes(options) {
    const minutes = Number(options.comfortFloor)
    return minutes >= 5 && minutes <= 30 && minutes % 5 == 0 ? minutes : 0
}

// У старых сохранённых настроек опции нет — тогда действует прежний порог 3 °C.
function getComfortFloorMaxDelta(options) {
    const value = options ? options.comfortFloorMaxDelta : undefined
    if (value === undefined || value === null || (typeof value === "string" && value.trim() === "")) {
        return DEFAULT_FLOOR_COMFORT_MAX_DELTA
    }
    const delta = Number(value)
    if (!isFinite(delta) || delta < 0 || delta > 30) return DEFAULT_FLOOR_COMFORT_MAX_DELTA
    return delta
}

function isCurrentScenarioInstance(service, variables) {
    return variables.floorHeatingGeneration == null ||
        global["VT_floorHeating_" + service.getUUID()] === variables.floorHeatingGeneration
}

function startFloorHeatingCron(service, variables, options) {
    if (variables.floorHeatingGeneration != null) return
    const key = "VT_floorHeating_" + service.getUUID()
    const generation = (global[key] || 0) + 1
    global[key] = generation
    variables.floorHeatingGeneration = generation

    if (getSelectedRelayOptions(options, "floorHeatingRelay").length == 0 ||
        (getFloorHeatingMinutes(options) == 0 && getComfortFloorMinutes(options) == 0)) return
    const task = Cron.schedule("0 * * * * *", function () {
        if (global[key] !== generation) {
            task.clear()
            return
        }
        updateFloorHeating(service, variables, options)
    })
    variables.floorHeatingTask = task
}

// Отдельное управление полом: таймер не меняет основные реле, режим термостата
// и скорость вентилятора. Приоритеты совпадают с основной логикой реле.
function updateFloorHeating(service, variables, options) {
    if (!variables || !service) return
    if (!isCurrentScenarioInstance(service, variables)) return
    const relays = getRelayGroup(options, "floorHeatingRelay")
    if (relays.length == 0) return
    const source = getCurrentStateCharacteristic(service)
    const invert = options.floorHeatingRelayInvert === true

    if (variables.sensorFailed) {
        if (options.failureBehavior == 3) return
        const failureOn = options.failureBehavior == 1 || options.failureBehavior == 4
        setRelayGroupValue(relays, failureOn, source, options.debug, invert)
        return
    }

    const targetState = getTargetState(service)
    if (isThermostatOff(targetState)) {
        if (variables.floorHeatingOffApplied) return
        const offOn = options.offBehavior == 1 || options.offBehavior == 2
        const offInvert = (options.offBehavior == 2 || options.offBehavior == 3) && invert
        setRelayGroupValue(relays, offOn, source, options.debug, offInvert)
        variables.floorHeatingOffApplied = true
        return
    }
    variables.floorHeatingOffApplied = false

    let currentState = getCurrentState(service)
    const currentTemp = getCharValue(service, HC.CurrentTemperature)
    if (options.emulateThermostat && currentTemp != null) {
        // Свежая температура может прийти раньше повторного trigger термостата.
        // Рассчитываем запрос нагрева сразу, не записывая текущий режим устройства.
        const hysteresis = options.hysteresis != null ? options.hysteresis : 0.5
        const nextState = decideCurrentState(service, targetState, currentTemp, hysteresis)
        if (nextState != null) currentState = nextState
    }

    let on = false
    if (targetState != 2 && currentState != 2) {
        const minute = new Date().getMinutes()
        const minutes = getFloorHeatingMinutes(options)
        const heating = currentState == 1 && (minutes == 0 || minute < minutes)
        const comfort = minute < getComfortFloorMinutes(options) &&
            isComfortFloorAllowed(service, targetState, currentTemp, options)
        on = heating || comfort
    }
    setRelayGroupValue(relays, on, source, options.debug, invert)
}

function isComfortFloorAllowed(service, targetState, currentTemp, options) {
    if (targetState != 1 && targetState != 3 && targetState != -3) return false
    let targetTemp = getTargetTemperature(service, 1)
    if (targetState == 3 && !isHeaterCooler(service)) {
        const heat = getCharValue(service, HC.HeatingThresholdTemperature)
        const cool = getCharValue(service, HC.CoolingThresholdTemperature)
        if (heat != null && cool != null) targetTemp = heat
    }
    if (currentTemp == null || targetTemp == null || currentTemp === "" || targetTemp === "" ||
        !isFinite(currentTemp) || !isFinite(targetTemp)) return false
    return Number(currentTemp) < Number(targetTemp) + getComfortFloorMaxDelta(options)
}

// Все выбранные выходы группы получают одно решение с общей инверсией.
function setHeatingRelay(value, source, options) {
    setRelayGroupValue(getRelayGroup(options, "heatingRelay"), value, source, options.debug, options.heatingRelayInvert === true)
}

function setCoolingRelay(value, source, options) {
    setRelayGroupValue(getRelayGroup(options, "coolingRelay"), value, source, options.debug, options.coolingRelayInvert === true)
}

// Выбранные поля не зависят от текущей доступности устройств. UUID внутри группы уникальны.
function getSelectedRelayOptions(options, name) {
    const optionNames = []
    const selected = []
    for (let index = 1; index <= RELAYS_PER_GROUP; index++) {
        const optionName = index == 1 ? name : name + index
        const uuid = options[optionName] ? String(options[optionName]) : ""
        if (!/^\d+\.\d+$/.test(uuid) || selected.indexOf(uuid) >= 0) continue
        selected.push(uuid)
        optionNames.push(optionName)
    }
    return optionNames
}

function getRelayGroup(options, name) {
    const relays = []
    getSelectedRelayOptions(options, name).forEach(function (optionName) {
        const relay = getDevice(options, optionName)
        if (relay) relays.push(relay)
    })
    return relays
}

function setRelayGroupValue(relays, value, source, debug, invert) {
    relays.forEach(function (relay) {
        setRelayValue(relay, value, source, debug, invert)
    })
}

// Удалённый сервис может не отдавать даже имя или UUID. Его ошибка не блокирует группу.
function getRelayLogName(relay) {
    try {
        return getDeviceName(relay)
    } catch (e) {
        try {
            return String(relay.getUUID())
        } catch (ignored) {
            return "(имя недоступно)"
        }
    }
}

// value задаёт запрос нагрузки. При invert=true физический выход противоположен запросу.
function setRelayValue(relay, value, source, debug, invert) {
    if (!relay) return
    const relayName = getRelayLogName(relay)

    try {
        const onChar = relay.getCharacteristic(HC.On)
        const physical = invert === true ? !value : value
        const relayAccessory = relay.getAccessory()
        const status = relayAccessory.getService(HS.AccessoryInformation).getCharacteristic(HC.C_Online).getValue() == true
        if (!status)
            logError(`Реле ${relayName} не в сети`, source)
        const prev = onChar.getValue()
        if (prev !== physical) {
            const invertNote = invert === true ? ` (инверсия, логически ${value})` : ``
            logDebug(`Реле ${relayName}: ${prev} → ${physical}${invertNote}`, source, debug)
        }
        onChar.setValue(physical)
    } catch (e) {
        logError(`Ошибка при установке значения реле ${relayName}: ${e.toString()}`, source)
    }
}

function updateFanSpeed(service, variables, options) {
    try {
        const fanSpeedChar = service.getCharacteristic(HC.C_FanSpeed)
        if (!fanSpeedChar) {
            // Устройство без C_FanSpeed не требует управления вентилятором.
            return
        }

        if (variables.fanSpeedManuallySet) {
            logDebug(`Скорость вентилятора зафиксирована пользователем (fanSpeedManuallySet=true) — пропуск. Поставьте Авто (0), чтобы вернуть автоматический режим.`, fanSpeedChar, options.debug)
            return
        }

        const maxSpeed = fanSpeedChar.getMaxValue()

        // Без запроса нагрева или охлаждения устанавливаем минимальную скорость.
        const currentState = getCurrentState(service)
        if (currentState == 0) {
            const currentSpeed = fanSpeedChar.getValue()
            if (currentSpeed != 1) {
                fanSpeedChar.setValue(1)
                logDebug(`Скорость вентилятора установлена: 1 (текущий режим = Выключен)`, fanSpeedChar, options.debug)
            } else {
                logDebug(`Текущий режим = Выключен → скорость остаётся 1`, fanSpeedChar, options.debug)
            }
            return
        }

        const currentTemp = service.getCharacteristic(HC.CurrentTemperature).getValue()
        const targetTemp = getTargetTemperature(service, currentState)
        const fanTempStep = options.fanTempStep || 0.5

        if (currentTemp == null || targetTemp == null) {
            logDebug(`Скорость вентилятора: temp/target = ${currentTemp}/${targetTemp} (null) — пропуск`, fanSpeedChar, options.debug)
            return
        }

        const diff = Math.abs(currentTemp - targetTemp)

        // Вычисляем скорость вентилятора на основе разницы температур
        // 0 до step - скорость 1, step до 2*step - 2, 2*step до 3*step - 3, и т.д.
        let speed = 1
        if (diff >= 4 * fanTempStep) {
            speed = 5
        } else if (diff >= 3 * fanTempStep) {
            speed = 4
        } else if (diff >= 2 * fanTempStep) {
            speed = 3
        } else if (diff >= fanTempStep) {
            speed = 2
        }

        // Ограничиваем скорость максимальным значением
        if (speed > maxSpeed) {
            speed = maxSpeed
        }

        const currentSpeed = fanSpeedChar.getValue()
        if (currentSpeed != speed) {
            fanSpeedChar.setValue(speed)
            logDebug(`Скорость вентилятора: ${currentSpeed} → ${speed} (разница ${diff.toFixed(2)}°C, шаг ${fanTempStep})`, fanSpeedChar, options.debug)
        } else {
            logDebug(`Скорость вентилятора остаётся ${speed} (разница ${diff.toFixed(2)}°C, шаг ${fanTempStep})`, fanSpeedChar, options.debug)
        }
    } catch (e) {
        logError("Ошибка обновления скорости вентилятора: " + e.toString())
    }
}

function setValueFromSensor(sensorSource, variables, options, currentTemperatureCharacteristic) {
    try {
        const sensorService = sensorSource.getService()
        const sensorAccessory = sensorService.getAccessory()
        const status = sensorAccessory.getService(HS.AccessoryInformation).getCharacteristic(HC.C_Online).getValue() == true;
        if (!status) {
            logWarn(`Датчик ${getDeviceName(sensorService)} не в сети`, sensorSource)
        }
        const sensorValue = sensorSource.getValue()
        currentTemperatureCharacteristic.setValue(sensorValue)
        if (variables.lastTemp != sensorValue) {
            logDebug(`Значение на термостат установлено: ${sensorValue}°C`, sensorSource, options.debug)
            variables.lastTemp = sensorValue
            variables.lastUpdateTime = Date.now();
        }
        // Сразу проверяем прогрев по свежим данным, до следующего таймера или trigger.
        updateFloorHeating(currentTemperatureCharacteristic.getService(), variables, options)
    } catch (e) {
        logError(`Не удалось получить температуру с датчика ${options.sensor}: ${e.toString()}`, sensorSource)
    }
}

function showSubscribeMessage(options, context) {
    if (context.toString().indexOf("HUB[OnStart]") >= 0) {
        return
    }
    const sensorService = getDevice(options, "sensor")

    try {
        const accessory = sensorService.getAccessory()
        const accessoryName = accessory.getName()
        const serviceName = sensorService.getName()
        console.message(`Подключен датчик: ${(accessoryName == serviceName ? accessoryName : accessoryName + " " + serviceName)}`)
    } catch (e) {
        // Игнорируем ошибки при выводе сообщения
    }
}

// Описание поведения при отказе датчика для логов
function describeFailureBehavior(behavior) {
    if (behavior == 1) return "включаем реле нагрева"
    if (behavior == 2) return "включаем реле охлаждения"
    if (behavior == 3) return "состояние не меняем"
    if (behavior == 4) return "включаем оба реле"
    return "отключаем термостат и реле"
}

// Применяет аварийные команды к основным реле, сохраняя целевой режим.
// Реле пола управляется отдельно в updateFloorHeating.
// 0: Отключить все: оба реле OFF (с учётом инверсии).
// 1: Нагрев: реле нагрева ON, охлаждения OFF (с учётом инверсии).
// 2: Охлаждение: реле нагрева OFF, охлаждения ON (с учётом инверсии).
// 3: Ничего не делать: реле не трогаем.
// 4: Включить все: оба реле ON (с учётом инверсии).
function applyRelayBehavior(behavior, options, source) {
    if (behavior == 3) return
    if (behavior == 1) {
        setHeatingRelay(true, source, options)
        setCoolingRelay(false, source, options)
        return
    }
    if (behavior == 2) {
        setHeatingRelay(false, source, options)
        setCoolingRelay(true, source, options)
        return
    }
    if (behavior == 4) {
        setHeatingRelay(true, source, options)
        setCoolingRelay(true, source, options)
        return
    }
    // 0: Отключить все
    setHeatingRelay(false, source, options)
    setCoolingRelay(false, source, options)
}

// Описание «Поведения при отключении термостата» для логов.
function describeOffBehavior(behavior) {
    if (behavior == 1) return "включить все реле (физически)"
    if (behavior == 2) return "реле нагрева ON, охлаждения OFF"
    if (behavior == 3) return "реле охлаждения ON, нагрева OFF"
    return "отключить все реле (физически)"
}

// Поведение основных реле при отключении. Пол обрабатывается в updateFloorHeating.
// 0: Отключить все реле: оба реле физически OFF (без учёта инверсии).
// 1: Включить все реле: оба реле физически ON (без учёта инверсии).
// 2: Нагрев: реле нагрева ON, охлаждения OFF (с учётом инверсии).
// 3: Охлаждение: реле нагрева OFF, охлаждения ON (с учётом инверсии).
function applyOffBehavior(behavior, options, source) {
    const heatingRelays = getRelayGroup(options, "heatingRelay")
    const coolingRelays = getRelayGroup(options, "coolingRelay")
    if (behavior == 1) {
        // Включить все реле: физически, без инверсии
        setRelayGroupValue(heatingRelays, true, source, options.debug, false)
        setRelayGroupValue(coolingRelays, true, source, options.debug, false)
        return
    }
    if (behavior == 2) {
        // Нагрев: логически, с учётом инверсии
        setHeatingRelay(true, source, options)
        setCoolingRelay(false, source, options)
        return
    }
    if (behavior == 3) {
        // Охлаждение: логически, с учётом инверсии
        setHeatingRelay(false, source, options)
        setCoolingRelay(true, source, options)
        return
    }
    // 0: Отключить все реле: физически, без инверсии
    setRelayGroupValue(heatingRelays, false, source, options.debug, false)
    setRelayGroupValue(coolingRelays, false, source, options.debug, false)
}

// Нормализует failureTimeout: минимум 15 мин, кратность 15
function getFailureTimeoutMinutes(options) {
    let minutes = options.failureTimeout != null ? options.failureTimeout : 240
    if (minutes < FAILURE_TIMEOUT_STEP_MIN) minutes = FAILURE_TIMEOUT_STEP_MIN
    minutes = Math.round(minutes / FAILURE_TIMEOUT_STEP_MIN) * FAILURE_TIMEOUT_STEP_MIN
    return minutes
}

// Применяет failureBehavior ко всем реле. В режиме 0 также выключает термостат:
// TargetHeatingCoolingState=0 для Thermostat, Active=0 для HeaterCooler.
function applyFailureBehavior(service, options, source, variables) {
    updateFloorHeating(service, variables, options)
    const behavior = options.failureBehavior
    if (behavior == 3) {
        logDebug("Отказ датчика: режим 'Ничего не делать' — состояние не меняем", source, options.debug)
        return
    }

    logDebug(`Отказ датчика: ${describeFailureBehavior(behavior)}`, source, options.debug)

    // «Отключить все» выключает и термостат.
    if (behavior != 1 && behavior != 2 && behavior != 4) {
        const targetState = service ? getTargetState(service) : 0
        if (targetState !== 0) {
            // После запуска trigger мог прийти от температуры или текущего режима,
            // поэтому пользовательский целевой режим ещё не был запомнен.
            // Сохраняем его до сброса, иначе следующая проверка сочтёт этот Off ручным.
            if (variables && variables.lastUserTargetState == null) {
                variables.lastUserTargetState = targetState
            }
            setTargetState(service, 0)
        }
    }

    applyRelayBehavior(behavior, options, source)
}

// Снимает отказ датчика и после аварийного выключения возвращает пользовательский режим.
function recoverFromSensorFailure(service, variables, options, source) {
    if (!isCurrentScenarioInstance(service, variables)) return
    if (!variables.sensorFailed) return
    variables.sensorFailed = false
    logWarn("Датчик температуры восстановлен. Управление реле возвращено в обычный режим.", source)

    // Возвращаем сохранённый режим после аварийного выключения.
    if (options.failureBehavior == 0 && variables.lastUserTargetState != null) {
        if (service && getTargetState(service) !== variables.lastUserTargetState) {
            logWarn(`Восстанавливаем Целевой режим: ${variables.lastUserTargetState}`, source)
            setTargetState(service, variables.lastUserTargetState)
        }
    }

    // Прогоним обычную логику управления реле (sensorFailed уже false).
    const currentTempChar = service ? service.getCharacteristic(HC.CurrentTemperature) : null
    if (currentTempChar) {
        handleHeatingCoolingLogic(currentTempChar, options, variables)
    }
}

// Проверка состояния датчика. Срабатывает по cron каждые 15 минут.
function checkSensorFailure(service, variables, options) {
    try {
        if (!options.sensor || options.sensor === '') return
        if (!service) return
        if (!isCurrentScenarioInstance(service, variables)) return
        const sensorChar = service.getCharacteristic(HC.CurrentTemperature)

        // Пользовательское выключение снимает отказ без аварийных команд и уведомлений.
        if (isThermostatOffByUser(service, variables)) {
            if (variables.sensorFailed) {
                variables.sensorFailed = false
                logDebug("Термостат выключен — отслеживание отказа датчика приостановлено", sensorChar, options.debug)
            }
            return
        }

        const timeoutMs = getFailureTimeoutMinutes(options) * 60 * 1000
        if (!variables.lastUpdateTime) {
            // Если ни одного обновления не было: отсчитываем от запуска
            variables.lastUpdateTime = Date.now()
            logDebug("Проверка датчика: lastUpdateTime неизвестно, инициализируем", sensorChar, options.debug)
            return
        }
        const elapsed = Date.now() - variables.lastUpdateTime
        const elapsedMin = Math.round(elapsed / 60000)
        const timeoutMin = Math.round(timeoutMs / 60000)
        logDebug(`Проверка датчика: с последнего обновления ${elapsedMin} мин (timeout ${timeoutMin} мин)`, sensorChar, options.debug)
        if (elapsed <= timeoutMs) {
            recoverFromSensorFailure(service, variables, options, sensorChar)
            return
        }
        if (!variables.sensorFailed) {
            variables.sensorFailed = true
            const sensorService = getDevice(options, "sensor")
            const sensorName = sensorService ? getDeviceName(sensorService) : options.sensor
            const behaviorText = describeFailureBehavior(options.failureBehavior)
            logError(`Нет показаний от датчика температуры (${sensorName}) уже ${elapsedMin} мин. Отказ датчика: ${behaviorText}`, sensorChar)
        }
        applyFailureBehavior(service, options, sensorChar, variables)
    } catch (e) {
        logError("Ошибка проверки отказа датчика: " + e.toString())
    }
}

// Запускает периодическую проверку отказа датчика (раз в 15 минут).
function startFailureCheckCron(service, variables, options) {
    if (variables.failureCheckTask) return
    logDebug(`Создаём cron 'каждые 15 мин' для проверки отказа датчика (timeout ${getFailureTimeoutMinutes(options)} мин)`, service.getCharacteristic(HC.CurrentTemperature), options.debug)
    variables.failureCheckTask = Cron.schedule("0 */15 * * * *", function () {
        if (!isCurrentScenarioInstance(service, variables)) {
            variables.failureCheckTask.clear()
            return
        }
        checkSensorFailure(service, variables, options)
    })
}

function getDevice(options, name) {
    if (!options[name] || options[name] === '') {
        return undefined
    }

    try {
        const cdata = options[name].split('.');
        if (cdata.length < 2) {
            return undefined
        }
        const aid = cdata[0];
        const sid = cdata[1];
        const accessory = Hub.getAccessory(aid)
        if (!accessory) {
            return undefined
        }
        const service = accessory.getService(sid)
        if (!service) {
            logError("Выбранное устройство не найдено: " + options[name], undefined)
            return undefined
        }
        return service
    } catch (e) {
        logError("Ошибка при получении устройства: " + e.toString(), undefined)
        return undefined
    }
}

function logWarn(text, source) {
    console.warn(getLogText(text, source));
}
function logError(text, source) {
    console.error(getLogText(text, source));
}
// debug передаётся третьим аргументом. console.info соответствует уровню «Информация».
function logDebug(text, source, debug) {
    if (!debug) return
    console.info(getLogText(text, source));
}
function getLogText(text, source) {
    if (source) {
        return `${text} | ${DEBUG_TITLE} ${getDeviceName(source.getService())}`
    } else {
        return `${text} | ${DEBUG_TITLE}`
    }
}

function getDeviceName(service) {
    const acc = service.getAccessory();
    const room = acc.getRoom().getName()
    const accName = acc.getName()
    const sName = service.getName()
    return room + " -> " + (accName === sName ? accName : accName + " " + sName) + " (" + service.getUUID() + ")" + (!service.isVisible() ? ". Скрыт" : "")
}

// подготовка списка характеристик для выбора в настройке логики
function getServicesByServiceAndCharacteristicType(serviceTypes, characteristicTypes) {
    let unsortedServicesList = [];
    Hub.getAccessories().forEach((a) => {
        a.getServices()
            .filter((s) => serviceTypes.indexOf(s.getType()) >= 0)
            .filter((s) => characteristicTypes.some((c) => s.getCharacteristic(c)))
            .forEach((s) => {
                let name = getDeviceName(s);
                unsortedServicesList.push({
                    name: { ru: name, en: name },
                    value: s.getUUID()
                });
            });
    });
    let sortedServicesList = [{ name: { ru: "Не выбрано", en: "Not selected" }, value: '' }];
    unsortedServicesList.sort((a, b) => a.name.ru.localeCompare(b.name.ru)).forEach((s) => sortedServicesList.push(s));
    return sortedServicesList;
}

// Минимальный шаг времени до отказа датчика (минуты). См. опцию failureTimeout.
const FAILURE_TIMEOUT_STEP_MIN = 15
const DEFAULT_FLOOR_COMFORT_MAX_DELTA = 3
const RELAYS_PER_GROUP = 5
// Константа для отладки
const DEBUG_TITLE = "Виртуальный термостат: ";

function getAccessoryIdFromUUID(uuid) {
    if (!uuid) {
        return undefined
    }
    const parts = uuid.toString().split('.')
    if (parts.length >= 1) {
        return parts[0]
    }
    return undefined
}

function isSelfChangeByContext(context) {
    // Проверяем, что изменение произошло сценарием (self change)
    // Шаблон: 'LOGIC <- C <- LOGIC'
    const elements = context.toString().split(' <- ')
    return elements.length >= 3 &&
        elements[0].startsWith('LOGIC') &&
        elements[1].startsWith('C') &&
        elements[2] === elements[0];
}
