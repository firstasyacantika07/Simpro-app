const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const sharp = require('sharp');

const UPLOAD_ROOT = path.resolve(
    process.env.UPLOAD_ROOT || path.join(__dirname, '../../uploads')
);

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_FILES_PER_REQUEST = 10;
const MAIN_MAX_DIMENSION = 1920;
const MAIN_WEBP_QUALITY = 80;
const THUMB_MAX_DIMENSION = 500;
const THUMB_WEBP_QUALITY = 78;

const ALLOWED_MIME_TYPES = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
]);

const ALLOWED_SHARP_FORMATS = new Set(['jpeg', 'png', 'webp']);

function sanitizeOriginalFilename(rawName) {
    const base = path.basename(String(rawName || 'image.jpg'));
    const cleaned = base.replace(/[^a-zA-Z0-9._\-\s()]/g, '_').trim();
    return (cleaned || 'image').slice(0, 200);
}

function detectImageFormatByMagicBytes(buffer) {
    if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
        return null;
    }

    // JPEG: FF D8 FF
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
        return 'jpeg';
    }

    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
    ) {
        return 'png';
    }

    // WebP: RIFF....WEBP
    const riff = buffer.toString('ascii', 0, 4);
    const webp = buffer.toString('ascii', 8, 12);
    if (riff === 'RIFF' && webp === 'WEBP') {
        return 'webp';
    }

    return null;
}

function resolveSafeUploadPath(relativePath) {
    if (!relativePath || typeof relativePath !== 'string') return null;
    if (relativePath.includes('\0')) return null;

    const normalizedRel = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!normalizedRel) return null;

    const resolved = path.resolve(UPLOAD_ROOT, normalizedRel);
    const rootWithSep = UPLOAD_ROOT.endsWith(path.sep)
        ? UPLOAD_ROOT
        : `${UPLOAD_ROOT}${path.sep}`;

    if (resolved !== UPLOAD_ROOT && !resolved.startsWith(rootWithSep)) {
        return null;
    }
    return resolved;
}

async function ensureProjectUploadDirs(projectId) {
    const safeProjectId = Number(projectId);
    if (!Number.isInteger(safeProjectId) || safeProjectId <= 0) {
        const err = new Error('ID proyek tidak valid untuk penyimpanan gambar.');
        err.statusCode = 400;
        throw err;
    }

    const projectRelDir = `reports/${safeProjectId}`;
    const thumbRelDir = `${projectRelDir}/thumbs`;

    const projectAbsDir = resolveSafeUploadPath(projectRelDir);
    const thumbAbsDir = resolveSafeUploadPath(thumbRelDir);

    if (!projectAbsDir || !thumbAbsDir) {
        const err = new Error('Path direktori upload tidak aman.');
        err.statusCode = 400;
        throw err;
    }

    await fs.mkdir(thumbAbsDir, { recursive: true });
    return { projectRelDir, thumbRelDir, projectAbsDir, thumbAbsDir };
}

async function processAndSaveReportImage(file, { projectId }) {
    if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
        const err = new Error('File gambar kosong atau tidak terbaca.');
        err.statusCode = 400;
        throw err;
    }

    const declaredMime = String(file.mimetype || '').toLowerCase().trim();
    if (!ALLOWED_MIME_TYPES.has(declaredMime)) {
        const err = new Error(
            `Format file "${declaredMime || 'tidak dikenal'}" tidak didukung. Gunakan JPG, JPEG, PNG, atau WebP.`
        );
        err.statusCode = 400;
        throw err;
    }

    const originalSize = Number(file.size || file.buffer.length);
    if (originalSize > MAX_FILE_SIZE_BYTES) {
        const err = new Error('Ukuran file gambar melebihi batas maksimal 10 MB.');
        err.statusCode = 400;
        throw err;
    }

    const detectedSignature = detectImageFormatByMagicBytes(file.buffer);
    if (!detectedSignature) {
        const err = new Error(
            'Signature biner file tidak valid. File bukan gambar JPG, PNG, atau WebP yang sah.'
        );
        err.statusCode = 400;
        throw err;
    }

    let metadata;
    try {
        metadata = await sharp(file.buffer, { failOnError: true }).metadata();
    } catch (_) {
        const err = new Error(
            'File gambar rusak atau tidak dapat diproses oleh image processor.'
        );
        err.statusCode = 400;
        throw err;
    }

    if (!metadata?.format || !ALLOWED_SHARP_FORMATS.has(metadata.format)) {
        const err = new Error('Format isi gambar tidak valid.');
        err.statusCode = 400;
        throw err;
    }

    // sharp .rotate() mengorientasikan ulang berdasarkan EXIF secara otomatis,
    // dan tanpa .withMetadata(), EXIF/GPS sensitif akan dihapus otomatis.
    const mainResult = await sharp(file.buffer, { failOnError: true })
        .rotate()
        .resize({
            width: MAIN_MAX_DIMENSION,
            height: MAIN_MAX_DIMENSION,
            fit: 'inside',
            withoutEnlargement: true,
        })
        .webp({
            quality: MAIN_WEBP_QUALITY,
            effort: 4,
        })
        .toBuffer({ resolveWithObject: true });

    const thumbResult = await sharp(file.buffer, { failOnError: true })
        .rotate()
        .resize({
            width: THUMB_MAX_DIMENSION,
            height: THUMB_MAX_DIMENSION,
            fit: 'inside',
            withoutEnlargement: true,
        })
        .webp({
            quality: THUMB_WEBP_QUALITY,
            effort: 4,
        })
        .toBuffer({ resolveWithObject: true });

    const { projectRelDir, thumbRelDir } = await ensureProjectUploadDirs(projectId);
    const uuid = crypto.randomUUID();
    const mainRelPath = `${projectRelDir}/${uuid}.webp`;
    const thumbRelPath = `${thumbRelDir}/${uuid}_thumb.webp`;

    const mainAbsPath = resolveSafeUploadPath(mainRelPath);
    const thumbAbsPath = resolveSafeUploadPath(thumbRelPath);

    try {
        await fs.writeFile(mainAbsPath, mainResult.data);
        await fs.writeFile(thumbAbsPath, thumbResult.data);
    } catch (writeErr) {
        await Promise.allSettled([
            mainAbsPath ? fs.unlink(mainAbsPath) : Promise.resolve(),
            thumbAbsPath ? fs.unlink(thumbAbsPath) : Promise.resolve(),
        ]);
        throw writeErr;
    }

    return {
        originalName: sanitizeOriginalFilename(file.originalname),
        mimeType: 'image/webp',
        originalSize,
        fileSize: Number(mainResult.info?.size || mainResult.data.length),
        thumbSize: Number(thumbResult.info?.size || thumbResult.data.length),
        width: Number(mainResult.info?.width || 0) || null,
        height: Number(mainResult.info?.height || 0) || null,
        filePath: mainRelPath,
        thumbPath: thumbRelPath,
    };
}

async function deleteStoredImageFiles({ filePath, thumbPath }) {
    const targets = [filePath, thumbPath]
        .map((rel) => resolveSafeUploadPath(rel))
        .filter(Boolean);

    await Promise.allSettled(
        targets.map(async (absPath) => {
            try {
                await fs.unlink(absPath);
            } catch (err) {
                if (err?.code !== 'ENOENT') {
                    console.warn('[UPLOAD CLEANUP WARN]:', err.message);
                }
            }
        })
    );
}

module.exports = {
    UPLOAD_ROOT,
    MAX_FILE_SIZE_BYTES,
    MAX_FILES_PER_REQUEST,
    ALLOWED_MIME_TYPES,
    detectImageFormatByMagicBytes,
    resolveSafeUploadPath,
    processAndSaveReportImage,
    deleteStoredImageFiles,
};
