const fs = require('node:fs');
const path = require('node:path');
const { Subject, FacultyCourseAssignment } = require('../models');
const uploads = path.resolve(__dirname, '..', process.env.UPLOADS_DIR || 'uploads');
const outputs = path.resolve(__dirname, '..', process.env.OUTPUTS_DIR || 'outputs');

function deny(status) {
  throw Object.assign(new Error('Access denied'), { status });
}

function id(value) {
  if (!['number', 'string'].includes(typeof value) || !/^[1-9]\d*$/.test(value) ||
      !Number.isSafeInteger(Number(value))) deny(400);
  return Number(value);
}

async function checkCourseAssignment(userId, role, subjectId) {
  const course_id = id(subjectId);
  if (role !== 'admin' && (role !== 'faculty' || !await FacultyCourseAssignment.findOne({
    where: { faculty_id: userId, course_id }
  }))) deny(403);
  const course = await Subject.findByPk(course_id);
  if (!course || (role !== 'admin' && course.status === 'archived')) deny(404);
  return course;
}

function ownerScope(user, field = 'faculty_id') {
  return user.role === 'admin' ? {} : { [field]: user.id };
}

// Files are stored directly in a dedicated directory. Reject stale or redirected database paths.
function storedFile(root, file) {
  if (!file || path.dirname(file) !== root || !/^[\w.-]+\.xlsx?$/i.test(path.basename(file))) return false;
  try {
    return fs.lstatSync(file).isFile() && path.dirname(fs.realpathSync(file)) === fs.realpathSync(root);
  } catch {
    return false;
  }
}
module.exports = { checkCourseAssignment, id, ownerScope, storedFile, uploads, outputs };
