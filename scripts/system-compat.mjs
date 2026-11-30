export const MODULE_ID = "pf2e-dailies-apparition-fix";
export const ANACHRONISM_ID = "pf2e-anachronism";

const ANACHRONISM_SOURCE_PACKS = new Set(["classes", "class-features", "feats", "familiar-abilities"]);

export function isPf2e() {
    return game.system.id === "pf2e";
}

export function isSf2e() {
    return game.system.id === "sf2e";
}

export function isAnachronismActive() {
    return !!game.modules.get(ANACHRONISM_ID)?.active;
}

export function isRuntimeSupported() {
    return isPf2e() || (isSf2e() && isAnachronismActive());
}

export function notifyRuntimeRequirement() {
    if (!isSf2e() || isAnachronismActive()) return false;
    ui.notifications.warn(game.i18n.localize(`${MODULE_ID}.Notify.AnachronismRequired`));
    return true;
}

export function getApparitionPackIds() {
    if (isSf2e()) return isAnachronismActive() ? ["pf2e-anachronism.class-features"] : [];
    return isPf2e() ? ["pf2e.classfeatures", "pf2e-anachronism.class-features"] : [];
}

export function getFeatPackIds() {
    if (isSf2e()) return isAnachronismActive() ? ["pf2e-anachronism.feats"] : [];
    return isPf2e() ? ["pf2e.feats-srd", "pf2e-anachronism.feats"] : [];
}

export function getSpellUuid(id) {
    return isSf2e() ? `Compendium.sf2e.spells.Item.${id}` : `Compendium.pf2e.spells-srd.Item.${id}`;
}

export function normalizeSourceId(source) {
    if (typeof source !== "string" || !isSf2e()) return source;
    const match = /^Compendium\.sf2e\.([^.]+)\.Item\./.exec(source);
    if (!match || !ANACHRONISM_SOURCE_PACKS.has(match[1])) return source;
    return source.replace(/^Compendium\.sf2e\./, "Compendium.pf2e-anachronism.");
}

export function getSystemFlagNamespace() {
    return game.system.id;
}

export function getDefaultIconPath(name = "mystery-man") {
    return `systems/${game.system.id}/icons/default-icons/${name}.svg`;
}
