const { query } = require('./database');

async function initializeSchema() {
  try {
    console.log('🔄 Initializing PostgreSQL schema...');

    // Companies table (multi-tenant support)
    await query(`CREATE TABLE IF NOT EXISTS companies (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      address TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    // Departments table
    await query(`CREATE TABLE IF NOT EXISTS departments (
      id SERIAL PRIMARY KEY,
      company_id INTEGER REFERENCES companies(id),
      name TEXT NOT NULL,
      description TEXT,
      location TEXT,
      head_employee_id INTEGER,
      budget DECIMAL(10,2),
      goals TEXT,
      target_labor_percentage DECIMAL(5,2) DEFAULT 25.00,
      peak_hours_start TIME DEFAULT '10:00',
      peak_hours_end TIME DEFAULT '18:00',
      status VARCHAR(20) DEFAULT 'active',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    // Add location column if it doesn't exist (migration)
    await query(`ALTER TABLE departments ADD COLUMN IF NOT EXISTS location TEXT`);

    // Employees table (enhanced with full profile support)
    await query(`CREATE TABLE IF NOT EXISTS employees (
      id SERIAL PRIMARY KEY,
      company_id INTEGER REFERENCES companies(id),
      department_id INTEGER REFERENCES departments(id),
      employee_id TEXT UNIQUE,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      mobile_phone TEXT,
      address TEXT,
      city TEXT,
      state TEXT,
      zip_code TEXT,
      position TEXT,
      hire_date DATE,
      birth_date DATE,
      salary DECIMAL(10,2),
      hourly_rate DECIMAL(8,2) DEFAULT 15.00,
      max_hours_per_week INTEGER DEFAULT 40,
      scheduling_priority INTEGER DEFAULT 1,
      status TEXT DEFAULT 'active',
      profile_photo TEXT,
      bio TEXT,
      emergency_contact_name TEXT,
      emergency_contact_phone TEXT,
      emergency_contact_relationship TEXT,
      skills TEXT,
      certifications TEXT,
      notes TEXT,
      role VARCHAR(50) DEFAULT 'employee',
      last_accessed_at TIMESTAMP,
      data_consent_given BOOLEAN DEFAULT FALSE,
      data_consent_date TIMESTAMP,
      onboarding_status VARCHAR(50) DEFAULT 'not_started',
      offboarding_status VARCHAR(50),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    // Add foreign key constraint for department head after employees table is created
    await query(`ALTER TABLE departments 
      ADD CONSTRAINT fk_departments_head_employee 
      FOREIGN KEY (head_employee_id) REFERENCES employees(id)`).catch(() => {
      // Ignore if constraint already exists
    });

    // System users table for authentication and tracking changes
    await query(`CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(50) UNIQUE NOT NULL,
      email VARCHAR(255) UNIQUE NOT NULL,
      first_name VARCHAR(100) NOT NULL,
      last_name VARCHAR(100) NOT NULL,
      role VARCHAR(20) DEFAULT 'user',
      company_id INTEGER REFERENCES companies(id),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      is_active BOOLEAN DEFAULT TRUE
    )`);

    // Employee notifications table
    await query(`CREATE TABLE IF NOT EXISTS employee_notifications (
      id SERIAL PRIMARY KEY,
      employee_id INTEGER NOT NULL REFERENCES employees(id),
      type VARCHAR(50) NOT NULL,
      message TEXT NOT NULL,
      is_read BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    // Employee history tracking
    await query(`CREATE TABLE IF NOT EXISTS employee_history (
      id SERIAL PRIMARY KEY,
      employee_id INTEGER NOT NULL REFERENCES employees(id),
      change_type VARCHAR(50) NOT NULL,
      previous_value TEXT,
      new_value TEXT,
      effective_date DATE NOT NULL,
      reason TEXT,
      changed_by INTEGER REFERENCES users(id),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    // Document management for employee files
    await query(`CREATE TABLE IF NOT EXISTS employee_documents (
      id SERIAL PRIMARY KEY,
      employee_id INTEGER NOT NULL REFERENCES employees(id),
      document_name VARCHAR(255) NOT NULL,
      document_type VARCHAR(100) NOT NULL,
      file_path TEXT NOT NULL,
      file_size INTEGER,
      mime_type VARCHAR(100),
      version INTEGER DEFAULT 1,
      parent_document_id INTEGER REFERENCES employee_documents(id),
      is_current_version BOOLEAN DEFAULT TRUE,
      version_notes TEXT,
      expiration_date DATE,
      is_confidential BOOLEAN DEFAULT FALSE,
      uploaded_by INTEGER REFERENCES employees(id),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    // Document categories
    await query(`CREATE TABLE IF NOT EXISTS document_categories (
      id SERIAL PRIMARY KEY,
      name VARCHAR(100) NOT NULL UNIQUE,
      description TEXT,
      retention_period_months INTEGER,
      is_confidential BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    // Scheduling System Tables
    await query(`CREATE TABLE IF NOT EXISTS demand_data (
      id SERIAL PRIMARY KEY,
      department_id INTEGER REFERENCES departments(id),
      date DATE,
      hour INTEGER,
      sales_amount DECIMAL(10,2),
      customer_count INTEGER,
      day_of_week INTEGER,
      is_holiday BOOLEAN DEFAULT FALSE,
      weather_condition VARCHAR(50),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    await query(`CREATE TABLE IF NOT EXISTS employee_availability (
      id SERIAL PRIMARY KEY,
      employee_id INTEGER REFERENCES employees(id),
      day_of_week INTEGER,
      start_time TIME,
      end_time TIME,
      is_available BOOLEAN DEFAULT TRUE,
      max_hours_per_week INTEGER DEFAULT 40,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    await query(`CREATE TABLE IF NOT EXISTS schedules (
      id SERIAL PRIMARY KEY,
      department_id INTEGER REFERENCES departments(id),
      week_start_date DATE,
      status VARCHAR(20) DEFAULT 'draft',
      total_labor_cost DECIMAL(10,2),
      predicted_demand_score DECIMAL(5,2),
      created_by INTEGER,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      published_at TIMESTAMP
    )`);

    await query(`CREATE TABLE IF NOT EXISTS shift_assignments (
      id SERIAL PRIMARY KEY,
      schedule_id INTEGER REFERENCES schedules(id),
      employee_id INTEGER REFERENCES employees(id),
      date DATE,
      start_time TIME,
      end_time TIME,
      position VARCHAR(100),
      hourly_rate DECIMAL(8,2),
      break_duration INTEGER DEFAULT 30,
      status VARCHAR(20) DEFAULT 'scheduled',
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    await query(`CREATE TABLE IF NOT EXISTS time_off_requests (
      id SERIAL PRIMARY KEY,
      employee_id INTEGER NOT NULL REFERENCES employees(id),
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      type VARCHAR(20) DEFAULT 'vacation',
      reason TEXT,
      status VARCHAR(20) DEFAULT 'pending',
      approved_by INTEGER REFERENCES employees(id),
      approved_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    // HR Functions Tables
    await query(`CREATE TABLE IF NOT EXISTS onboarding_checklists (
      id SERIAL PRIMARY KEY,
      employee_id INTEGER NOT NULL REFERENCES employees(id),
      task_name VARCHAR(255) NOT NULL,
      task_description TEXT,
      task_category VARCHAR(100),
      is_required BOOLEAN DEFAULT TRUE,
      due_date DATE,
      completed_date DATE,
      completed_by INTEGER REFERENCES employees(id),
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    await query(`CREATE TABLE IF NOT EXISTS offboarding_checklists (
      id SERIAL PRIMARY KEY,
      employee_id INTEGER NOT NULL REFERENCES employees(id),
      task_name VARCHAR(255) NOT NULL,
      task_description TEXT,
      task_category VARCHAR(100),
      is_required BOOLEAN DEFAULT TRUE,
      due_date DATE,
      completed_date DATE,
      completed_by INTEGER REFERENCES employees(id),
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    await query(`CREATE TABLE IF NOT EXISTS training_records (
      id SERIAL PRIMARY KEY,
      employee_id INTEGER NOT NULL REFERENCES employees(id),
      training_name VARCHAR(255) NOT NULL,
      training_type VARCHAR(100),
      provider VARCHAR(255),
      start_date DATE,
      completion_date DATE,
      expiration_date DATE,
      status VARCHAR(50) DEFAULT 'assigned',
      score DECIMAL(5,2),
      certificate_path TEXT,
      assigned_by INTEGER REFERENCES employees(id),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    await query(`CREATE TABLE IF NOT EXISTS performance_reviews (
      id SERIAL PRIMARY KEY,
      employee_id INTEGER NOT NULL REFERENCES employees(id),
      reviewer_id INTEGER NOT NULL REFERENCES employees(id),
      review_period_start DATE NOT NULL,
      review_period_end DATE NOT NULL,
      review_type VARCHAR(50) DEFAULT 'annual',
      overall_rating DECIMAL(3,2),
      goals_achievement TEXT,
      strengths TEXT,
      areas_for_improvement TEXT,
      development_plan TEXT,
      manager_comments TEXT,
      employee_comments TEXT,
      status VARCHAR(50) DEFAULT 'draft',
      due_date DATE,
      completed_date DATE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    await query(`CREATE TABLE IF NOT EXISTS compliance_tracking (
      id SERIAL PRIMARY KEY,
      employee_id INTEGER REFERENCES employees(id),
      compliance_type VARCHAR(100) NOT NULL,
      requirement_name VARCHAR(255) NOT NULL,
      due_date DATE,
      completion_date DATE,
      status VARCHAR(50) DEFAULT 'pending',
      notes TEXT,
      reminder_sent_date DATE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    await query(`CREATE TABLE IF NOT EXISTS employee_assets (
      id SERIAL PRIMARY KEY,
      employee_id INTEGER NOT NULL REFERENCES employees(id),
      asset_name VARCHAR(255) NOT NULL,
      asset_type VARCHAR(100),
      asset_tag VARCHAR(100),
      serial_number VARCHAR(255),
      assigned_date DATE NOT NULL,
      return_date DATE,
      condition_assigned VARCHAR(50) DEFAULT 'good',
      condition_returned VARCHAR(50),
      notes TEXT,
      assigned_by INTEGER REFERENCES employees(id),
      returned_to INTEGER REFERENCES employees(id),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    await query(`CREATE TABLE IF NOT EXISTS audit_trail (
      id SERIAL PRIMARY KEY,
      table_name VARCHAR(100) NOT NULL,
      record_id INTEGER NOT NULL,
      action VARCHAR(50) NOT NULL,
      user_id INTEGER REFERENCES employees(id),
      old_values TEXT,
      new_values TEXT,
      ip_address VARCHAR(45),
      user_agent TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    // Insert default data
    await query(`INSERT INTO companies (id, name, email) VALUES (1, 'Demo Company', 'demo@company.com') ON CONFLICT (id) DO NOTHING`);

    await query(`INSERT INTO departments (id, company_id, name, description) VALUES 
      (1, 1, 'Sales', 'Sales and customer relations'),
      (2, 1, 'Management', 'Company management and administration'),
      (3, 1, 'Operations', 'Daily operations and support')
      ON CONFLICT (id) DO NOTHING`);

    await query(`INSERT INTO document_categories (name, description, retention_period_months, is_confidential) VALUES 
      ('Employment Contract', 'Employment agreements and contracts', 84, true),
      ('Tax Documents', 'W-2, W-4, and other tax-related documents', 84, true),
      ('Performance Reviews', 'Annual and periodic performance evaluations', 60, true),
      ('Training Certificates', 'Professional development and training records', 36, false),
      ('ID Documents', 'Driver license, passport copies, etc.', 12, true),
      ('Emergency Contacts', 'Emergency contact information', 12, true),
      ('Benefits', 'Health insurance, retirement plan documents', 84, true),
      ('Disciplinary Actions', 'Warnings, disciplinary measures', 60, true),
      ('Resignation/Termination', 'Exit interviews, termination documents', 84, true),
      ('General', 'Miscellaneous employee documents', 24, false)
      ON CONFLICT (name) DO NOTHING`);

    console.log('✅ PostgreSQL schema initialized successfully');
  } catch (error) {
    console.error('❌ Error initializing PostgreSQL schema:', error);
    throw error;
  }
}

module.exports = { initializeSchema };