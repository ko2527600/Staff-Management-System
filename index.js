const express = require("express");
const cors = require("cors");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const CryptoJS = require("crypto-js");
const sharp = require("sharp");
const DemandAnalysisEngine = require("./demand-analysis");
const { query, pool, getClient } = require("./database");
const { initializeSchema } = require("./init-postgres-schema");

// Create uploads directories if they don't exist
const uploadsDir = path.join(__dirname, 'frontend', 'uploads', 'profiles');
const documentsDir = path.join(__dirname, 'frontend', 'uploads', 'documents');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
if (!fs.existsSync(documentsDir)) {
  fs.mkdirSync(documentsDir, { recursive: true });
}

const app = express();
const PORT = process.env.PORT || 5000;

// Encryption configuration
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'hr-system-default-key-2024';
const ENCRYPTION_ALGORITHM = 'AES';

// Document encryption functions
function encryptFile(buffer, isConfidential = false) {
  if (!isConfidential) return buffer;

  try {
    const encrypted = CryptoJS.AES.encrypt(buffer.toString('base64'), ENCRYPTION_KEY).toString();
    return Buffer.from(encrypted, 'utf8');
  } catch (error) {
    console.error('Encryption error:', error);
    throw new Error('Failed to encrypt file');
  }
}

function decryptFile(encryptedBuffer, isConfidential = false) {
  if (!isConfidential) return encryptedBuffer;

  try {
    const encryptedString = encryptedBuffer.toString('utf8');
    const decrypted = CryptoJS.AES.decrypt(encryptedString, ENCRYPTION_KEY);
    const decryptedBase64 = decrypted.toString(CryptoJS.enc.Utf8);
    return Buffer.from(decryptedBase64, 'base64');
  } catch (error) {
    console.error('Decryption error:', error);
    throw new Error('Failed to decrypt file');
  }
}

// Document compression and optimization functions
async function optimizeDocument(filePath, mimeType) {
  try {
    const stats = fs.statSync(filePath);
    const originalSize = stats.size;

    if (mimeType.startsWith('image/') && originalSize > 100 * 1024) {
      const optimizedPath = filePath.replace(/(\.[^.]+)$/, '_optimized$1');

      await sharp(filePath)
        .resize(2048, 2048, {
          fit: 'inside',
          withoutEnlargement: true
        })
        .jpeg({
          quality: 85,
          progressive: true
        })
        .png({
          compressionLevel: 9
        })
        .toFile(optimizedPath);

      const optimizedStats = fs.statSync(optimizedPath);
      const compressionRatio = (originalSize - optimizedStats.size) / originalSize;

      if (compressionRatio > 0.2) {
        fs.unlinkSync(filePath);
        fs.renameSync(optimizedPath, filePath);
        return {
          optimized: true,
          originalSize,
          newSize: optimizedStats.size,
          compressionRatio: Math.round(compressionRatio * 100)
        };
      } else {
        fs.unlinkSync(optimizedPath);
      }
    }

    return {
      optimized: false,
      originalSize,
      newSize: originalSize,
      compressionRatio: 0
    };
  } catch (error) {
    console.error('Optimization error:', error);
    return {
      optimized: false,
      originalSize: fs.statSync(filePath).size,
      newSize: fs.statSync(filePath).size,
      compressionRatio: 0
    };
  }
}

// Document backup function
function createDocumentBackup(filePath, documentId) {
  try {
    const backupDir = path.join(__dirname, 'frontend', 'uploads', 'backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = path.join(backupDir, `doc_${documentId}_${timestamp}${path.extname(filePath)}`);

    fs.copyFileSync(filePath, backupPath);
    return backupPath;
  } catch (error) {
    console.error('Backup error:', error);
    return null;
  }
}

// =======================
// Middleware
// =======================
app.use(cors({
  origin: ['http://localhost:5500', 'http://127.0.0.1:5500', 'http://localhost:5000'],
  credentials: true
}));
app.use(express.json());
app.use(express.static('frontend'));

// Configure multer for profile photo uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const employeeId = req.params.id || 'temp';
    const timestamp = Date.now();
    const extension = path.extname(file.originalname);
    cb(null, `${employeeId}_${timestamp}${extension}`);
  }
});

const fileFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new Error('Only image files are allowed!'), false);
  }
};

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024
  }
});

// Configure multer for document uploads
const documentStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, documentsDir);
  },
  filename: function (req, file, cb) {
    const employeeId = req.params.id || 'temp';
    const timestamp = Date.now();
    const extension = path.extname(file.originalname);
    const sanitizedName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
    cb(null, `${employeeId}_${timestamp}_${sanitizedName}`);
  }
});

const documentFilter = (req, file, cb) => {
  const allowedTypes = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain',
    'image/jpeg',
    'image/png',
    'image/gif'
  ];

  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('File type not allowed. Please upload PDF, Word, Excel, text, or image files.'), false);
  }
};

const documentUpload = multer({
  storage: documentStorage,
  fileFilter: documentFilter,
  limits: {
    fileSize: 10 * 1024 * 1024
  }
});

const bulkDocumentUpload = multer({
  storage: documentStorage,
  fileFilter: documentFilter,
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 10
  }
});

// =======================
// Database setup
// =======================
initializeSchema().catch(console.error);
console.log("✅ PostgreSQL database connection established");

const demandAnalysis = new DemandAnalysisEngine(pool);

// =======================
// Routes (CRUD for Employees)
// =======================

// Backward compatibility route for old /users endpoint
app.get("/users", async (req, res) => {
  try {
    const queryText = `
      SELECT 
        e.*,
        d.name as department_name,
        c.name as company_name,
        CASE 
          WHEN e.first_name IS NOT NULL AND e.last_name IS NOT NULL 
          THEN e.first_name || ' ' || e.last_name 
          ELSE 'Unknown Employee' 
        END as name
      FROM employees e
      LEFT JOIN departments d ON e.department_id = d.id
      LEFT JOIN companies c ON e.company_id = c.id
      WHERE e.status = 'active'
      ORDER BY e.created_at DESC
    `;

    const result = await query(queryText, []);
    res.json(result.rows);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Backward compatibility for old POST /users
app.post("/users", async (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: "Name is required" });

  const nameParts = name.trim().split(' ');
  const first_name = nameParts[0];
  const last_name = nameParts.slice(1).join(' ') || '';

  try {
    const queryText = `
      INSERT INTO employees (company_id, first_name, last_name, status)
      VALUES ($1, $2, $3, $4)
      RETURNING id, first_name, last_name, 
        CASE 
          WHEN first_name IS NOT NULL AND last_name IS NOT NULL 
          THEN first_name || ' ' || last_name 
          ELSE 'Unknown Employee' 
        END as name
    `;

    const result = await query(queryText, [1, first_name, last_name, 'active']);
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Read (Get all employees with department info)
app.get("/employees", async (req, res) => {
  try {
    const queryText = `
      SELECT 
        e.*,
        d.name as department_name,
        c.name as company_name
      FROM employees e
      LEFT JOIN departments d ON e.department_id = d.id
      LEFT JOIN companies c ON e.company_id = c.id
      WHERE e.status = 'active'
      ORDER BY e.created_at DESC
    `;

    const result = await query(queryText, []);
    res.json(result.rows);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get single employee by ID
app.get("/employees/:id", async (req, res) => {
  try {
    const queryText = `
      SELECT 
        e.*,
        d.name as department_name,
        c.name as company_name
      FROM employees e
      LEFT JOIN departments d ON e.department_id = d.id
      LEFT JOIN companies c ON e.company_id = c.id
      WHERE e.id = $1
    `;

    const result = await query(queryText, [req.params.id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Employee not found" });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Create new employee
app.post("/employees", async (req, res) => {
  const {
    company_id = 1,
    department_id,
    employee_id,
    first_name,
    last_name,
    email,
    phone,
    mobile_phone,
    address,
    city,
    state,
    zip_code,
    position,
    hire_date,
    birth_date,
    salary,
    hourly_rate,
    max_hours_per_week,
    scheduling_priority,
    status = 'active',
    bio,
    emergency_contact_name,
    emergency_contact_phone,
    emergency_contact_relationship,
    skills,
    certifications,
    notes,
    role = 'employee'
  } = req.body;

  if (!first_name || !last_name) {
    return res.status(400).json({ error: "First name and last name are required" });
  }

  try {
    const queryText = `
      INSERT INTO employees (
        company_id, department_id, employee_id, first_name, last_name, email, phone, 
        mobile_phone, address, city, state, zip_code, position, hire_date, birth_date, 
        salary, hourly_rate, max_hours_per_week, scheduling_priority, status, bio, 
        emergency_contact_name, emergency_contact_phone, emergency_contact_relationship, 
        skills, certifications, notes, role
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, 
        $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28
      )
      RETURNING *
    `;

    const result = await query(queryText, [
      company_id, department_id, employee_id, first_name, last_name, email, phone,
      mobile_phone, address, city, state, zip_code, position, hire_date, birth_date,
      salary, hourly_rate, max_hours_per_week, scheduling_priority, status, bio,
      emergency_contact_name, emergency_contact_phone, emergency_contact_relationship,
      skills, certifications, notes, role
    ]);

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Update employee
app.put("/employees/:id", async (req, res) => {
  const employeeId = req.params.id;
  const updates = req.body;

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: "No fields to update" });
  }

  try {
    const setClause = Object.keys(updates)
      .map((key, index) => `${key} = $${index + 2}`)
      .join(', ');

    const queryText = `
      UPDATE employees 
      SET ${setClause}, updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING *
    `;

    const values = [employeeId, ...Object.values(updates)];
    const result = await query(queryText, values);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Employee not found" });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Delete employee (soft delete)
app.delete("/employees/:id", async (req, res) => {
  try {
    const queryText = `
      UPDATE employees 
      SET status = 'inactive', updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING id, first_name, last_name
    `;

    const result = await query(queryText, [req.params.id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Employee not found" });
    }

    res.json({ message: "Employee deactivated successfully", employee: result.rows[0] });
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// =======================
// Department Routes
// =======================

// Get all departments
app.get("/departments", async (req, res) => {
  try {
    const queryText = `
      SELECT 
        d.*,
        c.name as company_name,
        e.first_name || ' ' || e.last_name as head_employee_name,
        COUNT(emp.id) as employee_count
      FROM departments d
      LEFT JOIN companies c ON d.company_id = c.id
      LEFT JOIN employees e ON d.head_employee_id = e.id
      LEFT JOIN employees emp ON d.id = emp.department_id AND emp.status = 'active'
      WHERE d.status = 'active'
      GROUP BY d.id, c.name, e.first_name, e.last_name
      ORDER BY d.created_at DESC
    `;

    const result = await query(queryText, []);
    res.json(result.rows);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get single department
app.get("/departments/:id", async (req, res) => {
  try {
    const queryText = `
      SELECT 
        d.*,
        c.name as company_name,
        e.first_name || ' ' || e.last_name as head_employee_name
      FROM departments d
      LEFT JOIN companies c ON d.company_id = c.id
      LEFT JOIN employees e ON d.head_employee_id = e.id
      WHERE d.id = $1
    `;

    const result = await query(queryText, [req.params.id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Department not found" });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Create new department
app.post("/departments", async (req, res) => {
  const {
    company_id = 1,
    name,
    description,
    location,
    phone,
    email,
    head_employee_id,
    budget,
    goals,
    target_labor_percentage,
    peak_hours_start,
    peak_hours_end,
    status = 'active'
  } = req.body;

  if (!name) {
    return res.status(400).json({ error: "Department name is required" });
  }

  try {
    const queryText = `
      INSERT INTO departments (
        company_id, name, description, location, phone, email, head_employee_id, budget, goals,
        target_labor_percentage, peak_hours_start, peak_hours_end, status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING *
    `;

    const result = await query(queryText, [
      company_id, name, description, location, phone, email, head_employee_id, budget, goals,
      target_labor_percentage, peak_hours_start, peak_hours_end, status
    ]);

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Update department
app.put("/departments/:id", async (req, res) => {
  const departmentId = req.params.id;
  const updates = req.body;

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: "No fields to update" });
  }

  try {
    const setClause = Object.keys(updates)
      .map((key, index) => `${key} = $${index + 2}`)
      .join(', ');

    const queryText = `
      UPDATE departments 
      SET ${setClause}, updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING *
    `;

    const values = [departmentId, ...Object.values(updates)];
    const result = await query(queryText, values);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Department not found" });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get department employees
app.get("/departments/:id/employees", async (req, res) => {
  try {
    const queryText = `
      SELECT 
        e.*,
        d.name as department_name
      FROM employees e
      LEFT JOIN departments d ON e.department_id = d.id
      WHERE e.department_id = $1 AND e.status = 'active'
      ORDER BY e.first_name, e.last_name
    `;

    const result = await query(queryText, [req.params.id]);
    res.json(result.rows);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get weekly schedules
app.get("/api/schedules/week/:date", async (req, res) => {
  try {
    const { date } = req.params;
    const { departmentId } = req.query;
    
    let queryText = `
      SELECT 
        s.*,
        d.name as department_name,
        sa.id as assignment_id,
        sa.employee_id,
        sa.shift_date,
        sa.start_time,
        sa.end_time,
        sa.position,
        e.first_name || ' ' || e.last_name as employee_name
      FROM schedules s
      LEFT JOIN departments d ON s.department_id = d.id
      LEFT JOIN shift_assignments sa ON s.id = sa.schedule_id
      LEFT JOIN employees e ON sa.employee_id = e.id
      WHERE s.week_start_date <= $1 AND s.week_end_date >= $1
    `;
    
    const params = [date];
    
    if (departmentId) {
      queryText += ` AND s.department_id = $2`;
      params.push(departmentId);
    }
    
    queryText += ` ORDER BY sa.shift_date, sa.start_time`;

    const result = await query(queryText, params);
    res.json(result.rows);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get demand analysis
app.get("/api/demand/analysis/:departmentId", async (req, res) => {
  try {
    const { departmentId } = req.params;
    const { days_back = 30 } = req.query;
    
    const analysis = await demandAnalysis.analyzeDemand(parseInt(departmentId), parseInt(days_back));
    res.json(analysis);
  } catch (err) {
    console.error('Demand analysis error:', err);
    res.status(500).json({ error: err.message });
  }
});

// =======================
// File Upload Routes
// =======================

// Upload profile photo
app.post("/employees/:id/photo", upload.single('photo'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No photo file uploaded" });
  }

  const employeeId = req.params.id;
  const photoPath = `/uploads/profiles/${req.file.filename}`;

  try {
    const queryText = `
      UPDATE employees 
      SET profile_photo = $1, updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING id, first_name, last_name, profile_photo
    `;

    const result = await query(queryText, [photoPath, employeeId]);

    if (result.rows.length === 0) {
      fs.unlinkSync(req.file.path);
      return res.status(404).json({ error: "Employee not found" });
    }

    res.json({
      message: "Profile photo uploaded successfully",
      employee: result.rows[0]
    });
  } catch (err) {
    fs.unlinkSync(req.file.path);
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Server startup moved to end of file

// =======================
// Document Management Routes
// =======================

// Get document categories
app.get("/document-categories", async (req, res) => {
  try {
    const queryText = `
      SELECT id, name, description, retention_period_months, is_confidential
      FROM document_categories
      ORDER BY name ASC
    `;

    const result = await query(queryText, []);
    res.json(result.rows);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Search documents
app.get("/documents/search", async (req, res) => {
  try {
    const { limit = 10, employee_id, document_type } = req.query;

    let queryText = `
      SELECT 
        ed.*,
        e.first_name || ' ' || e.last_name as employee_name,
        dc.name as category_name
      FROM employee_documents ed
      LEFT JOIN employees e ON ed.employee_id = e.id
      LEFT JOIN document_categories dc ON ed.document_type = dc.name
      WHERE ed.is_current_version = true
    `;

    const params = [];
    let paramCount = 1;

    if (employee_id) {
      queryText += ` AND ed.employee_id = $${paramCount}`;
      params.push(employee_id);
      paramCount++;
    }

    if (document_type) {
      queryText += ` AND ed.document_type = $${paramCount}`;
      params.push(document_type);
      paramCount++;
    }

    queryText += ` ORDER BY ed.created_at DESC LIMIT $${paramCount}`;
    params.push(limit);

    const result = await query(queryText, params);
    res.json(result.rows);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get all documents
app.get("/documents", async (req, res) => {
  try {
    const queryText = `
      SELECT 
        ed.*,
        e.first_name || ' ' || e.last_name as employee_name,
        dc.name as category_name
      FROM employee_documents ed
      LEFT JOIN employees e ON ed.employee_id = e.id
      LEFT JOIN document_categories dc ON ed.document_type = dc.name
      WHERE ed.is_current_version = true
      ORDER BY ed.created_at DESC
    `;

    const result = await query(queryText, []);
    res.json(result.rows);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Upload document
app.post("/employees/:id/documents", documentUpload.single('document'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No document file uploaded" });
  }

  const employeeId = req.params.id;
  const { document_name, document_type, is_confidential = false } = req.body;
  const filePath = `/uploads/documents/${req.file.filename}`;

  try {
    const queryText = `
      INSERT INTO employee_documents (
        employee_id, document_name, document_type, file_path, 
        file_size, mime_type, is_confidential, uploaded_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `;

    const result = await query(queryText, [
      employeeId,
      document_name || req.file.originalname,
      document_type || 'General',
      filePath,
      req.file.size,
      req.file.mimetype,
      is_confidential === 'true',
      employeeId
    ]);

    res.json({
      message: "Document uploaded successfully",
      document: result.rows[0]
    });
  } catch (err) {
    fs.unlinkSync(req.file.path);
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// =======================
// Dashboard Data Routes
// =======================

// Dashboard stats
app.get("/dashboard/stats", async (req, res) => {
  try {
    const stats = {};

    // Total employees
    const employeeResult = await query(
      "SELECT COUNT(*) as count FROM employees WHERE status = 'active'",
      []
    );
    stats.totalEmployees = parseInt(employeeResult.rows[0].count);

    // Total departments
    const deptResult = await query(
      "SELECT COUNT(*) as count FROM departments WHERE status = 'active'",
      []
    );
    stats.totalDepartments = parseInt(deptResult.rows[0].count);

    // Pending time off requests
    const timeOffResult = await query(
      "SELECT COUNT(*) as count FROM time_off_requests WHERE status = 'pending'",
      []
    );
    stats.pendingTimeOff = parseInt(timeOffResult.rows[0].count);

    // Recent documents
    const docsResult = await query(
      "SELECT COUNT(*) as count FROM employee_documents WHERE created_at >= NOW() - INTERVAL '30 days'",
      []
    );
    stats.recentDocuments = parseInt(docsResult.rows[0].count);

    res.json(stats);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// =======================
// Time Off Routes
// =======================

// Get time off requests
app.get("/time-off", async (req, res) => {
  try {
    const queryText = `
      SELECT 
        tor.*,
        e.first_name || ' ' || e.last_name as employee_name,
        approver.first_name || ' ' || approver.last_name as approver_name
      FROM time_off_requests tor
      LEFT JOIN employees e ON tor.employee_id = e.id
      LEFT JOIN employees approver ON tor.approved_by = approver.id
      ORDER BY tor.created_at DESC
    `;

    const result = await query(queryText, []);
    res.json(result.rows);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Create time off request
app.post("/time-off", async (req, res) => {
  const { employee_id, start_date, end_date, type, reason } = req.body;

  if (!employee_id || !start_date || !end_date) {
    return res.status(400).json({ error: "Employee ID, start date, and end date are required" });
  }

  try {
    const queryText = `
      INSERT INTO time_off_requests (employee_id, start_date, end_date, type, reason)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `;

    const result = await query(queryText, [employee_id, start_date, end_date, type || 'vacation', reason]);
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// =======================
// Training Routes
// =======================

// Get training records
app.get("/training", async (req, res) => {
  try {
    const queryText = `
      SELECT 
        tr.*,
        e.first_name || ' ' || e.last_name as employee_name,
        assigned.first_name || ' ' || assigned.last_name as assigned_by_name
      FROM training_records tr
      LEFT JOIN employees e ON tr.employee_id = e.id
      LEFT JOIN employees assigned ON tr.assigned_by = assigned.id
      ORDER BY tr.created_at DESC
    `;

    const result = await query(queryText, []);
    res.json(result.rows);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Create training record
app.post("/training", async (req, res) => {
  const {
    employee_id, training_name, training_type, provider,
    start_date, completion_date, expiration_date, status, assigned_by
  } = req.body;

  if (!employee_id || !training_name) {
    return res.status(400).json({ error: "Employee ID and training name are required" });
  }

  try {
    const queryText = `
      INSERT INTO training_records (
        employee_id, training_name, training_type, provider, 
        start_date, completion_date, expiration_date, status, assigned_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `;

    const result = await query(queryText, [
      employee_id, training_name, training_type, provider,
      start_date, completion_date, expiration_date, status || 'assigned', assigned_by
    ]);

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// =======================
// Performance Routes
// =======================

// Get performance reviews
app.get("/performance", async (req, res) => {
  try {
    const queryText = `
      SELECT 
        pr.*,
        e.first_name || ' ' || e.last_name as employee_name,
        reviewer.first_name || ' ' || reviewer.last_name as reviewer_name
      FROM performance_reviews pr
      LEFT JOIN employees e ON pr.employee_id = e.id
      LEFT JOIN employees reviewer ON pr.reviewer_id = reviewer.id
      ORDER BY pr.created_at DESC
    `;

    const result = await query(queryText, []);
    res.json(result.rows);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Create performance review
app.post("/performance", async (req, res) => {
  const {
    employee_id, reviewer_id, review_period_start, review_period_end,
    review_type, overall_rating, goals_achievement, strengths,
    areas_for_improvement, development_plan, manager_comments, due_date
  } = req.body;

  if (!employee_id || !reviewer_id || !review_period_start || !review_period_end) {
    return res.status(400).json({ error: "Employee ID, reviewer ID, and review period are required" });
  }

  try {
    const queryText = `
      INSERT INTO performance_reviews (
        employee_id, reviewer_id, review_period_start, review_period_end,
        review_type, overall_rating, goals_achievement, strengths,
        areas_for_improvement, development_plan, manager_comments, due_date
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING *
    `;

    const result = await query(queryText, [
      employee_id, reviewer_id, review_period_start, review_period_end,
      review_type || 'annual', overall_rating, goals_achievement, strengths,
      areas_for_improvement, development_plan, manager_comments, due_date
    ]);

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// =======================
// Compliance Routes
// =======================

// Get compliance tracking
app.get("/compliance", async (req, res) => {
  try {
    const queryText = `
      SELECT 
        ct.*,
        e.first_name || ' ' || e.last_name as employee_name
      FROM compliance_tracking ct
      LEFT JOIN employees e ON ct.employee_id = e.id
      ORDER BY ct.due_date ASC, ct.created_at DESC
    `;

    const result = await query(queryText, []);
    res.json(result.rows);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Create compliance record
app.post("/compliance", async (req, res) => {
  const {
    employee_id, compliance_type, requirement_name,
    due_date, completion_date, status, notes
  } = req.body;

  if (!compliance_type || !requirement_name) {
    return res.status(400).json({ error: "Compliance type and requirement name are required" });
  }

  try {
    const queryText = `
      INSERT INTO compliance_tracking (
        employee_id, compliance_type, requirement_name, 
        due_date, completion_date, status, notes
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `;

    const result = await query(queryText, [
      employee_id, compliance_type, requirement_name,
      due_date, completion_date, status || 'pending', notes
    ]);

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// =======================
// Onboarding Routes
// =======================

// Get onboarding checklists
app.get("/onboarding", async (req, res) => {
  try {
    const { employee_id } = req.query;

    let queryText = `
      SELECT 
        oc.*,
        e.first_name || ' ' || e.last_name as employee_name,
        completed.first_name || ' ' || completed.last_name as completed_by_name
      FROM onboarding_checklists oc
      LEFT JOIN employees e ON oc.employee_id = e.id
      LEFT JOIN employees completed ON oc.completed_by = completed.id
    `;

    const params = [];
    if (employee_id) {
      queryText += ` WHERE oc.employee_id = $1`;
      params.push(employee_id);
    }

    queryText += ` ORDER BY oc.due_date ASC, oc.created_at DESC`;

    const result = await query(queryText, params);
    res.json(result.rows);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Create onboarding task
app.post("/onboarding", async (req, res) => {
  const {
    employee_id, task_name, task_description, task_category,
    is_required, due_date, notes
  } = req.body;

  if (!employee_id || !task_name) {
    return res.status(400).json({ error: "Employee ID and task name are required" });
  }

  try {
    const queryText = `
      INSERT INTO onboarding_checklists (
        employee_id, task_name, task_description, task_category,
        is_required, due_date, notes
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `;

    const result = await query(queryText, [
      employee_id, task_name, task_description, task_category,
      is_required !== false, due_date, notes
    ]);

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// =======================
// Offboarding Routes
// =======================

// Get offboarding checklists
app.get("/offboarding", async (req, res) => {
  try {
    const { employee_id } = req.query;

    let queryText = `
      SELECT 
        oc.*,
        e.first_name || ' ' || e.last_name as employee_name,
        completed.first_name || ' ' || completed.last_name as completed_by_name
      FROM offboarding_checklists oc
      LEFT JOIN employees e ON oc.employee_id = e.id
      LEFT JOIN employees completed ON oc.completed_by = completed.id
    `;

    const params = [];
    if (employee_id) {
      queryText += ` WHERE oc.employee_id = $1`;
      params.push(employee_id);
    }

    queryText += ` ORDER BY oc.due_date ASC, oc.created_at DESC`;

    const result = await query(queryText, params);
    res.json(result.rows);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Create offboarding task
app.post("/offboarding", async (req, res) => {
  const {
    employee_id, task_name, task_description, task_category,
    is_required, due_date, notes
  } = req.body;

  if (!employee_id || !task_name) {
    return res.status(400).json({ error: "Employee ID and task name are required" });
  }

  try {
    const queryText = `
      INSERT INTO offboarding_checklists (
        employee_id, task_name, task_description, task_category,
        is_required, due_date, notes
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `;

    const result = await query(queryText, [
      employee_id, task_name, task_description, task_category,
      is_required !== false, due_date, notes
    ]);

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// =======================
// Scheduling Routes
// =======================

// Get schedules
app.get("/schedules", async (req, res) => {
  try {
    const queryText = `
      SELECT 
        s.*,
        d.name as department_name,
        COUNT(sa.id) as shift_count
      FROM schedules s
      LEFT JOIN departments d ON s.department_id = d.id
      LEFT JOIN shift_assignments sa ON s.id = sa.schedule_id
      GROUP BY s.id, d.name
      ORDER BY s.week_start_date DESC
    `;

    const result = await query(queryText, []);
    res.json(result.rows);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get employee availability
app.get("/availability", async (req, res) => {
  try {
    const { employee_id } = req.query;

    let queryText = `
      SELECT 
        ea.*,
        e.first_name || ' ' || e.last_name as employee_name
      FROM employee_availability ea
      LEFT JOIN employees e ON ea.employee_id = e.id
    `;

    const params = [];
    if (employee_id) {
      queryText += ` WHERE ea.employee_id = $1`;
      params.push(employee_id);
    }

    queryText += ` ORDER BY ea.day_of_week ASC`;

    const result = await query(queryText, params);
    res.json(result.rows);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// =======================
// User Routes
// =======================

// Get current user (fallback for HR dashboard)
app.get("/current-user", async (req, res) => {
  try {
    // For now, return a default admin user
    // In a real app, this would be based on authentication
    const defaultUser = {
      id: 1,
      first_name: 'System',
      last_name: 'Administrator',
      email: 'admin@company.com',
      role: 'admin'
    };
    
    res.json(defaultUser);
  } catch (err) {
    console.error('Error getting current user:', err);
    res.status(500).json({ error: err.message });
  }
});

// =======================
// HR Dashboard Routes
// =======================

// Get HR metrics for dashboard
app.get("/api/hr/metrics", async (req, res) => {
  try {
    const metrics = {};

    // Total employees
    const employeeResult = await query(
      "SELECT COUNT(*) as count FROM employees WHERE status = 'active'",
      []
    );
    metrics.totalEmployees = parseInt(employeeResult.rows[0].count);

    // Onboarding employees
    const onboardingResult = await query(
      "SELECT COUNT(*) as count FROM employees WHERE onboarding_status IN ('not_started', 'in_progress')",
      []
    );
    metrics.onboardingEmployees = parseInt(onboardingResult.rows[0].count);

    // Employees with data consent
    const consentResult = await query(
      "SELECT COUNT(*) as count FROM employees WHERE data_consent_given = true",
      []
    );
    metrics.consentGiven = parseInt(consentResult.rows[0].count);

    // Employees on probation (hired in last 90 days)
    const probationResult = await query(
      "SELECT COUNT(*) as count FROM employees WHERE hire_date >= NOW() - INTERVAL '90 days' AND status = 'active'",
      []
    );
    metrics.probationEmployees = parseInt(probationResult.rows[0].count);

    // Pending actions (onboarding + missing consent)
    metrics.pendingActions = metrics.onboardingEmployees + (metrics.totalEmployees - metrics.consentGiven);

    // Completed tasks this month (from employee history)
    const completedResult = await query(
      "SELECT COUNT(*) as count FROM employee_history WHERE created_at >= DATE_TRUNC('month', NOW())",
      []
    );
    metrics.completedTasks = parseInt(completedResult.rows[0].count);

    // Missing documents estimate
    metrics.missingDocuments = Math.floor(metrics.totalEmployees * 0.1);

    res.json(metrics);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get employee history
app.get("/employees/:id/history", async (req, res) => {
  try {
    const employeeId = req.params.id;
    
    const queryText = `
      SELECT 
        eh.*,
        changed_by.first_name || ' ' || changed_by.last_name as changed_by_name
      FROM employee_history eh
      LEFT JOIN employees changed_by ON eh.changed_by = changed_by.id
      WHERE eh.employee_id = $1
      ORDER BY eh.created_at DESC
      LIMIT 50
    `;

    const result = await query(queryText, [employeeId]);
    res.json(result.rows);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Add employee history record
app.post("/employees/:id/history", async (req, res) => {
  try {
    const employeeId = req.params.id;
    const { change_type, previous_value, new_value, reason, effective_date, changed_by } = req.body;

    if (!change_type) {
      return res.status(400).json({ error: "Change type is required" });
    }

    const queryText = `
      INSERT INTO employee_history (
        employee_id, change_type, previous_value, new_value, 
        reason, effective_date, changed_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `;

    const result = await query(queryText, [
      employeeId, change_type, previous_value, new_value,
      reason, effective_date || new Date().toISOString().split('T')[0], changed_by
    ]);

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Update employee data consent
app.post("/employees/:id/data-consent", async (req, res) => {
  try {
    const employeeId = req.params.id;
    const { consent_given, consent_date } = req.body;

    const queryText = `
      UPDATE employees 
      SET data_consent_given = $1, data_consent_date = $2
      WHERE id = $3
      RETURNING *
    `;

    const result = await query(queryText, [
      consent_given, 
      consent_date || new Date().toISOString().split('T')[0], 
      employeeId
    ]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Employee not found" });
    }

    // Add history record for this change
    await query(`
      INSERT INTO employee_history (
        employee_id, change_type, previous_value, new_value, 
        reason, effective_date, changed_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `, [
      employeeId, 
      'data_consent_change',
      result.rows[0].data_consent_given ? 'false' : 'true',
      consent_given.toString(),
      'Data consent status updated',
      consent_date || new Date().toISOString().split('T')[0],
      1 // System user
    ]);

    res.json({
      message: "Data consent updated successfully",
      employee: result.rows[0]
    });
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get employee availability
app.get("/api/employees/:id/availability", async (req, res) => {
  try {
    const employeeId = req.params.id;
    
    const queryText = `
      SELECT * FROM employee_availability 
      WHERE employee_id = $1 
      ORDER BY day_of_week ASC
    `;

    const result = await query(queryText, [employeeId]);
    res.json(result.rows);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Set employee availability
app.post("/api/employees/:id/availability", async (req, res) => {
  try {
    const employeeId = req.params.id;
    const { day_of_week, start_time, end_time, is_available, max_hours_per_week } = req.body;

    // First, delete existing availability for this employee and day
    await query(
      "DELETE FROM employee_availability WHERE employee_id = $1 AND day_of_week = $2",
      [employeeId, day_of_week]
    );

    // Insert new availability
    const queryText = `
      INSERT INTO employee_availability (
        employee_id, day_of_week, start_time, end_time, 
        is_available, max_hours_per_week
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `;

    const result = await query(queryText, [
      employeeId, day_of_week, start_time, end_time,
      is_available !== false, max_hours_per_week || 40
    ]);

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get employee documents
app.get("/employees/:id/documents", async (req, res) => {
  try {
    const employeeId = req.params.id;
    
    const queryText = `
      SELECT 
        ed.*,
        dc.name as category_name
      FROM employee_documents ed
      LEFT JOIN document_categories dc ON ed.document_type = dc.name
      WHERE ed.employee_id = $1 AND ed.is_current_version = true
      ORDER BY ed.created_at DESC
    `;

    const result = await query(queryText, [employeeId]);
    res.json(result.rows);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// =======================
// Reports Routes
// =======================

// Get reports data
app.get("/reports", async (req, res) => {
  try {
    const reports = {};

    // Employee count by department
    const deptStats = await query(`
      SELECT 
        d.name as department_name,
        COUNT(e.id) as employee_count
      FROM departments d
      LEFT JOIN employees e ON d.id = e.department_id AND e.status = 'active'
      WHERE d.status = 'active'
      GROUP BY d.id, d.name
      ORDER BY employee_count DESC
    `, []);
    reports.departmentStats = deptStats.rows;

    // Training completion rates
    const trainingStats = await query(`
      SELECT 
        training_type,
        COUNT(*) as total,
        COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed
      FROM training_records
      GROUP BY training_type
    `, []);
    reports.trainingStats = trainingStats.rows;

    // Time off summary
    const timeOffStats = await query(`
      SELECT 
        type,
        status,
        COUNT(*) as count
      FROM time_off_requests
      WHERE created_at >= NOW() - INTERVAL '12 months'
      GROUP BY type, status
    `, []);
    reports.timeOffStats = timeOffStats.rows;

    res.json(reports);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// =======================
// Server Start
// =======================

app.listen(PORT, () => {
  console.log(`🚀 HR Management Server running on port ${PORT}`);
  console.log(`📊 Frontend available at http://localhost:${PORT}`);
  console.log(`🔗 API endpoints available at http://localhost:${PORT}/employees`);
  console.log(`🔧 HR Dashboard endpoints: /api/hr/metrics, /employees/:id/history, /current-user`);
});