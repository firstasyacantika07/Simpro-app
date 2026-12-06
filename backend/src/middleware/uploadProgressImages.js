const multer = require('multer');
const {
    ALLOWED_MIME_TYPES,
    MAX_FILE_SIZE_BYTES,
    MAX_FILES_PER_REQUEST,
} = require('../services/imageOptimizationService');

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: MAX_FILE_SIZE_BYTES,
        files: MAX_FILES_PER_REQUEST,
    },
    fileFilter: (req, file, cb) => {
        const mime = String(file.mimetype || '').toLowerCase().trim();
        if (!ALLOWED_MIME_TYPES.has(mime)) {
            const err = new Error(
                `Format file "${file.originalname}" (${mime || 'unknown'}) tidak didukung. Hanya JPG, JPEG, PNG, dan WebP yang diperbolehkan.`
            );
            err.code = 'INVALID_MIME_TYPE';
            return cb(err, false);
        }
        return cb(null, true);
    },
});

const handleProgressImagesUpload = (req, res, next) => {
    const middleware = upload.array('images', MAX_FILES_PER_REQUEST);
    middleware(req, res, (err) => {
        if (!err) return next();

        if (err instanceof multer.MulterError) {
            if (err.code === 'LIMIT_FILE_SIZE') {
                return res.status(400).json({
                    message: 'Ukuran file melebihi batas maksimal 10 MB per gambar.',
                    code: err.code,
                });
            }
            if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
                return res.status(400).json({
                    message: `Maksimal ${MAX_FILES_PER_REQUEST} gambar dapat diunggah dalam satu permintaan.`,
                    code: err.code,
                });
            }
            return res.status(400).json({
                message: `Kesalahan upload file: ${err.message}`,
                code: err.code,
            });
        }

        if (err.code === 'INVALID_MIME_TYPE') {
            return res.status(400).json({
                message: err.message,
                code: err.code,
            });
        }

        return res.status(400).json({
            message: err.message || 'Gagal memproses file upload.',
        });
    });
};

module.exports = {
    handleProgressImagesUpload,
};
