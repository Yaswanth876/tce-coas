const multer = require('multer');

// Hold a bounded upload until both course access and workbook contents have been checked.
const receive = multer({
  storage: multer.memoryStorage(),
  preservePath: true,
  limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 3, parts: 5, fieldSize: 256 }
}).single('file');

function uploadErrorHandler(req, res, next) {
  receive(req, res, err => {
    if (err?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'Maximum size is 10 MiB' });
    if (err || !req.file || !/^[a-z0-9][a-z0-9 ._()-]{0,150}\.xlsx?$/i.test(req.file.originalname) ||
        req.file.originalname.includes('..')) {
      return res.status(400).json({ error: 'Provide a single Excel file with a simple filename' });
    }
    next();
  });
}
module.exports = { uploadErrorHandler };
