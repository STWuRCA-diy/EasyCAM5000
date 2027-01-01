/*!
 * @file        export/tool-list-pdf.js
 * @description Sequential tool-list report saved as a PDF file
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

(function() {
    'use strict';

    function formatMm(value) {
        const n = Number(value);
        if (!Number.isFinite(n)) return '—';
        return `${n.toFixed(Math.abs(n) >= 10 ? 2 : 3).replace(/\.?0+$/, '')} mm`;
    }

    function describeTool(library, toolId, diameter) {
        const tool = toolId ? library.getTool(toolId) : null;
        const dia = tool ? (tool.geometry.tipDiameter ?? tool.geometry.diameter) : diameter;
        return {
            name: tool ? i18n.format(ToolLibrary.label(tool)) : formatMm(dia),
            diameter: dia,
            pocket: Number.isInteger(tool?.toolNumber) && tool.toolNumber > 0 ? tool.toolNumber : null
        };
    }

    /**
     * One row per tool in cut order: an operation's own tool, or each bit of its drill table.
     * @param {ExportManagerView} view
     */
    function collectRows(view) {
        const { ctrl } = view;
        const library = ctrl.core.toolLibrary;
        const rows = [];
        const push = (op, tool, tNumber, note = '') => rows.push({
            seq: rows.length + 1,
            tNumber,
            name: tool.name,
            diameter: tool.diameter,
            operation: i18n.t(`ops.${op.type}.short`),
            file: op.file.name,
            note
        });
        for (const op of view.settle().intent.operations) {
            const params = ctrl.parameterStore.getAllParameters(op.id);
            if (op.type === 'drill' && params.drillMultiTool && op.drillTable) {
                const cut = Object.values(op.drillTable.rows)
                    .filter(row => row.strategy !== 'skip')
                    .sort((a, b) => a.diameter - b.diameter);
                for (const row of cut) {
                    push(op, describeTool(library, row.toolId, row.toolDiameter ?? row.diameter), row.toolNumber,
                        i18n.t('pdf.holeDiameter', { size: formatMm(row.diameter) }));
                }
                continue;
            }
            const tool = describeTool(library, params.tool, params.toolDiameter);
            push(op, tool, params.toolNumber ?? tool.pocket);
        }
        return rows;
    }

    const PAGE_W = 1240;
    const PAGE_H = 1754;
    const MARGIN = 64;
    const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';
    const PDF_W = 595.28;
    const PDF_H = 841.89;

    const COLUMNS = [
        { id: 'seq', titleKey: 'pdf.col.seq', w: 64, align: 'center' },
        { id: 't', titleKey: 'pdf.col.t', w: 72, align: 'center' },
        { id: 'name', titleKey: 'pdf.col.tool', w: 250, align: 'left' },
        { id: 'diameter', titleKey: 'pdf.col.diameter', w: 140, align: 'left' },
        { id: 'operation', titleKey: 'pdf.col.operation', w: 170, align: 'left' },
        { id: 'file', titleKey: 'pdf.col.file', w: 260, align: 'left' },
        { id: 'note', titleKey: 'pdf.col.note', w: 0, align: 'left' }
    ];

    function contentWidth() {
        return PAGE_W - MARGIN * 2;
    }

    function columnLayout() {
        const fixed = COLUMNS.reduce((sum, col) => sum + col.w, 0);
        const noteW = Math.max(120, contentWidth() - fixed);
        return COLUMNS.map(col => col.id === 'note' ? { ...col, w: noteW } : { ...col });
    }

    function pdfFilename(project) {
        let base = String(project || '').replace(/\\/g, '/').split('/').pop() || '';
        base = base.replace(/\.[^/.]+$/, '').trim();
        base = base.replace(/[^\w.\- ()ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]+/g, '_').replace(/^\.+/, '');
        if (!base) base = 'spis-narzedzi';
        return `${base}-spis-narzedzi.pdf`;
    }

    function displayRows(rows) {
        return rows.map(row => ({
            seq: String(row.seq),
            t: row.tNumber ? `T${row.tNumber}` : '—',
            name: row.name || '—',
            diameter: formatMm(row.diameter),
            operation: row.operation || '—',
            file: row.file || '—',
            note: row.note || ''
        }));
    }

    function wrapText(ctx, text, maxWidth) {
        const raw = String(text ?? '').trim();
        if (!raw) return [''];
        const lines = [];
        let current = '';
        const pushLong = (token) => {
            let chunk = '';
            for (const ch of token) {
                if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
                    lines.push(chunk);
                    chunk = ch;
                } else {
                    chunk += ch;
                }
            }
            current = chunk;
        };
        for (const token of raw.split(/\s+/)) {
            const trial = current ? `${current} ${token}` : token;
            if (ctx.measureText(trial).width <= maxWidth) {
                current = trial;
            } else {
                if (current) lines.push(current);
                if (ctx.measureText(token).width > maxWidth) pushLong(token);
                else current = token;
            }
        }
        if (current) lines.push(current);
        return lines.length ? lines : [''];
    }

    function layoutRows(ctx, rows, cols) {
        ctx.font = `20px ${FONT}`;
        return rows.map(row => {
            const lines = cols.map(col => wrapText(ctx, row[col.id], col.w - 24));
            const lineCount = Math.max(1, ...lines.map(item => item.length));
            return { lines, height: Math.max(48, lineCount * 28 + 16) };
        });
    }

    function titleBlockHeight(metaLines) {
        return 52 + metaLines.length * 30 + 18;
    }

    function paginate(prepared, metaLines) {
        const headerH = 48;
        const pages = [];
        let index = 0;
        let first = true;
        while (index < prepared.length) {
            let y = MARGIN + (first ? titleBlockHeight(metaLines) : 0) + headerH;
            const pageRows = [];
            while (index < prepared.length && y + prepared[index].height <= PAGE_H - MARGIN) {
                pageRows.push(prepared[index]);
                y += prepared[index].height;
                index += 1;
            }
            if (!pageRows.length) {
                pageRows.push(prepared[index]);
                index += 1;
            }
            pages.push({ first, rows: pageRows });
            first = false;
        }
        return pages;
    }

    function drawHeader(ctx, cols, titles, y) {
        const h = 48;
        ctx.fillStyle = '#222';
        ctx.fillRect(MARGIN, y, contentWidth(), h);
        ctx.font = `bold 20px ${FONT}`;
        ctx.fillStyle = '#fff';
        let x = MARGIN;
        cols.forEach((col, i) => {
            const title = titles[i];
            const textW = ctx.measureText(title).width;
            const tx = col.align === 'center' ? x + (col.w - textW) / 2 : x + 12;
            ctx.fillText(title, tx, y + 13);
            x += col.w;
        });
        return y + h;
    }

    function drawRow(ctx, cols, row, y, shaded) {
        if (shaded) {
            ctx.fillStyle = '#f4f4f4';
            ctx.fillRect(MARGIN, y, contentWidth(), row.height);
        }
        ctx.font = `20px ${FONT}`;
        ctx.fillStyle = '#111';
        let x = MARGIN;
        cols.forEach((col, i) => {
            ctx.save();
            ctx.beginPath();
            ctx.rect(x, y, col.w, row.height);
            ctx.clip();
            const lines = row.lines[i];
            lines.forEach((line, lineIndex) => {
                const textW = ctx.measureText(line).width;
                const tx = col.align === 'center' ? x + (col.w - textW) / 2 : x + 12;
                ctx.fillText(line, tx, y + 10 + lineIndex * 28);
            });
            ctx.restore();
            x += col.w;
        });
        ctx.strokeStyle = '#d0d0d0';
        ctx.lineWidth = 2;
        ctx.strokeRect(MARGIN, y, contentWidth(), row.height);
        x = MARGIN;
        cols.forEach(col => {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x, y + row.height);
            ctx.stroke();
            x += col.w;
        });
        return y + row.height;
    }

    function drawPage(canvas, page, spec, pageIndex, pageCount) {
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, PAGE_W, PAGE_H);
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, PAGE_W, PAGE_H);
        ctx.textBaseline = 'top';
        let y = MARGIN;
        if (page.first) {
            ctx.fillStyle = '#111';
            ctx.font = `bold 40px ${FONT}`;
            ctx.fillText(spec.title, MARGIN, y);
            y += 52;
            ctx.fillStyle = '#444';
            ctx.font = `22px ${FONT}`;
            for (const line of spec.metaLines) {
                ctx.fillText(line, MARGIN, y);
                y += 30;
            }
            y += 18;
        }
        y = drawHeader(ctx, spec.cols, spec.titles, y);
        page.rows.forEach((row, i) => {
            y = drawRow(ctx, spec.cols, row, y, i % 2 === 1);
        });
        if (pageCount > 1) {
            const footer = `${pageIndex + 1} / ${pageCount}`;
            ctx.fillStyle = '#888';
            ctx.font = `18px ${FONT}`;
            const textW = ctx.measureText(footer).width;
            ctx.fillText(footer, PAGE_W - MARGIN - textW, PAGE_H - 42);
        }
    }

    function canvasToJpeg(canvas) {
        return new Promise((resolve, reject) => {
            canvas.toBlob(async (blob) => {
                if (!blob) {
                    reject(new Error('JPEG'));
                    return;
                }
                resolve(new Uint8Array(await blob.arrayBuffer()));
            }, 'image/jpeg', 0.92);
        });
    }

    function latin1(value) {
        const out = new Uint8Array(value.length);
        for (let i = 0; i < value.length; i++) out[i] = value.charCodeAt(i) & 0xFF;
        return out;
    }

    function concatBytes(parts) {
        let len = 0;
        for (const part of parts) len += part.length;
        const out = new Uint8Array(len);
        let offset = 0;
        for (const part of parts) {
            out.set(part, offset);
            offset += part.length;
        }
        return out;
    }

    function buildJpegPdf(images) {
        const kids = images.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
        const bodies = [
            latin1('<< /Type /Catalog /Pages 2 0 R >>'),
            latin1(`<< /Type /Pages /Kids [${kids}] /Count ${images.length} >>`)
        ];

        images.forEach((img, i) => {
            const pageId = 3 + i * 3;
            const content = `q ${PDF_W} 0 0 ${PDF_H} 0 0 cm /Im0 Do Q\n`;
            const contentBytes = latin1(content);
            bodies.push(latin1(
                `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PDF_W} ${PDF_H}] /Contents ${pageId + 1} 0 R /Resources << /XObject << /Im0 ${pageId + 2} 0 R >> >> >>`
            ));
            bodies.push(concatBytes([
                latin1(`<< /Length ${contentBytes.length} >>\nstream\n`),
                contentBytes,
                latin1('endstream')
            ]));
            bodies.push(concatBytes([
                latin1(`<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.data.length} >>\nstream\n`),
                img.data,
                latin1('\nendstream')
            ]));
        });

        const header = concatBytes([
            latin1('%PDF-1.4\n%'),
            new Uint8Array([0xE2, 0xE3, 0xCF, 0xD3]),
            latin1('\n')
        ]);
        const offsets = [0];
        let cursor = header.length;
        const parts = [header];
        bodies.forEach((body, index) => {
            offsets.push(cursor);
            const chunk = concatBytes([
                latin1(`${index + 1} 0 obj\n`),
                body,
                latin1('\nendobj\n')
            ]);
            parts.push(chunk);
            cursor += chunk.length;
        });

        let xref = `xref\n0 ${bodies.length + 1}\n0000000000 65535 f \n`;
        for (let i = 1; i <= bodies.length; i++) {
            xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
        }
        xref += `trailer\n<< /Size ${bodies.length + 1} /Root 1 0 R >>\nstartxref\n${cursor}\n%%EOF\n`;
        parts.push(latin1(xref));
        return concatBytes(parts);
    }

    async function renderPdfBlob(spec) {
        const cols = spec.cols;
        const canvas = document.createElement('canvas');
        canvas.width = PAGE_W;
        canvas.height = PAGE_H;
        const ctx = canvas.getContext('2d');
        const prepared = layoutRows(ctx, spec.rows, cols);
        const pages = paginate(prepared, spec.metaLines);
        const images = [];
        for (let i = 0; i < pages.length; i++) {
            drawPage(canvas, pages[i], spec, i, pages.length);
            images.push({
                data: await canvasToJpeg(canvas),
                width: canvas.width,
                height: canvas.height
            });
        }
        const bytes = buildJpegPdf(images);
        return new Blob([bytes], { type: 'application/pdf' });
    }

    function reportSpec(view, rows) {
        const appName = view.ctrl.appProfile?.meta?.app || 'EasyCAM5000';
        const project = view.settle().plan.baseName;
        const cols = columnLayout();
        return {
            filename: pdfFilename(project),
            title: i18n.t('pdf.title'),
            metaLines: [
                i18n.t('pdf.subtitle'),
                project ? `${appName} — ${project}` : appName,
                i18n.t('pdf.generated', { date: new Date().toLocaleString(document.documentElement.lang || undefined) })
            ],
            titles: cols.map(col => i18n.t(col.titleKey)),
            cols,
            rows: displayRows(rows)
        };
    }

    async function openReport(view) {
        const rows = collectRows(view);
        if (!rows.length) {
            view.ui.setStatus(i18n.t('pdf.noOps'), 'warning');
            return;
        }
        view.ui.setStatus(i18n.t('pdf.saving'), 'info');
        try {
            const spec = reportSpec(view, rows);
            const onDesktop = await view.ctrl.saveFile(await renderPdfBlob(spec), spec.filename);
            view.ui.setStatus(i18n.t(onDesktop ? 'pdf.savedDesktop' : 'pdf.downloaded', { file: spec.filename }), 'success');
        } catch (error) {
            console.error('[ToolListPdf] save failed:', error);
            view.ui.setStatus(i18n.t('pdf.saveFailed'), 'error');
        }
    }

    window.ToolListPdf = { collectRows, openReport, buildJpegPdf, renderPdfBlob };
})();
