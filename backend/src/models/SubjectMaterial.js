const mongoose = require('mongoose');

const subjectMaterialSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Material title is required'],
    trim: true
  },
  description: {
    type: String,
    default: '',
    trim: true
  },
  unit: {
    type: String,
    default: '',
    trim: true
  },
  classId: {
    type: String,
    default: '',
    trim: true
  },
  subjectCode: {
    type: String,
    required: [true, 'Subject code is required'],
    uppercase: true,
    trim: true,
    index: true
  },
  subjectName: {
    type: String,
    required: [true, 'Subject name is required'],
    trim: true
  },
  department: {
    type: String,
    required: [true, 'Department is required'],
    trim: true,
    index: true
  },
  year: {
    type: String,
    default: '',
    trim: true
  },
  semester: {
    type: String,
    default: '',
    trim: true
  },
  section: {
    type: String,
    default: 'A',
    uppercase: true,
    trim: true
  },
  academicYear: {
    type: String,
    default: '',
    trim: true
  },
  staffId: {
    type: String,
    required: [true, 'Uploader Staff ID is required'],
    trim: true,
    index: true
  },
  staffName: {
    type: String,
    required: [true, 'Uploader Staff Name is required'],
    trim: true
  },
  uploaderRole: {
    type: String,
    default: 'Staff',
    trim: true
  },
  fileName: {
    type: String,
    required: [true, 'File name is required'],
    trim: true
  },
  fileType: {
    type: String,
    default: 'application/pdf',
    trim: true
  },
  fileExtension: {
    type: String,
    enum: ['pdf', 'doc', 'docx'],
    required: true
  },
  fileSize: {
    type: String,
    default: ''
  },
  fileSizeBytes: {
    type: Number,
    default: 0
  },
  fileData: {
    type: String,
    required: [true, 'File data is required']
  },
  previewHtml: {
    type: String,
    default: ''
  }
}, {
  timestamps: true,
  collection: 'SubjectMaterials'
});

subjectMaterialSchema.index({ department: 1, subjectCode: 1, createdAt: -1 });
subjectMaterialSchema.index({ staffId: 1, createdAt: -1 });

module.exports = mongoose.model('SubjectMaterial', subjectMaterialSchema, 'SubjectMaterials');
