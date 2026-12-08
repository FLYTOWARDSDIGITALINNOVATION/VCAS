const mongoose = require('mongoose');

const noticeSchema = new mongoose.Schema({
  title:           { type: String, required: true, trim: true },
  body:            { type: String, required: true, trim: true },
  tag:             { type: String, default: 'Academic', trim: true },
  postedBy:        { type: String, required: true, trim: true },
  postedByStaffId: { type: String, default: '', trim: true },
  department:      { type: String, default: 'All', trim: true },
  targetAudience:  { type: String, default: 'All', trim: true },
  assignedTo: {
    staffId:     { type: String, default: '', trim: true },
    name:        { type: String, default: '', trim: true },
    department:  { type: String, default: '', trim: true },
    designation: { type: String, default: '', trim: true }
  },
  assignedToStaffId:   { type: String, default: '', trim: true },
  assignedToStaffName: { type: String, default: '', trim: true },
  reason:          { type: String, default: '', trim: true },
  date:            { type: String, default: () => new Date().toISOString().split('T')[0] },
  urgent:          { type: Boolean, default: false },
  pinned:          { type: Boolean, default: false },
  attachments:     [{
    name: { type: String, default: '' },
    size: { type: String, default: '' },
    url: { type: String, default: '' },
    dataUrl: { type: String, default: '' },
    type: { type: String, default: '' }
  }]
}, {
  timestamps: true,
  collection: 'Notices'
});

noticeSchema.index({ pinned: -1, createdAt: -1 });

module.exports = mongoose.model('Notice', noticeSchema, 'Notices');
