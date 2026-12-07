const mammoth = require('mammoth');
const SubjectMaterial = require('../models/SubjectMaterial');
const Staff = require('../models/Staff');
const Class = require('../models/Class');
const Subject = require('../models/Subject');
const Timetable = require('../models/Timetable');
const { getStudentAttendingSubjects, normalizeCode } = require('../utils/studentSubjects');

const ALLOWED_EXTENSIONS = new Set(['pdf', 'doc', 'docx']);
const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

const normalizeId = (val) => String(val || '').trim().toUpperCase();
const normalizeText = (val) => String(val || '').trim().toLowerCase();

function getExtensionFromFileName(fileName = '') {
  const parts = String(fileName).toLowerCase().trim().split('.');
  return parts.length > 1 ? parts.pop() : '';
}

function validateMaterialFile(fileName, fileType, fileData) {
  const ext = getExtensionFromFileName(fileName);
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return { valid: false, message: 'Only PDF (.pdf) and Word (.doc, .docx) files are allowed.' };
  }

  if (!fileData || typeof fileData !== 'string') {
    return { valid: false, message: 'File content is required.' };
  }

  // Validate base64 data URI or base64 payload
  const base64Match = fileData.match(/^data:([^;]+);base64,(.+)$/s);
  const rawBase64 = base64Match ? base64Match[2] : fileData;
  const buffer = Buffer.from(rawBase64, 'base64');

  if (!buffer || buffer.length === 0) {
    return { valid: false, message: 'Uploaded file appears to be empty or corrupted.' };
  }

  if (buffer.length > MAX_FILE_BYTES) {
    return { valid: false, message: 'File size exceeds the 15 MB maximum limit.' };
  }

  const normalizedMime = base64Match ? base64Match[1].toLowerCase() : String(fileType || '').toLowerCase();
  const allowedMimes = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/octet-stream',
    ''
  ];
  if (!allowedMimes.some((m) => normalizedMime.includes(m) || normalizedMime === m)) {
    return { valid: false, message: 'Unsupported MIME type. Please upload a valid PDF or DOC/DOCX document.' };
  }

  return { valid: true, ext, buffer, mime: normalizedMime || fileType };
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function extractLegacyDocText(buffer) {
  // Best-effort readable text extraction for legacy binary .doc files so view-only still works
  try {
    const utf16 = buffer.toString('utf16le');
    const matches16 = utf16.match(/[A-Za-z0-9][A-Za-z0-9\s.,;:'"()\-–—/%&!?@#]{8,}/g) || [];
    const latin = buffer.toString('latin1');
    const matches8 = latin.match(/[A-Za-z0-9][A-Za-z0-9\s.,;:'"()\-–—/%&!?@#]{12,}/g) || [];

    const combined = (matches16.length >= matches8.length ? matches16 : matches8)
      .map((s) => s.replace(/\s+/g, ' ').trim())
      .filter((s) => s.length >= 6 && !/^(Microsoft|Word\.Document|Root Entry|Normal\.dotm|Times New Roman|Calibri)/i.test(s));

    const unique = Array.from(new Set(combined)).slice(0, 250);
    if (unique.length === 0) {
      return '<div class="doc-fallback"><p>Legacy binary Word (.doc) preview is limited. No readable plain-text paragraphs could be extracted.</p></div>';
    }
    return unique.map((p) => `<p>${escapeHtml(p)}</p>`).join('');
  } catch {
    return '<div class="doc-fallback"><p>Unable to extract preview from this legacy .doc file.</p></div>';
  }
}

async function generateDocPreviewHtml(ext, buffer) {
  if (ext === 'docx') {
    try {
      const result = await mammoth.convertToHtml({ buffer });
      if (result && result.value && result.value.trim()) {
        return result.value;
      }
      const rawText = await mammoth.extractRawText({ buffer });
      if (rawText && rawText.value && rawText.value.trim()) {
        return rawText.value
          .split(/\r?\n/)
          .filter((line) => line.trim())
          .map((line) => `<p>${escapeHtml(line)}</p>`)
          .join('');
      }
    } catch (err) {
      console.warn('[SubjectMaterial] Mammoth conversion warning:', err.message);
    }
    return '<p>Preview could not be generated for this DOCX document.</p>';
  }
  if (ext === 'doc') {
    return extractLegacyDocText(buffer);
  }
  return '';
}

function resolveRequester(req) {
  const roleHeader = req.headers['x-user-role'] || req.query.role || req.body?.role || '';
  const staffIdHeader = req.headers['x-staff-id'] || req.query.staffId || req.body?.requesterStaffId || '';
  const superHeader = req.headers['x-is-super-admin'] || req.query.isSuperAdmin || '';

  const roleNorm = normalizeText(roleHeader);
  const isSuperAdmin =
    roleNorm === 'super admin' ||
    roleNorm === 'superadmin' ||
    String(superHeader).toLowerCase() === 'true';

  const isAdmin = !isSuperAdmin && (
    roleNorm === 'admin' ||
    roleNorm === 'principal' ||
    roleNorm === 'administrator'
  );

  const isHod = !isSuperAdmin && !isAdmin && (
    roleNorm.includes('hod') ||
    roleNorm.includes('head of department')
  );

  return {
    role: String(roleHeader || '').trim(),
    staffId: normalizeId(staffIdHeader),
    isSuperAdmin,
    isAdmin,
    isHod
  };
}

function canDownloadMaterial(material, requester) {
  if (!material || !requester) return false;
  if (requester.isSuperAdmin) return true;
  if (requester.isAdmin) return false; // Admins (Principal) are strictly view-only
  if (!requester.staffId) return false;
  return normalizeId(material.staffId) === requester.staffId;
}

// Get handling classes specifically assigned to this staff member / HOD
async function getHandlingClassesForStaff(staffId) {
  const cleanId = normalizeId(staffId);
  if (!cleanId) return [];

  const staff = await Staff.findOne({
    $or: [
      { staffId: new RegExp(`^${cleanId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
      ...(String(staffId).match(/^[0-9a-fA-F]{24}$/) ? [{ _id: staffId }] : [])
    ]
  }).lean();

  const staffName = String(staff?.name || '').trim();
  const actualStaffId = normalizeId(staff?.staffId || cleanId);
  const nameRegex = staffName ? new RegExp(`^${staffName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') : null;
  const idRegex = new RegExp(`^${actualStaffId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');

  const classMap = new Map();

  // 1. Classes directly assigned in Class collection
  const classOr = [{ staffId: idRegex }];
  if (nameRegex) classOr.push({ staffName: nameRegex });
  const assignedClasses = await Class.find({ $or: classOr }).lean();
  assignedClasses.forEach((cls) => {
    const code = normalizeId(cls.code);
    if (!code) return;
    classMap.set(code, {
      classId: String(cls._id || code),
      subjectCode: code,
      subjectName: cls.name || code,
      department: cls.dept || staff?.department || 'General',
      year: cls.year ? String(cls.year) : '',
      semester: cls.semester ? String(cls.semester) : '',
      section: cls.section || 'A',
      academicYear: cls.academicYear || ''
    });
  });

  // 2. Subjects assigned in Subject catalog (faculty field)
  const subjectOr = [{ faculty: idRegex }];
  if (nameRegex) subjectOr.push({ faculty: nameRegex });
  const assignedSubjects = await Subject.find({ $or: subjectOr }).lean();
  assignedSubjects.forEach((subj) => {
    const code = normalizeId(subj.code);
    if (!code || classMap.has(code)) return;
    classMap.set(code, {
      classId: String(subj._id || code),
      subjectCode: code,
      subjectName: subj.name || code,
      department: subj.department || staff?.department || 'General',
      year: subj.year ? String(subj.year) : '',
      semester: subj.sem ? String(subj.sem) : '',
      section: 'A',
      academicYear: ''
    });
  });

  // 3. Timetable slots handled by this staff member
  const ttOr = [{ staffId: idRegex }];
  if (nameRegex) ttOr.push({ staffName: nameRegex });
  const timetables = await Timetable.find({ $or: ttOr }).lean();
  timetables.forEach((tt) => {
    const sched = tt.schedule || {};
    Object.values(sched).forEach((daySlots) => {
      if (!daySlots || typeof daySlots !== 'object') return;
      Object.values(daySlots).forEach((slot) => {
        if (!slot || !slot.code) return;
        const code = normalizeId(slot.code);
        if (!code || classMap.has(code)) return;
        classMap.set(code, {
          classId: code,
          subjectCode: code,
          subjectName: slot.name || code,
          department: slot.department || tt.department || staff?.department || 'General',
          year: slot.year ? String(slot.year) : (tt.year ? String(tt.year) : ''),
          semester: tt.semester ? String(tt.semester) : '',
          section: tt.section || 'A',
          academicYear: ''
        });
      });
    });
  });

  // 4. Embedded classes on Staff document fallback
  if (Array.isArray(staff?.classes)) {
    staff.classes.forEach((cls) => {
      const code = normalizeId(cls.code);
      if (!code || classMap.has(code)) return;
      classMap.set(code, {
        classId: String(cls._id || code),
        subjectCode: code,
        subjectName: cls.name || code,
        department: cls.dept || staff?.department || 'General',
        year: cls.year ? String(cls.year) : '',
        semester: cls.semester ? String(cls.semester) : '',
        section: cls.section || 'A',
        academicYear: ''
      });
    });
  }

  return Array.from(classMap.values()).sort((a, b) => a.subjectCode.localeCompare(b.subjectCode));
}

// GET /api/subject-materials/handling-classes/:staffId
exports.getHandlingClasses = async (req, res) => {
  try {
    const classes = await getHandlingClassesForStaff(req.params.staffId);
    res.json({ success: true, count: classes.length, classes });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/subject-materials/student/:identifier
exports.getMaterialsForStudent = async (req, res) => {
  try {
    const { identifier } = req.params;
    const { subjects, subjectCodes, subjectNames } = await getStudentAttendingSubjects(identifier);

    if (subjectCodes.size === 0 && subjectNames.size === 0) {
      return res.json({ success: true, count: 0, attendingSubjects: subjects, data: [] });
    }

    const allMaterials = await SubjectMaterial.find({}, '-fileData -previewHtml')
      .sort({ createdAt: -1 })
      .lean();

    const matchedMaterials = allMaterials
      .filter((item) => {
        const code = normalizeCode(item.subjectCode);
        const name = normalizeText(item.subjectName);
        return (code && subjectCodes.has(code)) || (name && subjectNames.has(name));
      })
      .map((item) => ({
        ...item,
        isOwner: false,
        canDownload: false,
        canDelete: false
      }));

    res.json({
      success: true,
      count: matchedMaterials.length,
      attendingSubjects: subjects,
      data: matchedMaterials
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/subject-materials
exports.getAllMaterials = async (req, res) => {
  try {
    const requester = resolveRequester(req);
    const { department, subjectCode, uploaderStaffId, search, fileType, year } = req.query;

    const filter = {};
    if (department && department !== 'All Departments' && department !== 'All') {
      filter.department = new RegExp(`^${String(department).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    }
    if (subjectCode && subjectCode !== 'ALL') {
      filter.subjectCode = normalizeId(subjectCode);
    }
    if (uploaderStaffId && uploaderStaffId !== 'ALL') {
      filter.staffId = normalizeId(uploaderStaffId);
    }
    if (year && year !== 'All Years' && year !== 'ALL') {
      const yearDigit = String(year).match(/\d+/)?.[0];
      filter.year = yearDigit
        ? new RegExp(`^${yearDigit}(\\D.*)?$`, 'i')
        : new RegExp(`^${String(year).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    }
    if (fileType && fileType !== 'ALL') {
      if (fileType === 'pdf') filter.fileExtension = 'pdf';
      else if (fileType === 'doc') filter.fileExtension = { $in: ['doc', 'docx'] };
    }
    if (search && search.trim()) {
      const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { title: regex },
        { subjectCode: regex },
        { subjectName: regex },
        { staffName: regex },
        { staffId: regex },
        { department: regex },
        { unit: regex },
        { fileName: regex }
      ];
    }

    const materials = await SubjectMaterial.find(filter, '-fileData -previewHtml')
      .sort({ createdAt: -1 })
      .lean();

    const enriched = materials.map((item) => {
      const isOwner = Boolean(requester.staffId && normalizeId(item.staffId) === requester.staffId);
      const canDownload = canDownloadMaterial(item, requester);
      return {
        ...item,
        isOwner,
        canDownload,
        canDelete: isOwner || requester.isSuperAdmin
      };
    });

    res.json({ success: true, count: enriched.length, data: enriched });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/subject-materials/:id/view
exports.viewMaterial = async (req, res) => {
  try {
    const requester = resolveRequester(req);
    const material = await SubjectMaterial.findById(req.params.id);
    if (!material) {
      return res.status(404).json({ success: false, message: 'Study material not found.' });
    }

    const canDownload = canDownloadMaterial(material, requester);
    const isOwner = Boolean(requester.staffId && normalizeId(material.staffId) === requester.staffId);

    const basePayload = {
      _id: material._id,
      title: material.title,
      description: material.description,
      unit: material.unit,
      subjectCode: material.subjectCode,
      subjectName: material.subjectName,
      department: material.department,
      year: material.year,
      semester: material.semester,
      section: material.section,
      staffId: material.staffId,
      staffName: material.staffName,
      uploaderRole: material.uploaderRole,
      fileName: material.fileName,
      fileType: material.fileType,
      fileExtension: material.fileExtension,
      fileSize: material.fileSize,
      createdAt: material.createdAt,
      isOwner,
      canDownload
    };

    if (material.fileExtension === 'doc' || material.fileExtension === 'docx') {
      let html = material.previewHtml;
      if (!html) {
        const base64Match = String(material.fileData || '').match(/^data:([^;]+);base64,(.+)$/s);
        const rawBase64 = base64Match ? base64Match[2] : material.fileData;
        const buffer = Buffer.from(rawBase64 || '', 'base64');
        html = await generateDocPreviewHtml(material.fileExtension, buffer);
        material.previewHtml = html;
        await material.save();
      }
      return res.json({
        success: true,
        data: {
          ...basePayload,
          viewMode: 'html',
          previewHtml: html,
          // Only include raw fileData if user is authorized to download
          fileData: canDownload ? material.fileData : undefined
        }
      });
    }

    // PDF view: return data URI for inline canvas/viewer rendering (never expose download button when !canDownload)
    return res.json({
      success: true,
      data: {
        ...basePayload,
        viewMode: 'pdf',
        fileData: material.fileData
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/subject-materials/:id/download
exports.downloadMaterial = async (req, res) => {
  try {
    const requester = resolveRequester(req);
    const material = await SubjectMaterial.findById(req.params.id).lean();
    if (!material) {
      return res.status(404).json({ success: false, message: 'Study material not found.' });
    }

    if (!canDownloadMaterial(material, requester)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied: you have view-only permission for this study material.'
      });
    }

    return res.json({
      success: true,
      data: {
        _id: material._id,
        fileName: material.fileName,
        fileType: material.fileType,
        fileExtension: material.fileExtension,
        fileData: material.fileData
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/subject-materials
exports.uploadMaterial = async (req, res) => {
  try {
    const requester = resolveRequester(req);
    if (requester.isAdmin || requester.isSuperAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Only Staff and HOD accounts can upload subject study materials.'
      });
    }

    const {
      title,
      description,
      unit,
      classId,
      subjectCode,
      subjectName,
      department,
      year,
      semester,
      section,
      academicYear,
      staffId,
      staffName,
      uploaderRole,
      fileName,
      fileType,
      fileSize,
      fileData
    } = req.body;

    const cleanStaffId = normalizeId(staffId || requester.staffId);
    if (!cleanStaffId) {
      return res.status(400).json({ success: false, message: 'Staff ID is required to upload study material.' });
    }

    const staffDoc = await Staff.findOne({
      $or: [
        { staffId: new RegExp(`^${cleanStaffId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
        ...(String(staffId || '').match(/^[0-9a-fA-F]{24}$/) ? [{ _id: staffId }] : [])
      ]
    }).lean();

    if (!staffDoc) {
      return res.status(403).json({ success: false, message: 'Valid staff or HOD account required to upload.' });
    }

    if (!title || !String(title).trim()) {
      return res.status(400).json({ success: false, message: 'Material title is required.' });
    }
    if (!subjectCode || !subjectName) {
      return res.status(400).json({ success: false, message: 'Please select a handling class / subject.' });
    }

    const handlingClasses = await getHandlingClassesForStaff(staffDoc.staffId);
    const targetCode = normalizeId(subjectCode);
    const matchedClass = handlingClasses.find((c) => c.subjectCode === targetCode);
    if (handlingClasses.length > 0 && !matchedClass) {
      return res.status(403).json({
        success: false,
        message: `Subject "${targetCode}" is not in your assigned handling classes.`
      });
    }

    const fileCheck = validateMaterialFile(fileName, fileType, fileData);
    if (!fileCheck.valid) {
      return res.status(400).json({ success: false, message: fileCheck.message });
    }

    const previewHtml = (fileCheck.ext === 'doc' || fileCheck.ext === 'docx')
      ? await generateDocPreviewHtml(fileCheck.ext, fileCheck.buffer)
      : '';

    const resolvedRole = (
      staffDoc.role === 'HOD' ||
      String(staffDoc.designation || '').toUpperCase().includes('HOD') ||
      String(uploaderRole || '').toUpperCase().includes('HOD')
    ) ? 'HOD' : 'Staff';

    const created = await SubjectMaterial.create({
      title: String(title).trim(),
      description: String(description || '').trim(),
      unit: String(unit || '').trim(),
      classId: String(classId || matchedClass?.classId || '').trim(),
      subjectCode: targetCode,
      subjectName: String(subjectName || matchedClass?.subjectName || '').trim(),
      department: String(department || matchedClass?.department || staffDoc.department || 'General').trim(),
      year: String(year || matchedClass?.year || '').trim(),
      semester: String(semester || matchedClass?.semester || '').trim(),
      section: String(section || matchedClass?.section || 'A').trim().toUpperCase(),
      academicYear: String(academicYear || matchedClass?.academicYear || '').trim(),
      staffId: staffDoc.staffId,
      staffName: String(staffName || staffDoc.name).trim(),
      uploaderRole: resolvedRole,
      fileName: String(fileName).trim(),
      fileType: fileCheck.mime || fileType || 'application/pdf',
      fileExtension: fileCheck.ext,
      fileSize: String(fileSize || `${(fileCheck.buffer.length / 1024).toFixed(1)} KB`),
      fileSizeBytes: fileCheck.buffer.length,
      fileData,
      previewHtml
    });

    const plain = created.toObject();
    delete plain.fileData;
    delete plain.previewHtml;

    res.status(201).json({
      success: true,
      message: 'Subject study material uploaded successfully!',
      data: {
        ...plain,
        isOwner: true,
        canDownload: true,
        canDelete: true
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// DELETE /api/subject-materials/:id
exports.deleteMaterial = async (req, res) => {
  try {
    const requester = resolveRequester(req);
    const material = await SubjectMaterial.findById(req.params.id);
    if (!material) {
      return res.status(404).json({ success: false, message: 'Study material not found.' });
    }

    const isOwner = Boolean(requester.staffId && normalizeId(material.staffId) === requester.staffId);
    if (!isOwner && !requester.isSuperAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Only the uploading staff member or Super Admin can delete this study material.'
      });
    }

    await SubjectMaterial.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Study material deleted successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
