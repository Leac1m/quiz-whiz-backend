const express = require('express');
const UploadController = require('../controllers/uploadController');
const upload = require('../config/upload');

const router = express.Router();

router.post('/', upload.single('media'), UploadController.uploadMedia);

module.exports = router;