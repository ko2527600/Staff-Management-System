// Department Management JavaScript
let currentDepartments = [];
let departmentEmployees = [];
let editingDepartmentId = null;

// Initialize page
document.addEventListener('DOMContentLoaded', function() {
  loadDepartments();
  loadEmployeesForDropdowns();
  setupEventListeners();
});

// Load departments
async function loadDepartments() {
  try {
    currentDepartments = await apiRequest('/departments');
    displayDepartments();
    updateStats();
  } catch (error) {
    console.error('Failed to load departments:', error);
  }
}

// Load employees for dropdowns
async function loadEmployeesForDropdowns() {
  try {
    departmentEmployees = await apiRequest('/employees');
    populateEmployeeDropdowns();
  } catch (error) {
    console.error('Failed to load employees:', error);
  }
}

// Display departments
function displayDepartments() {
  const departmentsList = document.getElementById('departmentsList');
  
  if (currentDepartments.length === 0) {
    departmentsList.innerHTML = '<p class="text-center">No departments found. Create your first department!</p>';
    return;
  }
  
  departmentsList.innerHTML = currentDepartments.map(dept => `
    <div class="department-card">
      <div class="department-header">
        <h3>${dept.name}</h3>
        <div class="department-actions">
          <button onclick="viewDepartmentDetails(${dept.id})" class="btn btn-primary btn-sm">👁️ View</button>
          <button onclick="editDepartment(${dept.id})" class="btn btn-secondary btn-sm">✏️ Edit</button>
          <button onclick="deleteDepartment(${dept.id})" class="btn btn-danger btn-sm">🗑️ Delete</button>
        </div>
      </div>
      
      <div class="department-info">
        <p class="department-description">${dept.description || 'No description provided'}</p>
        
        <div class="department-stats">
          <div class="stat-item">
            <span class="stat-label">👥 Employees:</span>
            <span class="stat-value">${dept.employee_count || 0}</span>
          </div>
          <div class="stat-item">
            <span class="stat-label">👤 Head:</span>
            <span class="stat-value">${dept.head_name || 'Not assigned'}</span>
          </div>
          <div class="stat-item">
            <span class="stat-label">💰 Budget:</span>
            <span class="stat-value">${dept.budget ? '$' + parseFloat(dept.budget).toLocaleString() : 'Not set'}</span>
          </div>
        </div>
        
        ${dept.goals ? `
          <div class="department-goals">
            <strong>🎯 Goals:</strong>
            <p>${dept.goals}</p>
          </div>
        ` : ''}
        
        <div class="scheduling-metrics">
          <h4>📊 Scheduling Metrics</h4>
          <div class="metrics-grid">
            <div class="metric-item">
              <span class="metric-label">This Week's Shifts:</span>
              <span class="metric-value" id="shifts-${dept.id}">Loading...</span>
            </div>
            <div class="metric-item">
              <span class="metric-label">Labor Cost:</span>
              <span class="metric-value" id="cost-${dept.id}">Loading...</span>
            </div>
            <div class="metric-item">
              <span class="metric-label">Staffing Level:</span>
              <span class="metric-value" id="staffing-${dept.id}">Loading...</span>
            </div>
          </div>
        </div>
        
        <div class="department-footer">
          <button onclick="scheduleDepartment(${dept.id})" class="btn btn-success btn-sm">📅 Schedule Department</button>
          <button onclick="showTransferModal(${dept.id})" class="btn btn-secondary btn-sm">🔄 Transfer Employee</button>
          <button onclick="viewDepartmentEmployees(${dept.id})" class="btn btn-primary btn-sm">👥 View Employees</button>
        </div>
      </div>
    </div>
  `).join('');
  
  // Load scheduling metrics for each department
  setTimeout(() => loadSchedulingMetrics(), 500);
}

// Update statistics
function updateStats() {
  const totalDepts = currentDepartments.length;
  const totalEmps = currentDepartments.reduce((sum, dept) => sum + (dept.employee_count || 0), 0);
  const totalBudget = currentDepartments.reduce((sum, dept) => sum + (parseFloat(dept.budget) || 0), 0);
  
  document.getElementById('totalDepartments').textContent = totalDepts;
  document.getElementById('totalEmployees').textContent = totalEmps;
  document.getElementById('totalBudget').textContent = totalBudget > 0 ? '$' + totalBudget.toLocaleString() : '$0';
}

// Populate employee dropdowns
function populateEmployeeDropdowns() {
  const deptHeadSelect = document.getElementById('deptHead');
  const transferEmployeeSelect = document.getElementById('transferEmployee');
  
  // Department head dropdown
  deptHeadSelect.innerHTML = '<option value="">Select Department Head</option>' +
    departmentEmployees.map(emp => 
      `<option value="${emp.id}">${emp.first_name} ${emp.last_name} - ${emp.position || 'No position'}</option>`
    ).join('');
  
  // Transfer employee dropdown
  transferEmployeeSelect.innerHTML = '<option value="">Select Employee</option>' +
    departmentEmployees.map(emp => 
      `<option value="${emp.id}" data-dept="${emp.department_id}">${emp.first_name} ${emp.last_name} - ${emp.department_name || 'No department'}</option>`
    ).join('');
}

// Setup event listeners
function setupEventListeners() {
  // Department form
  document.getElementById('departmentForm').addEventListener('submit', handleDepartmentSubmit);
  
  // Transfer form
  document.getElementById('transferForm').addEventListener('submit', handleTransferSubmit);
  
  // Transfer employee selection change
  document.getElementById('transferEmployee').addEventListener('change', function() {
    const selectedOption = this.options[this.selectedIndex];
    const currentDeptId = selectedOption.dataset.dept;
    const transferToDept = document.getElementById('transferToDept');
    
    // Populate transfer to department (exclude current department)
    transferToDept.innerHTML = '<option value="">Select Department</option>' +
      currentDepartments
        .filter(dept => dept.id != currentDeptId)
        .map(dept => `<option value="${dept.id}">${dept.name}</option>`)
        .join('');
  });
}

// Modal functions
function showAddDepartmentModal() {
  editingDepartmentId = null;
  document.getElementById('modalTitle').textContent = 'Add New Department';
  document.getElementById('departmentForm').reset();
  document.getElementById('departmentModal').classList.remove('hidden');
}

function closeDepartmentModal() {
  document.getElementById('departmentModal').classList.add('hidden');
  editingDepartmentId = null;
}

function showTransferModal(departmentId) {
  document.getElementById('transferForm').reset();
  document.getElementById('transferModal').classList.remove('hidden');
}

function closeTransferModal() {
  document.getElementById('transferModal').classList.add('hidden');
}

// Department CRUD operations
async function handleDepartmentSubmit(e) {
  e.preventDefault();
  
  const formData = new FormData(e.target);
  const departmentData = {
    name: formData.get('name'),
    description: formData.get('description'),
    head_employee_id: formData.get('head_employee_id') || null,
    budget: formData.get('budget') ? parseFloat(formData.get('budget')) : null,
    goals: formData.get('goals')
  };
  
  try {
    if (editingDepartmentId) {
      await apiRequest(`/departments/${editingDepartmentId}`, {
        method: 'PUT',
        body: JSON.stringify(departmentData)
      });
      showNotification('Department updated successfully!');
    } else {
      await apiRequest('/departments', {
        method: 'POST',
        body: JSON.stringify(departmentData)
      });
      showNotification('Department created successfully!');
    }
    
    closeDepartmentModal();
    await loadDepartments();
  } catch (error) {
    console.error('Failed to save department:', error);
  }
}

async function editDepartment(id) {
  try {
    const department = await apiRequest(`/departments/${id}`);
    
    editingDepartmentId = id;
    document.getElementById('modalTitle').textContent = 'Edit Department';
    
    // Populate form
    document.getElementById('deptName').value = department.name;
    document.getElementById('deptDescription').value = department.description || '';
    document.getElementById('deptHead').value = department.head_employee_id || '';
    document.getElementById('deptBudget').value = department.budget || '';
    document.getElementById('deptGoals').value = department.goals || '';
    
    document.getElementById('departmentModal').classList.remove('hidden');
  } catch (error) {
    console.error('Failed to load department:', error);
  }
}

async function deleteDepartment(id) {
  const department = currentDepartments.find(d => d.id === id);
  
  if (!confirm(`Are you sure you want to delete the "${department.name}" department?`)) {
    return;
  }
  
  try {
    await apiRequest(`/departments/${id}`, {
      method: 'DELETE'
    });
    
    showNotification('Department deleted successfully!');
    await loadDepartments();
  } catch (error) {
    console.error('Failed to delete department:', error);
    // The error message from server will be shown by apiRequest
  }
}

// Transfer employee
async function handleTransferSubmit(e) {
  e.preventDefault();
  
  const formData = new FormData(e.target);
  const transferData = {
    employee_id: parseInt(formData.get('employee_id')),
    to_department_id: parseInt(formData.get('to_department_id')),
    notes: formData.get('notes')
  };
  
  // Get current department for the employee
  const selectedEmployee = departmentEmployees.find(emp => emp.id === transferData.employee_id);
  transferData.from_department_id = selectedEmployee ? selectedEmployee.department_id : null;
  
  try {
    await apiRequest('/departments/transfer', {
      method: 'POST',
      body: JSON.stringify(transferData)
    });
    
    showNotification('Employee transferred successfully!');
    closeTransferModal();
    await loadDepartments();
    await loadEmployeesForDropdowns();
  } catch (error) {
    console.error('Failed to transfer employee:', error);
  }
}

// View functions
function viewDepartmentDetails(id) {
  window.location.href = `department-details.html?id=${id}`;
}

async function viewDepartmentEmployees(id) {
  try {
    const employees = await apiRequest(`/departments/${id}/employees`);
    const department = currentDepartments.find(d => d.id === id);
    
    if (employees.length === 0) {
      showNotification(`No employees found in ${department.name} department.`, 'error');
      return;
    }
    
    // Create a simple popup showing employees
    const employeeList = employees.map(emp => 
      `• ${emp.first_name} ${emp.last_name} - ${emp.position || 'No position'}`
    ).join('\n');
    
    alert(`Employees in ${department.name}:\n\n${employeeList}`);
  } catch (error) {
    console.error('Failed to load department employees:', error);
  }
}

// Schedule Department - Navigate to scheduling page with department selected
function scheduleDepartment(departmentId) {
  // Navigate to scheduling page with department pre-selected
  window.location.href = `scheduling.html?department=${departmentId}`;
}

// Load scheduling metrics for all departments
async function loadSchedulingMetrics() {
  for (const dept of currentDepartments) {
    try {
      // Get current week's schedule data for this department
      const weekStart = new Date();
      weekStart.setDate(weekStart.getDate() - weekStart.getDay()); // Start of current week
      const weekStartStr = weekStart.toISOString().split('T')[0];
      
      // Load shifts for this week
      const response = await fetch(`${API_URL}/api/schedules/week/${weekStartStr}?departmentId=${dept.id}`);
      
      if (response.ok) {
        const scheduleData = await response.json();
        
        // Calculate metrics
        const totalShifts = scheduleData.shifts ? scheduleData.shifts.length : 0;
        const totalCost = scheduleData.shifts ? 
          scheduleData.shifts.reduce((sum, shift) => sum + (shift.hourly_rate || 0) * 8, 0) : 0;
        const staffingLevel = dept.employee_count > 0 ? 
          Math.min(100, Math.round((totalShifts / (dept.employee_count * 5)) * 100)) : 0;
        
        // Update UI
        const shiftsElement = document.getElementById(`shifts-${dept.id}`);
        const costElement = document.getElementById(`cost-${dept.id}`);
        const staffingElement = document.getElementById(`staffing-${dept.id}`);
        
        if (shiftsElement) shiftsElement.textContent = totalShifts;
        if (costElement) costElement.textContent = `$${totalCost.toFixed(0)}`;
        if (staffingElement) staffingElement.textContent = `${staffingLevel}%`;
        
      } else {
        // Handle error - show default values
        const shiftsElement = document.getElementById(`shifts-${dept.id}`);
        const costElement = document.getElementById(`cost-${dept.id}`);
        const staffingElement = document.getElementById(`staffing-${dept.id}`);
        
        if (shiftsElement) shiftsElement.textContent = '0';
        if (costElement) costElement.textContent = '$0';
        if (staffingElement) staffingElement.textContent = '0%';
      }
    } catch (error) {
      console.error(`Failed to load metrics for department ${dept.id}:`, error);
      
      // Show error state
      const shiftsElement = document.getElementById(`shifts-${dept.id}`);
      const costElement = document.getElementById(`cost-${dept.id}`);
      const staffingElement = document.getElementById(`staffing-${dept.id}`);
      
      if (shiftsElement) shiftsElement.textContent = 'Error';
      if (costElement) costElement.textContent = 'Error';
      if (staffingElement) staffingElement.textContent = 'Error';
    }
  }
}