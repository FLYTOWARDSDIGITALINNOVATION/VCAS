const express = require('express');
const router = express.Router();
const {
  getHandlingClasses,
  getMaterialsForStudent,
  getAllMaterials,
  viewMaterial,
  downloadMaterial,
  uploadMaterial,
  deleteMaterial
} = require('../controllers/subjectMaterialController');

router.get('/handling-classes/:staffId', getHandlingClasses);
router.get('/student/:identifier', getMaterialsForStudent);
router.get('/', getAllMaterials);
router.post('/', uploadMaterial);
router.get('/:id/view', viewMaterial);
router.get('/:id/download', downloadMaterial);
router.delete('/:id', deleteMaterial);

module.exports = router;
