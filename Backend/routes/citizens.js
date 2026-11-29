const express = require('express');
const router = express.Router();
const {
  registerCitizen,
  loginCitizen,
  getMe,
  getCitizenById,
  updateCitizenProfile,
  getCitizenCases,
  createCitizenCase,
  updateCitizenCase,
  requestCaseMediaCoverage,
  requestCaseNgoAid,
  getCitizenConsultations,
  createCitizenConsultation,
  signCitizenConsultation,
  getConsultationAgreementDoc,
  getCitizenVault,
  addCitizenVaultItem,
  deleteCitizenVaultItem,
  getAllNgos,
  getAllMedia,
  updateVaultAccess,
} = require('../controllers/citizenController');
const { protect } = require('../middleware/auth');

// ── AUTHENTICATION ROUTES ──
router.post('/register', registerCitizen);
router.post('/login',    loginCitizen);

// ── PROTECTED CURRENT USER ──
router.get('/me', protect, getMe);

// ── NGO & MEDIA DIRECTORIES (FOR CITIZENS) ──
router.get('/ngos',  getAllNgos);
router.get('/media', getAllMedia);

// ── CITIZEN PROFILE BY ID ──
router.get('/:id',         getCitizenById);
router.put('/:id',         updateCitizenProfile);
router.put('/:id/profile', updateCitizenProfile);

// ── CITIZEN ACTIVE CASES & CASE BUILDER ──
router.get('/:id/cases',  getCitizenCases);
router.post('/:id/cases', createCitizenCase);
router.put('/:id/cases/:caseId', updateCitizenCase);
router.post('/:id/cases/:caseId/media-request', requestCaseMediaCoverage);
router.post('/:id/cases/:caseId/ngo-request',   requestCaseNgoAid);

// ── CITIZEN CONSULTATION REQUESTS ──
router.get('/:id/consultations',  getCitizenConsultations);
router.post('/:id/consultations', createCitizenConsultation);
router.put('/:id/consultations/:consultationId/sign', signCitizenConsultation);
router.get('/:id/consultations/:consultationId/agreement-doc', getConsultationAgreementDoc);

// ── EVIDENCE VAULT (PRIVATE ENCRYPTED REPOSITORY) ──
router.get('/:id/vault',          getCitizenVault);
router.post('/:id/vault',         addCitizenVaultItem);
router.delete('/:id/vault/:itemId', deleteCitizenVaultItem);
router.put('/:id/cases/:caseId/vault-access', updateVaultAccess);
router.put('/:id/consultations/:consultationId/vault-access', updateVaultAccess);
router.put('/:id/vault-access', updateVaultAccess);

module.exports = router;
