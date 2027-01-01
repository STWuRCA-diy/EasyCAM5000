/**
 * Post-generation G-code checks (what the controller will actually reject).
 * Primary target: GRBL 1.1 error:33 (arc radius gate). Also flags rapid
 * XY moves while the tool is still at/below cutting height.
 */
(function () {
    'use strict';

    const WORD_RE = /([A-Za-z])([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)/g;

    function parseWords(line) {
        const words = {};
        WORD_RE.lastIndex = 0;
        let m;
        while ((m = WORD_RE.exec(line)) !== null) {
            words[m[1].toUpperCase()] = parseFloat(m[2]);
        }
        return words;
    }

    function stripComments(line) {
        return line.replace(/\([^)]*\)/g, '').replace(/;.*$/, '').trim();
    }

    /**
     * GRBL 1.1 gcode.c arc radius gate.
     * Fail only when delta_r > 0.005 AND (delta_r > 0.5 OR > 0.1% of r).
     */
    function arcRadiusAcceptable(sx, sy, ex, ey, i, j) {
        const r0 = Math.hypot(i || 0, j || 0);
        if (r0 < 1e-12) return { ok: false, delta: Infinity, r0, r1: 0 };
        const r1 = Math.hypot(ex - (sx + (i || 0)), ey - (sy + (j || 0)));
        const delta = Math.abs(r1 - r0);
        let ok = true;
        if (delta > 0.005) {
            if (delta > 0.5) ok = false;
            else if (delta > 0.001 * r0) ok = false;
        }
        return { ok, delta, r0, r1 };
    }

    function equalizeArcCenter(sx, sy, ex, ey, i, j) {
        const ii = i || 0;
        const jj = j || 0;
        const dx = ex - sx;
        const dy = ey - sy;
        const chordSq = dx * dx + dy * dy;
        if (chordSq < 1e-18) return { i: ii, j: jj };
        const along = (ii - dx / 2) * dx + (jj - dy / 2) * dy;
        const shift = along / chordSq;
        return { i: ii - shift * dx, j: jj - shift * dy };
    }

    function quantize(v, decimals = 3) {
        return parseFloat(Number(v).toFixed(decimals));
    }

    /**
     * Try to repair a failing IJ arc; return fixed I/J or null → use G1.
     */
    function repairArcOffsets(sx, sy, ex, ey, i, j, decimals = 3) {
        const qs = quantize(sx, decimals);
        const qsy = quantize(sy, decimals);
        const qex = quantize(ex, decimals);
        const qey = quantize(ey, decimals);
        const eq = equalizeArcCenter(qs, qsy, qex, qey, i, j);
        const step = Math.pow(10, -decimals);
        let best = null;
        let bestDelta = Infinity;
        for (let di = -5; di <= 5; di++) {
            for (let dj = -5; dj <= 5; dj++) {
                const qi = quantize((eq.i || 0) + di * step, decimals);
                const qj = quantize((eq.j || 0) + dj * step, decimals);
                const check = arcRadiusAcceptable(qs, qsy, qex, qey, qi, qj);
                if (!check.ok) continue;
                if (check.delta < bestDelta) {
                    bestDelta = check.delta;
                    best = { i: qi, j: qj };
                }
            }
        }
        return best;
    }

    /**
     * @param {string} gcode
     * @param {Object} [options]
     * @param {boolean} [options.autoFix=true] - rewrite bad arcs in-place
     * @param {number} [options.cutZThreshold=0.2] - Z below this = "in material"
     * @param {number} [options.minDragDistance=0.5] - mm of XY rapid to flag
     * @returns {{
     *   ok: boolean,
     *   gcode: string,
     *   errors: Array<{line:number, code:string, message:string, text:string}>,
     *   warnings: Array<{line:number, code:string, message:string, text:string}>,
     *   fixes: Array<{line:number, from:string, to:string, message:string}>
     * }}
     */
    function validateGCode(gcode, options = {}) {
        const autoFix = options.autoFix !== false;
        const cutZThreshold = options.cutZThreshold ?? 0.2;
        const minDragDistance = options.minDragDistance ?? 0.5;
        const decimals = options.coordinateDecimals ?? 3;

        if (!gcode || typeof gcode !== 'string') {
            return { ok: true, gcode: gcode || '', errors: [], warnings: [], fixes: [] };
        }

        const lines = gcode.split(/\r?\n/);
        const errors = [];
        const warnings = [];
        const fixes = [];

        let x = null;
        let y = null;
        let z = null;
        let motion = null;

        for (let idx = 0; idx < lines.length; idx++) {
            const lineNo = idx + 1;
            const raw = lines[idx];
            const code = stripComments(raw);
            if (!code) continue;

            const words = parseWords(code);
            const gMatches = [...code.matchAll(/G(\d+\.?\d*)/gi)]
                .map((m) => parseInt(parseFloat(m[1]), 10));
            for (const g of gMatches) {
                if (g === 0 || g === 1 || g === 2 || g === 3) motion = g;
            }

            const nx = words.X !== undefined ? words.X : x;
            const ny = words.Y !== undefined ? words.Y : y;
            const nz = words.Z !== undefined ? words.Z : z;

            const isArcLine = /^G2|^G3/i.test(code) ||
                ((motion === 2 || motion === 3) &&
                    (words.I !== undefined || words.J !== undefined || words.R !== undefined) &&
                    (words.X !== undefined || words.Y !== undefined));

            if (isArcLine && (motion === 2 || motion === 3) && x != null && y != null) {
                const ex = words.X !== undefined ? words.X : x;
                const ey = words.Y !== undefined ? words.Y : y;

                if (words.R !== undefined) {
                    // R-format arcs: skip detailed radius gate (different math)
                } else {
                    const i = words.I !== undefined ? words.I : 0;
                    const j = words.J !== undefined ? words.J : 0;
                    const check = arcRadiusAcceptable(x, y, ex, ey, i, j);
                    if (!check.ok) {
                        let replaced = null;
                        if (autoFix) {
                            const repaired = repairArcOffsets(x, y, ex, ey, i, j, decimals);
                            if (repaired) {
                                replaced = code
                                    .replace(/I[-+]?\d*\.?\d+/i, `I${repaired.i}`)
                                    .replace(/J[-+]?\d*\.?\d+/i, `J${repaired.j}`);
                                // If original omitted I or J, ensure both present
                                if (!/I[-+]?\d*\.?\d+/i.test(replaced)) {
                                    replaced += ` I${repaired.i}`;
                                }
                                if (!/J[-+]?\d*\.?\d+/i.test(replaced)) {
                                    replaced += ` J${repaired.j}`;
                                }
                                const recheck = arcRadiusAcceptable(
                                    x, y, ex, ey, repaired.i, repaired.j
                                );
                                if (!recheck.ok) replaced = null;
                            }
                            if (!replaced) {
                                // Safe fallback: chord as G1 (never leave a
                                // rejectable G2/G3 that Resume would shortcut).
                                const gWord = motion === 3 ? 'G3' : 'G2';
                                replaced = code
                                    .replace(new RegExp(`^${gWord}\\s*`, 'i'), 'G1 ')
                                    .replace(/\s*I[-+]?\d*\.?\d+/i, '')
                                    .replace(/\s*J[-+]?\d*\.?\d+/i, '')
                                    .replace(/\s*R[-+]?\d*\.?\d+/i, '')
                                    .trim();
                                if (!/^G1/i.test(replaced)) {
                                    replaced = `G1 X${ex} Y${ey}`;
                                }
                            }
                            lines[idx] = replaced;
                            fixes.push({
                                line: lineNo,
                                from: code,
                                to: replaced,
                                message: { key: 'messages.gcodeCheck.arcFixed', values: { line: lineNo, delta: check.delta.toFixed(4) } }
                            });
                        } else {
                            errors.push({
                                line: lineNo,
                                code: 'GRBL_33',
                                message: { key: 'messages.gcodeCheck.arcRejected', values: { line: lineNo, word: `G${motion}`, delta: check.delta.toFixed(4) } },
                                text: code
                            });
                        }
                    }
                }
            }

            // Rapid XY while still low in Z — classic copper-drag travel
            if (motion === 0 && z != null && z < cutZThreshold && x != null && y != null) {
                const destZ = words.Z !== undefined ? words.Z : z;
                if (destZ < cutZThreshold && (words.X !== undefined || words.Y !== undefined)) {
                    const dist = Math.hypot((nx ?? x) - x, (ny ?? y) - y);
                    if (dist >= minDragDistance) {
                        warnings.push({
                            line: lineNo,
                            code: 'RAPID_AT_DEPTH',
                            message: { key: 'messages.gcodeCheck.rapidAtDepth', values: { line: lineNo, distance: dist.toFixed(2), z } },
                            text: code
                        });
                    }
                }
            }

            if (words.X !== undefined || words.Y !== undefined || words.Z !== undefined) {
                x = nx;
                y = ny;
                z = nz;
            }
        }

        // Re-scan after fixes so ok reflects the final text
        let finalErrors = errors;
        const finalGcode = lines.join('\n');
        if (autoFix && fixes.length > 0) {
            const again = validateGCode(finalGcode, { ...options, autoFix: false });
            finalErrors = again.errors;
        }

        return {
            ok: finalErrors.length === 0,
            gcode: finalGcode,
            errors: finalErrors,
            warnings,
            fixes
        };
    }

    /** @returns {Object} one message describing the report */
    function summary(report) {
        const parts = [];
        const add = (key, list) => {
            if (list?.length) parts.push({ key: `messages.gcodeCheck.${key}`, values: { count: list.length } });
        };
        add('fixes', report.fixes);
        add('errors', report.errors);
        add('warnings', report.warnings);
        return parts.length
            ? { key: 'messages.gcodeCheck.summary', values: { parts } }
            : { key: 'messages.gcodeCheck.ok' };
    }

    globalThis.GCodeValidator = {
        validate: validateGCode,
        arcRadiusAcceptable,
        summary
    };
})();
