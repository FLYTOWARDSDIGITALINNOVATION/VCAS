const express = require('express');
const router = express.Router();
const { getAllBatches, createBatch, deleteBatch } = require('../controllers/batchController');

router.route('/')
  .get(getAllBatches)
  .post(createBatch)
  .delete(deleteBatch);

router.route('/:name')
  .delete(deleteBatch);

module.exports = router;
