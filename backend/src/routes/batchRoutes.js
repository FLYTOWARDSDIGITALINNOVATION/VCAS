const express = require('express');
const router = express.Router();
const { getAllBatches, createBatch } = require('../controllers/batchController');

router.route('/')
  .get(getAllBatches)
  .post(createBatch);

module.exports = router;
