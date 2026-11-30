export async function runSystemCompatibilityTests({
    test,
    assert,
    equal,
    actor,
    add,
    doc,
    documents,
    core,
    wandering,
    custom,
    ID,
    settings,
    callbacks,
    getNotices,
}) {
    const originalModules = game.modules;
    const originalApi = game.modules.get(ID)?.api;
    const compat = () => import("../scripts/system-compat.mjs");
    const managerData = () => import("../scripts/manager-data.mjs");
    const withSystem = async (id, version, anachronism, fn) => {
        const previousSystem = game.system;
        const previousModules = game.modules;
        game.system = { id, version };
        game.modules = new Map(originalModules);
        game.modules.set("pf2e-anachronism", { active: !!anachronism });
        settings.set("enabled", true);
        try {
            await fn();
        } finally {
            game.system = previousSystem;
            game.modules = previousModules;
            const module = game.modules.get(ID);
            if (module) module.api = originalApi;
            settings.set("enabled", true);
        }
    };
    const animistActor = () => {
        const a = actor();
        a.class = add(a, {
            type: "class",
            name: "Animist",
            _stats: { compendiumSource: "Compendium.sf2e.classes.Item.9KiqZVG9r5g8mC4V" },
        });
        add(a, {
            type: "feat",
            name: "Apparition Attunement",
            system: { slug: "apparition-attunement", rules: [] },
            _stats: { compendiumSource: "Compendium.sf2e.class-features.Item.AHMjKkIx21AoMc9W" },
        });
        game.actors.push(a);
        return a;
    };
    const apparitionFixture = () => {
        const spellUuid = "Compendium.pf2e-anachronism.spells.Item.FZMVLL7HvasjiM6D";
        const vesselUuid = "Compendium.pf2e-anachronism.spells.Item.t1e3U2eluRsp2izf";
        const apparition = doc({
            type: "feat",
            name: "Echo of Lost Moments",
            _stats: { compendiumSource: "Compendium.sf2e.class-features.Item.UbOFa3BBHO8HwLJR" },
            system: {
                traits: { value: ["animist"], otherTags: ["animist-apparition"] },
                rules: [],
                description: {
                    value: `<hr><p><strong>Skills</strong> Forest Lore</p><ul><li>@UUID[${spellUuid}]{Store Time}</li></ul><p>@UUID[${vesselUuid}]{Discomfiting Whispers}</p>`,
                },
            },
        });
        apparition.uuid = "Compendium.pf2e-anachronism.class-features.Item.UbOFa3BBHO8HwLJR";
        const spell = doc({
            type: "spell",
            name: "Store Time",
            system: { level: { value: 3 }, traits: { value: ["focus"], traditions: ["divine"] } },
        });
        spell.uuid = spellUuid;
        const vessel = doc({
            type: "spell",
            name: "Discomfiting Whispers",
            system: { level: { value: 1 }, traits: { value: ["focus", "animist"], traditions: ["divine"] } },
        });
        vessel.uuid = vesselUuid;
        documents.set(apparition.uuid, apparition);
        documents.set(spell.uuid, spell);
        documents.set(vessel.uuid, vessel);
        return { apparition, spell, vessel };
    };

    await test("PF2e without Anachronism keeps the existing compatibility contract", async () => {
        await withSystem("pf2e", "8.6.1", false, async () => {
            const system = await compat();
            equal(system.isRuntimeSupported(), true);
            equal(system.getApparitionPackIds(), ["pf2e.classfeatures", "pf2e-anachronism.class-features"]);
            equal(system.getFeatPackIds(), ["pf2e.feats-srd", "pf2e-anachronism.feats"]);
            equal(system.getSpellUuid("rfZpqmj0AIIdkVIs"), "Compendium.pf2e.spells-srd.Item.rfZpqmj0AIIdkVIs");
            equal(
                system.normalizeSourceId("Compendium.pf2e.classfeatures.Item.AHMjKkIx21AoMc9W"),
                "Compendium.pf2e.classfeatures.Item.AHMjKkIx21AoMc9W",
            );
            equal(system.getSystemFlagNamespace(), "pf2e");
        });
    });

    await test("SF2e with Anachronism uses the real packs and source aliases", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            const system = await compat();
            equal(system.isRuntimeSupported(), true);
            equal(system.getApparitionPackIds(), ["pf2e-anachronism.class-features"]);
            equal(system.getFeatPackIds(), ["pf2e-anachronism.feats"]);
            equal(system.getSpellUuid("rfZpqmj0AIIdkVIs"), "Compendium.sf2e.spells.Item.rfZpqmj0AIIdkVIs");
            equal(
                system.normalizeSourceId("Compendium.sf2e.class-features.Item.AHMjKkIx21AoMc9W"),
                "Compendium.pf2e-anachronism.class-features.Item.AHMjKkIx21AoMc9W",
            );
            equal(system.getSystemFlagNamespace(), "sf2e");
            equal(system.getDefaultIconPath("spell"), "systems/sf2e/icons/default-icons/spell.svg");
        });
    });

    await test("SF2e without Anachronism is unsupported and explains the requirement", async () => {
        await withSystem("sf2e", "1.7.2", false, async () => {
            const system = await compat();
            equal(system.isRuntimeSupported(), false);
            equal(core.isEnabled(), false);
            equal(system.notifyRuntimeRequirement(), true);
            assert(getNotices().includes(`${ID}.Notify.AnachronismRequired`));
        });
    });

    await test("SF2e source IDs recognize Animist access class and apparition identity", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            const a = animistActor();
            const { apparition } = apparitionFixture();
            equal(core.actorHasApparitionAccess(a), true);
            equal(core.isAnimistClass(a), true);
            equal(core.getAnimistCastingMode(a), "class");
            equal(core.getApparitionKey(apparition), "Compendium.pf2e-anachronism.class-features.Item.UbOFa3BBHO8HwLJR");
            equal(core.supportsLoreRuleElements(), true);
        });
    });

    await test("PF2e apparition keys keep the historical sourceId priority", async () => {
        await withSystem("pf2e", "8.6.1", false, async () => {
            const item = doc({
                type: "feat",
                name: "Duplicated Apparition",
                _stats: {
                    compendiumSource: "Compendium.pf2e.classfeatures.Item.duplicate",
                    duplicateSource: "Compendium.pf2e.classfeatures.Item.original",
                },
            });
            Object.defineProperty(item, "sourceId", { value: "Compendium.pf2e.classfeatures.Item.original" });
            equal(core.getApparitionKey(item), "Compendium.pf2e.classfeatures.Item.original");
        });
    });

    await test("SF2e bonding reuses managed spells with sourceId aliases", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            const a = animistActor();
            const { apparition, spell, vessel } = apparitionFixture();
            await core.addApparition(a, apparition.uuid, { silent: true, autoPrimary: false });
            const managedSpell = a.items.find((item) => item.type === "spell" && item.sourceId === spell.uuid);
            const managedVessel = a.items.find((item) => item.type === "spell" && item.sourceId === vessel.uuid);
            assert(managedSpell);
            assert(managedVessel);
            await managedSpell.update({ "_stats.compendiumSource": "Compendium.sf2e.spells.Item.FZMVLL7HvasjiM6D" });
            await managedVessel.update({ "_stats.compendiumSource": "Compendium.sf2e.spells.Item.t1e3U2eluRsp2izf" });
            await core.addApparition(a, apparition.uuid, { silent: true, autoPrimary: false });
            equal(a.items.filter((item) => item.type === "spell" && item.sourceId?.endsWith(".FZMVLL7HvasjiM6D")).length, 1);
            equal(a.items.filter((item) => item.type === "spell" && item.sourceId?.endsWith(".t1e3U2eluRsp2izf")).length, 1);
            equal(core.getVesselSpellForApparition(a, core.getBondedApparitionFeats(a)[0])?.id, managedVessel.id);
        });
    });

    await test("custom compendium spells with the same document ID remain distinct", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            const a = animistActor();
            const { vessel } = apparitionFixture();
            const makeApparition = (uuid, spellUuid, name) => {
                const item = doc({
                    type: "feat",
                    name,
                    system: {
                        traits: { value: ["animist"], otherTags: ["animist-apparition"] },
                        rules: [],
                        description: { value: `<ul><li>@UUID[${spellUuid}]{Custom Spell}</li></ul><p>@UUID[${vessel.uuid}]{Vessel}</p>` },
                    },
                });
                item.uuid = uuid;
                documents.set(uuid, item);
                return item;
            };
            const firstUuid = "Compendium.custom-a.spells.Item.sharedSpell";
            const secondUuid = "Compendium.custom-b.spells.Item.sharedSpell";
            for (const [uuid, name] of [
                [firstUuid, "Custom A"],
                [secondUuid, "Custom B"],
            ]) {
                const spell = doc({ type: "spell", name, system: { level: { value: 1 }, traits: { value: [] } } });
                spell.uuid = uuid;
                documents.set(uuid, spell);
            }
            const first = makeApparition("Compendium.custom-a.class-features.Item.first", firstUuid, "Custom Apparition A");
            const second = makeApparition("Compendium.custom-b.class-features.Item.second", secondUuid, "Custom Apparition B");
            await core.addApparition(a, first.uuid, { silent: true, autoPrimary: false });
            await core.addApparition(a, second.uuid, { silent: true, autoPrimary: false });
            equal(a.items.filter((item) => item.type === "spell" && item.sourceId?.endsWith(".sharedSpell")).length, 2);
        });
    });

    await test("PF2e keeps distinct spell packs separate even when document IDs match", async () => {
        await withSystem("pf2e", "8.6.1", false, async () => {
            const a = actor();
            a.class = add(a, {
                type: "class",
                name: "Animist",
                _stats: { compendiumSource: "Compendium.pf2e.classes.Item.9KiqZVG9r5g8mC4V" },
            });
            add(a, {
                type: "feat",
                name: "Apparition Attunement",
                system: { slug: "apparition-attunement", rules: [] },
                _stats: { compendiumSource: "Compendium.pf2e.classfeatures.Item.AHMjKkIx21AoMc9W" },
            });
            const { vessel } = apparitionFixture();
            const makeApparition = (uuid, spellUuid, name) => {
                const item = doc({
                    type: "feat",
                    name,
                    system: {
                        traits: { value: ["animist"], otherTags: ["animist-apparition"] },
                        rules: [],
                        description: { value: `<ul><li>@UUID[${spellUuid}]{Shared ID}</li></ul><p>@UUID[${vessel.uuid}]{Vessel}</p>` },
                    },
                });
                item.uuid = uuid;
                documents.set(uuid, item);
                return item;
            };
            const firstUuid = "Compendium.pf2e.spells-srd.Item.sharedSpell";
            const secondUuid = "Compendium.sf2e.spells.Item.sharedSpell";
            for (const [uuid, name] of [
                [firstUuid, "PF2e Shared"],
                [secondUuid, "SF2e Shared"],
            ]) {
                const spell = doc({ type: "spell", name, system: { level: { value: 1 }, traits: { value: [] } } });
                spell.uuid = uuid;
                documents.set(uuid, spell);
            }
            const first = makeApparition("Compendium.pf2e.classfeatures.Item.first", firstUuid, "PF2e Apparition");
            const second = makeApparition("Compendium.pf2e.classfeatures.Item.second", secondUuid, "SF2e Apparition");
            await core.addApparition(a, first.uuid, { silent: true, autoPrimary: false });
            await core.addApparition(a, second.uuid, { silent: true, autoPrimary: false });
            equal(a.items.filter((item) => item.type === "spell" && item.sourceId?.endsWith(".sharedSpell")).length, 2);
        });
    });

    await test("SF2e catalogs load only Anachronism apparitions and wandering feats", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            const pf2eApparition = doc({
                type: "feat",
                name: "PF2e Apparition",
                system: { traits: { otherTags: ["animist-apparition"] }, description: { value: "<ul></ul>" } },
            });
            const sf2eApparition = doc({
                type: "feat",
                name: "Anachronism Apparition",
                system: { traits: { otherTags: ["animist-apparition"] }, description: { value: "<ul></ul>" } },
            });
            game.packs.set("pf2e.classfeatures", { getIndex: async () => [pf2eApparition] });
            game.packs.set("pf2e-anachronism.class-features", { getIndex: async () => [sf2eApparition] });
            const data = await managerData();
            const apparitions = await data.loadAvailableApparitions({ force: true });
            equal(
                apparitions.some((entry) => entry.name === "PF2e Apparition"),
                false,
            );
            equal(
                apparitions.some((entry) => entry.name === "Anachronism Apparition"),
                true,
            );

            const wanderingFeat = (name) => ({
                type: "feat",
                name,
                system: { category: "class", level: { value: 2 }, traits: { value: ["animist", "wandering"] } },
            });
            game.packs.set("pf2e.feats-srd", { getIndex: async () => [wanderingFeat("PF2e Wandering")] });
            game.packs.set("pf2e-anachronism.feats", { getIndex: async () => [wanderingFeat("Anachronism Wandering")] });
            wandering.resetWanderingCache();
            const feats = await wandering.loadAllWanderingFeats();
            equal(
                feats.some((entry) => entry.name === "PF2e Wandering"),
                false,
            );
            equal(
                feats.some((entry) => entry.name === "Anachronism Wandering"),
                true,
            );
        });
    });

    await test("SF2e bonding is idempotent and writes SF2e grant flags", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            const a = animistActor();
            const { apparition, spell, vessel } = apparitionFixture();
            const first = await core.addApparition(a, apparition.uuid, { silent: true, autoPrimary: false });
            assert(first.apparitionFeatId);
            const bonded = core.getBondedApparitionFeats(a);
            equal(bonded.length, 1);
            const feat = bonded[0];
            const attunement = a.itemTypes.feat.find((item) => item.slug === "apparition-attunement");
            equal(feat.flags.sf2e.grantedBy.id, attunement.id);
            assert(Object.values(attunement.flags.sf2e.itemGrants).some((grant) => grant.id === feat.id));
            assert(core.getApparitionEntry(a));
            assert(core.getVesselEntry(a));
            assert(a.items.some((item) => item.type === "spell" && item.sourceId === spell.uuid));
            assert(a.items.some((item) => item.type === "spell" && item.sourceId === vessel.uuid));
            assert(feat.system.rules.some((rule) => rule.key === "ActiveEffectLike" && rule.path.startsWith("system.skills.")));
            const counts = a.items.length;
            await core.addApparition(a, apparition.uuid, { silent: true, autoPrimary: false });
            equal(a.items.length, counts);
            await core.removeApparition(a, apparition.uuid, { silent: true });
            equal(core.getBondedApparitionFeats(a).length, 0);
            assert(!a.items.some((item) => item.type === "spell" && item.sourceId === spell.uuid));
            assert(!a.items.some((item) => item.type === "spell" && item.sourceId === vessel.uuid));
            assert(documents.has(spell.uuid));
            assert(documents.has(vessel.uuid));
        });
    });

    await test("SF2e primary state and preparation profiles preserve normalized keys", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            const a = animistActor();
            const { apparition } = apparitionFixture();
            await core.addApparition(a, apparition.uuid, { silent: true, autoPrimary: false });
            const key = core.getApparitionKey(apparition);
            equal(await core.setPrimaryVessel(a, key, true), true);
            assert(core.getPrimaryVesselState(a).primary.includes(key));
            const profile = await core.saveApparitionProfile(a, "SF2e Daily");
            assert(profile);
            equal(profile.apparitions[0], key);
            await core.removeApparition(a, apparition.uuid, { silent: true });
            const applied = await core.applyApparitionProfile(a, profile.id);
            equal(applied.added, 1);
            equal(core.getBondedApparitionFeats(a).length, 1);
            assert(core.getPrimaryVesselState(a).primary.includes(key));
        });
    });

    await test("SF2e diagnostics and repair restore managed grants without touching sources", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            const a = animistActor();
            const { apparition, spell, vessel } = apparitionFixture();
            await core.addApparition(a, apparition.uuid, { silent: true, autoPrimary: false });
            const managedSpell = a.items.find((item) => item.type === "spell" && item.sourceId === spell.uuid);
            assert(managedSpell);
            await managedSpell.delete();
            game.packs.set("pf2e-anachronism.class-features", { getIndex: async () => [apparition] });
            const report = await core.diagnose(a);
            assert(report.apparitionCount >= 1);
            const repaired = await core.repairApparitionActor(a);
            assert(repaired.repaired >= 1);
            assert(a.items.some((item) => item.type === "spell" && item.sourceId === spell.uuid));
            assert(a.items.some((item) => item.type === "spell" && item.sourceId === vessel.uuid));
            assert(documents.has(spell.uuid));
            assert(documents.has(vessel.uuid));
        });
    });

    await test("SF2e wandering replacement updates SF2e grant flags", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            const a = animistActor();
            const attunement = a.itemTypes.feat.find((item) => item.slug === "apparition-attunement");
            const original = add(a, {
                type: "feat",
                name: "Old Wandering Feat",
                system: {
                    category: "class",
                    level: { value: 2, taken: 2 },
                    location: { value: attunement.id },
                    traits: { value: ["animist", "wandering"] },
                },
                flags: { sf2e: { grantedBy: { id: attunement.id, onDelete: "cascade" } } },
            });
            await attunement.setFlag("sf2e", "itemGrants.oldWandering", { id: original.id, onDelete: "detach" });
            await attunement.setFlag("sf2e", "itemGrants.duplicateWandering", { id: original.id, onDelete: "detach" });
            const replacement = doc({
                type: "feat",
                name: "New Wandering Feat",
                system: { category: "class", level: { value: 2 }, traits: { value: ["animist", "wandering"] } },
            });
            replacement.uuid = "Compendium.pf2e-anachronism.feats.Item.wEMZv0MIBktiwgxH";
            documents.set(replacement.uuid, replacement);
            const created = await wandering.replaceWanderingFeat(a, original.id, replacement.uuid);
            assert(created);
            assert(!a.items.has(original.id));
            equal(created.flags.sf2e.grantedBy.id, attunement.id);
            assert(!attunement.flags.sf2e.itemGrants.oldWandering);
            assert(!attunement.flags.sf2e.itemGrants.duplicateWandering);
            assert(Object.values(attunement.flags.sf2e.itemGrants).some((grant) => grant.id === created.id));
        });
    });

    await test("SF2e wandering grant failure removes the replacement and keeps the original", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            const consoleError = console.error;
            console.error = () => {};
            const a = animistActor();
            const attunement = a.itemTypes.feat.find((item) => item.slug === "apparition-attunement");
            const original = add(a, {
                type: "feat",
                name: "Old Wandering Feat",
                system: { category: "class", level: { value: 2, taken: 2 }, traits: { value: ["animist", "wandering"] } },
                flags: { sf2e: { grantedBy: { id: attunement.id, onDelete: "cascade" } } },
            });
            await attunement.setFlag("sf2e", "itemGrants.oldWandering", { id: original.id, onDelete: "detach" });
            const replacement = doc({
                type: "feat",
                name: "New Wandering Feat",
                system: { category: "class", level: { value: 2 }, traits: { value: ["animist", "wandering"] } },
            });
            replacement.uuid = "Compendium.pf2e-anachronism.feats.Item.wEMZv0MIBktiwgxH";
            documents.set(replacement.uuid, replacement);
            const update = attunement.update.bind(attunement);
            const previousGrants = structuredClone(attunement.flags.sf2e.itemGrants);
            attunement.update = async (changes) => {
                if (Object.keys(changes).some((key) => key.includes("flags.sf2e.itemGrants"))) throw new Error("Suppressed grant update");
                return update(changes);
            };
            try {
                const created = await wandering.replaceWanderingFeat(a, original.id, replacement.uuid);
                equal(created, null);
                assert(a.items.has(original.id));
                equal(a.itemTypes.feat.filter((item) => item.name === "New Wandering Feat").length, 0);
                equal(attunement.flags.sf2e.itemGrants, previousGrants);
            } finally {
                attunement.update = update;
                console.error = consoleError;
            }
        });
    });

    await test("SF2e wandering deletion failure rolls back the replacement grant", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            const consoleError = console.error;
            console.error = () => {};
            const a = animistActor();
            const attunement = a.itemTypes.feat.find((item) => item.slug === "apparition-attunement");
            const original = add(a, {
                type: "feat",
                name: "Old Wandering Feat",
                system: { category: "class", level: { value: 2, taken: 2 }, traits: { value: ["animist", "wandering"] } },
                flags: { sf2e: { grantedBy: { id: attunement.id, onDelete: "cascade" } } },
            });
            await attunement.setFlag("sf2e", "itemGrants.oldWandering", { id: original.id, onDelete: "detach" });
            const replacement = doc({
                type: "feat",
                name: "New Wandering Feat",
                system: { category: "class", level: { value: 2 }, traits: { value: ["animist", "wandering"] } },
            });
            replacement.uuid = "Compendium.pf2e-anachronism.feats.Item.wEMZv0MIBktiwgxH";
            documents.set(replacement.uuid, replacement);
            const previousGrants = structuredClone(attunement.flags.sf2e.itemGrants);
            const update = attunement.update.bind(attunement);
            attunement.update = async (changes) => {
                if (changes["flags.sf2e.itemGrants"]) {
                    changes = {
                        ...changes,
                        "flags.sf2e.itemGrants": foundry.utils.mergeObject(
                            structuredClone(attunement.flags.sf2e.itemGrants),
                            changes["flags.sf2e.itemGrants"],
                        ),
                    };
                }
                return update(changes);
            };
            const deleteEmbeddedDocuments = a.deleteEmbeddedDocuments.bind(a);
            a.deleteEmbeddedDocuments = async (type, ids) => {
                if (ids.includes(original.id)) throw new Error("Suppressed original deletion");
                return deleteEmbeddedDocuments(type, ids);
            };
            try {
                const created = await wandering.replaceWanderingFeat(a, original.id, replacement.uuid);
                equal(created, null);
                assert(a.items.has(original.id));
                equal(a.itemTypes.feat.filter((item) => item.name === "New Wandering Feat").length, 0);
                equal(attunement.flags.sf2e.itemGrants, previousGrants);
            } finally {
                attunement.update = update;
                a.deleteEmbeddedDocuments = deleteEmbeddedDocuments;
                console.error = consoleError;
            }
        });
    });

    await test("SF2e wandering rollback preserves grants changed by another operation", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            const consoleError = console.error;
            console.error = () => {};
            const a = animistActor();
            const attunement = a.itemTypes.feat.find((item) => item.slug === "apparition-attunement");
            const original = add(a, {
                type: "feat",
                name: "Old Wandering Feat",
                system: { category: "class", level: { value: 2, taken: 2 }, traits: { value: ["animist", "wandering"] } },
                flags: { sf2e: { grantedBy: { id: attunement.id, onDelete: "cascade" } } },
            });
            await attunement.setFlag("sf2e", "itemGrants.oldWandering", { id: original.id, onDelete: "detach" });
            const replacement = doc({
                type: "feat",
                name: "New Wandering Feat",
                system: { category: "class", level: { value: 2 }, traits: { value: ["animist", "wandering"] } },
            });
            replacement.uuid = "Compendium.pf2e-anachronism.feats.Item.wEMZv0MIBktiwgxH";
            documents.set(replacement.uuid, replacement);
            const setFlag = attunement.setFlag.bind(attunement);
            let newGrantPath = null;
            attunement.setFlag = async (ns, path, value) => {
                if (path.startsWith("itemGrants.") && value.id !== original.id) newGrantPath = path;
                return setFlag(ns, path, value);
            };
            const deleteEmbeddedDocuments = a.deleteEmbeddedDocuments.bind(a);
            a.deleteEmbeddedDocuments = async (type, ids) => {
                if (ids.includes(original.id)) {
                    await setFlag("sf2e", newGrantPath, { id: "Item.concurrent-new", onDelete: "detach" });
                    await setFlag("sf2e", "itemGrants.oldWandering", { id: "Item.concurrent-old", onDelete: "detach" });
                    throw new Error("Suppressed original deletion");
                }
                return deleteEmbeddedDocuments(type, ids);
            };
            try {
                const created = await wandering.replaceWanderingFeat(a, original.id, replacement.uuid);
                equal(created, null);
                assert(a.items.has(original.id));
                equal(attunement.getFlag("sf2e", newGrantPath).id, "Item.concurrent-new");
                equal(attunement.getFlag("sf2e", "itemGrants.oldWandering").id, "Item.concurrent-old");
            } finally {
                attunement.setFlag = setFlag;
                a.deleteEmbeddedDocuments = deleteEmbeddedDocuments;
                console.error = consoleError;
            }
        });
    });

    await test("SF2e wandering cleanup preserves reassigned old grants", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            const a = animistActor();
            const attunement = a.itemTypes.feat.find((item) => item.slug === "apparition-attunement");
            const original = add(a, {
                type: "feat",
                name: "Old Wandering Feat",
                system: { category: "class", level: { value: 2, taken: 2 }, traits: { value: ["animist", "wandering"] } },
                flags: { sf2e: { grantedBy: { id: attunement.id, onDelete: "cascade" } } },
            });
            await attunement.setFlag("sf2e", "itemGrants.oldWandering", { id: original.id, onDelete: "detach" });
            const replacement = doc({
                type: "feat",
                name: "New Wandering Feat",
                system: { category: "class", level: { value: 2 }, traits: { value: ["animist", "wandering"] } },
            });
            replacement.uuid = "Compendium.pf2e-anachronism.feats.Item.wEMZv0MIBktiwgxH";
            documents.set(replacement.uuid, replacement);
            const setFlag = attunement.setFlag.bind(attunement);
            let reassigned = false;
            attunement.setFlag = async (ns, path, value) => {
                const result = await setFlag(ns, path, value);
                if (!reassigned && path.startsWith("itemGrants.") && value.id !== original.id) {
                    reassigned = true;
                    await setFlag("sf2e", "itemGrants.oldWandering", { id: "Item.concurrent-owner", onDelete: "detach" });
                }
                return result;
            };
            try {
                const created = await wandering.replaceWanderingFeat(a, original.id, replacement.uuid);
                assert(created);
                equal(attunement.getFlag("sf2e", "itemGrants.oldWandering")?.id, "Item.concurrent-owner");
            } finally {
                attunement.setFlag = setFlag;
            }
        });
    });

    await test("SF2e wandering grant no-op keeps the original feat", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            const consoleError = console.error;
            console.error = () => {};
            const a = animistActor();
            const attunement = a.itemTypes.feat.find((item) => item.slug === "apparition-attunement");
            const original = add(a, {
                type: "feat",
                name: "Old Wandering Feat",
                system: { category: "class", level: { value: 2, taken: 2 }, traits: { value: ["animist", "wandering"] } },
                flags: { sf2e: { grantedBy: { id: attunement.id, onDelete: "cascade" } } },
            });
            await attunement.setFlag("sf2e", "itemGrants.oldWandering", { id: original.id, onDelete: "detach" });
            const replacement = doc({
                type: "feat",
                name: "New Wandering Feat",
                system: { category: "class", level: { value: 2 }, traits: { value: ["animist", "wandering"] } },
            });
            replacement.uuid = "Compendium.pf2e-anachronism.feats.Item.wEMZv0MIBktiwgxH";
            documents.set(replacement.uuid, replacement);
            const setFlag = attunement.setFlag.bind(attunement);
            attunement.setFlag = async (ns, path, value) => {
                if (path.startsWith("itemGrants.") && value.id !== original.id) return attunement;
                return setFlag(ns, path, value);
            };
            try {
                const created = await wandering.replaceWanderingFeat(a, original.id, replacement.uuid);
                equal(created === null, true);
                assert(a.items.has(original.id));
                equal(a.itemTypes.feat.filter((item) => item.name === "New Wandering Feat").length, 0);
                equal(attunement.getFlag("sf2e", "itemGrants.oldWandering").id, original.id);
            } finally {
                attunement.setFlag = setFlag;
                console.error = consoleError;
            }
        });
    });

    await test("SF2e wandering deletion no-op rolls back the replacement", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            const consoleError = console.error;
            console.error = () => {};
            const a = animistActor();
            const attunement = a.itemTypes.feat.find((item) => item.slug === "apparition-attunement");
            const original = add(a, {
                type: "feat",
                name: "Old Wandering Feat",
                system: { category: "class", level: { value: 2, taken: 2 }, traits: { value: ["animist", "wandering"] } },
                flags: { sf2e: { grantedBy: { id: attunement.id, onDelete: "cascade" } } },
            });
            await attunement.setFlag("sf2e", "itemGrants.oldWandering", { id: original.id, onDelete: "detach" });
            const replacement = doc({
                type: "feat",
                name: "New Wandering Feat",
                system: { category: "class", level: { value: 2 }, traits: { value: ["animist", "wandering"] } },
            });
            replacement.uuid = "Compendium.pf2e-anachronism.feats.Item.wEMZv0MIBktiwgxH";
            documents.set(replacement.uuid, replacement);
            const deleteEmbeddedDocuments = a.deleteEmbeddedDocuments.bind(a);
            a.deleteEmbeddedDocuments = async (type, ids) => {
                if (ids.includes(original.id)) return [];
                return deleteEmbeddedDocuments(type, ids);
            };
            try {
                const created = await wandering.replaceWanderingFeat(a, original.id, replacement.uuid);
                equal(created === null, true);
                assert(a.items.has(original.id));
                equal(a.itemTypes.feat.filter((item) => item.name === "New Wandering Feat").length, 0);
                equal(attunement.getFlag("sf2e", "itemGrants.oldWandering").id, original.id);
            } finally {
                a.deleteEmbeddedDocuments = deleteEmbeddedDocuments;
                console.error = consoleError;
            }
        });
    });

    await test("disabled Wandering Feat replacement leaves the actor unchanged", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            const a = animistActor();
            const attunement = a.itemTypes.feat.find((item) => item.slug === "apparition-attunement");
            const original = add(a, {
                type: "feat",
                name: "Old Wandering Feat",
                system: { category: "class", level: { value: 2, taken: 2 }, traits: { value: ["animist", "wandering"] } },
                flags: { sf2e: { grantedBy: { id: attunement.id, onDelete: "cascade" } } },
            });
            await attunement.setFlag("sf2e", "itemGrants.oldWandering", { id: original.id, onDelete: "detach" });
            const replacement = doc({
                type: "feat",
                name: "New Wandering Feat",
                system: { category: "class", level: { value: 2 }, traits: { value: ["animist", "wandering"] } },
            });
            replacement.uuid = "Compendium.pf2e-anachronism.feats.Item.wEMZv0MIBktiwgxH";
            documents.set(replacement.uuid, replacement);
            settings.set("enabled", false);
            const created = await wandering.replaceWanderingFeat(a, original.id, replacement.uuid);
            equal(created === null, true);
            assert(a.items.has(original.id));
            equal(a.itemTypes.feat.filter((item) => item.name === "New Wandering Feat").length, 0);
            equal(attunement.getFlag("sf2e", "itemGrants.oldWandering").id, original.id);
        });
    });

    await test("SF2e recognizes dedication archetype and Spirit Familiar features", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            const a = actor();
            add(a, {
                type: "feat",
                name: "Animist Dedication",
                system: { slug: "animist-dedication", rules: [] },
                _stats: { compendiumSource: "Compendium.sf2e.feats.Item.5hFFM5TmhKYSQwtG" },
            });
            add(a, {
                type: "feat",
                name: "Basic Animist Spellcasting",
                system: { slug: "basic-animist-spellcasting", rules: [] },
                _stats: { compendiumSource: "Compendium.sf2e.feats.Item.l64p70oQ6a3AtMq9" },
            });
            add(a, {
                type: "feat",
                name: "Spirit Familiar",
                system: { slug: "spirit-familiar-animist", rules: [] },
                _stats: { compendiumSource: "Compendium.sf2e.feats.Item.8VvRnIQI2x9bmlmQ" },
            });
            equal(core.actorHasApparitionAccess(a), true);
            equal(core.getAnimistCastingMode(a), "archetype");
            equal(core.getArchetypeProgression(a).maxRank, 1);
            equal(core.getSpiritFamiliarState(a).available, true);
        });
    });

    await test("SF2e recognizes Medium Circle and Relinquish Control", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            const a = animistActor();
            a.level = 9;
            add(a, {
                type: "feat",
                name: "Medium",
                system: { slug: "medium", rules: [] },
                _stats: { compendiumSource: "Compendium.sf2e.class-features.Item.k6c2gesVQ8QuEWGm" },
            });
            add(a, {
                type: "feat",
                name: "Circle of Spirits",
                _stats: { compendiumSource: "Compendium.sf2e.feats.Item.M8jbV0il124Ve5oV" },
                system: { rules: [] },
            });
            add(a, {
                type: "feat",
                name: "Relinquish Control",
                _stats: { compendiumSource: "Compendium.sf2e.feats.Item.Gw8tjM91F6i3fOnR" },
                system: { rules: [] },
            });
            equal(core.getPermanentApparition(a).available, true);
            const { apparition } = apparitionFixture();
            await core.addApparition(a, apparition.uuid, { silent: true, autoPrimary: false });
            const secondSource = apparition.toObject();
            delete secondSource._id;
            secondSource.name = "Impostor in Hidden Places";
            secondSource._stats.compendiumSource = "Compendium.sf2e.class-features.Item.Gss5cYmRySgi1UxP";
            const second = doc(secondSource);
            second.uuid = "Compendium.pf2e-anachronism.class-features.Item.Gss5cYmRySgi1UxP";
            documents.set(second.uuid, second);
            await core.addApparition(a, second.uuid, { silent: true, autoPrimary: false });
            equal(core.getPrimaryVesselState(a).limit, 2);
        });
    });

    await test("SF2e class feature spells resolve to SF2e compendium sources", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            const a = animistActor();
            add(a, {
                type: "feat",
                name: "Embodiment of the Balance",
                _stats: { compendiumSource: "Compendium.sf2e.feats.Item.8Y9DCalsSnXHDCeV" },
                system: { rules: [] },
            });
            for (const id of ["rfZpqmj0AIIdkVIs", "wdA52JJnsuQWeyqz"]) {
                const uuid = `Compendium.sf2e.spells.Item.${id}`;
                const spell = doc({ type: "spell", name: id, system: { level: { value: 1 }, traits: { value: [] } } });
                spell.uuid = uuid;
                documents.set(uuid, spell);
            }
            await core.syncFeatureSpells(a);
            const entry = core.getApparitionEntry(a);
            assert(entry);
            assert(
                entry.spells.has(
                    [...entry.spells.keys()].find((id) => a.items.get(id).sourceId === "Compendium.sf2e.spells.Item.rfZpqmj0AIIdkVIs"),
                ),
            );
            assert(
                entry.spells.has(
                    [...entry.spells.keys()].find((id) => a.items.get(id).sourceId === "Compendium.sf2e.spells.Item.wdA52JJnsuQWeyqz"),
                ),
            );
            const report = await core.diagnose(a);
            const balance = report.featureSpells.find((feature) => feature.feature === "balance");
            equal(balance.spells[0].uuid, "Compendium.sf2e.spells.Item.rfZpqmj0AIIdkVIs");
            assert(balance.spells.every((spell) => spell.onActor));
        });
    });

    await test("SF2e ready exposes the public API and missing dependency does not", async () => {
        const ready = callbacks.get("ready")?.[0];
        assert(ready);
        await withSystem("sf2e", "1.7.2", true, async () => {
            await ready();
            assert(game.modules.get(ID).api.addApparition);
        });
        await withSystem("sf2e", "1.7.2", false, async () => {
            await ready();
            assert(getNotices().includes(`${ID}.Notify.AnachronismRequired`));
        });
    });

    await test("disabled SF2e startup restores Dailies and still exposes the API", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            game.modules.set("pf2e-dailies", { active: true });
            settings.set("enabled", false);
            const a = animistActor();
            await a.setFlag("pf2e-dailies", "disabled.dailies.animist", true);
            await a.setFlag("pf2e-dailies", "disabled.dailies.wandering", true);
            await a.setFlag(ID, "dailiesIntegration.previousDisabled", { animist: false, wandering: false });
            for (const callback of callbacks.get("ready") ?? []) await callback();
            equal(a.getFlag("pf2e-dailies", "disabled.dailies.animist"), false);
            equal(a.getFlag("pf2e-dailies", "disabled.dailies.wandering"), false);
            const api = game.modules.get(ID).api;
            assert(api.addApparition);
            assert(api.openManageApparitions);
            assert(api.openCustomApparitions);
            assert(api.openWanderingRequirements);
            equal(api.openManageApparitions(a) === null, true);
            assert(getNotices().includes(`${ID}.Notify.ModuleDisabled`));
        });
    });

    await test("unsupported SF2e startup restores prior Dailies flags", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            game.modules.set("pf2e-dailies", { active: true });
            const a = animistActor();
            await a.setFlag("pf2e-dailies", "disabled.dailies.animist", true);
            await a.setFlag("pf2e-dailies", "disabled.dailies.wandering", true);
            await a.setFlag(ID, "dailiesIntegration.previousDisabled", { animist: false, wandering: false });
            game.modules.set("pf2e-anachronism", { active: false });
            const ready = callbacks.get("ready")?.[0];
            assert(ready);
            await ready();
            equal(a.getFlag("pf2e-dailies", "disabled.dailies.animist"), false);
            equal(a.getFlag("pf2e-dailies", "disabled.dailies.wandering"), false);
        });
    });

    await test("interrupted SF2e Dailies isolation restores after the feature is removed", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            const consoleError = console.error;
            console.error = () => {};
            game.modules.set("pf2e-dailies", { active: true });
            const a = animistActor();
            const setFlag = a.setFlag.bind(a);
            try {
                a.setFlag = async (namespace, path, value) => {
                    if (namespace === "pf2e-dailies" && path === "disabled.dailies.wandering") throw new Error("Interrupted isolation");
                    return setFlag(namespace, path, value);
                };
                equal(await core.syncDailiesIsolation(a), false);
                equal(a.getFlag("pf2e-dailies", "disabled.dailies.animist"), true);
                assert(a.getFlag(ID, "dailiesIntegration.previousDisabled"));
                a.setFlag = setFlag;
                const attunement = a.itemTypes.feat.find((item) => item.slug === "apparition-attunement");
                await attunement.delete();
                game.modules.set("pf2e-anachronism", { active: false });
                const ready = callbacks.get("ready")?.[0];
                assert(ready);
                await ready();
                equal(a.getFlag("pf2e-dailies", "disabled.dailies.animist"), undefined);
                equal(a.getFlag("pf2e-dailies", "disabled.dailies.wandering"), undefined);
            } finally {
                a.setFlag = setFlag;
                console.error = consoleError;
            }
        });
    });

    await test("SF2e sheet and rest hooks run the shared lifecycle", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            const a = animistActor();
            const temporary = add(a, { type: "feat", name: "Temporary", flags: { [ID]: { temporary: true } } });
            const root = document.createElement("div");
            root.innerHTML = '<div class="tab" data-tab="spellcasting"></div>';
            for (const callback of callbacks.get("renderCharacterSheetPF2e") ?? []) callback({ actor: a }, root);
            assert(root.querySelector('[data-action="apparition-fix-manage"]'));
            for (const callback of callbacks.get("pf2e.restForTheNight") ?? []) callback(a);
            for (let i = 0; i < 50 && a.items.includes(temporary); i++) await new Promise((resolve) => setTimeout(resolve, 10));
            assert(!a.items.includes(temporary));
        });
    });

    await test("SF2e custom editor normalizes stored Avatar form UUIDs", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            const app = new custom.CustomApparitionEditorApp(null, {
                seed: { avatarUuid: "Compendium.pf2e-avatars.avatars.Item.xe65VimknQXFjnAa" },
            });
            equal(app.avatarUuid, "Compendium.pf2e-avatars.avatars-sf2e.Item.xe65VimknQXFjnAa");
        });
    });

    await test("SF2e custom apparitions preserve existing source UUIDs", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            const { spell, vessel } = apparitionFixture();
            const before = game.items.length;
            const imported = await custom.importCustomApparitionData({
                format: "pf2e-dailies-apparition-fix-custom-apparition",
                name: "SF2e Custom Apparition",
                lores: ["Forest"],
                spells: [{ uuid: spell.uuid, name: spell.name }],
                vessel: { uuid: vessel.uuid, name: vessel.name },
            });
            assert(imported);
            assert(core.parseApparitionSpellUuids(imported).includes(spell.uuid));
            equal(core.parseApparitionVesselUuid(imported), vessel.uuid);
            equal(game.items.length, before + 1);
            await custom.deleteCustomApparitionNow(imported);
            assert(documents.has(spell.uuid));
            assert(documents.has(vessel.uuid));
        });
    });

    await test("SF2e keeps Dailies and Avatars integrations available", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            game.modules.set("pf2e-dailies", { active: true });
            game.modules.set("pf2e-avatars", { active: true });
            const a = animistActor();
            const report = await core.diagnose(a);
            equal(report.dailiesIntegration.active, true);
            equal(await core.syncDailiesIsolation(a), true);
            equal(a.getFlag("pf2e-dailies", "disabled.dailies.animist"), true);
            equal(a.getFlag("pf2e-dailies", "disabled.dailies.wandering"), true);
            equal(
                core.getAvatarFormUuidForSystem("Compendium.pf2e-avatars.avatars.Item.xe65VimknQXFjnAa"),
                "Compendium.pf2e-avatars.avatars-sf2e.Item.xe65VimknQXFjnAa",
            );
        });
    });

    await test("Avatar chat source matching is limited to supported spell packs", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            equal(core.isAvatarSpellSource("Compendium.pf2e.spells-srd.Item.ckUOoqOM7Kg7VqxB"), true);
            equal(core.isAvatarSpellSource("Compendium.sf2e.spells.Item.ckUOoqOM7Kg7VqxB"), true);
            equal(core.isAvatarSpellSource("Compendium.custom.spells.Item.ckUOoqOM7Kg7VqxB"), false);
        });
    });

    await test("PF2e Avatar chat matching keeps the exact system UUID", async () => {
        await withSystem("pf2e", "8.6.1", false, async () => {
            equal(core.isAvatarSpellSource("Compendium.pf2e.spells-srd.Item.ckUOoqOM7Kg7VqxB"), true);
            equal(core.isAvatarSpellSource("Compendium.sf2e.spells.Item.ckUOoqOM7Kg7VqxB"), false);
            equal(core.isAvatarSpellSource("Compendium.custom.spells.Item.ckUOoqOM7Kg7VqxB"), false);
        });
    });

    await test("SF2e installs the Avatars chat-hook compatibility wrapper", async () => {
        await withSystem("sf2e", "1.7.2", true, async () => {
            game.modules.set("pf2e-avatars", { active: true });
            const init = callbacks.get("init")?.[0];
            assert(init);
            init();
            const handler = function () {
                // getAnimistAvatarEffect getAnimistVesselsData APPARITION_AVATARS
            };
            Hooks.on("createChatMessage", handler);
            const registered = callbacks.get("createChatMessage")?.at(-1);
            assert(registered?.__pf2eDailiesApparitionFixAvatarHookWrapper);
        });
    });

    await test("manifest and package metadata declare version 1.3.5 and SF2e support", async () => {
        const manifest = await (await fetch("../module.json")).json();
        const pkg = await (await fetch("../package.json")).json();
        const lock = await (await fetch("../package-lock.json")).json();
        equal(manifest.version, "1.3.5");
        equal(pkg.version, "1.3.5");
        equal(lock.version, "1.3.5");
        equal(lock.packages[""].version, "1.3.5");
        assert(manifest.download.endsWith("/v1.3.5/module.zip"));
        assert(manifest.relationships.systems.some((entry) => entry.id === "sf2e" && entry.compatibility.minimum === "1.7.2"));
    });
}
