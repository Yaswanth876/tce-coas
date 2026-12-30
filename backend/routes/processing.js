/**
 * Unified Processing Routes
 */

const express = require('express');
const router = express.Router();
const path = require('path');
const { Op } = require('sequelize');

const { File, Configuration, ProcessingLog, Report } = require('../models');
const { runStage3, runStage4, runPythonStage } = require('../utils/pythonExecutor');

const { logActivity } = require('../utils/activityLogger');
const { updateSubjectPhase } = require('../utils/phaseTracker');
const { recalculateExcelFormulas } = require('../utils/excelRecalculator');

const { randomUUID } = require('node:crypto');
const { unlink } = require('node:fs/promises');

// Keep the slot until Python and Calc finish even if the browser disconnects.
let busy = false;
function job(route, handler) {
  router.post(route, async (req, res, next) => {
    if (busy) return res.status(429).json({ error: 'Workbook processing is busy. Retry shortly.' });
    busy = true;
    try {
      await handler(req, res, next);
    } finally {
      busy = false;
    }
  });
}

async function discardIntermediate(file) {
  if (!file) return;
  try {
    await unlink(file);
  } catch (err) {
    if (err.code !== 'ENOENT') console.error(JSON.stringify({ event: 'intermediate_cleanup_failed' }));
  }
}

const { checkCourseAssignment, storedFile, uploads, outputs } = require('../utils/access');

const getFile = async (uploaded_by, subject_id, file_type) => {
  return await File.findOne({
    where: { uploaded_by, subject_id, file_type },
    order: [['created_at', 'DESC'], ['id', 'DESC']]
  });
};

job('/early-sem', async (req, res, next) => {
  const startTime = Date.now();
  let stage3Path;
  try {
    const { subject_id } = req.body;
    const userId = req.user.id;
    let subject = await checkCourseAssignment(userId, req.user.role, subject_id);

    const cat1 = await getFile(userId, subject_id, 'CAT1_MARKS');
    const ass1 = await getFile(userId, subject_id, 'ASS1');

    if (!cat1 || !ass1 || !storedFile(uploads, cat1.file_path) || !storedFile(uploads, ass1.file_path)) {
      return res.status(400).json({ error: 'CAT1 and ASS1 files required and must exist' });
    }

    const log = await ProcessingLog.create({
      subject_id, stage_number: 3, status: 'started',
      input_files: JSON.stringify([cat1.file_path, ass1.file_path])
    });

    const outputsDir = outputs;
    stage3Path = path.join(outputsDir, `EARLY_SEM_STAGE3_${subject_id}_${randomUUID()}.xlsx`);
    const reportPath = path.join(outputsDir, `EARLY_SEM_REPORT_${subject_id}_${randomUUID()}.xlsx`);

    const stage3Result = await runStage3({
      phase: 'early',
      cat1Path: cat1.file_path,
      ass1Path: ass1.file_path,
      outputPath: stage3Path
    });

    if (stage3Result.status !== 'ok') throw new Error(stage3Result.message);

    const config = await Configuration.findOne({ where: { subject_id } });
    const ela = {
      CO1: config?.ela_co1 !== undefined && config?.ela_co1 !== null ? parseFloat(config.ela_co1) : 75,
      CO2: config?.ela_co2 !== undefined && config?.ela_co2 !== null ? parseFloat(config.ela_co2) : 75,
      CO3: config?.ela_co3 !== undefined && config?.ela_co3 !== null ? parseFloat(config.ela_co3) : 70,
      CO4: config?.ela_co4 !== undefined && config?.ela_co4 !== null ? parseFloat(config.ela_co4) : 85,
      CO5: config?.ela_co5 !== undefined && config?.ela_co5 !== null ? parseFloat(config.ela_co5) : 80,
      CO6: config?.ela_co6 !== undefined && config?.ela_co6 !== null ? parseFloat(config.ela_co6) : 78
    };

    const stage4Result = await runStage4({
      phase: 'early',
      coAttainmentPath: stage3Path,
      outputPath: reportPath,
      ep: config?.ep !== undefined && config?.ep !== null ? parseFloat(config.ep) : 80,
      constraint: config?.constraint_value !== undefined && config?.constraint_value !== null ? parseFloat(config.constraint_value) : 79.99,
      ela
    });

    if (stage4Result.status !== 'ok') throw new Error(stage4Result.message);

    await recalculateExcelFormulas(reportPath);

    await Report.create({
      faculty_id: userId, course_id: subject_id,
      report_file_path: reportPath, report_name: `${subject.subject_code}_EARLY_SEM_REPORT`,
      status: 'Generated', generated_at: new Date()
    });

    await updateSubjectPhase(subject_id, 1);
    await log.update({ status: 'completed', output_file: reportPath, execution_time_ms: Date.now() - startTime, completed_at: new Date() });

    await discardIntermediate(stage3Path);
    stage3Path = null;
    res.json({ status: 'success' });
  } catch (err) {
    next(err);
  } finally {
    await discardIntermediate(stage3Path);
  }
});

job('/mid-sem', async (req, res, next) => {
  const startTime = Date.now();
  let stage3Path;
  try {
    const { subject_id } = req.body;
    const userId = req.user.id;
    let subject = await checkCourseAssignment(userId, req.user.role, subject_id);

    const cat2 = await getFile(userId, subject_id, 'CAT2_MARKS');
    const ass2 = await getFile(userId, subject_id, 'ASS2');

    // Need previous early-sem report as template for mid-sem
    const previousReport = await Report.findOne({
      where: { faculty_id: userId, course_id: subject_id, report_name: { [Op.like]: '%EARLY_SEM_REPORT%' } },
      order: [['generated_at', 'DESC']]
    });

    if (!cat2 || !ass2 || !previousReport || !storedFile(uploads, cat2.file_path) || !storedFile(uploads, ass2.file_path) || !storedFile(outputs, previousReport.report_file_path)) {
      return res.status(400).json({ error: 'CAT2, ASS2, and early sem report required' });
    }

    const log = await ProcessingLog.create({
      subject_id, stage_number: 3, status: 'started',
      input_files: JSON.stringify([cat2.file_path, ass2.file_path, previousReport.report_file_path])
    });

    const outputsDir = outputs;
    stage3Path = path.join(outputsDir, `MID_SEM_STAGE3_${subject_id}_${randomUUID()}.xlsx`);
    const reportPath = path.join(outputsDir, `MID_SEM_REPORT_${subject_id}_${randomUUID()}.xlsx`);

    const stage3Result = await runStage3({
      phase: 'mid',
      templatePath: previousReport.report_file_path,
      cat2Path: cat2.file_path,
      ass2Path: ass2.file_path,
      outputPath: stage3Path
    });

    if (stage3Result.status !== 'ok') throw new Error(stage3Result.message);

    const config = await Configuration.findOne({ where: { subject_id } });
    const ela = {
      CO1: config?.ela_co1 !== undefined && config?.ela_co1 !== null ? parseFloat(config.ela_co1) : 75,
      CO2: config?.ela_co2 !== undefined && config?.ela_co2 !== null ? parseFloat(config.ela_co2) : 75,
      CO3: config?.ela_co3 !== undefined && config?.ela_co3 !== null ? parseFloat(config.ela_co3) : 70,
      CO4: config?.ela_co4 !== undefined && config?.ela_co4 !== null ? parseFloat(config.ela_co4) : 85,
      CO5: config?.ela_co5 !== undefined && config?.ela_co5 !== null ? parseFloat(config.ela_co5) : 80,
      CO6: config?.ela_co6 !== undefined && config?.ela_co6 !== null ? parseFloat(config.ela_co6) : 78
    };

    const stage4Result = await runStage4({
      phase: 'mid',
      coAttainmentPath: stage3Path,
      outputPath: reportPath,
      ep: config?.ep !== undefined && config?.ep !== null ? parseFloat(config.ep) : 80,
      constraint: config?.constraint_value !== undefined && config?.constraint_value !== null ? parseFloat(config.constraint_value) : 79.99,
      ela
    });

    if (stage4Result.status !== 'ok') throw new Error(stage4Result.message);

    await recalculateExcelFormulas(reportPath);

    await Report.create({
      faculty_id: userId, course_id: subject_id,
      report_file_path: reportPath, report_name: `${subject.subject_code}_MID_SEM_REPORT`,
      status: 'Generated', generated_at: new Date()
    });

    await updateSubjectPhase(subject_id, 2);
    await log.update({ status: 'completed', output_file: reportPath, execution_time_ms: Date.now() - startTime, completed_at: new Date() });

    await discardIntermediate(stage3Path);
    stage3Path = null;
    res.json({ status: 'success' });
  } catch (err) {
    next(err);
  } finally {
    await discardIntermediate(stage3Path);
  }
});

job('/terminal-preview', async (req, res, next) => {
  try {
    const { subject_id } = req.body;
    const userId = req.user.id;
    let subject = await checkCourseAssignment(userId, req.user.role, subject_id);

    const terminal = await getFile(userId, subject_id, 'TERMINAL');
    if (!terminal || !storedFile(uploads, terminal.file_path)) {
      return res.status(400).json({ error: 'Terminal marks file required' });
    }

    const previewResult = await runPythonStage('terminal_preview.py', {
      file_path: terminal.file_path,
      subject_code: subject.subject_code
    });

    if (previewResult.status !== 'ok') {
      throw new Error(previewResult.message || 'Failed to generate preview');
    }

    res.json({ status: 'success', data: previewResult });
  } catch (err) {
    next(err);
  }
});

job('/terminal', async (req, res, next) => {
  const startTime = Date.now();
  let stage3Path;
  try {
    const { subject_id, selected_percentage } = req.body;
    const userId = req.user.id;
    let subject = await checkCourseAssignment(userId, req.user.role, subject_id);

    const terminal = await getFile(userId, subject_id, 'TERMINAL');
    const previousReport = await Report.findOne({
      where: { faculty_id: userId, course_id: subject_id, report_name: { [Op.like]: '%MID_SEM_REPORT%' } },
      order: [['generated_at', 'DESC']]
    });

    if (!terminal || !previousReport || !storedFile(uploads, terminal.file_path) || !storedFile(outputs, previousReport.report_file_path)) {
      return res.status(400).json({ error: 'Terminal marks and mid sem report required' });
    }

    const log = await ProcessingLog.create({
      subject_id, stage_number: 4, status: 'started',
      input_files: JSON.stringify([terminal.file_path, previousReport.report_file_path])
    });

    const outputsDir = outputs;
    stage3Path = path.join(outputsDir, `TERMINAL_STAGE3_${subject_id}_${randomUUID()}.xlsx`);
    const reportPath = path.join(outputsDir, `TERMINAL_REPORT_${subject_id}_${randomUUID()}.xlsx`);

    const stage3Result = await runStage3({
      phase: 'terminal',
      templatePath: previousReport.report_file_path,
      outputPath: stage3Path
    });

    if (stage3Result.status !== 'ok') throw new Error(stage3Result.message);

    const config = await Configuration.findOne({ where: { subject_id } });
    const ela = {
      CO1: config?.ela_co1 !== undefined && config?.ela_co1 !== null ? parseFloat(config.ela_co1) : 75,
      CO2: config?.ela_co2 !== undefined && config?.ela_co2 !== null ? parseFloat(config.ela_co2) : 75,
      CO3: config?.ela_co3 !== undefined && config?.ela_co3 !== null ? parseFloat(config.ela_co3) : 70,
      CO4: config?.ela_co4 !== undefined && config?.ela_co4 !== null ? parseFloat(config.ela_co4) : 85,
      CO5: config?.ela_co5 !== undefined && config?.ela_co5 !== null ? parseFloat(config.ela_co5) : 80,
      CO6: config?.ela_co6 !== undefined && config?.ela_co6 !== null ? parseFloat(config.ela_co6) : 78
    };

    const stage4Result = await runStage4({
      phase: 'end',
      coAttainmentPath: stage3Path,
      terminalPath: terminal.file_path,
      outputPath: reportPath,
      ep: config?.ep !== undefined && config?.ep !== null ? parseFloat(config.ep) : 80,
      constraint: config?.constraint_value !== undefined && config?.constraint_value !== null ? parseFloat(config.constraint_value) : 79.99,
      ela,
      terminalPercentage: selected_percentage != null ? parseFloat(selected_percentage) : null
    });

    if (stage4Result.status !== 'ok') throw new Error(stage4Result.message);

    await recalculateExcelFormulas(reportPath);

    await Report.create({
      faculty_id: userId, course_id: subject_id,
      report_file_path: reportPath, report_name: `${subject.subject_code}_TERMINAL_REPORT`,
      status: 'Generated', generated_at: new Date()
    });

    await updateSubjectPhase(subject_id, 3);
    await log.update({ status: 'completed', output_file: reportPath, execution_time_ms: Date.now() - startTime, completed_at: new Date() });

    await discardIntermediate(stage3Path);
    stage3Path = null;
    res.json({ status: 'success' });
  } catch (err) {
    next(err);
  } finally {
    await discardIntermediate(stage3Path);
  }
});

module.exports = router;
