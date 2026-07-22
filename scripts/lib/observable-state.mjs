import crypto from "node:crypto";

function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stableValue(value[key])]));
}

function normalizedEntries(entries = []) {
  return entries.map((entry) => stableValue(entry)).sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)));
}

export function normalizeObservableState({ actedTarget = {}, overlays = [], interactiveStates = [] } = {}) {
  return stableValue({
    actedTarget: {
      type: actedTarget.type || "",
      tag: actedTarget.tag || "",
      role: actedTarget.role || "",
      inputType: actedTarget.inputType || "",
    },
    overlays: normalizedEntries(overlays),
    interactiveStates: normalizedEntries(interactiveStates),
  });
}

export function semanticObservableHash(state) {
  return crypto.createHash("sha256").update(JSON.stringify(normalizeObservableState(state))).digest("hex");
}
