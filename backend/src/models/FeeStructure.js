const mongoose = require('mongoose');

const feeClusterSchema = new mongoose.Schema({
  cluster: {
    type: String,
    required: true,
    trim: true
  },
  departments: [{
    type: String,
    trim: true
  }],
  deptNames: [{
    type: String,
    trim: true
  }],
  enroll1Fee: {
    type: Number,
    required: true,
    default: 0
  },
  enroll2Fee: {
    type: Number,
    required: true,
    default: 0
  },
  enrollmentFee: {
    type: Number
  },
  registrationFee: {
    type: Number,
    required: true,
    default: 0
  },
  sem1Fee: {
    type: Number,
    required: true,
    default: 0
  },
  sem2Fee: {
    type: Number,
    required: true,
    default: 0
  },
  sem3Fee: {
    type: Number,
    required: true,
    default: 10000
  },
  sem4Fee: {
    type: Number,
    required: true,
    default: 10000
  },
  sem5Fee: {
    type: Number,
    required: true,
    default: 10000
  },
  sem6Fee: {
    type: Number,
    required: true,
    default: 10000
  },
  totalAnnualFee: {
    type: Number,
    required: true,
    default: 0
  },
  totalProgramFee: {
    type: Number,
    default: 0
  },
  color: {
    type: String,
    default: 'from-blue-600 to-indigo-600'
  },
  borderColor: {
    type: String,
    default: 'border-blue-200'
  },
  bgColor: {
    type: String,
    default: 'bg-blue-50/50'
  },
  badge: {
    type: String,
    default: ''
  }
}, { _id: true });

const scholarshipSlabSchema = new mongoose.Schema({
  id: {
    type: String,
    required: true
  },
  criteria: {
    type: String,
    required: true
  },
  detail: {
    type: String,
    default: ''
  },
  discountPercent: {
    type: Number,
    default: null
  },
  sem1: {
    type: Number,
    default: null
  },
  sem2: {
    type: Number,
    default: null
  },
  sem3: {
    type: Number,
    default: null
  },
  sem4: {
    type: Number,
    default: null
  },
  sem5: {
    type: Number,
    default: null
  },
  sem6: {
    type: Number,
    default: null
  },
  sem1Display: {
    type: String,
    default: ''
  },
  sem2Display: {
    type: String,
    default: ''
  },
  sem3Display: {
    type: String,
    default: ''
  },
  sem4Display: {
    type: String,
    default: ''
  },
  sem5Display: {
    type: String,
    default: ''
  },
  sem6Display: {
    type: String,
    default: ''
  },
  savings: {
    type: mongoose.Schema.Types.Mixed,
    default: 0
  },
  badgeColor: {
    type: String,
    default: 'bg-blue-100 text-blue-800 border-blue-300'
  }
}, { _id: true });

const miscFeeSchema = new mongoose.Schema({
  feeType: {
    type: String,
    required: true,
    trim: true
  },
  amount: {
    type: Number,
    required: true,
    default: 0
  }
}, { _id: true });

const feeStructureSchema = new mongoose.Schema({
  academicYear: {
    type: String,
    default: '2025–2026',
    trim: true
  },
  clusters: [feeClusterSchema],
  scholarships: [scholarshipSlabSchema],
  miscellaneousFees: [miscFeeSchema],
  examFees: [miscFeeSchema],
  transportFees: [miscFeeSchema],
  tuitionFees: [miscFeeSchema],
  lastUpdatedBy: {
    type: String,
    default: 'Super Admin'
  },
  lastUpdatedRole: {
    type: String,
    default: 'Super Admin'
  },
  lastUpdatedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('FeeStructure', feeStructureSchema);
