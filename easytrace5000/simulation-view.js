/*!
 * @file        easytrace5000/simulation-view.js
 * @description Simulation of the job as it stands: the operations' G-code played in EasyView5000, inside the workspace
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

  const VIEWER_URL = '../easyview5000/?embed';
  const START_TIMEOUT = 30000;
  const POLL_MS = 50;

  /**
   * The modal around the viewer. The viewer's page is opened with the modal and dropped when it
   * closes, which frees its 3D view and workers and lets the next one start in the current theme
   * and language.
   */
  class SimulationView extends ModalView {
    constructor(host, modal, name) {
      super(host, modal, name);
      this.stage = modal.querySelector('.simulation-stage');
      this.message = modal.querySelector('.simulation-message');
      this.frame = null;
    }

    /** @param {Object} options - programs: [{name, text}], the first opens */
    show({ programs }) {
      this.say('simulation.starting');
      const frame = document.createElement('iframe');
      frame.className = 'simulation-frame';
      frame.title = i18n.t('simulation.title');
      frame.src = VIEWER_URL;
      this.frame = frame;
      this.stage.append(frame);
      this.start(frame, programs).catch(error => {
        if (this.frame !== frame) return;
        console.error('[Simulation] Viewer failed:', error);
        this.say('simulation.failed', { error });
      });
    }

    async start(frame, programs) {
      const deadline = performance.now() + START_TIMEOUT;
      let viewer;
      while (!(viewer = frame.contentWindow?.cam)?.initState?.fullyReady) {
        if (this.frame !== frame) return;
        if (viewer?.initState?.error) throw new Error(viewer.initState.error);
        if (performance.now() > deadline) throw new Error('timeout');
        await new Promise(resolve => setTimeout(resolve, POLL_MS));
      }
      if (this.frame !== frame) return;
      await viewer.openPrograms(programs);
      if (this.frame !== frame) return;
      this.message.hidden = true;
      frame.classList.add('is-ready');
      frame.contentWindow.focus(); // Space plays at once
      frame.contentDocument.querySelector('.playback-play')?.focus();
    }

    say(key, values) {
      this.message.textContent = i18n.t(key, values);
      this.message.hidden = false;
    }

    closed() {
      this.frame?.remove();
      this.frame = null;
    }
  }

  /** Turns the operations on the list into programs for the viewer. */
  class JobSimulation {
    constructor(ctrl) {
      this.ctrl = ctrl;
    }

    async open() {
      const { ui, core, modalManager } = this.ctrl;
      if (modalManager.activeModal || ui.statusManager.busy) return;
      ui.operationPanel.saveCurrentState();
      const all = this.ctrl.registry.sortForExport(core.operations).filter(op => core.machineClassOf(op) === 'router' && op.type !== 'stencil');
      if (all.length === 0) {
        ui.setStatus(i18n.t('simulation.nothing'), 'warning');
        return;
      }
      let job;
      try {
        job = await ui.runTask({ key: 'simulation.preparing' }, () => this.prepare(all));
      } catch (error) {
        console.error('[Simulation] G-code failed:', error);
        ui.setStatus(i18n.t('simulation.failed', { error }), 'error');
        return;
      }
      const { programs, skipped } = job;
      if (programs.length === 0) {
        ui.setStatus(i18n.t('simulation.notReady', { files: skipped }), 'warning');
        return;
      }
      modalManager.showModal('simulation', { programs });
      if (skipped.length > 0) ui.setStatus(i18n.t('simulation.skipped', { files: skipped }), 'warning');
      const note = document.getElementById('simulation-note');
      note.hidden = skipped.length === 0;
      note.textContent = skipped.length > 0 ? i18n.t('simulation.skipped', { files: skipped }) : '';
    }

    /**
     * The whole board as one program, so each cut meets the material the ones before it left,
     * then every file as the export writes it. Verbose comments carry the tools and the stock to
     * the viewer; they do not change a move.
     * @returns {Promise<{programs: Array<{name: string, text: string}>, skipped: string[]}>}
     */
    async prepare(all) {
      const { core } = this.ctrl;
      const ready = [];
      const skipped = [];
      for (const op of all) (await this.finishToolpath(op) ? ready : skipped).push(op);
      const names = ops => ops.map(op => op.file.name);
      if (ready.length === 0) return { programs: [], skipped: names(skipped) };

      const optimize = document.getElementById('exporter-optimize-paths');
      const wanted = {
        operations: ready,
        includeComments: true,
        verboseComments: true,
        toolChanges: true,
        optimize: optimize ? (optimize.dataset.wanted ?? String(optimize.defaultChecked)) === 'true' : true,
        stock: this.ctrl.exportStock()
      };
      const programs = [];
      const tool = op => this.ctrl.ui.navTreePanel.toolName(op);
      for (const singleFile of ready.length > 1 ? [true, false] : [false]) {
        const { intent, support } = core.settleExportIntent({ ...wanted, singleFile }, this.ctrl.parameterStore);
        if (singleFile) {
          // Without tool changes on the post, one program could not say which tool cuts
          if (!support.supported) continue;
          intent.simulation = true;
          intent.toolChanges = true;
        }
        const run = await core.computeExportPrograms(intent, this.ctrl.parameterStore);
        for (const file of run.files) {
          const text = run.results?.[file.key]?.gcode;
          if (!text) continue;
          const op = core.store.getOperation(file.operationIds[0]);
          const name = singleFile
            ? i18n.t('simulation.wholeBoard', { count: ready.length })
            : i18n.t('simulation.oneFile', { program: file.filename, type: { key: `ops.${op.type}.short` }, file: op.file.name })
              + (tool(op) ? ` (${tool(op)})` : '');
          programs.push({ name, text });
        }
      }
      return { programs, skipped: names(skipped) };
    }

    /** An operation with a preview only lacks the last step, which needs no decision: it runs here. */
    async finishToolpath(op) {
      const { core, ui } = this.ctrl;
      if (core.store.isExportReady(op)) return true;
      if (op.isInvalidated || !op.preview?.ready) return false;
      const shown = op.layerVisibility?.preview;
      const result = await ui.operationPanel.runToolpaths(op.id);
      if (!result.success) return false;
      op.layerVisibility.preview = shown ?? true;
      const node = ui.navTreePanel.getNodeByOperationId(op.id);
      if (node) ui.navTreePanel.updateFileGeometries(node.id, op);
      return core.store.isExportReady(op);
    }
  }

  window.SimulationView = SimulationView;
  window.JobSimulation = JobSimulation;
})();
