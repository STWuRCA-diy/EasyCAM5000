/*!
 * @file        easytrace5000/board-layout.js
 * @description Remembered operation layout: drop a board folder, get the same
 *              operations with the same settings, filled with that board's files.
 * @author      STWuRCA-diy (added in this modified version, not part of the original EasyCAM5000)
 * @copyright   2026 STWuRCA-diy; builds on EasyCAM5000, 2025-2026 Eltryus - Ricardo Marques
 * @see         {@link https://github.com/RicardoJCMarques/EasyCAM5000}
 *
 * SPDX-FileCopyrightText: 2026 STWuRCA-diy
 * SPDX-FileCopyrightText: 2025-2026 Eltryus - Ricardo Marques
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

(function() {
  'use strict';

  const CANDIDATE_EXT = /\.(gbr|gbl|gtl|gko|gm1|gml|gbx|drl|xln|exc|txt|tap)$/i;
  const DRILL_EXT = /\.(drl|xln|exc|txt|tap)$/i;
  const SKIP_DIR = /^\.|-backups$|\.pretty$|^node_modules$|^__MACOSX$/i;
  const MAX_DEPTH = 4;
  const MAX_FILES = 5000;
  const HEAD_BYTES = 4096;

  const ROLE_LABELS = {
    'copper-bottom': 'B_Cu',
    'copper-top': 'F_Cu',
    'outline': 'Edge_Cuts',
    'drill-pth': 'PTH',
    'drill-npth': 'NPTH'
  };

  // Layer part of a file name, used when the header does not say what the
  // file is, and to find the board name in front of it.
  const NAME_ROLES = [
    ['drill-npth', /(?:drill|excellon)?[-_. ]*(?:npth|non-?plated|unplated)(?:[-_. ]*(?:through|drill))?(?:[-_. ]*via)?$/i],
    ['drill-pth', /(?:drill|excellon)?[-_. ]*(?:pth|plated)(?:[-_. ]*(?:through|drill))?(?:[-_. ]*via)?$/i],
    ['outline', /(?:gerber[-_. ]*)?(?:edge[-_. ]*cuts|board[-_. ]*outline(?:[-_. ]*layer)?|outline|profile)$/i],
    ['copper-bottom', /(?:gerber[-_. ]*)?(?:b[-_. ]cu|bottom[-_. ]*(?:layer|copper)|copper[-_. ]*bottom)$/i],
    ['copper-top', /(?:gerber[-_. ]*)?(?:f[-_. ]cu|top[-_. ]*(?:layer|copper)|copper[-_. ]*top)$/i]
  ];
  const EXT_ROLES = { gbl: 'copper-bottom', gtl: 'copper-top', gko: 'outline', gm1: 'outline' };

  // Parameters 1.4 kept under another name.
  const RENAMED = { multiTool: 'drillMultiTool' };

  class BoardLayout {
    constructor(ctrl) {
      this.ctrl = ctrl;
      this.busy = false;
    }

    get core() { return this.ctrl.core; }
    get ui() { return this.ctrl.ui; }
    get storageKey() { return `${this.ctrl.storageKeys.settings}-board-layout`; }

    // ────────────────────────────────────────────────────────────────────
    // Recognising files
    // ────────────────────────────────────────────────────────────────────

    /**
     * @returns {{role: string|null, board: string}} what the file is, and
     *          the file name without its layer part
     */
    static identify(fileName, head = '') {
      const ext = fileName.split('.').pop().toLowerCase();
      const stem = fileName.replace(/\.[^.]+$/, '');

      let nameRole = null, board = stem;
      for (const [role, pattern] of NAME_ROLES) {
        const match = stem.match(pattern);
        // The layer part has to start a word: "adepth" is not PTH.
        const before = match ? stem.slice(0, match.index) : '';
        const touching = match && /[a-z0-9]$/i.test(before) && /^[a-z0-9]/i.test(match[0]);
        if (match && !touching) {
          nameRole = role;
          board = before;
          break;
        }
      }
      board = board.replace(/[-_. ]+$/, '');

      const isDrill = DRILL_EXT.test(fileName);
      if (isDrill && !/^M48/m.test(head)) return { role: null, board };

      const fn = head.match(/TF\.FileFunction,([^*\r\n]+)/)?.[1]?.split(',') || null;
      if (fn) {
        const kind = fn[0].toLowerCase();
        if (kind === 'copper') {
          const side = (fn[2] || '').toLowerCase();
          return { role: side === 'bot' ? 'copper-bottom' : side === 'top' ? 'copper-top' : null, board };
        }
        if (kind === 'profile') return { role: 'outline', board };
        if (kind === 'nonplated') return { role: 'drill-npth', board };
        if (kind === 'plated' || kind === 'mixedplating') return { role: 'drill-pth', board };
        return { role: null, board };
      }

      if (isDrill) return { role: nameRole === 'drill-npth' ? 'drill-npth' : 'drill-pth', board };
      if (nameRole && !nameRole.startsWith('drill')) return { role: nameRole, board };
      return { role: EXT_ROLES[ext] || null, board };
    }

    /** Every tool definition missing means the drill file has no holes. */
    static isEmptyDrill(head) {
      return !/^T\d+.*C[\d.]+/m.test(head);
    }

    // ────────────────────────────────────────────────────────────────────
    // Reading a folder
    // ────────────────────────────────────────────────────────────────────

    /** Must be called synchronously from the drop event. */
    static droppedDirectories(dataTransfer) {
      return Array.from(dataTransfer?.items || [])
        .map(item => item.webkitGetAsEntry?.())
        .filter(entry => entry?.isDirectory);
    }

    /** @returns {Promise<Array<{file: File, dir: string, depth: number}>>} */
    static async readDirectories(directories) {
      const found = [];
      const walk = async (directory, dir, depth) => {
        const reader = directory.createReader();
        // readEntries returns at most 100 entries per call.
        for (;;) {
          const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
          if (batch.length === 0) return;
          for (const entry of batch) {
            if (found.length >= MAX_FILES) return;
            if (entry.isDirectory) {
              if (depth < MAX_DEPTH && !SKIP_DIR.test(entry.name)) {
                await walk(entry, `${dir}/${entry.name}`, depth + 1);
              }
            } else if (CANDIDATE_EXT.test(entry.name)) {
              const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
              found.push({ file, dir, depth });
            }
          }
        }
      };
      for (const directory of directories) await walk(directory, directory.name, 0);
      return found;
    }

    /** Same shape as readDirectories, from an <input webkitdirectory>. */
    static fromFileList(files) {
      const found = [];
      for (const file of files) {
        const parts = (file.webkitRelativePath || file.name).split('/');
        const folders = parts.slice(0, -1);
        if (folders.length - 1 > MAX_DEPTH || folders.slice(1).some(name => SKIP_DIR.test(name))) continue;
        if (!CANDIDATE_EXT.test(file.name) || found.length >= MAX_FILES) continue;
        found.push({ file, dir: folders.join('/'), depth: Math.max(0, folders.length - 1) });
      }
      return found;
    }

    /**
     * Groups files into boards (same folder, same name in front of the
     * layer part) and sorts them best first: most of the needed layers,
     * then nearest to the dropped folder, then newest.
     */
    async findBoards(found, slots) {
      const boards = new Map();
      for (const { file, dir, depth } of found) {
        const head = await file.slice(0, HEAD_BYTES).text();
        const { role, board } = BoardLayout.identify(file.name, head);
        if (!role) continue;
        const key = `${dir}\n${board.toLowerCase()}`;
        if (!boards.has(key)) boards.set(key, { name: board || dir.split('/').pop(), dir, depth, newest: 0, files: {} });
        const entry = boards.get(key);
        const empty = role.startsWith('drill') && BoardLayout.isEmptyDrill(head);
        const previous = entry.files[role];
        if (!previous || file.lastModified > previous.file.lastModified) entry.files[role] = { file, empty };
        entry.newest = Math.max(entry.newest, file.lastModified || 0);
      }
      const score = b => new Set(slots.map(s => this.resolveRole(s.role, b)).filter(Boolean)).size;
      return Array.from(boards.values())
        .filter(b => score(b) > 0)
        .sort((a, b) => score(b) - score(a) || a.depth - b.depth || b.newest - a.newest);
    }

    /** A one-sided board may have its copper on the other side. */
    resolveRole(role, board) {
      if (board.files[role]) return role;
      const other = { 'copper-bottom': 'copper-top', 'copper-top': 'copper-bottom' }[role];
      return other && board.files[other] ? other : null;
    }

    // ────────────────────────────────────────────────────────────────────
    // The layout: [{ type, role, settings, drillTools? }]
    // ────────────────────────────────────────────────────────────────────

    getSaved() {
      try {
        const saved = JSON.parse(localStorage.getItem(this.storageKey));
        if (Array.isArray(saved) && saved.length > 0) return saved.map(slot => this.upgradeSlot(slot));
      } catch (e) {
        console.warn('[BoardLayout] Saved layout is unreadable, using the default:', e);
      }
      return this.ctrl.appProfile.boardLayout;
    }

    /** A slot remembered by 1.4: one parameter was renamed, others no longer exist. */
    upgradeSlot(slot) {
      const known = this.ctrl.parameterStore.parameterDefinitions;
      const settings = {};
      for (const [name, value] of Object.entries(slot.settings || {})) {
        const current = RENAMED[name] ?? name;
        if (known[current]) settings[current] = value;
      }
      return { ...slot, settings };
    }

    /** Current operations as a layout. Only settings the user changed are kept. */
    capture() {
      this.ui.operationPanel?.saveCurrentState();
      const slots = [];
      const skipped = [];
      for (const op of this.core.operations) {
        const { role } = BoardLayout.identify(op.file.name, (op.file.content || '').slice(0, HEAD_BYTES));
        if (!role) { skipped.push(op.file.name); continue; }
        const settings = {};
        for (const name of op.userOverrides || []) {
          if (op.settings?.[name] !== undefined) settings[name] = op.settings[name];
        }
        const slot = { type: op.type, role, settings };
        // `auto` marks a row nobody edited; the rest is the operator's choice of bit.
        const pinned = Object.entries(op.drillTable?.rows || {}).filter(([, row]) => !row.auto);
        if (pinned.length > 0) {
          slot.drillTools = Object.fromEntries(pinned.map(([key, { toolId, toolDiameter, toolNumber, strategy }]) =>
            [key, { toolId, toolDiameter, toolNumber, strategy }]));
        }
        slots.push(slot);
      }
      return { slots, skipped };
    }

    /** Menu action. */
    saveCurrent() {
      const { slots, skipped } = this.capture();
      if (slots.length === 0) {
        this.ui.setStatus(i18n.t('boardLayout.nothingToSave'), 'warning');
        return;
      }
      localStorage.setItem(this.storageKey, JSON.stringify(slots));
      const notes = skipped.length > 0 ? [{ key: 'boardLayout.saveSkipped', values: { files: skipped } }] : [];
      this.ui.setStatus(i18n.t('boardLayout.saved', { count: slots.length }), notes.length > 0 ? 'warning' : 'success', { notes });
    }

    // ────────────────────────────────────────────────────────────────────
    // Loading a board
    // ────────────────────────────────────────────────────────────────────

    /** @param {function(): (Array|Promise<Array>)} readFiles - answers {file, dir, depth} entries */
    async load(readFiles) {
      if (this.busy) return;
      if (!this.ctrl.initState.fullyReady) {
        this.ui.setStatus(i18n.t('boardLayout.starting'), 'warning');
        return;
      }
      this.busy = true;
      try {
        await this.loadBoard(await readFiles());
      } catch (error) {
        console.error('[BoardLayout] Folder load failed:', error);
        this.ui.setStatus(i18n.t('boardLayout.failed', { error }), 'error');
      } finally {
        this.busy = false;
      }
    }

    async loadBoard(found) {
      const saved = this.getSaved();
      const boards = await this.findBoards(found, saved);
      if (boards.length === 0) {
        this.ui.setStatus(i18n.t('boardLayout.noMatch'), 'warning');
        return;
      }
      const [board, ...otherBoards] = boards;
      const slots = this.core.operations.length > 0 ? await this.confirmReplace(board.name, saved) : saved;
      if (!slots) return;

      const notes = [];
      const note = (key, values) => notes.push({ key: `boardLayout.notes.${key}`, values });
      const operations = [];
      await this.ui.runTask({ key: 'boardLayout.loading', values: { board: board.name } }, async task => {
        this.clearWorkspace();
        const copperRoles = new Set();
        for (const slot of slots) {
          const role = this.resolveRole(slot.role, board);
          if (!role) { note('missing', { layer: ROLE_LABELS[slot.role] }); continue; }
          const { file, empty } = board.files[role];
          if (empty) { note('noHoles', { file: file.name }); continue; }
          if (role !== slot.role) note('otherSide', { used: ROLE_LABELS[role], wanted: ROLE_LABELS[slot.role] });
          if (role.startsWith('copper')) copperRoles.add(role);
          const operation = await this.addOperation(slot, file);
          if (operation) operations.push(operation);
          else note('notLoaded', { file: file.name });
        }
        this.core.updateBoardBounds();
        for (const [i, operation] of operations.entries()) {
          task.tick({ frac: (i + 0.5) / operations.length, label: { key: 'boardLayout.generating', values: { file: operation.file.name } } });
          const problem = await this.generate(operation);
          if (problem) note('problem', { file: operation.file.name, problem });
        }
        this.showPreviews();
        await this.ui.rebuildLayers();
        for (const role of ['copper-bottom', 'copper-top']) {
          if (copperRoles.size > 0 && board.files[role] && !copperRoles.has(role)) note('sideSkipped', { file: board.files[role].file.name });
        }
        if (otherBoards.length > 0) note('otherBoards', { boards: otherBoards.map(b => b.name) });
        // First, because the status bar shows it beside the summary.
        if (copperRoles.has('copper-bottom')) notes.unshift({ key: 'boardLayout.notes.mirror' });
      });
      this.ctrl.afterIngest();
      const summary = i18n.t('boardLayout.done', { board: board.name, loaded: operations.length, total: slots.length });
      const unique = [...new Set(notes.map(n => i18n.format(n)))];
      this.ui.setStatus(unique.length > 0 ? `${summary} ${unique.join('; ')}.` : summary, unique.length > 0 ? 'warning' : 'success');
    }

    /**
     * The remembered layout takes the current order, when it holds these same operations with
     * these same settings. Anything else changed waits for "Remember operation layout".
     * @returns {boolean} whether it did
     */
    rememberOrder() {
      const print = slot => JSON.stringify([
        slot.type,
        slot.role.replace(/^copper-.*/, 'copper'),
        Object.entries(slot.settings || {}).sort(([a], [b]) => (a < b ? -1 : 1)),
        Object.entries(slot.drillTools || {}).sort(([a], [b]) => (a < b ? -1 : 1))
      ]);
      const { slots, skipped } = this.capture();
      const left = [...this.getSaved()];
      if (skipped.length > 0 || slots.length !== left.length) return false;
      const ordered = [];
      for (const slot of slots) {
        const index = left.findIndex(saved => print(saved) === print(slot));
        if (index === -1) return false;
        ordered.push(...left.splice(index, 1));
      }
      try {
        localStorage.setItem(this.storageKey, JSON.stringify(ordered));
      } catch {
        return false; // storage blocked or full
      }
      return true;
    }

    /** @returns {Promise<?Array>} the layout to use, or null when cancelled */
    confirmReplace(boardName, saved) {
      const current = this.capture().slots;
      // Which side the copper is on belongs to the board, not to the layout.
      const side = slots => slots.map(s => ({ ...s, role: s.role.replace(/^copper-.*/, 'copper') }));
      const differs = current.length > 0 && JSON.stringify(side(current)) !== JSON.stringify(side(saved));
      const complete = side(saved).every(s => side(current).some(c => c.type === s.type && c.role === s.role));
      return new Promise(resolve => {
        this.ctrl.modalManager.showWarning(i18n.t('boardLayout.replace.title'), null, {
          bodyHTML: `<p>${i18n.html('boardLayout.replace.text')}</p>
            <p>${i18n.html('boardLayout.replace.board', { board: boardName })}</p>
            ${differs ? `<label class="checkbox-label"><input type="checkbox" id="board-layout-keep" ${complete ? 'checked' : ''}>
            <span>${i18n.html('boardLayout.replace.keep')}</span></label>` : ''}`,
          confirmText: i18n.t('boardLayout.replace.confirm'),
          cancelText: i18n.t('common.cancel'),
          onConfirm: () => {
            const keep = document.getElementById('board-layout-keep')?.checked;
            if (keep) localStorage.setItem(this.storageKey, JSON.stringify(current));
            resolve(keep ? current : saved);
          },
          onCancel: () => resolve(null)
        });
      });
    }

    clearWorkspace() {
      const { ui } = this;
      for (const { id } of [...this.core.operations]) ui.removeOperation(id);
      // An origin measured on the previous board would put this one in the
      // wrong place on the machine.
      const { scene } = this.core;
      scene.setOrigin(0, 0);
      scene.resetRotation();
      scene.setMirrorX(false);
      scene.setMirrorY(false);
      ui.commitOrigin(null);
      ui.updateOriginDisplay();
    }

    async addOperation(slot, file) {
      const before = new Set(this.core.operations.map(op => op.id));
      await this.ctrl.processFile(file, slot.type);
      const operation = this.core.operations.find(op => !before.has(op.id));
      if (!operation || operation.error) return null;
      operation.settings = { ...slot.settings };
      operation.userOverrides = Object.keys(slot.settings);
      const store = this.ctrl.parameterStore;
      store.loadFromOperation(operation);
      if (slot.drillTools) this.pinDrillTools(operation, slot.drillTools);
      return operation;
    }

    /** The bits chosen by hand, for the hole sizes this board also has. */
    pinDrillTools(operation, drillTools) {
      const handler = this.core.getHandler('drill');
      const table = handler.ensureDrillTable(operation, this.ctrl.parameterStore.getAllParameters(operation.id));
      for (const [size, { toolId, toolDiameter, toolNumber, strategy }] of Object.entries(drillTools)) {
        const row = table.rows[size] ?? Object.values(table.rows).find(r => Math.abs(r.diameter - parseFloat(size)) < 0.0005);
        if (!row) continue;
        if (strategy && strategy !== row.strategy) handler.setDrillField(operation, row.key, 'strategy', strategy);
        if (toolId && this.core.toolLibrary.getTool(toolId)) handler.assignDrillTool(operation, row.key, toolId);
        else if (toolDiameter > 0) handler.setDrillField(operation, row.key, 'toolDiameter', toolDiameter);
        if (toolNumber > 0) handler.setDrillField(operation, row.key, 'toolNumber', toolNumber);
      }
    }

    /**
     * Geometry, preview and toolpaths, as the panel's three buttons make them, so the board is
     * ready to export.
     * @returns {Promise<?string>} what needs attention
     */
    async generate(operation) {
      // The user is being asked how to close this outline.
      if (operation.needsClosurePrompt) return i18n.t('boardLayout.notes.openOutline');
      const panel = this.ui.traceOperationPanel;
      for (const step of ['runGeneration', 'runPreview', 'runToolpaths']) {
        const result = await panel[step](operation.id);
        if (!result.success) return i18n.format(result.message);
      }
      // The toolpath hides the preview, and only the 3D view draws it: the 2D view keeps the cut.
      operation.layerVisibility.preview = true;
      const node = this.ui.navTreePanel.getNodeByOperationId(operation.id);
      if (node) this.ui.navTreePanel.updateFileGeometries(node.id, operation);
      // The result only counts warnings; the operation holds their text.
      const warnings = (operation.warnings || [])
        .filter(w => w.severity !== 'info')
        .map(w => i18n.format(w.message ?? w).trim().replace(/\.$/, ''));
      return warnings.length > 0 ? warnings.join(', ') : null;
    }

    showPreviews() {
      this.ui.renderer.setOptions({ showPreviews: true });
      const toggle = document.getElementById('show-previews');
      if (toggle) toggle.checked = true;
    }
  }

  window.BoardLayout = BoardLayout;
})();
