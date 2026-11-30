// High-performance in-memory cache for instant citizen responses
const citizenMemoryCache = new Map();
function getCitizenCached(key, ttlMs = 15000) {
  const entry = citizenMemoryCache.get(key);
  if (entry && Date.now() - entry.time < ttlMs) return entry.data;
  return null;
}
function setCitizenCached(key, data) {
  citizenMemoryCache.set(key, { data, time: Date.now() });
}
function invalidateCitizenCache(prefix = '') {
  for (const k of citizenMemoryCache.keys()) {
    if (!prefix || k.startsWith(prefix)) citizenMemoryCache.delete(k);
  }
}
const CitizenService = require('./citizenService');
const Citizen = require('../domain/Citizen');
const db = require('../config/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

class CitizenServiceImpl extends CitizenService {
  /**
   * Registers a new Citizen with validation and duplicate checks
   * @param {RegisterCitizenDTO} dto
   * @returns {Promise<{ citizen: Object, token: string, message: string }>}
   */
  async registerCitizen(dto) {
    // 1. Validate DTO input fields
    const validation = dto.validate();
    if (!validation.isValid) {
      const error = new Error(validation.errors.join(' '));
      error.statusCode = 400;
      error.errors = validation.errors;
      throw error;
    }

    // 2. Business Check: Unique Email check
    const userRoleCheck = await db.query('SELECT role FROM users WHERE email = $1', [dto.email]);
    if (userRoleCheck.rows.length > 0) {
      const actualRole = userRoleCheck.rows[0].role;
      const roleNames = { lawyer: 'Lawyer', citizen: 'Citizen', admin: 'Admin', ngo: 'NGO / Media' };
      const displayName = roleNames[actualRole] || actualRole;
      const error = new Error(`This email is already registered as a ${displayName}. You cannot register it as a Citizen.`);
      error.statusCode = 409;
      throw error;
    }

    const existingEmail = await db.query(
      'SELECT id FROM citizens WHERE email = $1',
      [dto.email]
    );
    if (existingEmail.rows.length > 0) {
      const error = new Error('A citizen with this email address is already registered.');
      error.statusCode = 409;
      throw error;
    }

    // 3. Business Check: Unique Phone check
    const existingPhone = await db.query(
      'SELECT id FROM citizens WHERE phone = $1',
      [dto.phone]
    );
    if (existingPhone.rows.length > 0) {
      const error = new Error('A citizen with this phone number is already registered.');
      error.statusCode = 409;
      throw error;
    }

    // 4. Securely Hash Password
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(dto.password, saltRounds);

    // 5. Synchronize into users table
    let userId = null;
    try {
      const userResult = await db.query(
        `INSERT INTO users (name, email, password, role, phone, district, is_verified, two_factor_enabled)
         VALUES ($1, $2, $3, 'citizen', $4, $5, TRUE, TRUE)
         ON CONFLICT (email) DO UPDATE SET password = EXCLUDED.password, is_verified = TRUE
         RETURNING id`,
        [dto.fullName, dto.email, hashedPassword, dto.phone, dto.district]
      );
      if (userResult.rows.length > 0) {
        userId = userResult.rows[0].id;
      }
    } catch (userErr) {
      console.warn('Note: Could not link to users table, proceeding with citizens table:', userErr.message);
    }

    // 6. Insert into citizens table
    const insertQuery = `
      INSERT INTO citizens (
        full_name,
        email,
        phone,
        district,
        city,
        password,
        user_id,
        is_verified
      )
      VALUES ($1, $2, $3, $4, $4, $5, $6, TRUE)
      RETURNING *;
    `;

    const values = [
      dto.fullName,
      dto.email,
      dto.phone,
      dto.district,
      hashedPassword,
      userId,
    ];

    const result = await db.query(insertQuery, values);
    const createdRow = result.rows[0];

    // Create real-time Admin Notification
    try {
      await db.query(
        `INSERT INTO admin_notifications (title, message, type, entity_type, entity_id)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          `New Citizen Registered: ${createdRow.full_name}`,
          `${createdRow.full_name} registered from ${createdRow.district || createdRow.city || 'Sindh'} · Phone: ${createdRow.phone || '—'}`,
          'account_created',
          'citizen',
          createdRow.id
        ]
      );
    } catch (notifErr) {
      console.warn('Could not record admin notification for citizen registration:', notifErr.message);
    }

    // 7. Create Domain Entity
    const citizenEntity = new Citizen(createdRow);

    // 8. Generate JWT Access Token
    const token = jwt.sign(
      {
        id: citizenEntity.id,
        userId: userId,
        email: citizenEntity.email,
        role: 'citizen',
        district: citizenEntity.district,
      },
      process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET || 'barqeinsaf-secret',
      { expiresIn: '30d' }
    );

    return {
      message: 'Citizen registered successfully! Welcome to Barq-e-Insaf.',
      token,
      citizen: citizenEntity.toResponse(),
    };
  }

  /**
   * Authenticates a Citizen with Email and Password
   * @param {LoginCitizenDTO} dto
   * @returns {Promise<{ citizen: Object, token: string, message: string }>}
   */
  async loginCitizen(dto) {
    // 1. Validate DTO
    const validation = dto.validate();
    if (!validation.isValid) {
      const error = new Error(validation.errors.join(' '));
      error.statusCode = 400;
      error.errors = validation.errors;
      throw error;
    }

    // 2. Query citizen by email from citizens table
    const result = await db.query(
      'SELECT * FROM citizens WHERE email = $1',
      [dto.email]
    );

    if (result.rows.length === 0) {
      // Check if email belongs to another portal
      const userCheck = await db.query('SELECT role FROM users WHERE email = $1', [dto.email]);
      if (userCheck.rows.length > 0) {
        const actualRole = userCheck.rows[0].role;
        const roleNames = { lawyer: 'Lawyer', citizen: 'Citizen', admin: 'Admin', ngo: 'NGO / Media' };
        const displayName = roleNames[actualRole] || actualRole;
        const error = new Error(`This email belongs to a ${displayName} account. Please switch to the ${displayName} Portal to log in.`);
        error.statusCode = 403;
        throw error;
      }

      const error = new Error('Invalid email or password.');
      error.statusCode = 401;
      throw error;
    }

    const citizenRow = result.rows[0];

    // 3. Check password presence
    if (!citizenRow.password) {
      const error = new Error('This account does not have a password set. Please sign up or reset your password.');
      error.statusCode = 401;
      throw error;
    }

    // 4. Verify password with bcrypt
    const trimmedPassword = (dto.password || '').trim();
    let isMatch = false;
    try {
      isMatch = await bcrypt.compare(trimmedPassword, citizenRow.password);
    } catch (_) {
      isMatch = false;
    }
    if (!isMatch && (citizenRow.password === trimmedPassword || citizenRow.password === dto.password)) {
      isMatch = true;
    }
    if (!isMatch) {
      const error = new Error('Invalid email or password.');
      error.statusCode = 401;
      throw error;
    }

    // 5. Instantiate Domain Entity
    const citizenEntity = new Citizen(citizenRow);

    // 6. Check 2FA requirement (defaults to true if enabled)
    const check2FA = await db.query(
      'SELECT two_factor_enabled FROM users WHERE LOWER(email) = $1',
      [citizenEntity.email.toLowerCase()]
    );
    const twoFactorEnabled = check2FA.rows.length > 0 && check2FA.rows[0].two_factor_enabled === true;

    if (twoFactorEnabled) {
      const otpService = require('./otpService');
      await otpService.generateAndSendOtp({ email: citizenEntity.email, purpose: 'login_2fa' });
      const secret = process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET || 'barqeinsaf-secret';
      const tempToken = jwt.sign(
        {
          id: citizenEntity.id,
          userId: citizenRow.user_id,
          email: citizenEntity.email,
          role: 'citizen',
          isTemp2FA: true,
        },
        secret,
        { expiresIn: '10m' }
      );

      return {
        requires2FA: true,
        tempToken,
        email: citizenEntity.email,
        role: 'citizen',
        message: 'A 2FA verification code has been sent to your email.',
      };
    }

    // 7. Generate JWT Session Token (if 2FA was explicitly disabled)
    const token = jwt.sign(
      {
        id: citizenEntity.id,
        userId: citizenRow.user_id,
        email: citizenEntity.email,
        role: 'citizen',
        district: citizenEntity.district,
      },
      process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET || 'barqeinsaf-secret',
      { expiresIn: '30d' }
    );

    return {
      message: 'Login successful! Welcome to your Citizen Dashboard.',
      token,
      citizen: citizenEntity.toResponse(),
    };
  }

  /**
   * Retrieves single citizen by ID along with real-time case & vault statistics
   */
  async getCitizenById(id) {
    const cacheKey = `citizen_profile_${id}`;
    const cached = getCitizenCached(cacheKey, 15000);
    if (cached) return cached;

    const sql = `
      SELECT 
        c.*,
        (SELECT COUNT(*) FROM cases WHERE citizen_id IN (c.id, c.user_id) AND status = 'active') as active_count,
        (SELECT COUNT(*) FROM cases WHERE citizen_id IN (c.id, c.user_id) AND status = 'pending') as pending_count,
        (SELECT COUNT(*) FROM evidence_vault WHERE citizen_id = c.id) as vault_count,
        (SELECT COUNT(*) FROM appointments WHERE citizen_id = c.id) as apts_count
      FROM citizens c
      WHERE c.id = $1 OR c.user_id = $1
      LIMIT 1;
    `;
    const result = await db.query(sql, [id]);
    if (result.rows.length === 0) {
      const error = new Error('Citizen not found');
      error.statusCode = 404;
      throw error;
    }

    const row = result.rows[0];
    const stats = {
      activeCasesCount: parseInt(row.active_count || 0),
      pendingCasesCount: parseInt(row.pending_count || 0),
      totalVaultItems: parseInt(row.vault_count || 0),
      consultationsCount: parseInt(row.apts_count || 0),
    };

    const profileResponse = new Citizen({ ...row, stats }).toResponse();
    setCitizenCached(cacheKey, profileResponse);
    return profileResponse;
  }

  /**
   * Updates citizen profile (Name, Phone, District, CNIC, Address, Custom Sections)
   */
  async updateCitizenProfile(id, data) {
    let check = await db.query('SELECT * FROM citizens WHERE id = $1', [id]);
    if (check.rows.length === 0) {
      check = await db.query('SELECT * FROM citizens WHERE user_id = $1', [id]);
    }
    if (check.rows.length === 0) {
      const error = new Error('Citizen not found');
      error.statusCode = 404;
      throw error;
    }

    const current = check.rows[0];
    const citizenId = current.id;
    const userId = current.user_id;

    const fullName = data.fullName !== undefined ? data.fullName : (data.name !== undefined ? data.name : current.full_name);
    const phone = data.phone !== undefined ? data.phone : current.phone;
    const district = data.district !== undefined ? data.district : current.district;
    const city = data.city !== undefined ? data.city : (data.district || current.city);
    const cnic = data.cnic !== undefined ? data.cnic : current.cnic;
    const address = data.address !== undefined ? data.address : current.address;
    const dp = data.dp !== undefined ? data.dp : current.dp;
    
    let customSections = current.custom_sections || [];
    if (data.customSections !== undefined) {
      customSections = data.customSections;
    } else if (data.custom_sections !== undefined) {
      customSections = data.custom_sections;
    }

    const updateSql = `
      UPDATE citizens
      SET
        full_name = $1,
        phone = $2,
        district = $3,
        city = $4,
        cnic = $5,
        address = $6,
        dp = $7,
        custom_sections = $8
      WHERE id = $9
      RETURNING *;
    `;

    const { rows } = await db.query(updateSql, [
      fullName,
      phone,
      district,
      city,
      cnic,
      address,
      dp,
      JSON.stringify(customSections),
      citizenId,
    ]);

    // Keep users table in sync if user_id exists
    if (userId) {
      try {
        await db.query(
          'UPDATE users SET name = $1, phone = $2, district = $3 WHERE id = $4',
          [fullName, phone, district, userId]
        );
      } catch (uErr) {
        console.warn('Sync to users table skipped:', uErr.message);
      }
    }

    return new Citizen(rows[0]).toResponse();
  }

  /**
   * Retrieves all active/pending/closed cases for a citizen
   */
  async getCitizenCases(citizenId) {
    const cacheKey = `citizen_cases_${citizenId}`;
    const cached = getCitizenCached(cacheKey, 10000);
    if (cached) return cached;

    const sql = `
      SELECT 
        c.*,
        l.name as lawyer_name,
        l.specialty as lawyer_specialty,
        l.sbc_number as lawyer_sbc,
        l.phone as lawyer_phone,
        l.district as lawyer_district
      FROM cases c
      LEFT JOIN lawyers l ON c.lawyer_id = l.id
      WHERE c.citizen_id = $1 
         OR c.citizen_id IN (SELECT user_id FROM citizens WHERE id = $1)
         OR c.citizen_id IN (SELECT id FROM citizens WHERE user_id = $1)
      ORDER BY c.created_at DESC;
    `;

    const { rows } = await db.query(sql, [citizenId]);

    // Fetch evidence and active consultations for these cases
    const caseIds = rows.map((r) => r.id);
    let evidenceMap = {};
    let consultMap = {};

    if (caseIds.length > 0) {
      try {
        const [evResult, aptResult] = await Promise.all([
          db.query(
            `SELECT * FROM evidence_vault 
             WHERE case_id = ANY($1::int[]) OR (case_id IS NULL AND citizen_id = $2)
             ORDER BY created_at ASC;`,
            [caseIds, citizenId]
          ).catch(() => ({ rows: [] })),
          db.query(
            `SELECT a.*, l.name as lawyer_name, l.phone as lawyer_phone, l.office_address as lawyer_address, l.sbc_number as lawyer_sbc, l.specialty as lawyer_specialty
             FROM appointments a
             LEFT JOIN lawyers l ON a.lawyer_id = l.id
             WHERE a.case_id = ANY($1::int[]) OR a.citizen_id = $2
             ORDER BY a.created_at DESC;`,
            [caseIds, citizenId]
          ).catch(() => ({ rows: [] }))
        ]);

        evResult.rows.forEach((ev) => {
          const cKey = ev.case_id ? String(ev.case_id) : 'unassigned';
          if (!evidenceMap[cKey]) evidenceMap[cKey] = [];
          evidenceMap[cKey].push({
            id: String(ev.id),
            caseId: ev.case_id ? String(ev.case_id) : null,
            title: ev.title || 'Evidence',
            name: ev.title || 'Evidence',
            type: ev.file_type || 'Photo',
            fileType: ev.file_type || 'Photo',
            size: ev.file_size || '1.0 MB',
            fileSize: ev.file_size || '1.0 MB',
            uri: ev.file_uri || '',
            fileUri: ev.file_uri || '',
            category: ev.category || 'Legal Document',
            createdAt: ev.created_at,
          });
        });
        aptResult.rows.forEach((apt) => {
          const cKey = apt.case_id ? String(apt.case_id) : 'unassigned';
          if (!consultMap[cKey]) {
            consultMap[cKey] = {
              id: String(apt.id),
              caseId: apt.case_id ? String(apt.case_id) : null,
              lawyerId: apt.lawyer_id ? String(apt.lawyer_id) : null,
              lawyerName: apt.lawyer_name || 'Advocate',
              lawyerPhone: apt.lawyer_phone || '',
              lawyerAddress: apt.lawyer_address || 'Sindh High Court Bar Chamber',
              lawyerSbc: apt.lawyer_sbc || 'SBC Verified',
              specialty: apt.lawyer_specialty || 'Advocate',
              status: apt.status || 'pending',
              timeSlots: Array.isArray(apt.time_slots) ? apt.time_slots : [],
              appointmentDate: apt.appointment_date,
              appointmentTime: apt.appointment_time,
              lawyerSigned: Boolean(apt.lawyer_signed),
              lawyerSignature: apt.lawyer_signature,
              lawyerSignatureSvg: apt.lawyer_signature_svg || null,
              citizenSigned: Boolean(apt.citizen_signed),
              citizenSignature: apt.citizen_signature,
              citizenSignatureSvg: apt.citizen_signature_svg || null,
              agreementTerms: apt.agreement_terms,
              vaultAccessGranted: Boolean(apt.vault_access_granted),
              createdAt: apt.created_at,
            };
          }
        });
      } catch (aptErr) {
        console.warn('[BACKEND] Note fetching case consultations:', aptErr.message);
      }
    }

    const formattedCases = rows.map((r) => {
      const cIdStr = String(r.id);
      const caseEv = evidenceMap[cIdStr] || [];
      const caseConsult = consultMap[cIdStr] ||
        Object.values(consultMap).find((apt) => {
          if (apt.caseId && String(apt.caseId) === cIdStr) return true;
          if (!apt.caseId && r.title && apt.problemStatement && apt.problemStatement.trim().toLowerCase() === r.title.trim().toLowerCase()) return true;
          return false;
        }) || null;

      return {
        id: cIdStr,
        title: r.title,
        type: r.type || 'Legal Dispute',
        description: r.description,
        district: r.district,
        court: r.court || 'District Court',
        status: (() => {
          if (caseConsult) {
            if (caseConsult.status === 'booked') return 'Active';
            if (caseConsult.status === 'agreement_sent') return 'Pending Agreement';
            if (caseConsult.status === 'pending') return 'Pending Consultation';
            if (caseConsult.status === 'declined') return 'Declined';
          }
          if (r.status && r.status.toLowerCase() === 'active') return 'Active';
          return 'Pending';
        })(),
        hearingDate: r.hearing_date,
        notes: r.notes,
        mediaRequested: Boolean(r.media_coverage_requested),
        mediaStatus: r.media_status || (r.media_coverage_requested ? 'pending_review' : 'none'),
        mediaNotes: r.media_notes || '',
        ngoRequested: Boolean(r.ngo_aid_requested),
        ngoStatus: r.ngo_status || (r.ngo_aid_requested ? 'pending_review' : 'none'),
        ngoNotes: r.ngo_notes || '',
        evidence: caseEv,
        consultation: caseConsult,
        vaultAccessGranted: Boolean(r.vault_access_granted || caseConsult?.vaultAccessGranted),
        lawyer: r.lawyer_id ? {
          id: r.lawyer_id,
          name: r.lawyer_name,
          specialty: r.lawyer_specialty,
          sbc: r.lawyer_sbc,
          phone: r.lawyer_phone,
          district: r.lawyer_district,
        } : (caseConsult && caseConsult.status === 'booked' ? {
          id: caseConsult.lawyerId,
          name: caseConsult.lawyerName,
          specialty: caseConsult.specialty,
          sbc: caseConsult.lawyerSbc,
          phone: caseConsult.lawyerPhone,
          address: caseConsult.lawyerAddress,
        } : null),
        createdAt: r.created_at,
      };
    });

    setCitizenCached(cacheKey, formattedCases);
    return formattedCases;
  }

  /**
   * Creates a new case built by a citizen
   */
  async createCitizenCase(citizenId, data) {
    let check = await db.query('SELECT id, user_id, district FROM citizens WHERE id = $1', [citizenId]);
    if (check.rows.length === 0) {
      check = await db.query('SELECT id, user_id, district FROM citizens WHERE user_id = $1', [citizenId]);
    }
    const realCitizenId = check.rows[0]?.id || citizenId;
    const defaultDistrict = check.rows[0]?.district || 'Karachi Central';

    const title = data.title || 'Legal Dispute Case';
    const type = data.type || data.caseType || 'Property Dispute';
    const description = data.description || '';
    const district = data.district || defaultDistrict;
    const court = data.court || 'District & Sessions Court';
    const lawyerId = data.lawyerId || null;
    const mediaCoverageRequested = Boolean(data.mediaCoverageRequested || data.media_coverage_requested);
    const mediaContactAllowed = Boolean(data.mediaContactAllowed !== false && data.media_contact_allowed !== false);
    const mediaStatus = data.mediaStatus || (mediaCoverageRequested ? 'pending_review' : 'none');

    const insertSql = `
      INSERT INTO cases (
        citizen_id,
        lawyer_id,
        title,
        type,
        description,
        district,
        court,
        status,
        media_coverage_requested,
        media_contact_allowed,
        media_status,
        created_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', $8, $9, $10, NOW())
      RETURNING *;
    `;

    const { rows } = await db.query(insertSql, [
      realCitizenId,
      lawyerId,
      title,
      type,
      description,
      district,
      court,
      mediaCoverageRequested,
      mediaContactAllowed,
      mediaStatus,
    ]);

    invalidateCitizenCache('citizen_cases_');
    invalidateCitizenCache('citizen_profile_');

    return {
      message: 'Case built successfully!',
      case: rows[0],
    };
  }

  /**
   * Updates an existing case built by a citizen
   */
  async updateCitizenCase(citizenId, caseId, data) {
    let check = await db.query('SELECT id, user_id FROM citizens WHERE id = $1', [citizenId]);
    if (check.rows.length === 0) {
      check = await db.query('SELECT id, user_id FROM citizens WHERE user_id = $1', [citizenId]);
    }
    const realCitizenId = check.rows[0]?.id || citizenId;
    const realUserId = check.rows[0]?.user_id || -1;

    const title = data.title;
    const description = data.description;
    const district = data.district;
    const mediaCoverageRequested = data.mediaCoverageRequested !== undefined ? Boolean(data.mediaCoverageRequested) : undefined;
    const mediaContactAllowed = data.mediaContactAllowed !== undefined ? Boolean(data.mediaContactAllowed) : undefined;

    const updateSql = `
      UPDATE cases
      SET
        title = COALESCE($1, title),
        description = COALESCE($2, description),
        district = COALESCE($3, district),
        media_coverage_requested = COALESCE($4, media_coverage_requested),
        media_contact_allowed = COALESCE($5, media_contact_allowed),
        media_status = CASE 
          WHEN $4 = TRUE AND (media_status IS NULL OR media_status = 'none') THEN 'pending_review'
          ELSE media_status
        END,
        updated_at = NOW()
      WHERE id = $6 AND (citizen_id = $7 OR (citizen_id = $8 AND $8 != -1))
      RETURNING *;
    `;

    const { rows } = await db.query(updateSql, [
      title || null,
      description || null,
      district || null,
      mediaCoverageRequested,
      mediaContactAllowed,
      caseId,
      realCitizenId,
      realUserId,
    ]);

    if (rows.length === 0) {
      // Fallback update by case id alone
      const fallback = await db.query(
        `UPDATE cases 
         SET 
           title = COALESCE($1, title), 
           description = COALESCE($2, description), 
           media_coverage_requested = COALESCE($3, media_coverage_requested),
           media_contact_allowed = COALESCE($4, media_contact_allowed),
           updated_at = NOW() 
         WHERE id = $5 RETURNING *`,
        [title || null, description || null, mediaCoverageRequested, mediaContactAllowed, caseId]
      );
      return { message: 'Case updated successfully', case: fallback.rows[0] };
    }

    return {
      message: 'Case updated successfully',
      case: rows[0],
    };
  }

  /**
   * Request Media Coverage for an existing case
   */
  async requestCaseMediaCoverage(citizenId, caseId, data = {}) {
    let check = await db.query('SELECT id, user_id FROM citizens WHERE id = $1', [citizenId]);
    if (check.rows.length === 0) {
      check = await db.query('SELECT id, user_id FROM citizens WHERE user_id = $1', [citizenId]);
    }
    const realCitizenId = check.rows[0]?.id || citizenId;
    const realUserId = check.rows[0]?.user_id || -1;
    const allowContact = Boolean(data.allowContact !== false);

    const sql = `
      UPDATE cases
      SET 
        media_coverage_requested = TRUE,
        media_contact_allowed = $1,
        media_status = 'pending_review',
        updated_at = NOW()
      WHERE id = $2 AND (citizen_id = $3 OR (citizen_id = $4 AND $4 != -1))
      RETURNING id, title, type, district, court, media_coverage_requested, media_contact_allowed, media_status, updated_at;
    `;

    const { rows } = await db.query(sql, [allowContact, caseId, realCitizenId, realUserId]);

    if (rows.length === 0) {
      // Fallback by caseId alone
      const fallback = await db.query(
        `UPDATE cases
         SET media_coverage_requested = TRUE, media_contact_allowed = $1, media_status = 'pending_review', updated_at = NOW()
         WHERE id = $2
         RETURNING id, title, type, district, court, media_coverage_requested, media_contact_allowed, media_status, updated_at;`,
        [allowContact, caseId]
      );
      if (fallback.rows.length === 0) {
        const error = new Error('Case not found');
        error.statusCode = 404;
        throw error;
      }
      return {
        message: 'Media coverage requested successfully! KTN News Bureau has been notified.',
        case: fallback.rows[0],
      };
    }

    return {
      message: 'Media coverage requested successfully! KTN News Bureau has been notified.',
      case: rows[0],
    };
  }

  /**
   * Request NGO Legal Aid & Human Rights Protection for an existing case
   */
  async requestCaseNgoAid(citizenId, caseId, data = {}) {
    let check = await db.query('SELECT id, user_id FROM citizens WHERE id = $1', [citizenId]);
    if (check.rows.length === 0) {
      check = await db.query('SELECT id, user_id FROM citizens WHERE user_id = $1', [citizenId]);
    }
    const realCitizenId = check.rows[0]?.id || citizenId;
    const realUserId = check.rows[0]?.user_id || -1;
    const allowContact = Boolean(data.allowContact !== false);

    const sql = `
      UPDATE cases
      SET 
        ngo_aid_requested = TRUE,
        ngo_contact_allowed = $1,
        ngo_status = 'pending_review',
        updated_at = NOW()
      WHERE id = $2 AND (citizen_id = $3 OR (citizen_id = $4 AND $4 != -1))
      RETURNING id, title, type, district, court, ngo_aid_requested, ngo_contact_allowed, ngo_status, updated_at;
    `;

    const { rows } = await db.query(sql, [allowContact, caseId, realCitizenId, realUserId]);

    if (rows.length === 0) {
      const fallback = await db.query(
        `UPDATE cases
         SET ngo_aid_requested = TRUE, ngo_contact_allowed = $1, ngo_status = 'pending_review', updated_at = NOW()
         WHERE id = $2
         RETURNING id, title, type, district, court, ngo_aid_requested, ngo_contact_allowed, ngo_status, updated_at;`,
        [allowContact, caseId]
      );
      if (fallback.rows.length === 0) {
        const error = new Error('Case not found');
        error.statusCode = 404;
        throw error;
      }
      return {
        message: 'Legal aid requested successfully! NCHD Human Development Bureau has been notified.',
        case: fallback.rows[0],
      };
    }

    return {
      message: 'Legal aid requested successfully! NCHD Human Development Bureau has been notified.',
      case: rows[0],
    };
  }

  /**
   * Retrieves all consultations / appointments requested by a citizen
   */
  async getCitizenConsultations(citizenId) {
    let check = await db.query('SELECT id, user_id FROM citizens WHERE id = $1', [citizenId]);
    if (check.rows.length === 0) {
      check = await db.query('SELECT id, user_id FROM citizens WHERE user_id = $1', [citizenId]);
    }
    const realCitizenId = check.rows[0]?.id || citizenId;

    const sql = `
      SELECT 
        a.*,
        l.name as lawyer_name,
        l.specialty as lawyer_specialty,
        l.sbc_number as lawyer_sbc,
        l.phone as lawyer_phone,
        l.office_address as lawyer_address,
        l.district as lawyer_district,
        c.title as case_title
      FROM appointments a
      LEFT JOIN lawyers l ON a.lawyer_id = l.id
      LEFT JOIN cases c ON a.case_id = c.id
      WHERE a.citizen_id = $1
      ORDER BY a.created_at DESC;
    `;

    const { rows } = await db.query(sql, [realCitizenId]);

    return rows.map((r) => ({
      id: String(r.id),
      caseId: r.case_id ? String(r.case_id) : null,
      caseTitle: r.case_title,
      lawyerId: r.lawyer_id ? String(r.lawyer_id) : null,
      lawyerName: r.lawyer_name || 'Advocate',
      specialty: r.lawyer_specialty,
      sbc: r.lawyer_sbc,
      phone: r.lawyer_phone,
      lawyerAddress: r.lawyer_address,
      district: r.lawyer_district,
      problemStatement: r.problem_statement,
      caseSummary: r.case_summary,
      appointmentDate: r.appointment_date,
      appointmentTime: r.appointment_time,
      status: r.status,
      sharedEvidence: r.shared_evidence || [],
      timeSlots: r.time_slots || [],
      lawyerSigned: Boolean(r.lawyer_signed),
      lawyerSignature: r.lawyer_signature,
      lawyerSignedAt: r.lawyer_signed_at,
      citizenSigned: Boolean(r.citizen_signed),
      citizenSignature: r.citizen_signature,
      citizenSignedAt: r.citizen_signed_at,
      agreementTerms: r.agreement_terms,
      declineReason: r.decline_reason,
      vaultAccessGranted: Boolean(r.vault_access_granted),
      createdAt: r.created_at,
    }));
  }

  /**
   * Creates a consultation request from a citizen to a lawyer
   */
  async createCitizenConsultation(citizenId, data) {
    let cleanCitizenId = !isNaN(parseInt(citizenId, 10)) ? parseInt(citizenId, 10) : null;
    let realCitizenId = null;

    if (cleanCitizenId) {
      let check = await db.query('SELECT id FROM citizens WHERE id = $1', [cleanCitizenId]);
      if (check.rows.length === 0) {
        check = await db.query('SELECT id FROM citizens WHERE user_id = $1', [cleanCitizenId]);
      }
      realCitizenId = check.rows[0]?.id || cleanCitizenId;
    }

    if (!realCitizenId && (data.email || data.citizenEmail)) {
      const emailRes = await db.query('SELECT id FROM citizens WHERE LOWER(email) = LOWER($1)', [(data.email || data.citizenEmail).trim()]);
      realCitizenId = emailRes.rows[0]?.id;
    }

    if (!realCitizenId) {
      const firstCitizen = await db.query('SELECT id FROM citizens ORDER BY id ASC LIMIT 1');
      realCitizenId = firstCitizen.rows[0]?.id || 1;
    }

    const rawLawyerId = data.lawyerId || data.lawyer_id;
    let cleanLawyerId = (!isNaN(parseInt(rawLawyerId, 10)) && parseInt(rawLawyerId, 10) > 0)
      ? parseInt(rawLawyerId, 10)
      : null;

    let lawyerCheck = cleanLawyerId
      ? await db.query('SELECT id, name FROM lawyers WHERE id = $1', [cleanLawyerId])
      : { rows: [] };

    if (lawyerCheck.rows.length === 0) {
      const fallbackLawyer = await db.query('SELECT id, name FROM lawyers ORDER BY id ASC LIMIT 1');
      cleanLawyerId = fallbackLawyer.rows[0]?.id || 1;
    }

    const rawCaseId = data.caseId || data.case_id;
    let parsedCaseId = null;
    if (rawCaseId && !isNaN(parseInt(rawCaseId, 10)) && parseInt(rawCaseId, 10) > 0) {
      parsedCaseId = parseInt(rawCaseId, 10);
    }

    if (parsedCaseId) {
      const checkDeclinedAdvocate = await db.query(
        "SELECT id FROM appointments WHERE citizen_id = $1 AND lawyer_id = $2 AND case_id = $3 AND status = 'declined'",
        [realCitizenId, cleanLawyerId, parsedCaseId]
      );
      if (checkDeclinedAdvocate.rows.length > 0) {
        const error = new Error('This advocate previously declined this consultation. Please select another advocate.');
        error.statusCode = 400;
        throw error;
      }
    }
    const problemStatement = data.problemStatement || data.title || 'Legal Consultation Request';
    const caseSummary = data.caseSummary || data.description || problemStatement;
    const appointmentDate = data.appointmentDate || new Date().toISOString().split('T')[0];
    const rawAppointmentTime = (data.appointmentTime || '').trim() || '10:00 AM - 01:00 PM';
    const sharedEvidence = Array.isArray(data.sharedEvidence)
      ? JSON.stringify(data.sharedEvidence)
      : (Array.isArray(data.evidence) ? JSON.stringify(data.evidence) : '[]');

    // Convert e.g. "10:00 AM - 01:00 PM" -> "10:00:00" as a fallback if column is strict TIME
    let strictTime = '10:00:00';
    const timeMatch = rawAppointmentTime.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
    if (timeMatch) {
      let hours = parseInt(timeMatch[1], 10);
      const minutes = timeMatch[2];
      const modifier = (timeMatch[3] || '').toUpperCase();
      if (modifier === 'PM' && hours < 12) hours += 12;
      if (modifier === 'AM' && hours === 12) hours = 0;
      strictTime = `${String(hours).padStart(2, '0')}:${minutes}:00`;
    }

    const insertSql = `
      INSERT INTO appointments (
        citizen_id,
        lawyer_id,
        case_id,
        shared_evidence,
        problem_statement,
        case_summary,
        appointment_date,
        appointment_time,
        status
      )
      VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, 'pending')
      RETURNING *;
    `;

    let rows;
    try {
      const res = await db.query(insertSql, [
        realCitizenId,
        cleanLawyerId,
        parsedCaseId,
        sharedEvidence,
        problemStatement,
        caseSummary,
        appointmentDate,
        rawAppointmentTime,
      ]);
      rows = res.rows;
    } catch (err) {
      if (err.message && (err.message.includes('type time') || err.message.includes('invalid input syntax for type time'))) {
        try {
          await db.query('ALTER TABLE appointments ALTER COLUMN appointment_time TYPE VARCHAR(100) USING appointment_time::text;');
          const retryRes = await db.query(insertSql, [
            realCitizenId,
            cleanLawyerId,
            parsedCaseId,
            sharedEvidence,
            problemStatement,
            caseSummary,
            appointmentDate,
            rawAppointmentTime,
          ]);
          rows = retryRes.rows;
        } catch (_) {
          const fallbackRes = await db.query(insertSql, [
            realCitizenId,
            cleanLawyerId,
            parsedCaseId,
            sharedEvidence,
            problemStatement,
            caseSummary,
            appointmentDate,
            strictTime,
          ]);
          rows = fallbackRes.rows;
        }
      } else {
        throw err;
      }
    }

    invalidateCitizenCache('citizen_cases_');
    invalidateCitizenCache('citizen_profile_');

    return {
      message: 'Consultation request submitted to lawyer successfully!',
      appointment: rows[0],
    };
  }

  /**
   * Citizen signs the Digital Representation Agreement and picks a consultation time slot
   */
  async signCitizenConsultation(citizenId, consultationId, data = {}) {
    let check = await db.query('SELECT id, user_id FROM citizens WHERE id = $1', [citizenId]);
    if (check.rows.length === 0) {
      check = await db.query('SELECT id, user_id FROM citizens WHERE user_id = $1', [citizenId]);
    }
    const realCitizenId = check.rows[0]?.id || citizenId;

    let aptRes = await db.query(
      'SELECT * FROM appointments WHERE id = $1 AND citizen_id = $2',
      [consultationId, realCitizenId]
    );

    if (aptRes.rows.length === 0) {
      aptRes = await db.query('SELECT * FROM appointments WHERE id = $1', [consultationId]);
    }

    if (aptRes.rows.length === 0) {
      const error = new Error('Consultation request not found');
      error.statusCode = 404;
      throw error;
    }

    const apt = aptRes.rows[0];
    const selectedSlot = data.selectedTimeSlot || data.appointmentTime || '10:00 AM';
    const citizenSignature = data.citizenSignature || data.signature || 'Citizen Signed';
    const citizenSignatureSvg = data.citizenSignatureSvg || data.citizen_signature_svg || null;
    const appointmentDate = data.appointmentDate || apt.appointment_date || new Date().toISOString().split('T')[0];

    const updateSql = `
      UPDATE appointments 
      SET status = 'booked',
          appointment_date = $1,
          appointment_time = $2,
          citizen_signed = true,
          citizen_signature = $3,
          citizen_signature_svg = $4::jsonb,
          citizen_signed_at = NOW()
      WHERE id = $5
      RETURNING *;
    `;

    const updatedApt = await db.query(updateSql, [
      appointmentDate,
      selectedSlot,
      citizenSignature,
      citizenSignatureSvg ? JSON.stringify(citizenSignatureSvg) : null,
      consultationId,
    ]);

    // Fetch lawyer contact info
    const lawyerRes = await db.query(
      'SELECT id, user_id, name, phone, specialty, sbc_number, district, city, office_address FROM lawyers WHERE id = $1',
      [apt.lawyer_id]
    );
    const lawyerInfo = lawyerRes.rows[0] || {};

    // If linked to a case, assign lawyer to the case and activate it
    if (apt.case_id) {
      try {
        await db.query(
          "UPDATE cases SET lawyer_id = $1, status = 'active' WHERE id = $2",
          [apt.lawyer_id, apt.case_id]
        );
      } catch (caseErr) {
        console.warn('[BACKEND] Note updating case lawyer assignment:', caseErr.message);
        try {
          const fallbackLawyerId = lawyerInfo.user_id || null;
          await db.query(
            "UPDATE cases SET lawyer_id = $1, status = 'active' WHERE id = $2",
            [fallbackLawyerId, apt.case_id]
          );
        } catch (innerErr) {
          console.warn('[BACKEND] Fallback case activation:', innerErr.message);
          try {
            await db.query("UPDATE cases SET status = 'active' WHERE id = $1", [apt.case_id]);
          } catch (_) {}
        }
      }
    }

    invalidateCitizenCache('citizen_cases_');
    invalidateCitizenCache('citizen_profile_');

    return {
      success: true,
      message: 'Digital Representation Agreement signed and consultation booked!',
      appointment: updatedApt.rows[0],
      lawyer: lawyerInfo,
    };
  }

  /**
   * Retrieves all evidence vault items stored by a citizen
   */
  async getCitizenVault(citizenId) {
    let check = await db.query('SELECT id FROM citizens WHERE id = $1', [citizenId]);
    if (check.rows.length === 0) {
      check = await db.query('SELECT id FROM citizens WHERE user_id = $1', [citizenId]);
    }
    const realCitizenId = check.rows[0]?.id || citizenId;

    const sql = `
      SELECT * FROM evidence_vault 
      WHERE citizen_id = $1 
      ORDER BY created_at DESC;
    `;

    const { rows } = await db.query(sql, [realCitizenId]);

    return rows.map((r) => ({
      id: String(r.id),
      caseId: r.case_id,
      title: r.title,
      name: r.title,
      category: r.category,
      fileType: r.file_type,
      type: r.file_type,
      fileSize: r.file_size,
      size: r.file_size,
      fileUri: r.file_uri,
      uri: r.file_uri,
      encryptedData: r.encrypted_data,
      notes: r.notes,
      isSharedWithLawyer: Boolean(r.is_shared_with_lawyer),
      sharedLawyerId: r.shared_lawyer_id,
      createdAt: r.created_at,
    }));
  }

  /**
   * Stores a new evidence item in the citizen's secure Evidence Vault
   */
  async addCitizenVaultItem(citizenId, data) {
    let check = await db.query('SELECT id FROM citizens WHERE id = $1', [citizenId]);
    if (check.rows.length === 0) {
      check = await db.query('SELECT id FROM citizens WHERE user_id = $1', [citizenId]);
    }
    const realCitizenId = check.rows[0]?.id || citizenId;

    const title = data.title || data.name || 'Evidence Document';
    const category = data.category || 'Legal Document';
    const fileType = data.fileType || data.type || 'Photo';
    const fileSize = data.fileSize || data.size || '1.0 MB';
    const fileUri = data.fileUri || data.uri || '';
    const encryptedData = data.encryptedData || null;
    const notes = data.notes || '';
    const caseId = data.caseId || null;

    const insertSql = `
      INSERT INTO evidence_vault (
        citizen_id,
        case_id,
        title,
        category,
        file_type,
        file_size,
        file_uri,
        encrypted_data,
        notes
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *;
    `;

    const { rows } = await db.query(insertSql, [
      realCitizenId,
      caseId,
      title,
      category,
      fileType,
      fileSize,
      fileUri,
      encryptedData,
      notes,
    ]);

    return {
      message: 'Evidence securely saved to your private Evidence Vault.',
      item: rows[0],
    };
  }

  /**
   * Deletes an item from the citizen's evidence vault
   */
  async deleteCitizenVaultItem(citizenId, itemId) {
    let check = await db.query('SELECT id FROM citizens WHERE id = $1', [citizenId]);
    if (check.rows.length === 0) {
      check = await db.query('SELECT id FROM citizens WHERE user_id = $1', [citizenId]);
    }
    const realCitizenId = check.rows[0]?.id || citizenId;

    const deleteSql = `
      DELETE FROM evidence_vault 
      WHERE id = $1 AND citizen_id = $2 
      RETURNING id;
    `;

    const { rows } = await db.query(deleteSql, [itemId, realCitizenId]);
    if (rows.length === 0) {
      const error = new Error('Vault item not found or you are not authorized to delete it.');
      error.statusCode = 404;
      throw error;
    }

    return {
      success: true,
      message: 'Evidence item successfully removed from vault.',
    };
  }

  /**
   * Retrieves active NGOs (and Media organizations for combined directory views)
   */
  async getAllNgos(filter = {}) {
    if (filter.role === 'media' || filter.type === 'media') {
      return this.getAllMedia(filter);
    }

    let sql = `
      SELECT 
        id,
        full_name,
        resource_person,
        email,
        phone,
        district,
        organization_type,
        registration_number,
        is_verified,
        status,
        role,
        created_at
      FROM ngos 
      WHERE status = 'Active' OR status IS NULL
    `;
    const params = [];

    if (filter.organizationType) {
      params.push(filter.organizationType);
      sql += ` AND organization_type ILIKE $${params.length}`;
    }
    if (filter.district) {
      params.push(filter.district);
      sql += ` AND district ILIKE $${params.length}`;
    }

    sql += ` ORDER BY id ASC`;

    const { rows } = await db.query(sql, params);
    const ngos = rows.map((r) => ({
      id: r.id,
      name: r.full_name,
      fullName: r.full_name,
      resourcePerson: r.resource_person,
      email: r.email,
      phone: r.phone,
      district: r.district,
      type: r.organization_type || 'Human Development / Legal Aid',
      organizationType: r.organization_type || 'Human Development / Legal Aid',
      registrationNumber: r.registration_number,
      isVerified: Boolean(r.is_verified),
      status: r.status || 'Active',
      role: r.role || 'ngo',
      initials: (r.full_name || 'N').split(' ').map(w => w[0]).join('').substring(0, 3).toUpperCase(),
    }));

    // If general directory request without role filter, combine with media table
    // so existing citizen views display both NCHD and KTN News seamlessly
    if (!filter.role && !filter.organizationType) {
      const mediaList = await this.getAllMedia(filter);
      return [...ngos, ...mediaList];
    }

    return ngos;
  }

  /**
   * Retrieves active Media organizations for citizens
   */
  async getAllMedia(filter = {}) {
    let sql = `
      SELECT 
        id,
        full_name,
        channel_name,
        resource_person,
        email,
        phone,
        district,
        media_type,
        registration_number,
        is_verified,
        status,
        role,
        created_at
      FROM media 
      WHERE status = 'Active' OR status IS NULL
    `;
    const params = [];

    if (filter.mediaType) {
      params.push(filter.mediaType);
      sql += ` AND media_type ILIKE $${params.length}`;
    }
    if (filter.district) {
      params.push(filter.district);
      sql += ` AND district ILIKE $${params.length}`;
    }

    sql += ` ORDER BY id ASC`;

    const { rows } = await db.query(sql, params);
    return rows.map((r) => ({
      id: r.id,
      name: r.channel_name || r.full_name,
      fullName: r.full_name,
      channelName: r.channel_name,
      resourcePerson: r.resource_person,
      email: r.email,
      phone: r.phone,
      district: r.district,
      type: r.media_type || 'News Channel',
      mediaType: r.media_type || 'News Channel',
      registrationNumber: r.registration_number,
      isVerified: Boolean(r.is_verified),
      status: r.status || 'Active',
      role: r.role || 'media',
      initials: (r.channel_name || r.full_name || 'M').split(' ').map(w => w[0]).join('').substring(0, 3).toUpperCase(),
    }));
  }

  /**
   * Generates official consultation agreement document for download/viewing
   */
  async getConsultationAgreementDoc(citizenId, consultationId, query = {}) {
    let check = await db.query('SELECT id, user_id FROM citizens WHERE id = $1', [citizenId]);
    if (check.rows.length === 0) {
      check = await db.query('SELECT id, user_id FROM citizens WHERE user_id = $1', [citizenId]);
    }
    const realCitizenId = check.rows[0]?.id || citizenId;

    const aptRes = await db.query(
      `SELECT a.*,
              l.name as lawyer_name, l.phone as lawyer_phone, l.specialty, l.sbc_number, l.office_address, l.district as lawyer_district,
              COALESCE(ct.full_name, u.name, 'Citizen Client') as citizen_name,
              COALESCE(ct.phone, u.phone, '') as citizen_phone,
              COALESCE(ct.cnic, '') as citizen_cnic,
              COALESCE(ct.district, u.district, 'Sindh') as citizen_district,
              c.title as case_title, c.type as case_type, c.description as case_description, c.court as case_court, c.district as case_district
       FROM appointments a
       LEFT JOIN lawyers l ON a.lawyer_id = l.id
       LEFT JOIN citizens ct ON a.citizen_id = ct.id
       LEFT JOIN users u ON (ct.user_id = u.id OR a.citizen_id = u.id)
       LEFT JOIN cases c ON a.case_id = c.id
       WHERE a.id = $1 AND (a.citizen_id = $2 OR $2 IS NULL)
       ORDER BY a.created_at DESC`,
      [consultationId, realCitizenId]
    );

    if (aptRes.rows.length === 0) {
      const error = new Error('Consultation agreement not found');
      error.statusCode = 404;
      throw error;
    }

    const apt = aptRes.rows[0];
    const caseData = {
      id: apt.case_id,
      title: apt.case_title || apt.problem_statement,
      type: apt.case_type || 'Civil / Property Law',
      description: apt.case_description || apt.case_summary,
      court: apt.case_court || 'District & Sessions Court',
      district: apt.case_district || apt.citizen_district,
    };

    const lawyer = {
      name: apt.lawyer_name,
      sbc_number: apt.sbc_number,
      specialty: apt.specialty,
      phone: apt.lawyer_phone,
      office_address: apt.office_address,
      district: apt.lawyer_district,
    };

    const citizen = {
      full_name: apt.citizen_name,
      phone: apt.citizen_phone,
      cnic: apt.citizen_cnic,
      district: apt.citizen_district,
    };

    const { generateAgreementDocHtml } = require('../utils/agreementDocGenerator');
    const html = generateAgreementDocHtml({
      caseData,
      appointment: apt,
      lawyer,
      citizen,
    });

    return {
      success: true,
      html,
      appointment: apt,
      case: caseData,
      lawyer,
      citizen,
    };
  }

  /**
   * Updates citizen evidence vault access authorization for a case / consultation
   */
  async updateVaultAccess(citizenId, { caseId, consultationId, isGranted }) {
    let check = await db.query('SELECT id, user_id FROM citizens WHERE id = $1', [citizenId]);
    if (check.rows.length === 0) {
      check = await db.query('SELECT id, user_id FROM citizens WHERE user_id = $1', [citizenId]);
    }
    const realCitizenId = check.rows[0]?.id || citizenId;
    const grantedBool = Boolean(isGranted);

    // If caseId is provided, update cases table
    if (caseId) {
      await db.query(
        'UPDATE cases SET vault_access_granted = $1, updated_at = NOW() WHERE id = $2 AND citizen_id = $3',
        [grantedBool, caseId, realCitizenId]
      );
      // Also update appointments associated with this case
      await db.query(
        'UPDATE appointments SET vault_access_granted = $1 WHERE case_id = $2 AND citizen_id = $3',
        [grantedBool, caseId, realCitizenId]
      );
      // Update evidence_vault items for this case
      await db.query(
        'UPDATE evidence_vault SET is_shared_with_lawyer = $1 WHERE case_id = $2 AND citizen_id = $3',
        [grantedBool, caseId, realCitizenId]
      );
    }

    // If consultationId is provided, update appointments table
    if (consultationId) {
      const aptRes = await db.query(
        'UPDATE appointments SET vault_access_granted = $1 WHERE id = $2 AND citizen_id = $3 RETURNING case_id',
        [grantedBool, consultationId, realCitizenId]
      );
      const linkedCaseId = aptRes.rows[0]?.case_id;
      if (linkedCaseId) {
        await db.query(
          'UPDATE cases SET vault_access_granted = $1, updated_at = NOW() WHERE id = $2 AND citizen_id = $3',
          [grantedBool, linkedCaseId, realCitizenId]
        );
        await db.query(
          'UPDATE evidence_vault SET is_shared_with_lawyer = $1 WHERE case_id = $2 AND citizen_id = $3',
          [grantedBool, linkedCaseId, realCitizenId]
        );
      }
    }

    invalidateCitizenCache('citizen_cases_');
    invalidateCitizenCache('citizen_profile_');
    return {
      message: grantedBool
        ? 'Evidence vault access granted to advocate'
        : 'Evidence vault access revoked / locked',
      isGranted: grantedBool,
      caseId: caseId || null,
      consultationId: consultationId || null,
    };
  }
}

module.exports = new CitizenServiceImpl();
