const { query, pool } = require('./database');
const { initializeSchema } = require('./init-postgres-schema');

async function testConnection() {
  try {
    console.log('🔄 Testing PostgreSQL connection...');
    
    // Test basic connection
    const result = await query('SELECT NOW() as current_time', []);
    console.log('✅ Connection successful! Current time:', result.rows[0].current_time);
    
    // Initialize schema
    await initializeSchema();
    
    // Test a simple query
    const companies = await query('SELECT * FROM companies', []);
    console.log('✅ Companies table query successful:', companies.rows.length, 'companies found');
    
    // Test inserting a test employee
    const testEmployee = await query(`
      INSERT INTO employees (company_id, first_name, last_name, email, position, status)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING id, first_name, last_name
    `, [1, 'Test', 'User', 'test@example.com', 'Developer', 'active']);
    
    console.log('✅ Test employee created:', testEmployee.rows[0]);
    
    // Clean up test data
    await query('DELETE FROM employees WHERE email = $1', ['test@example.com']);
    console.log('✅ Test data cleaned up');
    
    console.log('🎉 All PostgreSQL tests passed!');
    
  } catch (error) {
    console.error('❌ PostgreSQL test failed:', error);
  } finally {
    await pool.end();
  }
}

testConnection();