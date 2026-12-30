/**
 * Unified Upload Routes
 */

const express = require('express');
const router = express.Router();
const { File } = require('../models');
const { uploadErrorHandler } = require('../middleware/upload');
const fs = require('node:fs/promises');
const path = require('node:path');
const { runPythonStage } = require('../utils/pythonExecutor');
const { randomUUID } = require('node:crypto');
const { logActivity } = require('../utils/activityLogger');

const { checkCourseAssignment, uploads } = require('../utils/access');

const handleUpload = (fileType) => async (req, res, next) => {
  let pending;
  try {
    const { subject_id } = req.body;
    const userId = req.user.id;

    if (!subject_id || !req.file) {
      return res.status(400).json({ error: 'Subject ID and file required' });
    }

    await checkCourseAssignment(userId, req.user.role, subject_id);

    const extension = path.extname(req.file.originalname).toLowerCase();
    if (extension === '.xls' && fileType !== 'TERMINAL') {
      return res.status(400).json({ error: 'CAT and assignment files must be XLSX' });
    }
    const mime = extension === '.xls' ? 'application/vnd.ms-excel'
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const magic = Buffer.from(extension === '.xls' ? 'd0cf11e0a1b11ae1' : '504b0304', 'hex');
    if (![mime, 'application/octet-stream'].includes(req.file.mimetype) ||
        !req.file.buffer.subarray(0, magic.length).equals(magic)) {
      return res.status(400).json({ error: 'Expected an Excel workbook' });
    }
    const filename = randomUUID() + extension;
    const destination = path.join(uploads, filename);
    await fs.writeFile(destination, req.file.buffer, { flag: 'wx', mode: 0o600 });
    pending = destination;
    const validation = await runPythonStage('validate_upload.py', { path: destination }, 20000);
    if (validation.status !== 'ok') {
      await fs.unlink(destination);
      return res.status(400).json({ error: 'Invalid workbook. Use values only, without links, macros or formulas.' });
    }
    const fileSizeMB = (req.file.size / (1024 * 1024)).toFixed(2);

    const fileRecord = await File.create({
      subject_id,
      file_type: fileType,
      original_filename: req.file.originalname,
      stored_filename: filename,
      file_path: destination,
      file_size: fileSizeMB,
      uploaded_by: userId,
      processing_status: 'pending'
    });

    pending = null;
    await logActivity(userId, 'File Upload', { course_id: subject_id, file_type: fileType });

    res.status(201).json({
      status: 'success',
      file: {
        id: fileRecord.id,
        file_type: fileRecord.file_type,
        file_size: fileSizeMB,
        processing_status: 'pending'
      }
    });
  } catch (error) {
    if (pending) await fs.unlink(pending).catch(() => console.error('Upload cleanup failed'));
    next(error);
  }
};

router.post('/cat1', uploadErrorHandler, handleUpload('CAT1_MARKS'));
router.post('/cat2', uploadErrorHandler, handleUpload('CAT2_MARKS'));
router.post('/ass1', uploadErrorHandler, handleUpload('ASS1'));
router.post('/ass2', uploadErrorHandler, handleUpload('ASS2'));
router.post('/terminal', uploadErrorHandler, handleUpload('TERMINAL'));

module.exports = router;
