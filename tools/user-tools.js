/*!
 * @file        tools/user-tools.js
 * @description The user's own tools: added in the sidebar, kept in the browser, merged into ToolLibrary
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

(function() {
  'use strict';

  const STORAGE_KEY = 'cam-user-tools';
  const SHANK = 3.175;
  // Tool types as 1.4 stored them.
  const OLD_TYPES = { end_mill: 'flat', v_bit: 'vbit', corn_teeth: 'corn', tapered_ball: 'taperedBall' };
  const OPERATIONS = {
    vbit: ['isolation', 'engrave', 'vcarve'],
    drill: ['drill'],
    flat: ['isolation', 'clearing', 'cutout', 'profile', 'pocket']
  };
  const positive = value => Number.isFinite(value) && value > 0;

  /** A stored tool in the current schema: 1.4 had other type names and no body diameter on tapered bits. */
  function upgrade(stored) {
    const tool = { ...stored, geometry: { ...stored.geometry }, userDefined: true };
    tool.type = OLD_TYPES[tool.type] ?? tool.type;
    const g = tool.geometry;
    delete g.tipType;
    if (ToolProfile.TYPES[tool.type]?.tapered && !positive(g.diameter)) g.diameter = Math.max(g.shankDiameter ?? SHANK, g.tipDiameter);
    if (tool.type === 'taperedBall' && !positive(g.halfAngle) && positive(g.angle)) g.halfAngle = g.angle / 2;
    return tool;
  }

  Object.assign(ToolLibrary.prototype, {
    /** Merges the saved tools in. A record the schema refuses stays in storage and is named in the console. */
    loadUserTools() {
      let data = null;
      try {
        data = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      } catch (error) {
        console.warn('[ToolLibrary] Saved tools could not be read:', error);
      }
      if (!Array.isArray(data?.tools)) return;
      const result = this.importTools({ tools: data.tools.map(upgrade) });
      const refused = new Set(result.failed.map(f => f.id));
      this.refusedUserTools = data.tools.filter(tool => refused.has(tool.id) && !this.toolsById.has(tool.id));
      for (const f of result.failed) console.warn(`[ToolLibrary] Saved tool ${f.id}: ${f.detail}`);
    },

    saveUserTools() {
      const tools = [...this.tools.filter(tool => tool.userDefined), ...(this.refusedUserTools ?? [])];
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, tools }));
      } catch (error) {
        console.warn('[ToolLibrary] Saving tools failed:', error);
      }
      window.dispatchEvent(new CustomEvent('toolschange'));
    },

    /**
     * @param {{name: string, type: string, diameter: number, angle: number, feedRate: number,
     *  plungeRate: number, spindleSpeed: number}} fields - diameter is the tip width of a V-bit
     * @param {Object} cnc - settings.machine.cncDefaults, for the feeds left empty
     * @returns {{tool: ?Object, error: ?Object}} error is a message descriptor
     */
    createUserTool(fields, cnc) {
      const name = String(fields.name ?? '').trim();
      const { type, diameter, angle } = fields;
      const fail = key => ({ tool: null, error: { key: `panels.tools.errors.${key}` } });
      if (!name) return fail('name');
      if (!positive(diameter)) return fail('diameter');
      if (type === 'vbit' && !(angle > 0 && angle < 180)) return fail('angle');
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'tool';
      let id = `user_${type}_${slug}`;
      if (this.toolsById.has(id)) id += `_${Date.now().toString(36)}`;
      const kind = type === 'drill' ? 'drill' : 'isolation'; // cncDefaults field prefix
      const geometry = type === 'vbit'
        ? { diameter: Math.max(SHANK, diameter), tipDiameter: diameter, angle, shankDiameter: SHANK }
        : type === 'drill'
          ? { diameter, pointAngle: 118, shankDiameter: SHANK }
          : { diameter, shankDiameter: SHANK };
      const tool = {
        id,
        name,
        type,
        geometry,
        cutting: {
          feedRate: positive(fields.feedRate) ? fields.feedRate : cnc[`${kind}FeedRate`],
          plungeRate: positive(fields.plungeRate) ? fields.plungeRate : cnc[`${kind}PlungeRate`],
          spindleSpeed: positive(fields.spindleSpeed) ? fields.spindleSpeed : cnc.spindleSpeed
        },
        operations: [...OPERATIONS[type]],
        userDefined: true
      };
      const { failed } = this.importTools({ tools: [tool] });
      if (failed.length > 0) return { tool: null, error: failed[0].reason };
      this.saveUserTools();
      return { tool, error: null };
    },

    /** Only the user's own tools can go; the shipped ones stay. */
    removeUserTool(id) {
      const tool = this.getTool(id);
      if (!tool?.userDefined) return false;
      const others = list => list.filter(other => other !== tool);
      this.tools = others(this.tools);
      this.toolsById.delete(id);
      for (const index of [this.toolsByType, this.toolsByOperation]) {
        for (const [key, list] of index) index.set(key, others(list));
      }
      this.saveUserTools();
      return true;
    }
  });
})();
