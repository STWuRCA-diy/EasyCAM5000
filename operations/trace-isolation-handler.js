/*!
 * @file        operations/trace-isolation-handler.js
 * @description Isolation routing - external offsets around copper with cut-in resolution
 * @author      Eltryus - Ricardo Marques
 * @copyright   2025-2026 Eltryus - Ricardo Marques
 * @see         {@link https://github.com/RicardoJCMarques/EasyCAM5000}
 *
 * SPDX-FileCopyrightText: 2025-2026 Eltryus - Ricardo Marques
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

(function() {
  'use strict';
  const ROOT = globalThis;

  class TraceIsolationHandler extends OffsetOperationHandler {
    isCopperOperation() { return true; }

    getToolpathPolicy() {
      return { staydownPartition: 'proximity' };
    }

    /** Tier 1 only: isolation carries thousands of primitives and the inter-primitive merge is O(n²). */
    resolveSourceTopology(operation) {
      return this.resolveContourTopology(operation.primitives);
    }

    async orchestrateGeneration(operation, params, core, options = {}) {
      const result = await super.orchestrateGeneration(operation, params, core, options);
      this.scoreToolFit(operation, params, core);
      if (result.success && operation.isolationToolFit?.verdict === 'blocked') result.status = 'warning';
      return result;
    }

    /** Whether the tool passes between the islands: a gap too narrow for it stays uncut. */
    scoreToolFit(operation, params, core) {
      const own = new Set(['messages.isolation.toolBlocked', 'messages.isolation.toolTight']);
      operation.warnings = (operation.warnings || []).filter(w => !own.has((w.message ?? w)?.key));
      operation.isolationToolFit = null;
      const { toolDiameter, isLaser } = core.pipelineContext.compileOperationParams(operation, params);
      if (isLaser || !(toolDiameter > 0) || !operation.primitives?.length) return;
      const fit = operation.isolationToolFit = ROOT.IsolationToolFit.analyze(operation.primitives, toolDiameter);
      const flagged = { blocked: ['toolBlocked', fit.blocked, 'warning'], tight: ['toolTight', fit.exact, 'info'] }[fit.verdict];
      if (!flagged) return;
      const [key, count, severity] = flagged;
      operation.warnings.push({
        message: { key: `messages.isolation.${key}`, values: { count, diameter: fit.toolDiameter.toFixed(2), gap: fit.minGap.toFixed(2) } },
        severity
      });
    }

    /** Laser clearance zone: expanded copper minus original copper (halo around traces). */
    async getClearanceZone(operation, settings) {
      const step = settings.toolDiameter * (settings.stepOver / 100);
      const isolationWidth = settings.isolationWidth || (settings.toolDiameter + Math.max(0, (settings.passes) - 1) * step);
      this.debug(`Isolation clearance width: ${isolationWidth.toFixed(3)}mm`);
      return this.generateClearancePolygon(operation, isolationWidth);
    }
  }

  ROOT.TraceIsolationHandler = TraceIsolationHandler;
})();