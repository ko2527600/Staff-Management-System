const { query } = require('./database');

async function addLocationColumn() {
  try {
    console.log('Adding location column to departments table...');
    
    // Add location column if it doesn't exist
    await query(`ALTER TABLE departments ADD COLUMN IF NOT EXISTS location TEXT`);
    
    console.log('✅ Location column added successfully');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error adding location column:', error);
    process.exit(1);
  }
}

addLocationColumn();