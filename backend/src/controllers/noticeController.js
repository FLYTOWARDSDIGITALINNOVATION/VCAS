const Notice = require('../models/Notice');
const mongoose = require('mongoose');

// Attachments are stored inline as base64 data URLs. Listing them for the whole
// notice board would ship tens of megabytes to the browser (which made the
// notices page hang and show zero). Only metadata is returned in lists, and the
// binary is streamed on demand through GET /notices/:id/attachments/:attachmentId.
const MAX_ATTACHMENT_CHARS = 12 * 1024 * 1024; // ~9 MB of raw file data

const isDataUrl = (value) => typeof value === 'string' && value.startsWith('data:');

function normalizeAttachments(attachments) {
  return (Array.isArray(attachments) ? attachments : []).map(att => {
    const rawUrl = typeof att?.url === 'string' ? att.url : '';
    const rawDataUrl = typeof att?.dataUrl === 'string' ? att.dataUrl : '';
    return {
      _id: att?._id,
      name: att?.name || '',
      size: att?.size || '',
      type: att?.type || 'application/octet-stream',
      // Keep a single copy of the base64 payload (previously it was stored twice:
      // once in `dataUrl` and again in `url`).
      dataUrl: rawDataUrl || (isDataUrl(rawUrl) ? rawUrl : ''),
      url: rawUrl && !isDataUrl(rawUrl) ? rawUrl : ''
    };
  });
}

function totalAttachmentChars(attachments) {
  return attachments.reduce((sum, att) => sum + (att.dataUrl ? att.dataUrl.length : 0), 0);
}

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
      .select('-attachments.dataUrl -attachments.url')
      .sort({ pinned: -1, createdAt: -1 })
      .limit(500)
      .lean();

    res.status(200).json({ success: true, count: notices.length, notices });
  } catch (error) {
    console.error('Error fetching notices:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @route  GET /api/notices/:id/attachments/:attachmentId
// @desc   Stream a single notice attachment (kept out of the list payload)
exports.getNoticeAttachment = async (req, res) => {
  try {
    const { id, attachmentId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid notice id.' });
    }

    const attachmentObjectId = mongoose.Types.ObjectId.isValid(attachmentId)
      ? new mongoose.Types.ObjectId(attachmentId)
      : null;

    // Project just the requested attachment and drop the legacy duplicate copy
    // (older notices stored the same base64 payload in both `dataUrl` and
    // `url`, doubling the bytes that had to cross the wire).
    const pipeline = [
      { $match: { _id: new mongoose.Types.ObjectId(id) } },
      { $unwind: '$attachments' },
      ...(attachmentObjectId ? [{ $match: { 'attachments._id': attachmentObjectId } }] : []),
      {
        $project: {
          _id: 0,
          attachment: {
            _id: '$attachments._id',
            name: '$attachments.name',
            size: '$attachments.size',
            type: '$attachments.type',
            dataUrl: '$attachments.dataUrl',
            url: {
              $cond: [
                { $gt: [{ $strLenCP: { $ifNull: ['$attachments.dataUrl', ''] } }, 0] },
                '',
                '$attachments.url'
              ]
            }
          }
        }
      }
    ];
    if (!attachmentObjectId) {
      const index = Number(attachmentId);
      if (!Number.isInteger(index) || index < 0) {
        return res.status(404).json({ success: false, message: 'Attachment not found.' });
      }
      pipeline.push({ $skip: index }, { $limit: 1 });
    }

    const rows = await Notice.aggregate(pipeline);
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Notice or attachment not found.' });
    }
    const attachment = rows[0].attachment;
    if (!attachment) {
      return res.status(404).json({ success: false, message: 'Attachment not found.' });
    }

    const source = attachment.dataUrl || (isDataUrl(attachment.url) ? attachment.url : '');
    const match = /^data:([^;,]+)?((?:;[^,]*)?),(.*)$/s.exec(source || '');
    if (!match) {
      if (/^https?:\/\//i.test(String(attachment.url || ''))) {
        return res.redirect(attachment.url);
      }
      return res.status(404).json({ success: false, message: 'Attachment content is not available.' });
    }

    const mimeType = attachment.type || match[1] || 'application/octet-stream';
    const meta = match[2] || '';
    const payload = match[3] || '';
    let buffer;
    if (/;base64/i.test(meta)) {
      buffer = Buffer.from(payload, 'base64');
    } else {
      try {
        buffer = Buffer.from(decodeURIComponent(payload), 'utf8');
      } catch (_) {
        buffer = Buffer.from(payload, 'utf8');
      }
    }

    const safeName = String(attachment.name || 'attachment')
      .replace(/[\r\n"]/g, '_')
      .replace(/[\\/]/g, '_');

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Length', buffer.length);
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    return res.send(buffer);
  } catch (error) {
    console.error('Error fetching notice attachment:', error);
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
    const normalizedAttachments = normalizeAttachments(attachments);
    if (totalAttachmentChars(normalizedAttachments) > MAX_ATTACHMENT_CHARS) {
      return res.status(413).json({
        success: false,
        message: 'Attachments are too large. Please keep the combined size of all files under about 9 MB.'
      });
    }

    const notice = await Notice.create({
      title: title.trim(),
      body: body.trim(),
      tag: tag || 'Academic',
      postedBy: postedBy || 'Faculty Member',
      postedByStaffId: postedByStaffId || '',
      department: (!department || String(department).trim().toLowerCase() === 'all departments') ? 'All' : String(department).trim(),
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
      attachments: normalizedAttachments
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
      department,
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
    if (department !== undefined) {
      const cleanDept = String(department || '').trim();
      notice.department = (!cleanDept || cleanDept.toLowerCase() === 'all departments') ? 'All' : cleanDept;
    }
    if (urgent !== undefined)  notice.urgent = Boolean(urgent);
    if (targetAudience)        notice.targetAudience = targetAudience;
    if (reason !== undefined)  notice.reason = reason.trim();
    if (attachments !== undefined && Array.isArray(attachments)) {
      // The edit form only carries attachment metadata (the blob is not part of
      // the list payload), so merge by _id and keep the existing file data.
      const existingById = new Map(
        (notice.attachments || []).map(att => [String(att._id), att])
      );
      const merged = normalizeAttachments(attachments).map(att => {
        const previous = att._id ? existingById.get(String(att._id)) : null;
        return {
          _id: previous?._id || att._id,
          name: att.name || previous?.name || '',
          size: att.size || previous?.size || '',
          type: att.type || previous?.type || 'application/octet-stream',
          dataUrl: att.dataUrl || previous?.dataUrl || '',
          url: att.url || (isDataUrl(previous?.url) ? '' : (previous?.url || ''))
        };
      });
      if (totalAttachmentChars(merged) > MAX_ATTACHMENT_CHARS) {
        return res.status(413).json({
          success: false,
          message: 'Attachments are too large. Please keep the combined size of all files under about 9 MB.'
        });
      }
      notice.attachments = merged;
    }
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
