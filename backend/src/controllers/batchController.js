const Batch = require('../models/Batch');
const Student = require('../models/Student');

const normalizeBatchName = (value) => String(value || '').trim().replace(/[–—]/g, '-');

exports.getAllBatches = async (req, res) => {
  try {
    const [batches, studentBatches, academicYears] = await Promise.all([
      Batch.find().sort({ name: 1 }).lean(),
      Student.distinct('batch'),
      Student.distinct('academicYear', { batch: { $in: ['', null] } })
    ]);
    const names = new Map();
    [...batches.map(batch => batch.name), ...studentBatches, ...academicYears].forEach(value => {
      const name = normalizeBatchName(value);
      if (name && !name.toLowerCase().includes('batch')) {
        names.set(name.toLowerCase(), name);
      }
    });

    res.status(200).json({
      success: true,
      count: names.size,
      data: Array.from(names.values()).sort((a, b) => b.localeCompare(a))
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createBatch = async (req, res) => {
  try {
    const body = req.body || {};
    const name = normalizeBatchName(body.name || body.batch);
    if (!name) {
      return res.status(400).json({ success: false, message: 'Batch name is required.' });
    }

    const normalizedName = name.toLowerCase();
    const batch = await Batch.findOneAndUpdate(
      { normalizedName },
      { $setOnInsert: { name, normalizedName } },
      { new: true, upsert: true, runValidators: true }
    );

    res.status(201).json({
      success: true,
      message: `Batch "${batch.name}" saved successfully.`,
      data: batch
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.deleteBatch = async (req, res) => {
  try {
    const rawName = req.params.name || req.body?.name || req.query?.name;
    const name = normalizeBatchName(rawName);
    if (!name) {
      return res.status(400).json({ success: false, message: 'Batch name is required.' });
    }

    const normalizedName = name.toLowerCase();
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/-/g, '[-–—]');
    const batchRegex = new RegExp(`^\\s*${escaped}\\s*$`, 'i');

    const assignedStudentsCount = await Student.countDocuments({
      $or: [
        { batch: batchRegex },
        { batch: { $in: ['', null] }, academicYear: batchRegex }
      ]
    });

    if (assignedStudentsCount > 0) {
      return res.status(409).json({
        success: false,
        message: `Cannot delete batch "${name}" because ${assignedStudentsCount} student(s) are assigned to it. Reassign or remove those students first.`
      });
    }

    let deleted = await Batch.findOneAndDelete({ normalizedName });
    if (!deleted) {
      deleted = await Batch.findOneAndDelete({ name: batchRegex });
    }

    if (!deleted) {
      return res.status(404).json({ success: false, message: `Batch "${name}" not found.` });
    }

    res.status(200).json({
      success: true,
      message: `Batch "${deleted.name || name}" deleted successfully.`,
      data: deleted
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
