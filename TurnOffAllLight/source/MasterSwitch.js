/**
 * Мастер-выключатель 2.0. Для вызова из кода достаточно MasterSwitch.json.
 *
 * global.masterSwitch()                            // лампы и выключатели всего дома
 * global.masterSwitch({ rooms: "Кухня" })          // одна комната
 * global.masterSwitch({ lightbulbs: false, switches: false, additionalDevices: "130.2" })
 *
 * Пример ухода с задержкой и возможностью возврата
 * global.masterSwitch({
 *     scenarioId: "уход",                          // необязательно, для адресных команд
 *     rooms: ["Кухня", "Прихожая"],               // [] — весь дом
 *     excludeRooms: [], excludeAccessories: ["130.2"],
 *     lightbulbs: true, switches: true, outlets: false, hidden: false,
 *     additionalDevices: [200],                    // явно добавить устройство
 *     interval: 500, turnOffOrder: [42],           // интервал в мс
 *     delayedDevices: ["42.10"], delayedTurnOffTime: 15000, // в мс после основной группы
 *     verifyTurnOff: true,                         // одна проверка через 5 секунд
 *     confirmTurnOff: false,                       // повторить команду в течение 10 секунд
 *     turnOffDelay: 10,                            // секунды до начала, повтор отменяет
 *     turnBackOn: true, turnBackOnTime: 30,        // секунды для ручного возврата
 *     debug: false
 * })
 *
 * global.masterSwitchStatus("уход")                // confirm, delay, running, verify, restore, idle
 * global.masterSwitchCancel("уход")                // отменить оставшиеся действия
 * global.masterSwitchTurnBackOn("уход")            // вернуть прежние значения
 * Без ID каждая из трёх функций выбирает последний подходящий запуск.
 */

let cachedMasterSwitchFunctions = null;

function masterSwitchApi() {
    if (!cachedMasterSwitchFunctions) {
        cachedMasterSwitchFunctions = masterSwitchFunctionsFactory();
    }
    return cachedMasterSwitchFunctions;
}

function masterSwitch(params) {
    // Явно переданный undefined может быть ошибкой вызывающего сценария.
    return masterSwitchApi().start(arguments.length === 0 ? {} : params);
}

function masterSwitchCancel(scenarioId) {
    return masterSwitchApi().cancel(scenarioId);
}

function masterSwitchStatus(scenarioId) {
    return masterSwitchApi().status(scenarioId);
}

function masterSwitchTurnBackOn(scenarioId, debug) {
    return masterSwitchApi().restore(scenarioId, debug);
}

// Совместимость с прежними вызовами из блоков кода.
function turnOffLight(excludeRooms, excludeAccessories) {
    return masterSwitch({ excludeRooms: excludeRooms || [], excludeAccessories: excludeAccessories || [] });
}

function turnAllOff(params) {
    return masterSwitch(params);
}

function masterSwitchFunctionsFactory() {
    const CONFIRM_WINDOW_MS = 10000;
    const VERIFY_DELAY_MS = 5000;
    const TURN_OFF_CHARACTERISTICS = [
        { type: HC.On, value: false },
        { type: HC.TargetHeatingCoolingState, value: 0 },
        { type: HC.TargetHeaterCoolerState, value: 0 },
        { type: HC.TargetAirPurifierState, value: 0 },
        { type: HC.TargetHumidifierDehumidifierState, value: 0 },
        { type: HC.TargetDoorState, value: 1 }, // закрыть ворота
        { type: HC.TargetPosition, value: 0 },
        { type: HC.Mute, value: true },
        { type: HC.Active, value: 0 }
    ];

    function validateIntegerRange(value, min, max, fallback, name, debug) {
        if (value === undefined) return fallback;
        const number = parseInt(value, 10);
        if (!isNaN(number) && number >= min && number <= max) return number;
        if (debug) console.warn("Мастер-выключатель. Некорректный " + name + ", используется " + fallback);
        return fallback;
    }

    function validatePositiveInteger(value, name, debug, limit) {
        return validateIntegerRange(value, 0, limit || 2147483647, 0, name, debug);
    }

    function getArrayFromValue(value, type) {
        if (!Array.isArray(value)) return typeof value === type ? [value] : [];
        // В Nashorn slice() оставляет массив в контексте вызывающего сценария.
        // Для Set и for...of нужна локальная копия значений по индексам.
        const items = [];
        for (let i = 0; i < value.length; i++) items.push(value[i]);
        return items;
    }

    function idList(value) {
        if (typeof value === "number") return [value];
        return getArrayFromValue(value, "string");
    }

    function parseAccessoryItem(item) {
        // Не преобразуем "130.20" в дробное число и не принимаем числовые префиксы опечаток.
        const str = typeof item === "number" || typeof item === "string" ? String(item).trim() : "";
        const match = /^(\d+)(?:\.(\d+))?$/.exec(str);
        if (!match) return { accessoryId: null, serviceId: null };
        const id = parseInt(match[1], 10);
        return { accessoryId: id, serviceId: match[2] ? id + "." + parseInt(match[2], 10) : null };
    }

    // Ключ — ID аксессуара. Пустое множество означает все каналы и поглощает отдельные ID.
    function parseAccessoriesToObject(value) {
        const result = {};
        for (const item of idList(value)) {
            const parsed = parseAccessoryItem(item);
            if (parsed.accessoryId === null) continue;
            const key = String(parsed.accessoryId);
            if (parsed.serviceId === null) {
                result[key] = new Set();
            } else if (!result[key] || result[key].size > 0) {
                if (!result[key]) result[key] = new Set();
                result[key].add(parsed.serviceId);
            }
        }
        return result;
    }

    function mergeAccessoryObjects(target, source) {
        for (const key of Object.keys(source)) {
            if (!target[key] || source[key].size === 0) {
                target[key] = new Set(source[key]);
            } else if (target[key].size > 0) {
                for (const uuid of source[key]) target[key].add(uuid);
            }
        }
        return target;
    }

    function includesService(ids, service) {
        const channels = ids[service.getAccessory().getUUID()];
        return !!channels && (channels.size === 0 || channels.has(service.getUUID()));
    }

    function dedupeDevices(devices) {
        const seen = new Set();
        return devices.filter(function (device) {
            const uuid = device.service.getUUID();
            if (seen.has(uuid)) return false;
            seen.add(uuid);
            return true;
        });
    }

    function optionsFrom(params) {
        const debug = params.debug === true;
        const delay = validatePositiveInteger(params.delayedTurnOffTime, "delayedTurnOffTime", debug, 300000);
        return {
            rooms: getArrayFromValue(params.rooms, "string"),
            excludeRooms: getArrayFromValue(params.excludeRooms, "string"),
            excludeAccessories: idList(params.excludeAccessories),
            additionalDevices: idList(params.additionalDevices),
            delayedDevices: delay > 0 ? idList(params.delayedDevices) : [],
            delayedTurnOffTime: delay,
            lightbulbs: params.lightbulbs !== false,
            switches: params.switches !== false,
            outlets: params.outlets === true,
            hidden: params.hidden === true,
            interval: validatePositiveInteger(params.interval, "interval", debug, 60000),
            turnOffOrder: idList(params.turnOffOrder),
            verifyTurnOff: params.verifyTurnOff !== false,
            confirmTurnOff: params.confirmTurnOff === true,
            turnOffDelay: validateIntegerRange(params.turnOffDelay, 0, 3600, 0, "turnOffDelay", debug),
            turnBackOn: params.turnBackOn === true,
            turnBackOnTime: validateIntegerRange(params.turnBackOnTime, 5, 3600, 5, "turnBackOnTime", debug),
            triggerServiceId: params.triggerServiceId,
            debug: debug
        };
    }

    function collectFromRooms(options, excluded) {
        const devices = [];
        const selected = new Set(options.rooms);
        const skipped = new Set(options.excludeRooms);
        const found = new Set();
        for (const room of Hub.getRooms()) {
            const name = room.getName();
            if (selected.size > 0 && !selected.has(name)) continue;
            found.add(name);
            if (skipped.has(name)) continue;
            for (const accessory of room.getAccessories()) {
                if (accessory.getModelId() === "Sprut.hub") continue;
                const infoService = accessory.getService(HS.AccessoryInformation);
                const online = infoService && infoService.getCharacteristic(HC.C_Online);
                if (!online || online.getValue() === false) continue;
                for (const service of accessory.getServices()) {
                    const type = service.getType();
                    const enabled = (type === HS.Lightbulb && options.lightbulbs) ||
                        (type === HS.Switch && options.switches) || (type === HS.Outlet && options.outlets);
                    if (!enabled || (!options.hidden && !service.isVisible()) || includesService(excluded, service)) continue;
                    const on = service.getCharacteristic(HC.On);
                    if (on && on.getValue()) devices.push({ service: service });
                }
            }
        }
        if (options.debug) {
            for (const name of selected) {
                if (!found.has(name)) console.warn("Комната «" + name + "» не найдена");
            }
        }
        return devices;
    }

    // Некоторые сервисы не поддерживают часть характеристик и при запросе бросают исключение.
    function getCharacteristic(service, type) {
        try {
            return service.getCharacteristic(type);
        } catch (error) {
            return null;
        }
    }

    function collectExplicit(ids, debug) {
        const devices = [];
        function add(service) {
            if (!service) return;
            for (const command of TURN_OFF_CHARACTERISTICS) {
                if (getCharacteristic(service, command.type)) {
                    devices.push({ service: service });
                    return;
                }
            }
        }
        for (const key of Object.keys(ids)) {
            try {
                const accessory = Hub.getAccessory(parseInt(key, 10));
                if (!accessory) {
                    if (debug) console.warn("Аксессуар не найден " + key);
                    continue;
                }
                if (ids[key].size === 0) {
                    for (const service of accessory.getServices()) add(service);
                } else {
                    for (const uuid of ids[key]) {
                        const service = accessory.getService(parseInt(uuid.split(".")[1], 10));
                        if (!service && debug) console.warn("Сервис не найден " + uuid);
                        add(service);
                    }
                }
            } catch (error) {
                if (debug) console.warn("Ошибка доступа к аксессуару " + key + " — " + error.message);
            }
        }
        return devices;
    }

    function orderDevices(devices, options) {
        if (!options.interval || !options.turnOffOrder.length) return devices;
        const ordered = [];
        let remaining = devices;
        for (const item of options.turnOffOrder) {
            const ids = parseAccessoriesToObject(item);
            const before = remaining.length;
            remaining = remaining.filter(function (device) {
                if (!includesService(ids, device.service)) return true;
                ordered.push(device);
                return false;
            });
            if (options.debug && before === remaining.length) console.warn("Устройство не найдено в очереди " + item);
        }
        return ordered.concat(remaining);
    }

    function collectDevices(options) {
        const excluded = parseAccessoriesToObject(options.excludeAccessories);
        const additional = parseAccessoriesToObject(options.additionalDevices);
        const delayed = parseAccessoriesToObject(options.delayedDevices);
        // Явное добавление важнее исключения, задержка важнее немедленного выключения.
        const skipNow = mergeAccessoryObjects(mergeAccessoryObjects({}, excluded), delayed);
        const roomDevices = collectFromRooms(options, skipNow);
        const extra = collectExplicit(additional, options.debug).filter(function (device) {
            return !includesService(delayed, device.service);
        });
        const later = collectExplicit(delayed, options.debug).filter(function (device) {
            return !includesService(excluded, device.service) || includesService(additional, device.service);
        });
        const now = orderDevices(dedupeDevices(roomDevices.concat(extra)), options);
        if (options.debug) {
            console.info("Мастер-выключатель. Сразу " + now.length + ", с задержкой " + later.length);
        }
        return { now: now, later: later };
    }

    // У каждого запуска только один следующий шаг и независимый таймер истечения возврата.
    // Завершённые запуски удаляются, чтобы не хранить ссылки на устройства бессрочно.
    const active = new Map();
    let changeOrder = 0;

    function hasId(id) {
        return id !== undefined && id !== null && String(id) !== "";
    }

    function keyFor(id, options) {
        if (hasId(id)) return "id:" + id;
        // Повтор одинаковой команды подтверждает её или отменяет задержку. Остальные
        // безымянные вызовы независимы, даже когда совпадают все настройки.
        if (options.confirmTurnOff || options.turnOffDelay > 0) {
            return "command:" + JSON.stringify(options);
        }
        return {};
    }

    function findRun(id, eligible, byLastChange) {
        if (hasId(id)) {
            const run = active.get("id:" + id);
            return run && eligible(run) ? run : null;
        }
        let latest = null;
        for (const run of active.values()) {
            if (eligible(run) && (!byLastChange || !latest || run.lastChange > latest.lastChange)) latest = run;
        }
        return latest;
    }

    function status(id) {
        const run = findRun(id, function () { return true; });
        return run ? run.phase : "idle";
    }

    function dispose(run) {
        if (run.timer !== null) clear(run.timer);
        if (run.expiry !== null) clear(run.expiry);
        if (active.get(run.key) === run) active.delete(run.key);
    }

    function perform(run, step) {
        try {
            step();
        } catch (error) {
            dispose(run);
            console.error("Мастер-выключатель. Ошибка на этапе " + run.phase + " — " + error.message);
        }
    }

    function schedule(run, phase, ms, next) {
        run.phase = phase;
        run.timer = setTimeout(function () {
            if (active.get(run.key) !== run || run.timer === null) return;
            run.timer = null;
            perform(run, next);
        }, ms);
    }

    function finish(run) {
        if (run.expiry !== null) {
            run.phase = "restore";
        } else {
            dispose(run);
        }
    }

    function openRestoreWindow(run) {
        if (!run.snapshot.length || run.expiry !== null) return;
        run.expiry = setTimeout(function () {
            if (active.get(run.key) !== run) return;
            run.expiry = null;
            run.snapshot = [];
            if (run.phase === "restore") dispose(run);
        }, run.options.turnBackOnTime * 1000);
    }

    function cancel(id) {
        const run = findRun(id, function (candidate) { return candidate.timer !== null; });
        if (!run) return false;
        clear(run.timer);
        run.timer = null;
        // При отмене на середине очереди оставляем возможность вернуть уже изменённые значения.
        openRestoreWindow(run);
        finish(run);
        return true;
    }

    function restore(id, debug) {
        const run = findRun(id, function (candidate) { return candidate.snapshot.length > 0; }, true);
        if (!run) return false;
        dispose(run);
        for (const entry of run.snapshot) {
            try {
                entry.characteristic.setValue(entry.value);
            } catch (error) {
                if (debug) console.error("Не удалось вернуть значение — " + error.message);
            }
        }
        // Команда обработана. Даже при ошибке устройства повторное нажатие не запускает выключение.
        return true;
    }

    function turnOff(run, device) {
        const service = device.service;
        const options = run.options;
        // Возврат не должен открывать ворота или повторно запускать сам выключатель.
        const remember = options.turnBackOn && run.phase !== "verify" &&
            service.getType() !== HS.GarageDoorOpener && service.getUUID() !== options.triggerServiceId;
        for (const command of TURN_OFF_CHARACTERISTICS) {
            try {
                const characteristic = getCharacteristic(service, command.type);
                if (!characteristic) continue;
                const previous = characteristic.getValue();
                if (previous === command.value) continue;
                characteristic.setValue(command.value);
                if (remember && command.type !== HC.TargetDoorState) {
                    run.snapshot.push({ characteristic: characteristic, value: previous });
                    run.lastChange = ++changeOrder;
                }
                if (options.debug) console.info("Выключен сервис " + service.getUUID() + " — " + command.type);
            } catch (error) {
                if (options.debug) console.error("Ошибка выключения " + service.getUUID() + " — " + error.message);
            }
        }
    }

    function stillOn(device) {
        for (const command of TURN_OFF_CHARACTERISTICS) {
            try {
                const characteristic = getCharacteristic(device.service, command.type);
                if (characteristic && characteristic.getValue() !== command.value) return true;
            } catch (error) {
                // Проверяем остальные характеристики независимо от ошибки чтения.
            }
        }
        return false;
    }

    function sendGroup(run, devices, interval, done) {
        let index = 0;
        function sendNext() {
            while (index < devices.length) {
                turnOff(run, devices[index++]);
                if (interval > 0 && index < devices.length) {
                    schedule(run, run.phase, interval, sendNext);
                    return;
                }
            }
            done();
        }
        sendNext();
    }

    function execute(run) {
        const options = run.options;
        run.phase = "running";
        // Выбираем устройства только после общей задержки. Проверка получает ровно
        // те же сервисы, без повторного разворачивания ID целых аксессуаров.
        const groups = collectDevices(options);
        const all = groups.now.concat(groups.later);

        function complete() {
            openRestoreWindow(run);
            if (!options.verifyTurnOff || !all.length) {
                finish(run);
                return;
            }
            schedule(run, "verify", VERIFY_DELAY_MS, function () {
                sendGroup(run, all.filter(stillOn), options.interval, function () { finish(run); });
            });
        }

        sendGroup(run, groups.now, options.interval, function () {
            if (!groups.later.length) {
                complete();
                return;
            }
            schedule(run, "running", options.delayedTurnOffTime, function () {
                sendGroup(run, groups.later, 0, complete);
            });
        });
    }

    function start(params) {
        if (!params || typeof params !== "object" || Array.isArray(params)) {
            console.error("masterSwitch ожидает объект параметров. Для всего дома вызовите global.masterSwitch() без аргументов");
            return;
        }
        if (params.forceCancel === true) return cancel(params.scenarioId);

        const options = optionsFrom(params);
        const key = keyFor(params.scenarioId, options);
        const previous = active.get(key);
        const confirmed = previous && previous.phase === "confirm" &&
            JSON.stringify(previous.options) === JSON.stringify(options);
        if (previous) {
            dispose(previous);
            if (previous.phase === "delay") {
                if (options.debug) console.info("Повторная команда отменила выключение");
                return;
            }
        }

        const run = { key: key, options: options, timer: null, expiry: null, snapshot: [], phase: "idle" };
        active.set(key, run);
        if (options.confirmTurnOff && !confirmed) {
            if (options.debug) console.info("Повторите команду в течение " + (CONFIRM_WINDOW_MS / 1000) + " секунд");
            schedule(run, "confirm", CONFIRM_WINDOW_MS, function () { dispose(run); });
        } else if (options.turnOffDelay > 0) {
            if (options.debug) console.info("Выключение через " + options.turnOffDelay + " с");
            schedule(run, "delay", options.turnOffDelay * 1000, function () { execute(run); });
        } else {
            perform(run, function () { execute(run); });
        }
    }

    return {
        start: start,
        status: status,
        cancel: cancel,
        restore: restore,
        parseAccessoryItem: parseAccessoryItem,
        parseAccessoriesToObject: parseAccessoriesToObject,
        mergeAccessoryObjects: mergeAccessoryObjects,
        dedupeDevices: dedupeDevices,
        getArrayFromValue: getArrayFromValue,
        validatePositiveInteger: validatePositiveInteger,
        validateIntegerRange: validateIntegerRange
    };
}
