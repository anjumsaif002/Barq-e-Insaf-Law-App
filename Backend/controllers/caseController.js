const db = require('../config/db');
const { triggerTranslate } = require('../utils/triggerTranslate');

// POST /api/cases
const createCase = async (req, res) => {
  try {
    const { title, type, description, district, court } = req.body;

    const { rows } = await db.query(
      `INSERT INTO cases (citizen_id, title, type, description, district, court)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [req.user.id, title, type, description, district, court]
    );

    // Create real-time Admin Notification
    try {
      await db.query(
        `INSERT INTO admin_notifications (title, message, type, entity_type, entity_id)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          `New Legal Case Filed: ${title}`,
          `Case filed in ${court || 'District Court'} (${district || 'Sindh'}) · Category: ${type || 'Legal Dispute'}.`,
          'case_filed',
          'case',
          rows[0].id
        ]
      );
    } catch (notifErr) {
      console.warn('Could not record admin notification for case creation:', notifErr.message);
    }

    // Auto-trigger translation for new case record
    triggerTranslate(req.body);

    res.status(201).json(rows[0]);
  } catch (error) {
    console.error('createCase error:', error);
    res.status(500).json({ message: error.message });
  }
};

// GET /api/cases/my
const getMyCases = async (req, res) => {
  try {
    const sql = `
      SELECT 
        c.*,
        json_build_object('id', u.id, 'name', u.name, 'email', u.email) AS lawyer
      FROM cases c
      LEFT JOIN users u ON c.lawyer_id = u.id
      WHERE c.citizen_id = $1
      ORDER BY c.created_at DESC
    `;
    const { rows } = await db.query(sql, [req.user.id]);
    res.json(rows);
  } catch (error) {
    console.error('getMyCases error:', error);
    res.status(500).json({ message: error.message });
  }
};

// GET /api/cases/:id
const getCaseById = async (req, res) => {
  try {
    const sql = `
      SELECT 
        c.*,
        json_build_object('id', cu.id, 'name', cu.name, 'email', cu.email, 'phone', cu.phone) AS citizen,
        json_build_object('id', lu.id, 'name', lu.name, 'email', lu.email) AS lawyer
      FROM cases c
      LEFT JOIN users cu ON c.citizen_id = cu.id
      LEFT JOIN users lu ON c.lawyer_id = lu.id
      WHERE c.id = $1
    `;
    const { rows } = await db.query(sql, [req.params.id]);

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Case not found' });
    }
    res.json(rows[0]);
  } catch (error) {
    console.error('getCaseById error:', error);
    res.status(500).json({ message: error.message });
  }
};

// PUT /api/cases/:id/status
const updateCaseStatus = async (req, res) => {
  try {
    const { status, hearing_date, notes } = req.body;

    const { rows } = await db.query(
      `UPDATE cases
       SET status = COALESCE($1, status),
           hearing_date = COALESCE($2, hearing_date),
           notes = COALESCE($3, notes)
       WHERE id = $4
       RETURNING *`,
      [status, hearing_date, notes, req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Case not found' });
    }
    res.json(rows[0]);
  } catch (error) {
    console.error('updateCaseStatus error:', error);
    res.status(500).json({ message: error.message });
  }
};

// PUT /api/cases/:id/assign
const assignLawyer = async (req, res) => {
  try {
    const { lawyerId } = req.body;

    const { rows } = await db.query(
      `UPDATE cases
       SET lawyer_id = $1, status = 'active'
       WHERE id = $2
       RETURNING *`,
      [lawyerId, req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Case not found' });
    }
    res.json(rows[0]);
  } catch (error) {
    console.error('assignLawyer error:', error);
    res.status(500).json({ message: error.message });
  }
};

// GET /api/cases/:id/agreement-doc
const getCaseAgreementDoc = async (req, res) => {
  try {
    const caseId = req.params.id;
    const { rows: caseRows } = await db.query('SELECT * FROM cases WHERE id = $1', [caseId]);
    if (caseRows.length === 0) {
      return res.status(404).json({ message: 'Case not found' });
    }
    const caseData = caseRows[0];

    // Find confirmed appointment for this case
    const aptRes = await db.query(
      `SELECT a.*, l.name as lawyer_name, l.phone as lawyer_phone, l.specialty, l.sbc_number, l.office_address, l.district as lawyer_district,
              COALESCE(ct.full_name, u.name, 'Citizen Client') as citizen_name,
              COALESCE(ct.phone, u.phone, '') as citizen_phone,
              COALESCE(ct.cnic, '') as citizen_cnic,
              COALESCE(ct.district, u.district, 'Sindh') as citizen_district
       FROM appointments a
       LEFT JOIN lawyers l ON a.lawyer_id = l.id
       LEFT JOIN citizens ct ON a.citizen_id = ct.id
       LEFT JOIN users u ON (ct.user_id = u.id OR a.citizen_id = u.id)
       WHERE a.case_id = $1 OR (a.citizen_id = $2 AND a.lawyer_id = $3)
       ORDER BY (a.status = 'booked') DESC, a.created_at DESC
       LIMIT 1`,
      [caseId, caseData.citizen_id, caseData.lawyer_id]
    );

    const appointment = aptRes.rows[0] || {
      problem_statement: caseData.title,
      case_summary: caseData.description,
      status: caseData.status,
    };

    let lawyerData = {};
    if (caseData.lawyer_id || appointment.lawyer_id) {
      const lRes = await db.query('SELECT * FROM lawyers WHERE id = $1 OR user_id = $1', [caseData.lawyer_id || appointment.lawyer_id]);
      if (lRes.rows.length > 0) lawyerData = lRes.rows[0];
    }

    let citizenData = {};
    if (caseData.citizen_id || appointment.citizen_id) {
      const cRes = await db.query('SELECT * FROM citizens WHERE id = $1 OR user_id = $1', [caseData.citizen_id || appointment.citizen_id]);
      if (cRes.rows.length > 0) citizenData = cRes.rows[0];
    }

    if (req.query.format === 'json') {
      return res.json({
        success: true,
        case: caseData,
        appointment,
        lawyer: lawyerData,
        citizen: citizenData,
      });
    }

    const { generateAgreementDocHtml } = require('../utils/agreementDocGenerator');
    const html = generateAgreementDocHtml({
      caseData,
      appointment,
      lawyer: lawyerData,
      citizen: citizenData,
    });

    if (req.query.download === '1') {
      res.setHeader('Content-Disposition', `attachment; filename="Barq-e-Insaf-Agreement-Case-${caseId}.html"`);
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(html);
  } catch (error) {
    console.error('getCaseAgreementDoc error:', error);
    res.status(500).json({ message: error.message });
  }
};

module.exports = { createCase, getMyCases, getCaseById, updateCaseStatus, assignLawyer, getCaseAgreementDoc };
