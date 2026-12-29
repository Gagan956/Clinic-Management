const express = require('express');
const doctorController = require('../controllers/doctor.controller');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { doctorSearchQuerySchema } = require('../validators/schemas');

const router = express.Router();

router.get('/', authenticate, validate(doctorSearchQuerySchema, 'query'), doctorController.searchDoctors);

module.exports = router;
