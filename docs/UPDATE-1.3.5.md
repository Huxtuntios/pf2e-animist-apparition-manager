# Version 1.3.5 — SF2e and Pathfinder Anachronism support

## What changed

- Added runtime support for **SF2e 1.7.2** with the official **Pathfinder Anachronism 2.5.2** module active.
- Added a localized explanation when SF2e is running without Anachronism; incompatible module logic does not run in that configuration.
- Made apparition and Wandering Feat catalogs system-aware while preserving the existing PF2e pack lookup.
- Recognized Anachronism runtime UUIDs and the `Compendium.sf2e.*` source IDs stored on imported copies without changing existing PF2e keys.
- Resolved class-feature spells through the correct SF2e compendium and wrote grant links through `flags.sf2e` in SF2e worlds.
- Kept the shared `renderCharacterSheetPF2e` and `pf2e.restForTheNight` hooks, spellcasting, focus, Lore, profiles, diagnostics, repair and custom apparitions working in both systems.
- Preserved **PF2e Dailies** and **PF2e Avatars** integration in both PF2e and SF2e. SF2e Avatar choices use the SF2e Avatar pack and match Vessels by their stable content ID.

The module ID, settings, actor flags, public API and preparation-profile format are unchanged. No data migration is required.

## Verification

- `npm test` — passed.
- `npm run test:browser` — **212 passed, 0 failed** in the mocked Foundry/PF2e/SF2e browser environment.
- Release validation and archive build — passed for version `1.3.5`.

No live Foundry tests were performed for this update, at the user's request. The installed SF2e 1.7.2 and Anachronism 2.5.2 sources and pack metadata were inspected directly.

## Update

Back up the world, update the module, and reload Foundry. In SF2e, install and enable Pathfinder Anachronism before enabling this module. Before downgrading or removing the module, switch **Enable Animist Apparition Manager** off and reload while version 1.3.5 is still loaded so PF2e Dailies restores its saved flags. Downgrading directly to a PF2e-only build can leave those flags disabled in SF2e. No tag or GitHub Release was published as part of this change.
