/*!
 * @file        core/settings-migration.js
 * @description Reads machine settings saved by EasyCAM5000 1.4.x once
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * 1.4.x stored every setting under the key this version stores only the
 * operator's own values in. Read as it stands, that blob would turn each old
 * default into a value the operator chose. Here it is kept under a second key
 * and only what differs from today's defaults comes across.
 */
(function () {
  'use strict';

  const ROOT = globalThis;
  const BACKUP_SUFFIX = '-1.4-backup';

  // 1.4.x path -> path in the machine schema
  const PATHS = {
    'gcode.postProcessor': 'gcode.postProcessor',
    'gcode.units': 'gcode.units',
    'machine.pcb.thickness': 'machine.stock.thickness',
    'machine.stock.thickness': 'machine.stock.thickness',
    'machine.stock.width': 'machine.stock.width',
    'machine.stock.length': 'machine.stock.length',
    'machine.stock.material': 'machine.stock.material',
    'machine.stock.zeroReference': 'machine.stock.zeroReference',
    'machine.heights.safeZ': 'machine.heights.safeZ',
    'machine.heights.travelZ': 'machine.heights.travelZ',
    'machine.heights.toolChangeZ': 'machine.heights.toolChangeZ',
    'machine.heights.probeZ': 'machine.heights.probeZ',
    'machine.toolChange.x': 'machine.toolChange.parkX',
    'machine.toolChange.y': 'machine.toolChange.parkY',
    'machine.toolChange.probeAfterChange': 'machine.toolChange.probeAfterChange',
    'machine.speeds.rapidFeed': 'machine.speeds.rapidFeed',
    'machine.speeds.probeFeed': 'machine.speeds.probeFeed',
    'machine.coolant': 'machine.coolant',
    'machine.vacuum': 'machine.vacuum'
  };
  for (const name of [
    'isolationCutDepth', 'isolationFeedRate', 'isolationPlungeRate', 'drillFeedRate', 'drillPlungeRate',
    'cutoutFeedRate', 'cutoutPlungeRate', 'spindleSpeed', 'spindleDwell'
  ]) PATHS[`machine.cncDefaults.${name}`] = `machine.cncDefaults.${name}`;

  /** A 1.4.x end or start block that says no more than the program writes by itself. */
  const isStock = text => String(text ?? '')
    .split('\n')
    .map(line => line.replace(/\s+/g, '').toUpperCase())
    .every(line => ['', 'T{TOOLNUMBER}', 'M6T{TOOLNUMBER}', 'M5', 'G0X0Y0', 'G0Z{SAFEZ}', 'M107', 'M2', 'M30', 'M84', 'G64', 'G64P0.01', 'G4P1'].includes(line));

  /**
   * @param {Object} stored - the parsed settings as found
   * @param {Object} schema - the app's machine schema
   * @returns {?Object} the sparse settings, or null when `stored` is not a 1.4.x blob
   */
  function convert(stored, schema) {
    // 1.4.x always wrote its whole defaults tree; this version never stores these branches.
    const old = stored?.gcode?.decimals || stored?.rendering || stored?.machine?.pcb;
    if (!old) return null;
    const { readPath, writePath } = ROOT.SettingsStore;
    const out = {};
    for (const [from, to] of Object.entries(PATHS)) {
      const value = readPath(stored, from);
      const def = schema[to];
      if (value === undefined || value === null || value === '' || !def || value === def.default) continue;
      if (typeof value !== typeof def.default) continue;
      if (def.type === 'number' && !Number.isFinite(value)) continue;
      writePath(out, to, value);
    }
    // The board's own thickness wins over EasyShape's stock slab
    if (stored.machine?.pcb && schema['machine.cncDefaults.spindleSpeed']) {
      const t = stored.machine.pcb.thickness;
      if (Number.isFinite(t) && t !== schema['machine.stock.thickness'].default) writePath(out, 'machine.stock.thickness', t);
      else if (out.machine?.stock) delete out.machine.stock.thickness;
    }
    const post = stored.gcode?.postProcessor;
    if (post) {
      const { userStartCode, userEndCode } = stored.gcode;
      if (!isStock(userStartCode)) writePath(out, `processorSettings.${post}.startCode`, userStartCode);
      if (!isStock(userEndCode)) writePath(out, `processorSettings.${post}.endCode`, userEndCode);
    }
    return out;
  }

  /** Converts what is under `key` in place, keeping the original beside it. */
  function upgrade(storage, key, stored, schema) {
    const converted = convert(stored, schema);
    if (!converted) return stored;
    try {
      storage.setItem(`${key}${BACKUP_SUFFIX}`, JSON.stringify(stored));
      storage.setItem(key, JSON.stringify(converted));
    } catch (error) {
      console.warn('Error keeping the 1.4 settings:', error);
    }
    return converted;
  }

  ROOT.SettingsMigration = { convert, upgrade };
})();
