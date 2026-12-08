const Notice = require('../models/Notice');

// @route  GET /api/notices
// @desc   Get all notices (with optional search and tag/category filter)
exports.getNotices = async (req, res) => {
  try {
    const { tag, search } = req.query;

    const filter = {};
    if (tag && tag !== 'ALL' && tag !== 'All') {
      filter.tag = tag;
    }

    if (search && search.trim()) {
      filter.$or = [
        { title: { $regex: search.trim(), $options: 'i' } },
        { body: { $regex: search.trim(), $options: 'i' } },
        { postedBy: { $regex: search.trim(), $options: 'i' } }
      ];
    }

    const notices = await Notice.find(filter)
      .sort({ pinned: -1, createdAt: -1 })
      .allowDiskUse(true);
    res.status(200).json({ success: true, count: notices.length, notices });
  } catch (error) {
    console.error('Error fetching notices:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @route  POST /api/notices
// @desc   Publish a new notice
exports.createNotice = async (req, res) => {
  try {
    const { 
      title, 
      body, 
      tag, 
      postedBy, 
      postedByStaffId, 
      department, 
      urgent, 
      pinned, 
      targetAudience, 
      reason, 
      attachments,
      assignedTo,
      assignedToStaffId,
      assignedToStaffName
    } = req.body;

    if (!title || !title.trim() || !body || !body.trim()) {
      return res.status(400).json({ success: false, message: 'Notice title and body are required.' });
    }

    const todayStr = new Date().toISOString().split('T')[0];

    const notice = await Notice.create({
      title: title.trim(),
      body: body.trim(),
      tag: tag || 'Academic',
      postedBy: postedBy || 'Faculty Member',
      postedByStaffId: postedByStaffId || '',
      department: department || 'All',
      targetAudience: targetAudience || 'All',
      assignedTo: assignedTo || {
        staffId: assignedToStaffId || '',
        name: assignedToStaffName || '',
        department: '',
        designation: ''
      },
      assignedToStaffId: (assignedToStaffId || assignedTo?.staffId || '').trim(),
      assignedToStaffName: (assignedToStaffName || assignedTo?.name || '').trim(),
      reason: (reason || '').trim(),
      date: todayStr,
      urgent: Boolean(urgent),
      pinned: Boolean(pinned),
      attachments: Array.isArray(attachments) ? attachments : []
    });

    res.status(201).json({ success: true, message: 'Notice published successfully.', notice });
  } catch (error) {
    console.error('Error creating notice:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @route  PUT /api/notices/:id
// @desc   Update an existing notice
exports.updateNotice = async (req, res) => {
  try {
    const { id } = req.params;
    const { 
      title, 
      body, 
      tag, 
      urgent, 
      targetAudience, 
      reason, 
      attachments,
      assignedTo,
      assignedToStaffId,
      assignedToStaffName
    } = req.body;

    const notice = await Notice.findById(id);
    if (!notice) {
      return res.status(404).json({ success: false, message: 'Notice not found.' });
    }

    if (title && title.trim()) notice.title = title.trim();
    if (body && body.trim())   notice.body  = body.trim();
    if (tag)                   notice.tag   = tag;
    if (urgent !== undefined)  notice.urgent = Boolean(urgent);
    if (targetAudience)        notice.targetAudience = targetAudience;
    if (reason !== undefined)  notice.reason = reason.trim();
    if (attachments !== undefined && Array.isArray(attachments)) notice.attachments = attachments;
    if (assignedTo !== undefined) {
      notice.assignedTo = assignedTo;
      notice.assignedToStaffId = (assignedTo?.staffId || assignedToStaffId || '').trim();
      notice.assignedToStaffName = (assignedTo?.name || assignedToStaffName || '').trim();
    } else {
      if (assignedToStaffId !== undefined) notice.assignedToStaffId = assignedToStaffId.trim();
      if (assignedToStaffName !== undefined) notice.assignedToStaffName = assignedToStaffName.trim();
    }

    await notice.save();
    res.status(200).json({ success: true, message: 'Notice updated successfully.', notice });
  } catch (error) {
    console.error('Error updating notice:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @route  DELETE /api/notices/:id
// @desc   Delete a notice
exports.deleteNotice = async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await Notice.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Notice not found.' });
    }
    res.status(200).json({ success: true, message: 'Notice deleted successfully.' });
  } catch (error) {
    console.error('Error deleting notice:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};
