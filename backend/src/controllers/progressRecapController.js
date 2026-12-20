const PDFDocument = require('pdfkit');
const db = require('../config/db');

function formatDateIso(raw) {
    if (!raw) return null;
    if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
        return raw.toISOString().slice(0, 10);
    }
    return String(raw).slice(0, 10);
}

function formatDateId(dateStr) {
    if (!dateStr) return '-';
    const iso = formatDateIso(dateStr);
    if (!iso) return '-';
    const parts = iso.split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    return dt.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
}

function resolveBuildingStatus(progress) {
    const pct = Number(progress || 0);
    if (pct >= 100) return 'Selesai';
    if (pct > 0) return 'Berjalan';
    return 'Belum Dimulai';
}

function sanitizeDateParam(val) {
    const clean = String(val || '').trim().slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(clean) ? clean : null;
}

async function computeBuildingProgressRecap(projectId, { dateFrom = null, dateTo = null } = {}) {
    const [[projectRows], [buildingRows]] = await Promise.all([
        db.query(
            `SELECT id, nama_proyek, lokasi, status, persentase_progres, tanggal_mulai, target_selesai
             FROM proyek
             WHERE id = ? AND deleted_at IS NULL
             LIMIT 1`,
            [projectId]
        ),
        db.query(
            `SELECT id, proyek_id, nama_bangunan, persentase_progres
             FROM proyek_bangunan
             WHERE proyek_id = ?
             ORDER BY id ASC`,
            [projectId]
        ),
    ]);

    const project = projectRows?.[0] || null;
    if (!project) return null;

    const historyConditions = [
        'ph.proyek_id = ?',
        "COALESCE(ph.status, 'submitted') = 'submitted'",
    ];
    const historyParams = [projectId];

    if (dateFrom) {
        historyConditions.push('ph.tanggal_laporan >= ?');
        historyParams.push(dateFrom);
    }
    if (dateTo) {
        historyConditions.push('ph.tanggal_laporan <= ?');
        historyParams.push(dateTo);
    }

    const [historyRows] = await db.query(
        `SELECT ph.id,
                ph.proyek_id,
                ph.bangunan_id,
                COALESCE(pb.nama_bangunan, ph.nama_bangunan, 'Tanpa Bangunan') AS nama_bangunan,
                ph.tanggal_laporan,
                ph.uraian_pekerjaan,
                ph.bobot_realisasi,
                ph.catatan,
                ph.cuaca,
                COALESCE(NULLIF(TRIM(ph.pelaksana), ''), u.nama, u.email, '-') AS petugas,
                ph.status,
                ph.created_at,
                ph.updated_at
         FROM progress_harian ph
         LEFT JOIN proyek_bangunan pb ON pb.id = ph.bangunan_id
         LEFT JOIN users u ON u.id = ph.created_by
         WHERE ${historyConditions.join(' AND ')}
         ORDER BY ph.tanggal_laporan DESC, ph.id DESC`,
        historyParams
    );

    const historyByBuilding = new Map();
    for (const row of historyRows) {
        const bId = row.bangunan_id ? Number(row.bangunan_id) : 0;
        if (!historyByBuilding.has(bId)) {
            historyByBuilding.set(bId, []);
        }
        historyByBuilding.get(bId).push({
            id: row.id,
            bangunan_id: row.bangunan_id,
            nama_bangunan: row.nama_bangunan,
            tanggal_laporan: formatDateIso(row.tanggal_laporan),
            uraian_pekerjaan: row.uraian_pekerjaan || '-',
            bobot_realisasi: Number(Number(row.bobot_realisasi || 0).toFixed(2)),
            catatan: row.catatan || '-',
            cuaca: row.cuaca || '-',
            petugas: row.petugas || '-',
        });
    }

    const buildings = buildingRows.map((b) => {
        const logs = historyByBuilding.get(Number(b.id)) || [];
        const rawSum = logs.reduce((acc, item) => acc + Number(item.bobot_realisasi || 0), 0);
        const totalProgress = Number(Math.min(100, Math.max(0, rawSum)).toFixed(2));
        const latestLog = logs[0] || null;

        return {
            id: b.id,
            bangunan_id: b.id,
            proyek_id: Number(projectId),
            nama_bangunan: b.nama_bangunan,
            persentase_progres: totalProgress,
            last_progress_increment: latestLog ? latestLog.bobot_realisasi : 0,
            last_report_date: latestLog ? latestLog.tanggal_laporan : null,
            last_work_description: latestLog ? latestLog.uraian_pekerjaan : '-',
            last_constraint: latestLog ? latestLog.catatan : '-',
            report_count: logs.length,
            status_progres: resolveBuildingStatus(totalProgress),
            history: logs,
        };
    });

    const totalBuildings = buildings.length;
    const overallProgress =
        totalBuildings > 0
            ? Number(
                  Math.min(
                      100,
                      Math.max(
                          0,
                          buildings.reduce((acc, b) => acc + b.persentase_progres, 0) /
                              totalBuildings
                      )
                  ).toFixed(2)
              )
            : Number(project.persentase_progres || 0);

    const sortedByProgress = [...buildings].sort(
        (a, b) => b.persentase_progres - a.persentase_progres
    );
    const highestBuilding = sortedByProgress[0] || null;
    const lowestBuilding = sortedByProgress[sortedByProgress.length - 1] || null;

    return {
        project: {
            id: project.id,
            nama_proyek: project.nama_proyek,
            lokasi: project.lokasi || '-',
            status: project.status || 'Berjalan',
            tanggal_mulai: formatDateIso(project.tanggal_mulai),
            target_selesai: formatDateIso(project.target_selesai),
        },
        period: {
            date_from: dateFrom,
            date_to: dateTo,
            label:
                dateFrom && dateTo
                    ? `${formatDateId(dateFrom)} s/d ${formatDateId(dateTo)}`
                    : dateFrom
                      ? `Mulai ${formatDateId(dateFrom)}`
                      : dateTo
                        ? `Sampai ${formatDateId(dateTo)}`
                        : 'Semua Periode',
        },
        summary: {
            total_bangunan: totalBuildings,
            total_laporan: historyRows.length,
            overall_progress: overallProgress,
            highest_building: highestBuilding
                ? {
                      id: highestBuilding.id,
                      nama_bangunan: highestBuilding.nama_bangunan,
                      persentase_progres: highestBuilding.persentase_progres,
                  }
                : null,
            lowest_building: lowestBuilding
                ? {
                      id: lowestBuilding.id,
                      nama_bangunan: lowestBuilding.nama_bangunan,
                      persentase_progres: lowestBuilding.persentase_progres,
                  }
                : null,
            last_updated_at: historyRows[0] ? formatDateIso(historyRows[0].tanggal_laporan) : null,
        },
        buildings,
        history: historyRows.map((row) => ({
            id: row.id,
            bangunan_id: row.bangunan_id,
            nama_bangunan: row.nama_bangunan,
            tanggal_laporan: formatDateIso(row.tanggal_laporan),
            uraian_pekerjaan: row.uraian_pekerjaan || '-',
            bobot_realisasi: Number(Number(row.bobot_realisasi || 0).toFixed(2)),
            catatan: row.catatan || '-',
            cuaca: row.cuaca || '-',
            petugas: row.petugas || '-',
        })),
    };
}

async function getBuildingProgressRecap(req, res) {
    const projectId = Number(req.params.id);
    if (!Number.isFinite(projectId) || projectId <= 0) {
        return res.status(400).json({ message: 'ID proyek tidak valid.' });
    }

    const dateFrom = sanitizeDateParam(req.query?.date_from);
    const dateTo = sanitizeDateParam(req.query?.date_to);
    if (dateFrom && dateTo && dateFrom > dateTo) {
        return res.status(400).json({
            message: 'Tanggal awal periode tidak boleh lebih besar dari tanggal akhir.',
        });
    }

    try {
        const recap = await computeBuildingProgressRecap(projectId, { dateFrom, dateTo });
        if (!recap) {
            return res.status(404).json({ message: 'Proyek tidak ditemukan.' });
        }
        res.set('Cache-Control', 'no-store');
        return res.json({ data: recap });
    } catch (error) {
        console.error('[PROGRESS RECAP ERROR]:', error.message);
        return res.status(500).json({ message: 'Gagal memuat rekap progress bangunan.' });
    }
}

async function exportBuildingProgressRecapPdf(req, res) {
    const projectId = Number(req.params.id);
    if (!Number.isFinite(projectId) || projectId <= 0) {
        return res.status(400).json({ message: 'ID proyek tidak valid.' });
    }

    const dateFrom = sanitizeDateParam(req.query?.date_from);
    const dateTo = sanitizeDateParam(req.query?.date_to);
    if (dateFrom && dateTo && dateFrom > dateTo) {
        return res.status(400).json({
            message: 'Tanggal awal periode tidak boleh lebih besar dari tanggal akhir.',
        });
    }

    try {
        const recap = await computeBuildingProgressRecap(projectId, { dateFrom, dateTo });
        if (!recap) {
            return res.status(404).json({ message: 'Proyek tidak ditemukan.' });
        }

        const safeName = String(recap.project.nama_proyek || `Proyek_${projectId}`)
            .replace(/[^a-zA-Z0-9_-]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .slice(0, 50);
        const todayStr = new Date().toISOString().slice(0, 10);
        const filename = `Rekap_Progress_Bangunan_${safeName || projectId}_${todayStr}.pdf`;

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

        const doc = new PDFDocument({
            size: 'A4',
            layout: 'landscape',
            margin: 36,
            bufferPages: true,
        });
        doc.pipe(res);

        const pageWidth = doc.page.width - 72;
        const left = 36;

        // Header banner
        doc.rect(left, 32, pageWidth, 58).fill('#0f172a');
        doc.fillColor('#38bdf8')
            .font('Helvetica-Bold')
            .fontSize(9)
            .text('SIMPRO — SISTEM INFORMASI MONITORING PROYEK', left + 14, 42);
        doc.fillColor('#ffffff')
            .font('Helvetica-Bold')
            .fontSize(15)
            .text('LAPORAN REKAP PROGRESS SETIAP BANGUNAN', left + 14, 56);
        doc.fillColor('#cbd5e1')
            .font('Helvetica')
            .fontSize(8.5)
            .text(`Dicetak: ${formatDateId(todayStr)}`, left + pageWidth - 150, 44, {
                width: 136,
                align: 'right',
            });

        // Project Metadata
        let y = 102;
        doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(9.5);
        doc.text(`Proyek: ${recap.project.nama_proyek}`, left, y);
        doc.font('Helvetica')
            .fontSize(8.5)
            .fillColor('#334155')
            .text(`Lokasi: ${recap.project.lokasi}`, left, y + 14);
        doc.text(`Periode Laporan: ${recap.period.label}`, left + 380, y);
        doc.text(
            `Update Terakhir: ${formatDateId(recap.summary.last_updated_at)}`,
            left + 380,
            y + 14
        );

        // Summary KPI strip
        y += 36;
        const boxW = (pageWidth - 24) / 4;
        const summaryCards = [
            { label: 'Total Bangunan', val: `${recap.summary.total_bangunan} Unit` },
            { label: 'Progress Keseluruhan Proyek', val: `${recap.summary.overall_progress}%` },
            {
                label: 'Progress Tertinggi',
                val: recap.summary.highest_building
                    ? `${recap.summary.highest_building.nama_bangunan} (${recap.summary.highest_building.persentase_progres}%)`
                    : '-',
            },
            {
                label: 'Progress Terendah',
                val: recap.summary.lowest_building
                    ? `${recap.summary.lowest_building.nama_bangunan} (${recap.summary.lowest_building.persentase_progres}%)`
                    : '-',
            },
        ];

        summaryCards.forEach((card, i) => {
            const bx = left + i * (boxW + 8);
            doc.rect(bx, y, boxW, 42).fillAndStroke('#f8fafc', '#cbd5e1');
            doc.fillColor('#64748b')
                .font('Helvetica')
                .fontSize(7.5)
                .text(card.label, bx + 8, y + 7, { width: boxW - 16 });
            doc.fillColor('#0f172a')
                .font('Helvetica-Bold')
                .fontSize(9.5)
                .text(card.val, bx + 8, y + 20, { width: boxW - 16, ellipsis: true });
        });

        y += 56;

        // Section 1: Tabel Rekap Progress Setiap Bangunan
        doc.fillColor('#0f172a')
            .font('Helvetica-Bold')
            .fontSize(10.5)
            .text('1. Rekapitulasi Progress per Bangunan', left, y);
        y += 16;

        const cols = [
            { key: 'no', label: 'No', w: 28, align: 'center' },
            { key: 'nama', label: 'Nama Bangunan', w: 145, align: 'left' },
            { key: 'total', label: 'Total Progress', w: 72, align: 'right' },
            { key: 'last', label: 'Progress Terakhir', w: 78, align: 'right' },
            { key: 'count', label: 'Jml Laporan', w: 62, align: 'center' },
            { key: 'date', label: 'Update Terakhir', w: 78, align: 'center' },
            { key: 'status', label: 'Status', w: 72, align: 'center' },
            { key: 'desc', label: 'Keterangan Pekerjaan Terakhir', w: pageWidth - 535, align: 'left' },
        ];

        const drawTableHeader = (headers, startY) => {
            doc.rect(left, startY, pageWidth, 22).fill('#1e293b');
            let cx = left;
            doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8);
            for (const c of headers) {
                doc.text(c.label, cx + 4, startY + 7, { width: c.w - 8, align: c.align });
                cx += c.w;
            }
            return startY + 22;
        };

        y = drawTableHeader(cols, y);

        if (recap.buildings.length === 0) {
            doc.rect(left, y, pageWidth, 24).stroke('#cbd5e1');
            doc.fillColor('#64748b')
                .font('Helvetica')
                .fontSize(8.5)
                .text('Belum ada data bangunan pada proyek ini.', left + 8, y + 8);
            y += 28;
        } else {
            recap.buildings.forEach((b, idx) => {
                const descText = String(b.last_work_description || '-');
                const descHeight = doc.heightOfString(descText, {
                    width: cols[7].w - 8,
                    fontSize: 8,
                });
                const rowH = Math.max(22, Math.min(54, descHeight + 10));

                if (y + rowH > doc.page.height - 50) {
                    doc.addPage();
                    y = 36;
                    y = drawTableHeader(cols, y);
                }

                if (idx % 2 === 1) {
                    doc.rect(left, y, pageWidth, rowH).fill('#f8fafc');
                }
                doc.rect(left, y, pageWidth, rowH).stroke('#e2e8f0');

                const rowVals = [
                    String(idx + 1),
                    b.nama_bangunan || '-',
                    `${b.persentase_progres}%`,
                    `+${b.last_progress_increment}%`,
                    String(b.report_count),
                    formatDateId(b.last_report_date),
                    b.status_progres,
                    descText,
                ];

                let cx = left;
                doc.fillColor('#0f172a').font('Helvetica').fontSize(8);
                cols.forEach((c, ci) => {
                    if (ci === 1 || ci === 2) doc.font('Helvetica-Bold');
                    else doc.font('Helvetica');
                    doc.text(rowVals[ci], cx + 4, y + 6, {
                        width: c.w - 8,
                        align: c.align,
                        height: rowH - 8,
                    });
                    cx += c.w;
                });

                y += rowH;
            });
        }

        // Section 2: Detail Histori Progress & Kendala (maks 50 laporan terbaru sesuai filter)
        y += 18;
        if (y > doc.page.height - 110) {
            doc.addPage();
            y = 36;
        }

        doc.fillColor('#0f172a')
            .font('Helvetica-Bold')
            .fontSize(10.5)
            .text(
                `2. Detail Histori Progress & Informasi Kendala (${recap.history.length} Laporan)`,
                left,
                y
            );
        y += 16;

        const histCols = [
            { label: 'No', w: 26, align: 'center' },
            { label: 'Tanggal', w: 72, align: 'center' },
            { label: 'Bangunan', w: 112, align: 'left' },
            { label: 'Keterangan Pekerjaan', w: 205, align: 'left' },
            { label: 'Progress', w: 54, align: 'right' },
            { label: 'Kendala / Catatan', w: 155, align: 'left' },
            { label: 'Cuaca', w: 58, align: 'center' },
            { label: 'Petugas', w: pageWidth - 682, align: 'left' },
        ];

        y = drawTableHeader(histCols, y);

        if (recap.history.length === 0) {
            doc.rect(left, y, pageWidth, 24).stroke('#cbd5e1');
            doc.fillColor('#64748b')
                .font('Helvetica')
                .fontSize(8.5)
                .text('Belum ada laporan progress terverifikasi pada periode ini.', left + 8, y + 8);
        } else {
            recap.history.slice(0, 60).forEach((h, idx) => {
                const descH = doc.heightOfString(h.uraian_pekerjaan || '-', {
                    width: histCols[3].w - 8,
                    fontSize: 7.5,
                });
                const noteH = doc.heightOfString(h.catatan || '-', {
                    width: histCols[5].w - 8,
                    fontSize: 7.5,
                });
                const rowH = Math.max(20, Math.min(54, Math.max(descH, noteH) + 8));

                if (y + rowH > doc.page.height - 46) {
                    doc.addPage();
                    y = 36;
                    y = drawTableHeader(histCols, y);
                }

                if (idx % 2 === 1) {
                    doc.rect(left, y, pageWidth, rowH).fill('#f8fafc');
                }
                doc.rect(left, y, pageWidth, rowH).stroke('#e2e8f0');

                const vals = [
                    String(idx + 1),
                    formatDateId(h.tanggal_laporan),
                    h.nama_bangunan || '-',
                    h.uraian_pekerjaan || '-',
                    `+${h.bobot_realisasi}%`,
                    h.catatan || '-',
                    h.cuaca || '-',
                    h.petugas || '-',
                ];

                let cx = left;
                doc.fillColor('#0f172a').font('Helvetica').fontSize(7.5);
                histCols.forEach((c, ci) => {
                    doc.text(vals[ci], cx + 4, y + 5, {
                        width: c.w - 8,
                        align: c.align,
                        height: rowH - 6,
                    });
                    cx += c.w;
                });
                y += rowH;
            });
        }

        // Page numbers
        const range = doc.bufferedPageRange();
        for (let i = range.start; i < range.start + range.count; i += 1) {
            doc.switchToPage(i);
            doc.fillColor('#64748b')
                .font('Helvetica')
                .fontSize(7.5)
                .text(
                    `Halaman ${i + 1} dari ${range.count} — SIMPRO Rekap Progress Bangunan`,
                    left,
                    doc.page.height - 26,
                    { width: pageWidth, align: 'right' }
                );
        }

        doc.end();
        return undefined;
    } catch (error) {
        console.error('[PROGRESS RECAP PDF ERROR]:', error.message);
        if (!res.headersSent) {
            return res.status(500).json({ message: 'Gagal membuat laporan PDF rekap progress.' });
        }
        return undefined;
    }
}

module.exports = {
    getBuildingProgressRecap,
    exportBuildingProgressRecapPdf,
};
