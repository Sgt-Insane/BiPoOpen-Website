// Regelversion eines Knecht-Spiels (match.knechtRules). Ab 2: erst werfen beide, dann On Fire, Balls Back, Nachwurf.
// Fehlt sie, gilt die alte Reihenfolge (On Fire sofort). Alle Handys rechnen den Spielstand selbst aus den Wuerfen aus, sie brauchen also dieselbe Version:
// die neue gilt nur, wenn jedes Handy im Spiel sie kennt (device.rules, fehlt bei aelteren Seiten).

type RulesDevice = { rules?: number | null };

export const cleanKnechtRules = (raw: unknown): number | undefined =>
    Number.isInteger(raw) && (raw as number) >= 1 && (raw as number) <= 100 ? raw as number : undefined;

export const knowsRules = (device: RulesDevice, rules: number | undefined) => !rules || rules < 2 || (device.rules ?? 1) >= rules;

// match mit genau dieser Version (undefined = ohne)
export const withKnechtRules = (match: any, rules: number | undefined) => {
    const { knechtRules: _knechtRules, ...rest } = match;
    return rules ? { ...rest, knechtRules: rules } : rest;
};

// Neues Spiel (auch Revanche): die Version vom Handy, wenn alle Handys sie kennen
export const rulesForNewGame = (raw: unknown, devices: RulesDevice[]) => {
    const rules = cleanKnechtRules(raw);
    return devices.every(device => knowsRules(device, rules)) ? rules : undefined;
};

// Aenderung an einem gespeicherten Spiel: eine vorhandene Version bleibt
export const keepKnechtRules = (body: any, current: unknown) =>
    body && 'knechtRules' in body ? withKnechtRules(body, cleanKnechtRules(current) ?? cleanKnechtRules(body.knechtRules)) : body;
