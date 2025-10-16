# HR Functions Design Document

## Overview

This document outlines the technical design for implementing Core Human Resources (HR) Functions into the existing Staff Management System. The design focuses on extending the current employee management system with comprehensive HR capabilities while maintaining data consistency and user experience continuity.

## Architecture Integration

### Database Schema Extensions

#### New Tables for HR Functions

```sql
-- Employment history tracking
CREATE TABLE employment_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER NOT NULL,
    position_title VARCHAR(100),
    department_id INTEGER,
    salary DECIMAL(10,2),
    hourly_rate DECIMAL(8,2),
    employment_type VARCHAR(50), -- full-time, part-time, contract, intern
    start_date DATE,
    end_date DATE,
    reason_for_change TEXT,
    created_by INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (employee_id) REFERENCES employees(id),
    FOREIGN KEY (department_id) REFERENCES departments(id),
    FOREIGN KEY (created_by) REFERENCES employees(id)
);

-- Document management
CREATE TABLE employee_documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER NOT NULL,
    document_type VARCHAR(50), -- contract, review, certification, tax_form, etc.
    document_name VARCHAR(255),
    file_path VARCHAR(500),
    file_size INTEGER,
    mime_type VARCHAR(100),
    version INTEGER DEFAULT 1,
    expiration_date DATE,
    is_confidential BOOLEAN DEFAULT TRUE,
    uploaded_by INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (employee_id) REFERENCES employees(id),
    FOREIGN KEY (uploaded_by) REFERENCES employees(id)
);

-- Document access audit trail
CREATE TABLE document_access_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    document_id INTEGER NOT NULL,
    accessed_by INTEGER NOT NULL,
    access_type VARCHAR(20), -- view, download, edit, delete
    ip_address VARCHAR(45),
    user_agent TEXT,
    accessed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (document_id) REFERENCES employee_documents(id),
    FOREIGN KEY (accessed_by) REFERENCES employees(id)
);

-- Onboarding process management
CREATE TABLE onboarding_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    template_name VARCHAR(100),
    department_id INTEGER,
    position_type VARCHAR(100),
    is_active BOOLEAN DEFAULT TRUE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (department_id) REFERENCES departments(id)
);

CREATE TABLE onboarding_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    template_id INTEGER,
    task_name VARCHAR(255),
    task_description TEXT,
    task_category VARCHAR(50), -- paperwork, it_setup, training, orientation
    assigned_to_role VARCHAR(50), -- hr, manager, it, employee
    due_days_after_start INTEGER, -- days after start date
    is_mandatory BOOLEAN DEFAULT TRUE,
    sort_order INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (template_id) REFERENCES onboarding_templates(id)
);

CREATE TABLE employee_onboarding (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER NOT NULL,
    template_id INTEGER,
    start_date DATE,
    expected_completion_date DATE,
    actual_completion_date DATE,
    status VARCHAR(20) DEFAULT 'in_progress', -- not_started, in_progress, completed, cancelled
    assigned_mentor_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (employee_id) REFERENCES employees(id),
    FOREIGN KEY (template_id) REFERENCES onboarding_templates(id),
    FOREIGN KEY (assigned_mentor_id) REFERENCES employees(id)
);

CREATE TABLE employee_onboarding_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    onboarding_id INTEGER NOT NULL,
    task_id INTEGER NOT NULL,
    assigned_to INTEGER,
    due_date DATE,
    completed_date DATE,
    status VARCHAR(20) DEFAULT 'pending', -- pending, in_progress, completed, skipped
    notes TEXT,
    completed_by INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (onboarding_id) REFERENCES employee_onboarding(id),
    FOREIGN KEY (task_id) REFERENCES onboarding_tasks(id),
    FOREIGN KEY (assigned_to) REFERENCES employees(id),
    FOREIGN KEY (completed_by) REFERENCES employees(id)
);

-- Offboarding process management
CREATE TABLE employee_offboarding (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER NOT NULL,
    initiated_by INTEGER NOT NULL,
    last_working_date DATE,
    reason_for_leaving VARCHAR(100),
    is_voluntary BOOLEAN,
    exit_interview_completed BOOLEAN DEFAULT FALSE,
    exit_interview_date DATE,
    exit_interview_notes TEXT,
    rehire_eligible BOOLEAN DEFAULT TRUE,
    status VARCHAR(20) DEFAULT 'initiated', -- initiated, in_progress, completed
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (employee_id) REFERENCES employees(id),
    FOREIGN KEY (initiated_by) REFERENCES employees(id)
);

CREATE TABLE company_assets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    asset_name VARCHAR(255),
    asset_type VARCHAR(50), -- laptop, phone, badge, keys, uniform
    asset_tag VARCHAR(100),
    serial_number VARCHAR(100),
    purchase_date DATE,
    value DECIMAL(10,2),
    status VARCHAR(20) DEFAULT 'available', -- available, assigned, returned, damaged, lost
    assigned_to INTEGER,
    assigned_date DATE,
    return_date DATE,
    condition_notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (assigned_to) REFERENCES employees(id)
);

-- Training and certification management
CREATE TABLE training_programs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    program_name VARCHAR(255),
    description TEXT,
    duration_hours INTEGER,
    is_mandatory BOOLEAN DEFAULT FALSE,
    department_id INTEGER,
    expiration_months INTEGER, -- how many months before recertification needed
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (department_id) REFERENCES departments(id)
);

CREATE TABLE employee_training (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER NOT NULL,
    training_program_id INTEGER NOT NULL,
    assigned_date DATE,
    due_date DATE,
    completed_date DATE,
    expiration_date DATE,
    score DECIMAL(5,2),
    status VARCHAR(20) DEFAULT 'assigned', -- assigned, in_progress, completed, expired, failed
    instructor VARCHAR(255),
    notes TEXT,
    certificate_path VARCHAR(500),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (employee_id) REFERENCES employees(id),
    FOREIGN KEY (training_program_id) REFERENCES training_programs(id)
);

-- Performance review system
CREATE TABLE performance_review_cycles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cycle_name VARCHAR(100),
    start_date DATE,
    end_date DATE,
    review_period VARCHAR(50), -- annual, semi_annual, quarterly
    is_active BOOLEAN DEFAULT TRUE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE performance_reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER NOT NULL,
    reviewer_id INTEGER NOT NULL,
    cycle_id INTEGER,
    review_period_start DATE,
    review_period_end DATE,
    overall_rating DECIMAL(3,2),
    goals_achievement_rating DECIMAL(3,2),
    strengths TEXT,
    areas_for_improvement TEXT,
    goals_for_next_period TEXT,
    employee_comments TEXT,
    status VARCHAR(20) DEFAULT 'draft', -- draft, submitted, approved, completed
    due_date DATE,
    completed_date DATE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (employee_id) REFERENCES employees(id),
    FOREIGN KEY (reviewer_id) REFERENCES employees(id),
    FOREIGN KEY (cycle_id) REFERENCES performance_review_cycles(id)
);

-- Compliance tracking
CREATE TABLE compliance_requirements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    requirement_name VARCHAR(255),
    description TEXT,
    category VARCHAR(50), -- training, documentation, certification
    frequency VARCHAR(50), -- annual, monthly, one_time
    department_id INTEGER,
    is_mandatory BOOLEAN DEFAULT TRUE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (department_id) REFERENCES departments(id)
);

CREATE TABLE employee_compliance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER NOT NULL,
    requirement_id INTEGER NOT NULL,
    completion_date DATE,
    expiration_date DATE,
    status VARCHAR(20) DEFAULT 'pending', -- pending, completed, expired, overdue
    notes TEXT,
    verified_by INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (employee_id) REFERENCES employees(id),
    FOREIGN KEY (requirement_id) REFERENCES compliance_requirements(id),
    FOREIGN KEY (verified_by) REFERENCES employees(id)
);
```

#### Enhanced Existing Tables

```sql
-- Add HR-related fields to employees table
ALTER TABLE employees ADD COLUMN employee_type VARCHAR(50) DEFAULT 'full_time'; -- full_time, part_time, contract, intern
ALTER TABLE employees ADD COLUMN manager_id INTEGER;
ALTER TABLE employees ADD COLUMN start_date DATE; -- different from hire_date for rehires
ALTER TABLE employees ADD COLUMN probation_end_date DATE;
ALTER TABLE employees ADD COLUMN work_location VARCHAR(100);
ALTER TABLE employees ADD COLUMN employee_number VARCHAR(50) UNIQUE;
ALTER TABLE employees ADD COLUMN tax_id VARCHAR(50);
ALTER TABLE employees ADD COLUMN marital_status VARCHAR(20);
ALTER TABLE employees ADD COLUMN gender VARCHAR(20);
ALTER TABLE employees ADD COLUMN ethnicity VARCHAR(50);
ALTER TABLE employees ADD COLUMN veteran_status BOOLEAN;
ALTER TABLE employees ADD COLUMN disability_status BOOLEAN;
ALTER TABLE employees ADD COLUMN preferred_pronouns VARCHAR(20);
ALTER TABLE employees ADD COLUMN data_consent_given BOOLEAN DEFAULT FALSE;
ALTER TABLE employees ADD COLUMN data_consent_date DATE;

-- Add foreign key constraint for manager
ALTER TABLE employees ADD FOREIGN KEY (manager_id) REFERENCES employees(id);
```

## API Endpoints Design

### HR Data Management

```javascript
// Employment history
GET /api/employees/:id/history
POST /api/employees/:id/history
PUT /api/employees/history/:historyId
DELETE /api/employees/history/:historyId

// Enhanced employee data
PUT /api/employees/:id/hr-data
GET /api/employees/:id/hr-summary
```

### Document Management

```javascript
// Document operations
POST /api/employees/:id/documents
GET /api/employees/:id/documents
GET /api/documents/:id/download
PUT /api/documents/:id
DELETE /api/documents/:id

// Document categories and search
GET /api/documents/categories
GET /api/documents/search?query=&type=&employee=
GET /api/documents/expiring?days=30

// Document access audit
GET /api/documents/:id/access-log
POST /api/documents/:id/access-log
```

### Onboarding Management

```javascript
// Onboarding templates
GET /api/onboarding/templates
POST /api/onboarding/templates
PUT /api/onboarding/templates/:id
DELETE /api/onboarding/templates/:id

// Employee onboarding
POST /api/employees/:id/onboarding/start
GET /api/employees/:id/onboarding
PUT /api/onboarding/:id/tasks/:taskId/complete
GET /api/onboarding/dashboard

// Mentorship
POST /api/onboarding/:id/assign-mentor
GET /api/employees/:id/mentees
```

### Offboarding Management

```javascript
// Offboarding process
POST /api/employees/:id/offboarding/initiate
GET /api/employees/:id/offboarding
PUT /api/offboarding/:id/exit-interview
GET /api/offboarding/dashboard

// Asset management
GET /api/assets
POST /api/assets
PUT /api/assets/:id/assign/:employeeId
PUT /api/assets/:id/return
GET /api/employees/:id/assets
```

### Training and Compliance

```javascript
// Training programs
GET /api/training/programs
POST /api/training/programs
PUT /api/training/programs/:id
DELETE /api/training/programs/:id

// Employee training
POST /api/employees/:id/training/assign
GET /api/employees/:id/training
PUT /api/training/:id/complete
GET /api/training/dashboard

// Compliance tracking
GET /api/compliance/requirements
POST /api/compliance/requirements
GET /api/employees/:id/compliance
PUT /api/compliance/:id/complete
GET /api/compliance/dashboard
```

### Performance Reviews

```javascript
// Review cycles
GET /api/performance/cycles
POST /api/performance/cycles
PUT /api/performance/cycles/:id

// Reviews
GET /api/employees/:id/reviews
POST /api/employees/:id/reviews
PUT /api/reviews/:id
GET /api/reviews/dashboard
```

## Frontend Integration

### New Pages Structure

#### hr-dashboard.html
- HR metrics overview
- Pending tasks and alerts
- Quick access to common HR functions

#### onboarding.html
- New hire onboarding dashboard
- Task management interface
- Progress tracking

#### documents.html
- Document management interface
- Upload, categorize, and search documents
- Expiration alerts

#### training.html
- Training program management
- Employee training tracking
- Compliance dashboard

#### performance.html
- Performance review management
- Review scheduling and tracking
- Performance analytics

### Enhanced Existing Pages

**Enhanced employee-profile.html:**
- Employment history section
- Document management tab
- Training and compliance status
- Performance review history

**Enhanced employees.html:**
- HR status indicators
- Quick actions for HR processes
- Advanced filtering by HR criteria

**Enhanced reports.html:**
- HR analytics and metrics
- Compliance reporting
- Training completion reports

### JavaScript Modules

#### hr-manager.js
```javascript
class HRManager {
    // Employee lifecycle management
    async startOnboarding(employeeId, templateId)
    async initiateOffboarding(employeeId, reason)
    
    // Document management
    async uploadDocument(employeeId, file, type)
    async getDocuments(employeeId, filters)
    
    // Training management
    async assignTraining(employeeId, programId)
    async trackTrainingProgress(employeeId)
    
    // Compliance tracking
    async checkCompliance(employeeId)
    async generateComplianceReport()
}
```

## Security and Compliance Considerations

### Data Privacy
- Implement role-based access to sensitive HR data
- Encrypt sensitive documents at rest
- Maintain audit trails for all data access
- Support GDPR data subject rights (access, portability, deletion)

### Document Security
- Secure file storage with access controls
- Document versioning and retention policies
- Encrypted transmission of sensitive documents
- Digital signatures for important documents

### Compliance Features
- Automated compliance tracking and reporting
- Configurable retention policies
- Audit trail maintenance
- Regular compliance status reporting

## Performance Considerations

### Database Optimization
- Proper indexing for HR queries
- Archival strategies for historical data
- Efficient document storage and retrieval
- Caching for frequently accessed data

### File Management
- Efficient file storage structure
- Thumbnail generation for documents
- Compression for large files
- CDN integration for document delivery

## Integration Points

### Existing System Integration
- Seamless integration with current employee database
- Leverage existing photo upload infrastructure
- Integrate with scheduling system for availability
- Maintain consistent UI/UX patterns

### External System Integration
- Payroll system integration points
- Background check service APIs
- Training platform integrations
- Compliance reporting system connections

## Scalability Considerations

### Multi-tenant Support
- Company-specific HR policies
- Departmental customizations
- Role-based feature access
- Scalable document storage

### Performance Scaling
- Efficient query optimization
- Caching strategies
- Asynchronous processing for heavy operations
- Modular architecture for feature scaling