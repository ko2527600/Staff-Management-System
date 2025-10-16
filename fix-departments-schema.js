const { query } = require('./database');

async function fixDepartmentsSchema() {
  try {
    console.log('Adding missing columns to departments table...');
    
    // Add all missing columns
    await query(`ALTER TABLE departments ADD COLUMN IF NOT EXISTS location TEXT`);
    await query(`ALTER TABLE departments ADD COLUMN IF NOT EXISTS phone TEXT`);
    await query(`ALTER TABLE departments ADD COLUMN IF NOT EXISTS email TEXT`);
    
    console.log('✅ All missing columns added successfully');
    console.log('   - location TEXT');
    console.log('   - phone TEXT');
    console.log('   - email TEXT');
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error adding columns:', error);
    process.exit(1);
  }
}

fixDepartmentsSchema();