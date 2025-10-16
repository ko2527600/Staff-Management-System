// Compliance Management System
let employees = [];
let departments = [];
let complianceRules = [];
let complianceTracking = [];
let dashboardData = {};

// Initialize page
document.addEventListener('DOMContentLoaded', function() {
    loadEmployees();
    loadDepartments();
    loadComplianceRules();
    loadComplianceTracking();
    loadDashboardData();
    setupEventListeners();
});

function setupEventListeners() {
    const departmentFilter = document.getElementById('departmentFilter');
    departmentFilter.addEventListener('change', filterData);
}

async function loadEmployees() {
    try {
        const response = await fetch('http://localhost:5000/employees');
        employees = await response.json();
        populateEmployeeSelects();
    } catch (error) {
        console.error('Error loading employees:', error);
        showNotification('Error loading employees', 'error');
    }
}

async function loadDepartments() {
    try {
        const response = await fetch('http://localhost:5000/departments');
        departments = await response.json();
        populateDepartmentSelects();
    } catch (error) {
        console.error('Error loading departments:', error);
        showNotification('Error loading departments', 'error');
    }
}

async function loadComplianceRules() {
    try {
        const response = await fetch('http://localhost:5000/compliance/rules');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        complianceRules = await response.json();
        updateRulesTab();
        populateRuleSelects();
    } catch (error) {
        console.error('Error loading compliance rules:', error);
        complianceRules = [];
        updateRulesTab();
        showNotification('Error loading compliance rules', 'error');
    }
}

async function loadComplianceTracking() {
    try {
        const response = await fetch('http://localhost:5000/compliance/tracking');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        complianceTracking = await response.json();
        updateTrackingTab();
        loadViolations();
    } catch (error) {
        console.error('Error loading compliance tracking:', error);
        complianceTracking = [];
        updateTrackingTab();
        showNotification('Error loading compliance tracking', 'error');
    }
}

async function loadDashboardData() {
    try {
        const response = await fetch('http://localhost:5000/compliance/dashboard');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        dashboardData = await response.json();
        updateDashboardStats();
        updateCategoryChart();
        updateUpcomingDeadlines();
    } catch (error) {
        console.error('Error loading dashboard data:', error);
        showNotification('Error loading dashboard data', 'error');
    }
}

async function loadViolations() {
    try {
        const response = await fetch('http://localhost:5000/compliance/violations');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const violations = await response.json();
        updateViolationsTab(violations);
    } catch (error) {
        console.error('Error loading violations:', error);
        showNotification('Error loading violations', 'error');
    }
}

function populateEmployeeSelects() {
    const employeeSelect = document.getElementById('trackingEmployee');
    employeeSelect.innerHTML = '<option value="">Select employee...</option>';
    
    employees.filter(emp => emp.status === 'active').forEach(emp => {
        const option = document.createElement('option');
        option.value = emp.id;
        option.textContent = `${emp.first_name} ${emp.last_name} - ${emp.position || 'No Position'}`;
        employeeSelect.appendChild(option);
    });
}

function populateDepartmentSelects() {
    const departmentFilter = document.getElementById('departmentFilter');
    const ruleDepartment = document.getElementById('ruleDepartment');
    
    // Clear existing options (keep "All Departments" for filter)
    departmentFilter.innerHTML = '<option value="">All Departments</option>';
    ruleDepartment.innerHTML = '<option value="">All Departments</option>';
    
    departments.forEach(dept => {
        const option1 = document.createElement('option');
        option1.value = dept.id;
        option1.textContent = dept.department_name;
        departmentFilter.appendChild(option1);
        
        const option2 = document.createElement('option');
        option2.value = dept.id;
        option2.textContent = dept.department_name;
        ruleDepartment.appendChild(option2);
    });
}

function populateRuleSelects() {
    const ruleSelect = document.getElementById('trackingRule');
    ruleSelect.innerHTML = '<option value="">Select rule...</option>';
    
    complianceRules.filter(rule => rule.is_active).forEach(rule => {
        const option = document.createElement('option');
        option.value = rule.id;
        option.textContent = `${rule.rule_name} (${rule.category})`;
        ruleSelect.appendChild(option);
    });
}

function updateDashboardStats() {
    if (!dashboardData.statistics) return;
    
    const stats = dashboardData.statistics;
    document.getElementById('totalRules').textContent = stats.active_rules || 0;
    document.getElementById('compliantCount').textContent = stats.compliant_count || 0;
    document.getElementById('nonCompliantCount').textContent = stats.non_compliant_count || 0;
    document.getElementById('upcomingReviews').textContent = stats.upcoming_reviews || 0;
}

function updateCategoryChart() {
    const container = document.getElementById('categoryChart');
    
    if (!dashboardData.categories || dashboardData.categories.length === 0) {
        container.innerHTML = '<div class="no-data">No compliance data available</div>';
        return;
    }
    
    container.innerHTML = dashboardData.categories.map(category => {
        const total = category.total || 1;
        const compliant = category.compliant || 0;
        const percentage = Math.round((compliant / total) * 100);
        
        return `
            <div class="category-item">
                <div class="category-header">
                    <span class="category-name">${category.category}</span>
                    <span class="category-percentage">${percentage}%</span>
                </div>
                <div class="category-progress">
                    <div class="progress-bar">
                        <div class="progress-fill" style="width: ${percentage}%"></div>
                    </div>
                    <div class="category-stats">
                        <span>${compliant}/${total} compliant</span>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

function updateUpcomingDeadlines() {
    const container = document.getElementById('upcomingDeadlines');
    
    if (!dashboardData.upcoming_deadlines || dashboardData.upcoming_deadlines.length === 0) {
        container.innerHTML = '<div class="no-data">No upcoming deadlines</div>';
        return;
    }
    
    container.innerHTML = dashboardData.upcoming_deadlines.map(deadline => {
        const daysUntil = Math.ceil((new Date(deadline.next_review_date) - new Date()) / (1000 * 60 * 60 * 24));
        const urgencyClass = daysUntil < 0 ? 'overdue' : daysUntil <= 7 ? 'urgent' : 'upcoming';
        
        return `
            <div class="deadline-item ${urgencyClass}">
                <div class="deadline-info">
                    <h5>${deadline.rule_name}</h5>
                    <p>${deadline.employee_name}</p>
                </div>
                <div class="deadline-date">
                    <span class="days-until">${daysUntil < 0 ? 'Overdue' : `${daysUntil} days`}</span>
                    <span class="review-date">${formatDate(deadline.next_review_date)}</span>
                </div>
            </div>
        `;
    }).join('');
}

function updateRulesTab() {
    const grid = document.getElementById('rulesGrid');
    
    if (!Array.isArray(complianceRules) || complianceRules.length === 0) {
        grid.innerHTML = '<div class="no-data">No compliance rules found</div>';
        return;
    }
    
    grid.innerHTML = complianceRules.map(rule => {
        const complianceRate = rule.tracking_count > 0 ? 
            Math.round((rule.compliant_count / rule.tracking_count) * 100) : 0;
        
        return `
            <div class="rule-card">
                <div class="rule-header">
                    <div class="rule-info">
                        <h4>${rule.rule_name}</h4>
                        <div class="rule-meta">
                            <span class="rule-category">${rule.category}</span>
                            <span class="rule-priority priority-${rule.priority}">${rule.priority}</span>
                            <span class="rule-frequency">${rule.compliance_frequency}</span>
                        </div>
                    </div>
                    <div class="rule-stats">
                        <div class="compliance-rate">
                            <span class="rate-number">${complianceRate}%</span>
                            <span class="rate-label">Compliant</span>
                        </div>
                    </div>
                </div>
                <div class="rule-description">
                    ${rule.description || 'No description available'}
                </div>
                <div class="rule-details">
                    ${rule.regulatory_body ? `
                        <div class="detail-item">
                            <i class="fas fa-building"></i>
                            <span>Regulatory Body: ${rule.regulatory_body}</span>
                        </div>
                    ` : ''}
                    ${rule.department_name ? `
                        <div class="detail-item">
                            <i class="fas fa-users"></i>
                            <span>Department: ${rule.department_name}</span>
                        </div>
                    ` : ''}
                    <div class="detail-item">
                        <i class="fas fa-chart-line"></i>
                        <span>Tracking: ${rule.compliant_count}/${rule.tracking_count} employees</span>
                    </div>
                </div>
                <div class="rule-actions">
                    <button class="btn btn-sm btn-primary" onclick="trackRule(${rule.id})">
                        <i class="fas fa-user-plus"></i> Track Employees
                    </button>
                    <button class="btn btn-sm btn-secondary" onclick="editRule(${rule.id})">
                        <i class="fas fa-edit"></i> Edit
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

function updateTrackingTab() {
    const grid = document.getElementById('trackingGrid');
    
    if (!Array.isArray(complianceTracking) || complianceTracking.length === 0) {
        grid.innerHTML = '<div class="no-data">No compliance tracking found</div>';
        return;
    }
    
    grid.innerHTML = complianceTracking.map(tracking => {
        const statusClass = getStatusClass(tracking.compliance_status);
        const isOverdue = tracking.next_review_date && new Date(tracking.next_review_date) < new Date();
        
        return `
            <div class="tracking-card ${isOverdue ? 'overdue' : ''}" onclick="viewTrackingDetails(${tracking.id})">
                <div class="tracking-header">
                    <div class="tracking-info">
                        <h4>${tracking.rule_name}</h4>
                        <p>${tracking.employee_name} • ${tracking.department_name || 'No Department'}</p>
                        <div class="tracking-meta">
                            <span class="tracking-category">${tracking.category}</span>
                            <span class="tracking-priority priority-${tracking.priority}">${tracking.priority}</span>
                        </div>
                    </div>
                    <div class="tracking-status">
                        <span class="status-badge status-${statusClass}">${tracking.compliance_status.replace('_', ' ')}</span>
                    </div>
                </div>
                <div class="tracking-details">
                    ${tracking.last_review_date ? `
                        <div class="detail-item">
                            <i class="fas fa-calendar-check"></i>
                            <span>Last Review: ${formatDate(tracking.last_review_date)}</span>
                        </div>
                    ` : ''}
                    ${tracking.next_review_date ? `
                        <div class="detail-item">
                            <i class="fas fa-calendar-times"></i>
                            <span>Next Review: ${formatDate(tracking.next_review_date)}</span>
                        </div>
                    ` : ''}
                    ${isOverdue ? `
                        <div class="detail-item overdue">
                            <i class="fas fa-exclamation-triangle"></i>
                            <span>Review Overdue</span>
                        </div>
                    ` : ''}
                </div>
            </div>
        `;
    }).join('');
}

function updateViolationsTab(violations) {
    const grid = document.getElementById('violationsGrid');
    
    if (!Array.isArray(violations) || violations.length === 0) {
        grid.innerHTML = '<div class="no-data">No compliance violations found</div>';
        return;
    }
    
    grid.innerHTML = violations.map(violation => {
        const urgencyClass = getUrgencyClass(violation.urgency_level);
        
        return `
            <div class="violation-card ${urgencyClass}">
                <div class="violation-header">
                    <div class="violation-info">
                        <h4>${violation.rule_name}</h4>
                        <p>${violation.employee_name} • ${violation.department_name || 'No Department'}</p>
                        <div class="violation-meta">
                            <span class="violation-category">${violation.category}</span>
                            <span class="violation-priority priority-${violation.priority}">${violation.priority}</span>
                            <span class="urgency-badge urgency-${violation.urgency_level}">${violation.urgency_level}</span>
                        </div>
                    </div>
                </div>
                <div class="violation-details">
                    ${violation.regulatory_body ? `
                        <div class="detail-item">
                            <i class="fas fa-building"></i>
                            <span>Regulatory Body: ${violation.regulatory_body}</span>
                        </div>
                    ` : ''}
                    <div class="detail-item">
                        <i class="fas fa-calendar-times"></i>
                        <span>Review Due: ${formatDate(violation.next_review_date)}</span>
                    </div>
                    ${violation.notes ? `
                        <div class="detail-item">
                            <i class="fas fa-sticky-note"></i>
                            <span>Notes: ${violation.notes}</span>
                        </div>
                    ` : ''}
                </div>
                <div class="violation-actions">
                    <button class="btn btn-sm btn-success" onclick="resolveViolation(${violation.id})">
                        <i class="fas fa-check"></i> Resolve
                    </button>
                    <button class="btn btn-sm btn-info" onclick="viewTrackingDetails(${violation.id})">
                        <i class="fas fa-eye"></i> Details
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

function getStatusClass(status) {
    const statusClasses = {
        'compliant': 'success',
        'non_compliant': 'danger',
        'pending': 'warning'
    };
    return statusClasses[status] || 'secondary';
}

function getUrgencyClass(urgency) {
    const urgencyClasses = {
        'overdue': 'danger',
        'urgent': 'warning',
        'upcoming': 'info',
        'future': 'secondary'
    };
    return urgencyClasses[urgency] || 'secondary';
}

function switchTab(tabName) {
    // Hide all tab contents
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.remove('active');
    });
    
    // Remove active class from all tab buttons
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    
    // Show selected tab content
    document.getElementById(tabName + 'Tab').classList.add('active');
    
    // Add active class to selected tab button
    document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');
}

function showAddRuleModal() {
    document.getElementById('addRuleModal').style.display = 'block';
}

function closeAddRuleModal() {
    document.getElementById('addRuleModal').style.display = 'none';
    document.getElementById('addRuleForm').reset();
}

function showTrackingModal() {
    document.getElementById('trackingModal').style.display = 'block';
}

function closeTrackingModal() {
    document.getElementById('trackingModal').style.display = 'none';
    document.getElementById('trackingForm').reset();
}

async function addRule() {
    const ruleData = {
        rule_name: document.getElementById('ruleName').value,
        description: document.getElementById('ruleDescription').value,
        category: document.getElementById('ruleCategory').value,
        regulatory_body: document.getElementById('regulatoryBody').value,
        compliance_frequency: document.getElementById('complianceFrequency').value,
        priority: document.getElementById('rulePriority').value,
        department_id: document.getElementById('ruleDepartment').value || null,
        required_actions: document.getElementById('requiredActions').value,
        documentation_required: document.getElementById('documentationRequired').checked
    };
    
    if (!ruleData.rule_name || !ruleData.category) {
        showNotification('Please fill in rule name and category', 'warning');
        return;
    }
    
    try {
        const response = await fetch('http://localhost:5000/compliance/rules', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(ruleData)
        });
        
        if (response.ok) {
            showNotification('Compliance rule added successfully', 'success');
            closeAddRuleModal();
            loadComplianceRules();
            loadDashboardData();
        } else {
            const error = await response.json();
            showNotification(error.message || 'Error adding compliance rule', 'error');
        }
    } catch (error) {
        console.error('Error adding compliance rule:', error);
        showNotification('Error adding compliance rule', 'error');
    }
}

async function addTracking() {
    const trackingData = {
        rule_id: document.getElementById('trackingRule').value,
        employee_id: document.getElementById('trackingEmployee').value,
        compliance_status: document.getElementById('trackingStatus').value,
        next_review_date: document.getElementById('nextReviewDate').value,
        notes: document.getElementById('trackingNotes').value
    };
    
    if (!trackingData.rule_id || !trackingData.employee_id) {
        showNotification('Please select both rule and employee', 'warning');
        return;
    }
    
    try {
        const response = await fetch('http://localhost:5000/compliance/tracking', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(trackingData)
        });
        
        if (response.ok) {
            showNotification('Compliance tracking started successfully', 'success');
            closeTrackingModal();
            loadComplianceTracking();
            loadDashboardData();
        } else {
            const error = await response.json();
            showNotification(error.message || 'Error starting compliance tracking', 'error');
        }
    } catch (error) {
        console.error('Error starting compliance tracking:', error);
        showNotification('Error starting compliance tracking', 'error');
    }
}

function refreshData() {
    loadComplianceRules();
    loadComplianceTracking();
    loadDashboardData();
    showNotification('Data refreshed', 'success');
}

function filterData() {
    // Implement filtering logic based on department selection
    const departmentId = document.getElementById('departmentFilter').value;
    // This would filter the displayed data - implementation depends on requirements
}

function formatDate(dateString) {
    return new Date(dateString).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });
}

function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `
        <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : type === 'warning' ? 'exclamation-triangle' : 'info-circle'}"></i>
        <span>${message}</span>
    `;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.remove();
    }, 3000);
}

// Placeholder functions for future implementation
function trackRule(ruleId) {
    // Pre-select the rule and open tracking modal
    document.getElementById('trackingRule').value = ruleId;
    showTrackingModal();
}

function editRule(ruleId) {
    showNotification('Edit rule functionality coming soon', 'info');
}

function viewTrackingDetails(trackingId) {
    showNotification('Tracking details functionality coming soon', 'info');
}

function resolveViolation(violationId) {
    showNotification('Resolve violation functionality coming soon', 'info');
}

// Close modals when clicking outside
window.onclick = function(event) {
    const modals = ['addRuleModal', 'trackingModal'];
    modals.forEach(modalId => {
        const modal = document.getElementById(modalId);
        if (event.target === modal) {
            modal.style.display = 'none';
        }
    });
}