// Configuration
const API_URL = "http://localhost:5000";

// Global state
let currentEmployees = [];
let currentUser = null;

// Utility Functions
function showNotification(message, type = 'success') {
  // Simple notification system
  const notification = document.createElement('div');
  notification.className = `notification ${type}`;
  notification.textContent = message;
  
  // Add styles for notification
  notification.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    padding: 1rem 2rem;
    border-radius: 5px;
    color: white;
    font-weight: bold;
    z-index: 1000;
    animation: slideIn 0.3s ease;
    ${type === 'success' ? 'background: #28a745;' : 'background: #dc3545;'}
  `;
  
  document.body.appendChild(notification);
  
  setTimeout(() => {
    notification.remove();
  }, 3000);
}

// API Functions
async function apiRequest(endpoint, options = {}) {
  try {
    const response = await fetch(`${API_URL}${endpoint}`, {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers
      },
      ...options
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    return await response.json();
  } catch (error) {
    console.error('API request failed:', error);
    showNotification('An error occurred. Please try again.', 'error');
    throw error;
  }
}

// Load current user
async function loadCurrentUser() {
  try {
    currentUser = await apiRequest('/current-user');
    window.currentUser = currentUser; // Make it globally available
    console.log('Current user loaded:', currentUser);
    return currentUser;
  } catch (error) {
    console.error('Error loading current user:', error);
    // Fallback to default admin user
    currentUser = { id: 1, first_name: 'System', last_name: 'Administrator' };
    window.currentUser = currentUser;
    return currentUser;
  }
}

// Employee Management Functions
async function loadEmployees() {
  try {
    currentEmployees = await apiRequest('/employees');
    displayEmployees();
  } catch (error) {
    console.error('Failed to load employees:', error);
  }
}

function displayEmployees() {
  const employeeList = document.getElementById('employeeList');
  if (!employeeList) return;
  
  if (currentEmployees.length === 0) {
    employeeList.innerHTML = '<p class="text-center">No employees found. Add some employees to get started!</p>';
    return;
  }
  
  employeeList.innerHTML = currentEmployees.map((employee, index) => `
    <li class="employee-item">
      <div class="employee-avatar">
        ${employee.profile_photo ? 
          `<img src="${employee.profile_photo}" alt="${employee.first_name || employee.name}">` :
          `<div class="default-avatar">${getInitials(employee)}</div>`
        }
      </div>
      <div class="employee-info">
        <h4>${employee.first_name ? `${employee.first_name} ${employee.last_name}` : employee.name}</h4>
        <p><strong>Position:</strong> ${employee.position || 'Not assigned'}</p>
        <p><strong>Department:</strong> ${employee.department_name || 'Not assigned'}</p>
        <p><strong>Email:</strong> ${employee.email || 'Not provided'}</p>
        <p><strong>Employee ID:</strong> ${employee.employee_id || employee.id}</p>
      </div>
      <div class="employee-actions">
        <button onclick="viewProfile(${employee.id})" class="btn btn-primary">👁️ View</button>
        <button onclick="editEmployee(${employee.id})" class="btn btn-secondary">✏️ Edit</button>
        <button onclick="deleteEmployee(${employee.id})" class="btn btn-danger">🗑️ Delete</button>
      </div>
    </li>
  `).join('');
}

function getInitials(employee) {
  if (employee.first_name && employee.last_name) {
    return employee.first_name.charAt(0) + employee.last_name.charAt(0);
  } else if (employee.name) {
    const names = employee.name.split(' ');
    return names.length > 1 ? names[0].charAt(0) + names[names.length - 1].charAt(0) : names[0].charAt(0);
  }
  return '??';
}

function viewProfile(id) {
  window.location.href = `employee-profile.html?id=${id}`;
}

async function addEmployee(employeeData) {
  try {
    const newEmployee = await apiRequest('/employees', {
      method: 'POST',
      body: JSON.stringify(employeeData)
    });
    
    showNotification('Employee added successfully!');
    return newEmployee;
  } catch (error) {
    console.error('Failed to add employee:', error);
  }
}

async function updateEmployee(id, employeeData) {
  try {
    const updatedEmployee = await apiRequest(`/employees/${id}`, {
      method: 'PUT',
      body: JSON.stringify(employeeData)
    });
    
    showNotification('Employee updated successfully!');
    return updatedEmployee;
  } catch (error) {
    console.error('Failed to update employee:', error);
  }
}

async function deleteEmployee(id) {
  if (!confirm('Are you sure you want to delete this employee?')) {
    return;
  }
  
  try {
    await apiRequest(`/employees/${id}`, {
      method: 'DELETE'
    });
    
    showNotification('Employee deleted successfully!');
    await loadEmployees(); // Refresh the list
  } catch (error) {
    console.error('Failed to delete employee:', error);
  }
}

function editEmployee(id) {
  const employee = currentEmployees.find(emp => emp.id === id);
  if (!employee) return;
  
  // For now, simple prompt - we'll enhance this later
  const newName = prompt('Enter new name:', employee.name);
  if (newName && newName !== employee.name) {
    updateEmployee(id, { name: newName }).then(() => {
      loadEmployees();
    });
  }
}

// Form Handling
function handleEmployeeForm() {
  const form = document.getElementById('employeeForm');
  if (!form) return;
  
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const formData = new FormData(form);
    const employeeData = {
      name: formData.get('name')
    };
    
    if (!employeeData.name.trim()) {
      showNotification('Please enter a valid name.', 'error');
      return;
    }
    
    await addEmployee(employeeData);
    form.reset();
    
    // If we're on the employees page, refresh the list
    if (document.getElementById('employeeList')) {
      await loadEmployees();
    }
  });
}

// Navigation Functions
function setActiveNavLink() {
  const currentPage = window.location.pathname.split('/').pop() || 'index.html';
  const navLinks = document.querySelectorAll('.nav-links a');
  
  navLinks.forEach(link => {
    link.classList.remove('active');
    if (link.getAttribute('href') === currentPage) {
      link.classList.add('active');
    }
  });
}

// Initialize page
function initializePage() {
  // Set active navigation
  setActiveNavLink();
  
  // Handle forms
  handleEmployeeForm();
  
  // Load data if on employees page
  if (document.getElementById('employeeList')) {
    loadEmployees();
  }
  
  // Add CSS animation for notifications
  if (!document.getElementById('notificationStyles')) {
    const style = document.createElement('style');
    style.id = 'notificationStyles';
    style.textContent = `
      @keyframes slideIn {
        from {
          transform: translateX(100%);
          opacity: 0;
        }
        to {
          transform: translateX(0);
          opacity: 1;
        }
      }
    `;
    document.head.appendChild(style);
  }
}

// Run when DOM is loaded
document.addEventListener('DOMContentLoaded', initializePage);