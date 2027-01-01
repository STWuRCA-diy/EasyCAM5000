#!/usr/bin/env node
/**
 * Loads EasyCAM GRBL/grblHAL/Mach3 posts, emits tool-change G-code, then
 * walks a CNCjs-like sender (Tool Change = Pause) to check Probe availability.
 *
 *   node scripts/cncjs-toolchange-sim.js /path/file.nc      # simulate a real NC
 *   node scripts/cncjs-toolchange-sim.js --serve            # HTTP on :8765
 *   node scripts/cncjs-toolchange-sim.js --serve file.nc
 */

'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT) || 8765;

function loadBrowserScript(relPath, sandbox) {
    const file = path.join(ROOT, relPath);
    const code = fs.readFileSync(file, 'utf8');
    vm.runInContext(code, sandbox, { filename: file });
}

function createSandbox() {
    const sandbox = {
        console,
        setTimeout,
        clearTimeout,
        Math,
        Number,
        parseFloat,
        parseInt,
        Object,
        Array,
        String,
        Boolean,
        JSON,
        Infinity,
        NaN,
        undefined,
    };
    sandbox.globalThis = sandbox;
    sandbox.window = sandbox;
    sandbox.self = sandbox;
    vm.createContext(sandbox);

    return sandbox;
}

/**
 * CNCjs-style sender: Tool Change = Pause intercepts M6 (probe allowed).
 * Generic M0 hold locks Probe until cycle start.
 */
function simulateCncjs(gcode, { toolChangeMode = 'pause', verbose = false } = {}) {
    const log = [];
    const events = [];
    let probeAllowed = true;
    let probedThisPause = false;
    let zWork = 0;
    let tool = 1;
    let spindle = false;
    let held = null; // null | 'm6' | 'm0'
    let errors = [];
    let probeAttempts = 0;
    let probeOk = 0;
    let probeBlocked = 0;
    let m6Count = 0;
    let m0Count = 0;
    const toolChanges = [];

    const strip = (line) => line.replace(/\([^)]*\)/g, '').replace(/;.*$/, '').trim();
    const pushLog = (msg) => {
        if (verbose) log.push(msg);
    };

    function tryProbe(reason) {
        probeAttempts += 1;
        if (!probeAllowed) {
            probeBlocked += 1;
            errors.push(`Probe Z zablokowany (${reason}, hold=${held})`);
            events.push({ type: 'probe_blocked', hold: held, reason });
            pushLog(`  [PROBE] ZABLOKOWANY (${reason})`);
            return false;
        }
        probedThisPause = true;
        probeOk += 1;
        zWork = 0;
        events.push({ type: 'probe_ok', hold: held, zWork, tool });
        pushLog(`  [PROBE] Z=0 dla T${tool} (hold=${held || 'idle'})`);
        return true;
    }

    function continueHold() {
        if (!held) return;
        const was = held;
        held = null;
        probeAllowed = true;
        pushLog(`  [CONTINUE] wznowienie po ${was}`);
        events.push({ type: 'continue', from: was, probed: probedThisPause, tool });
        if (was === 'm6' && !probedThisPause) {
            errors.push(`Wznowiono po M6 (T${tool}) bez Probe — nowe narzędzie ma stary Z`);
        }
        probedThisPause = false;
    }

    const lines = gcode.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
        const raw = lines[i];
        const line = strip(raw);
        if (!line) continue;

        const m6 = /\bM6\b/i.test(line);
        const m0 = /\bM0\b/i.test(line) || /\bM00\b/i.test(line);
        const tWord = line.match(/\bT(\d+)\b/i);
        const m3 = /\bM3\b/i.test(line);
        const m5 = /\bM5\b/i.test(line);

        if (held) {
            errors.push(`Linia ${i + 1} wysłana podczas hold=${held}: "${line}"`);
        }

        if (m6) {
            m6Count += 1;
            if (toolChangeMode === 'ignore') {
                pushLog(`${i + 1}: ${line}  → CNCjs IGNORE M6`);
                events.push({ type: 'm6_ignored', line: i + 1 });
            } else if (toolChangeMode === 'send') {
                pushLog(`${i + 1}: ${line}  → SEND M6 do GRBL (brak ATC)`);
                events.push({ type: 'm6_sent', line: i + 1 });
                errors.push('Tool Change=Send M6: firmware GRBL nie obsłuży ATC');
            } else {
                if (tWord) tool = Number(tWord[1]);
                held = 'm6';
                probeAllowed = true;
                probedThisPause = false;
                pushLog(`${i + 1}: ${line}  → CNCjs PAUSE, tool=T${tool}, Probe OK`);
                events.push({ type: 'm6_pause', line: i + 1, tool });
                const probed = tryProbe('po M6');
                toolChanges.push({
                    line: i + 1,
                    tool,
                    raw: raw.trim(),
                    probeOk: probed,
                    m0Follows: false,
                });
                continueHold();
            }
            continue;
        }

        if (m0) {
            m0Count += 1;
            held = 'm0';
            probeAllowed = false;
            probedThisPause = false;
            pushLog(`${i + 1}: ${line}  → M0 hold, Probe ZABLOKOWANY`);
            events.push({ type: 'm0_hold', line: i + 1 });
            if (toolChanges.length) {
                toolChanges[toolChanges.length - 1].m0Follows = true;
            }
            tryProbe('podczas M0');
            continueHold();
            continue;
        }

        if (tWord && !m6) {
            tool = Number(tWord[1]);
            pushLog(`${i + 1}: ${line}`);
            events.push({ type: 't_select', line: i + 1, tool });
        } else if (m5) {
            spindle = false;
            pushLog(`${i + 1}: ${line}`);
        } else if (m3) {
            spindle = true;
            pushLog(`${i + 1}: ${line}  spindle ON, Z_work=${zWork}`);
            events.push({ type: 'spindle_on', line: i + 1, zWork, tool });
        } else if (verbose && /^(G0|G1|G2|G3|M2|M30)\b/i.test(line)) {
            // skip flooding log with motion in file mode unless needed
        }
    }

    const hasM6 = m6Count > 0;
    const hasM0AfterM6 = toolChanges.some((t) => t.m0Follows);

    return {
        toolChangeMode,
        log,
        events,
        errors,
        toolChanges,
        stats: {
            probeAttempts,
            probeOk,
            probeBlocked,
            m6Count,
            m0Count,
            hasM6,
            hasM0AfterM6,
            finalTool: tool,
            spindle,
            zWork,
            lineCount: lines.length,
        },
        ok: errors.length === 0 && !(hasM6 && hasM0AfterM6),
    };
}

function analyzeNcFile(filePath) {
    const abs = path.resolve(filePath);
    if (!fs.existsSync(abs)) {
        throw new Error(`Brak pliku: ${abs}`);
    }
    const gcode = fs.readFileSync(abs, 'utf8');
    const sim = simulateCncjs(gcode, { toolChangeMode: 'pause', verbose: true });

    const checks = [];
    const push = (id, pass, detail) => checks.push({ id, pass, detail });

    push('file_readable', true, `${abs} (${sim.stats.lineCount} linii)`);
    push(
        'has_tool_changes',
        sim.stats.m6Count > 0,
        sim.stats.m6Count > 0
            ? `${sim.stats.m6Count}× M6`
            : 'brak M6 — brak mid-job tool change'
    );
    push(
        'no_M0_after_M6',
        !sim.stats.hasM0AfterM6,
        sim.stats.hasM0AfterM6
            ? 'M0 zaraz po M6 — Probe zablokowany w CNCjs'
            : 'brak M0 po M6'
    );
    push(
        'cncjs_probe_ok',
        sim.stats.m6Count === 0 || (sim.stats.probeOk === sim.stats.m6Count && sim.stats.probeBlocked === 0),
        `probeOk=${sim.stats.probeOk}/${sim.stats.m6Count} blocked=${sim.stats.probeBlocked}`
    );
    push('cncjs_no_errors', sim.ok, sim.ok ? 'brak błędów' : sim.errors.join('; '));

    // Compact gcode preview: only tool-change neighbourhoods
    const previewLines = [];
    for (const tc of sim.toolChanges) {
        previewLines.push(`; --- line ${tc.line} ---`);
        previewLines.push(tc.raw);
        previewLines.push(tc.m0Follows ? '; !!! M0 follows' : '; (no M0 — Probe OK)');
        previewLines.push('');
    }

    return {
        name: path.basename(abs),
        path: abs,
        gcode: previewLines.join('\n') || '(brak bloków M6)',
        stripped: previewLines,
        checks,
        sim,
        pass: checks.every((c) => c.pass),
        toolChanges: sim.toolChanges,
    };
}

function emitToolChange(PostCtor, tool) {
    const post = new PostCtor();
    post.currentSpindle = 10000;
    const options = {
        toolChangeZ: 25,
        toolChangeX: 0,
        toolChangeY: 0,
        spindleSpeed: 10000,
        comments: {
            toolChange: 'Tool change: {name}',
            toolDiameter: 'Diameter: {diameter}mm',
            spindleStop: 'Spindle Stop',
            retractToolChangeZ: 'Retract to tool change Z',
            moveToolChangeXY: 'Move to tool change position',
            toolChangePause: 'Tool change pause - press cycle start',
            spindleStart: 'Spindle Start',
            spindleDwell: 'Spindle dwell',
            toolSelect: 'Select tool',
            toolLengthComp: 'Tool length comp',
        },
    };
    return post.generateToolChange(tool, options);
}

function analyzeBlock(name, gcode, expect) {
    const stripped = gcode
        .split(/\r?\n/)
        .map((l) => l.replace(/\([^)]*\)/g, '').trim())
        .filter(Boolean);

    const hasTM6 = stripped.some((l) => /^T\d+\s+M6$/i.test(l) || /^M6\s+T\d+$/i.test(l));
    const hasM0 = stripped.some((l) => /^M0\b/i.test(l) || /^M00\b/i.test(l));
    const m6Idx = stripped.findIndex((l) => /\bM6\b/i.test(l));
    const m0AfterM6 =
        m6Idx >= 0 && stripped.slice(m6Idx + 1).some((l) => /^M0\b/i.test(l) || /^M00\b/i.test(l));

    const checks = [];
    const push = (id, pass, detail) => checks.push({ id, pass, detail });

    if (expect.useM6) push('emits_TM6', hasTM6, hasTM6 ? 'T… M6 obecne' : 'brak T… M6');
    if (expect.noM0AfterM6) {
        push('no_M0_after_M6', !m0AfterM6, m0AfterM6 ? 'M0 po M6 — źle dla CNCjs' : 'brak M0 po M6');
    }
    if (expect.hasM0) push('has_M0', hasM0, hasM0 ? 'M0 obecne (oczekiwane)' : 'brak M0');

    const sim = simulateCncjs(gcode, { toolChangeMode: 'pause' });
    if (expect.cncjsProbeOk) {
        push(
            'cncjs_probe_ok',
            sim.stats.probeOk > 0 && sim.stats.probeBlocked === 0,
            `probeOk=${sim.stats.probeOk} blocked=${sim.stats.probeBlocked}`
        );
        push('cncjs_no_errors', sim.ok, sim.ok ? 'brak błędów CNCjs' : sim.errors.join('; '));
    }
    if (expect.cncjsProbeBlocked) {
        push(
            'cncjs_probe_blocked',
            sim.stats.probeBlocked > 0,
            `blocked=${sim.stats.probeBlocked} (oczekiwane przy M0)`
        );
    }

    return {
        name,
        gcode,
        stripped,
        checks,
        sim,
        pass: checks.every((c) => c.pass),
    };
}

function runSuite(sandbox, ncFiles = []) {
    const tool = {
        number: 2,
        name: '1.0mm Drill',
        id: 'drill-1',
        diameter: 1,
        spindleSpeed: 10000,
        spindleDwell: 1,
    };

    const results = [];

    if (ncFiles.length) {
        for (const f of ncFiles) {
            results.push(analyzeNcFile(f));
        }
    } else if (sandbox.GRBLPostProcessor) {
        const grblGcode = emitToolChange(sandbox.GRBLPostProcessor, tool);
        const halGcode = emitToolChange(sandbox.GrblHALPostProcessor, tool);
        const machGcode = emitToolChange(sandbox.Mach3PostProcessor, tool);

        const legacyM0 = `
M5 (Spindle Stop)
G0 Z25
G0 X0 Y0
T2 M6
M0 (Tool change pause)
M3 S10000
`.trim();

        results.push(
            analyzeBlock('GRBL (EasyCAM)', grblGcode, {
                useM6: true,
                noM0AfterM6: true,
                cncjsProbeOk: true,
            }),
            analyzeBlock('grblHAL (EasyCAM)', halGcode, {
                useM6: true,
                noM0AfterM6: true,
                cncjsProbeOk: true,
            }),
            analyzeBlock('Mach3 (EasyCAM) — M0 po M6 nadal OK dla Mach', machGcode, {
                useM6: true,
                hasM0: true,
            }),
            analyzeBlock('Legacy drill.nc pattern (T M6 + M0)', legacyM0, {
                useM6: true,
                noM0AfterM6: false,
                cncjsProbeBlocked: true,
            })
        );

        const drillPath = path.join(require('os').homedir(), 'Desktop', 'drill.nc');
        if (fs.existsSync(drillPath)) {
            const drill = fs.readFileSync(drillPath, 'utf8');
            const change = drill.match(/T2\s+M6[\s\S]{0,120}?M3/i);
            if (change) {
                results.push(
                    analyzeBlock('Desktop/drill.nc (fragment T2)', change[0], {
                        useM6: true,
                        cncjsProbeBlocked: /M0/i.test(change[0]),
                        noM0AfterM6: !/M0/i.test(change[0]),
                        cncjsProbeOk: !/M0/i.test(change[0]),
                    })
                );
            }
        }
    }

    const allPass = results.every((r) => r.pass);
    return { results, allPass, generatedAt: new Date().toISOString(), ncFiles };
}

function formatText(report) {
    const lines = [];
    lines.push('=== EasyCAM ↔ CNCjs tool-change simulation ===');
    lines.push(`time: ${report.generatedAt}`);
    lines.push(`overall: ${report.allPass ? 'PASS' : 'FAIL'}`);
    lines.push('');
    for (const r of report.results) {
        lines.push(`--- ${r.name}: ${r.pass ? 'PASS' : 'FAIL'} ---`);
        if (r.path) lines.push(`  file: ${r.path}`);
        for (const c of r.checks) {
            lines.push(`  [${c.pass ? 'OK' : '!!'}] ${c.id}: ${c.detail}`);
        }
        if (r.toolChanges?.length) {
            lines.push('  Tool changes:');
            for (const tc of r.toolChanges) {
                lines.push(
                    `    L${tc.line}: T${tc.tool} M6 → Probe ${tc.probeOk ? 'OK' : 'FAIL'}${tc.m0Follows ? ' + M0 (źle)' : ''}`
                );
            }
        }
        lines.push('  G-code:');
        for (const l of r.gcode.split(/\r?\n/).filter((x) => x.trim())) {
            lines.push(`    ${l}`);
        }
        if (r.sim?.errors?.length) {
            lines.push('  CNCjs errors:');
            for (const e of r.sim.errors) lines.push(`    - ${e}`);
        }
        lines.push('');
    }
    return lines.join('\n');
}

function formatHtml(report) {
    const row = (r) => {
        const checks = r.checks
            .map(
                (c) =>
                    `<li class="${c.pass ? 'ok' : 'bad'}"><code>${c.id}</code> — ${escapeHtml(c.detail)}</li>`
            )
            .join('');
        const gcode = `<pre>${escapeHtml(r.gcode.trim())}</pre>`;
        return `<section class="card ${r.pass ? 'pass' : 'fail'}">
  <h2>${escapeHtml(r.name)} <span class="badge">${r.pass ? 'PASS' : 'FAIL'}</span></h2>
  <ul>${checks}</ul>
  ${gcode}
</section>`;
    };

    return `<!DOCTYPE html>
<html lang="pl">
<head>
<meta charset="utf-8">
<title>EasyCAM ↔ CNCjs sim</title>
<style>
  :root { font-family: ui-sans-serif, system-ui, sans-serif; background: #0f1419; color: #e7ecf1; }
  body { max-width: 920px; margin: 2rem auto; padding: 0 1rem; }
  h1 { font-size: 1.4rem; }
  .overall { font-size: 1.1rem; padding: .6rem 1rem; border-radius: 8px; display: inline-block; }
  .overall.pass { background: #14352a; color: #7dffa3; }
  .overall.fail { background: #3a1515; color: #ff8f8f; }
  .card { border: 1px solid #2a3440; border-radius: 10px; padding: 1rem 1.2rem; margin: 1.2rem 0; }
  .card.pass { border-color: #1f5c40; }
  .card.fail { border-color: #7a2e2e; }
  .badge { font-size: .75rem; vertical-align: middle; padding: .15rem .45rem; border-radius: 999px; background: #243040; }
  .ok { color: #7dffa3; }
  .bad { color: #ff8f8f; }
  pre { background: #151b22; padding: .8rem 1rem; border-radius: 8px; overflow: auto; font-size: .85rem; }
  code { font-family: ui-monospace, Menlo, monospace; }
  a { color: #8ec7ff; }
</style>
</head>
<body>
  <h1>EasyCAM ↔ CNCjs — symulacja wymiany narzędzia</h1>
  <p class="overall ${report.allPass ? 'pass' : 'fail'}">Wynik: ${report.allPass ? 'PASS' : 'FAIL'}</p>
  <p>CNCjs Tool Change = <strong>Pause</strong>: <code>M6</code> → Probe OK; <code>M0</code> → Probe zablokowany.</p>
  <p><a href="/report.json">report.json</a> · <a href="/run">uruchom ponownie</a></p>
  ${report.results.map(row).join('\n')}
</body>
</html>`;
}

function escapeHtml(s) {
    return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function main() {
    const args = process.argv.slice(2);
    const serve = args.includes('--serve');
    const ncFiles = args.filter((a) => !a.startsWith('--'));

    if (!ncFiles.length) {
        console.log('Podaj plik NC: node scripts/cncjs-toolchange-sim.js /path/file.nc [--serve]');
        process.exit(1);
    }

    let sandbox;
    try {
        sandbox = createSandbox();
    } catch (err) {
        console.error('Nie udało się załadować postprocesorów:', err);
        process.exit(1);
    }

    const report = runSuite(sandbox, ncFiles);
    const text = formatText(report);
    console.log(text);

    if (!serve) {
        process.exit(report.allPass ? 0 : 1);
    }

    const server = http.createServer((req, res) => {
        const url = req.url.split('?')[0];
        if (url === '/report.json' || url === '/run') {
            const fresh = runSuite(sandbox, ncFiles);
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify(fresh, null, 2));
            return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(formatHtml(runSuite(sandbox, ncFiles)));
    });

    server.listen(PORT, () => {
        console.log(`\nSerwer: http://127.0.0.1:${PORT}/`);
        if (ncFiles.length) console.log(`Pliki: ${ncFiles.join(', ')}`);
    });
}

main();
