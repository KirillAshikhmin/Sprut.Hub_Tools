import type { InfoMeta, ManifestFile, ScenarioTemplateJson, ScenarioType } from "./types.js";

export interface BuildJsonInput {
  type: ScenarioType;
  source: string; // дословный текст .js -> data
  info: InfoMeta; // распарсенные литеральные поля (пусто для GLOBAL)
  manifestFile: ManifestFile;
  existingJson?: ScenarioTemplateJson | null;
  folderName: string; // fallback для name
}

/** Собирает объект scenarioTemplate по правилам §5 спеки. */
export function buildScenarioJson(input: BuildJsonInput): ScenarioTemplateJson {
  const { type, source, info, manifestFile: mf, existingJson: ex, folderName } = input;
  const isLogic = type === "LOGIC";

  const name = isLogic
    ? info.name ?? mf.name ?? ex?.name ?? folderName
    : mf.name ?? ex?.name ?? folderName;

  const desc = isLogic
    ? info.description ?? mf.desc ?? ex?.desc ?? ""
    : mf.desc ?? ex?.desc ?? "";

  const active = firstDefined(isLogic ? info.active : undefined, mf.active, ex?.active, true) as boolean;
  const sync = firstDefined(isLogic ? info.sync : undefined, mf.sync, ex?.sync, false) as boolean;

  const onStart = isLogic ? info.onStart ?? ex?.onStart ?? true : undefined;
  return normalizeTemplate({ name, desc, active, onStart, sync, data: source, type });
}

/** Порядок полей экспорта и обязательный автозапуск GLOBAL, в том числе для старых JSON. */
function normalizeTemplate(t: ScenarioTemplateJson): ScenarioTemplateJson {
  const { name, desc, active, sync, data, type } = t;
  const onStart = type === "GLOBAL" ? true : t.onStart;
  return { name, desc, active, ...(onStart === undefined ? {} : { onStart }), sync, data, type };
}

/** Сериализация с обёрткой и отступом 2. */
export function serializeScenarioJson(tpl: ScenarioTemplateJson): string {
  return JSON.stringify({ scenarioTemplate: normalizeTemplate(tpl) }, null, 2) + "\n";
}

function firstDefined(...vals: unknown[]): unknown {
  for (const v of vals) if (v !== undefined && v !== null) return v;
  return undefined;
}
