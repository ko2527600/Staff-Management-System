const sqlite3 = require('sqlite3').verbose();
const { query, getClient } = require('./database');
const { initializeSchema } = require('./init-postgres-schema');

async function migrateData() {
    console.log('🔄 Starting data migration from SQLite to PostgreSQL...');

    // Initialize PostgreSQL schema first
    await initializeSchema();

    // Open SQLite database
    const sqliteDb = new sqlite3.Database('./staffdb.sqlite');

    try {
        // Get PostgreSQL client for transaction
        const client = await getClient();

        try {
            await client.query('BEGIN');

            // Migrate companies
            console.log('📋 Migrating companies...');
            const companies = await getSQLiteData(sqliteDb, 'SELECT * FROM companies');
            for (const company of companies) {
                await client.query(`
          INSERT INTO companies (id, name, email, phone, address, created_at)
          VALUES ($1, $2, $3, $4, $5, $6)
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            email = EXCLUDED.email,
            phone = EXCLUDED.phone,
            address = EXCLUDED.address
        `, [company.id, company.name, company.email, company.phone, company.address, company.created_at]);
            }

            // Migrate employees first (before departments due to foreign key constraints)
            console.log('👥 Migrating employees...');
            const employees = await getSQLiteData(sqliteDb, 'SELECT * FROM employees');
            for (const emp of employees) {
                // Map SQLite employee data to PostgreSQL format
                await client.query(`
          INSERT INTO employees (
            id, company_id, department_id, employee_id, first_name, last_name, email, phone, 
            position, hire_date, salary, status, created_at, mobile_phone, address, city, state, 
            zip_code, birth_date, profile_photo, bio, emergency_contact_name, emergency_contact_phone, 
            emergency_contact_relationship, skills, certifications, notes, updated_at, hourly_rate, 
            max_hours_per_week, scheduling_priority, last_accessed_at, data_consent_given, 
            data_consent_date, onboarding_status, offboarding_status, role
          )
          VALUES ($1, $2, NULL, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30, $31, $32, $33, $34, $35, $36)
          ON CONFLICT (id) DO UPDATE SET
            company_id = EXCLUDED.company_id,
            employee_id = EXCLUDED.employee_id,
            first_name = EXCLUDED.first_name,
            last_name = EXCLUDED.last_name,
            email = EXCLUDED.email,
            phone = EXCLUDED.phone,
            position = EXCLUDED.position,
            hire_date = EXCLUDED.hire_date,
            salary = EXCLUDED.salary,
            status = EXCLUDED.status,
            mobile_phone = EXCLUDED.mobile_phone,
            address = EXCLUDED.address,
            city = EXCLUDED.city,
            state = EXCLUDED.state,
            zip_code = EXCLUDED.zip_code,
            birth_date = EXCLUDED.birth_date,
            profile_photo = EXCLUDED.profile_photo,
            bio = EXCLUDED.bio,
            emergency_contact_name = EXCLUDED.emergency_contact_name,
            emergency_contact_phone = EXCLUDED.emergency_contact_phone,
            emergency_contact_relationship = EXCLUDED.emergency_contact_relationship,
            skills = EXCLUDED.skills,
            certifications = EXCLUDED.certifications,
            notes = EXCLUDED.notes,
            hourly_rate = EXCLUDED.hourly_rate,
            max_hours_per_week = EXCLUDED.max_hours_per_week,
            scheduling_priority = EXCLUDED.scheduling_priority,
            last_accessed_at = EXCLUDED.last_accessed_at,
            data_consent_given = EXCLUDED.data_consent_given,
            data_consent_date = EXCLUDED.data_consent_date,
            onboarding_status = EXCLUDED.onboarding_status,
            offboarding_status = EXCLUDED.offboarding_status,
            role = EXCLUDED.role,
            updated_at = EXCLUDED.updated_at
        `, [
                    emp.id, emp.company_id, emp.employee_id, emp.first_name, emp.last_name,
                    emp.email, emp.phone, emp.position,
                    emp.hire_date && emp.hire_date !== '' ? emp.hire_date : null, // Handle empty date strings
                    emp.salary, emp.status,
                    emp.created_at, emp.mobile_phone, emp.address, emp.city, emp.state, emp.zip_code,
                    emp.birth_date && emp.birth_date !== '' ? emp.birth_date : null, // Handle empty date strings
                    emp.profile_photo, emp.bio, emp.emergency_contact_name,
                    emp.emergency_contact_phone, emp.emergency_contact_relationship, emp.skills,
                    emp.certifications, emp.notes, emp.updated_at, emp.hourly_rate || 15.00,
                    emp.max_hours_per_week || 40, emp.scheduling_priority || 1,
                    emp.last_accessed_at && emp.last_accessed_at !== '' ? emp.last_accessed_at : null, // Handle empty timestamp strings
                    emp.data_consent_given || false,
                    emp.data_consent_date && emp.data_consent_date !== '' ? emp.data_consent_date : null, // Handle empty timestamp strings
                    emp.onboarding_status || 'not_started',
                    emp.offboarding_status, emp.role || 'employee'
                ]);
            }

            // Migrate departments (after employees)
            console.log('📋 Migrating departments...');
            const departments = await getSQLiteData(sqliteDb, 'SELECT * FROM departments');
            for (const dept of departments) {
                // Set head_employee_id to NULL if the referenced employee doesn't exist
                const headEmployeeId = dept.head_employee_id;
                let validHeadEmployeeId = null;

                if (headEmployeeId) {
                    const employeeCheck = await client.query('SELECT id FROM employees WHERE id = $1', [headEmployeeId]);
                    if (employeeCheck.rows.length > 0) {
                        validHeadEmployeeId = headEmployeeId;
                    }
                }

                await client.query(`
          INSERT INTO departments (
            id, company_id, name, description, head_employee_id, budget, goals, 
            target_labor_percentage, peak_hours_start, peak_hours_end, status, created_at, updated_at
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
          ON CONFLICT (id) DO UPDATE SET
            company_id = EXCLUDED.company_id,
            name = EXCLUDED.name,
            description = EXCLUDED.description,
            head_employee_id = EXCLUDED.head_employee_id,
            budget = EXCLUDED.budget,
            goals = EXCLUDED.goals,
            target_labor_percentage = EXCLUDED.target_labor_percentage,
            peak_hours_start = EXCLUDED.peak_hours_start,
            peak_hours_end = EXCLUDED.peak_hours_end,
            status = EXCLUDED.status,
            updated_at = EXCLUDED.updated_at
        `, [
                    dept.id, dept.company_id, dept.name, dept.description, validHeadEmployeeId,
                    dept.budget, dept.goals, dept.target_labor_percentage || 25.00,
                    dept.peak_hours_start || '10:00', dept.peak_hours_end || '18:00',
                    dept.status || 'active', dept.created_at, dept.updated_at
                ]);
            }

            // Update employee department_ids now that departments exist
            console.log('🔄 Updating employee department assignments...');
            for (const emp of employees) {
                if (emp.department_id) {
                    await client.query(`
            UPDATE employees 
            SET department_id = $1 
            WHERE id = $2
          `, [emp.department_id, emp.id]);
                }
            }

            // Migrate other tables if they exist
            await migrateSQLiteTable(sqliteDb, client, 'employee_documents');
            await migrateSQLiteTable(sqliteDb, client, 'employee_availability');
            await migrateSQLiteTable(sqliteDb, client, 'schedules');
            await migrateSQLiteTable(sqliteDb, client, 'shift_assignments');
            await migrateSQLiteTable(sqliteDb, client, 'time_off_requests');
            await migrateSQLiteTable(sqliteDb, client, 'demand_data');
            await migrateSQLiteTable(sqliteDb, client, 'onboarding_checklists');
            await migrateSQLiteTable(sqliteDb, client, 'offboarding_checklists');
            await migrateSQLiteTable(sqliteDb, client, 'training_records');
            await migrateSQLiteTable(sqliteDb, client, 'performance_reviews');
            await migrateSQLiteTable(sqliteDb, client, 'compliance_tracking');
            await migrateSQLiteTable(sqliteDb, client, 'employee_assets');

            await client.query('COMMIT');
            console.log('✅ Data migration completed successfully!');

        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }

    } catch (error) {
        console.error('❌ Migration failed:', error);
        throw error;
    } finally {
        sqliteDb.close();
    }
}

// Helper function to get data from SQLite
function getSQLiteData(db, query) {
    return new Promise((resolve, reject) => {
        db.all(query, [], (err, rows) => {
            if (err) {
                reject(err);
            } else {
                resolve(rows || []);
            }
        });
    });
}

// Helper function to migrate a table generically
async function migrateSQLiteTable(sqliteDb, pgClient, tableName) {
    try {
        console.log(`📋 Migrating ${tableName}...`);
        const rows = await getSQLiteData(sqliteDb, `SELECT * FROM ${tableName}`);

        if (rows.length === 0) {
            console.log(`   No data found in ${tableName}`);
            return;
        }

        // Get column names from first row
        const columns = Object.keys(rows[0]);
        const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ');
        const columnNames = columns.join(', ');

        for (const row of rows) {
            const values = columns.map(col => row[col]);
            await pgClient.query(`
        INSERT INTO ${tableName} (${columnNames})
        VALUES (${placeholders})
        ON CONFLICT (id) DO NOTHING
      `, values);
        }

        console.log(`   Migrated ${rows.length} records from ${tableName}`);
    } catch (error) {
        console.log(`   Table ${tableName} doesn't exist or migration failed:`, error.message);
    }
}

// Run migration if called directly
if (require.main === module) {
    migrateData()
        .then(() => {
            console.log('🎉 Migration completed successfully!');
            process.exit(0);
        })
        .catch((error) => {
            console.error('💥 Migration failed:', error);
            process.exit(1);
        });
}

module.exports = { migrateData };