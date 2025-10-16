// Onboarding Management System
let employees = [];
let onboardings = [];
let templates = [];
let tasks = [];
let currentOnboarding = null;

// Initialize page
document.addEventListener('DOMContentLoaded', function() {
    loadEmployees();
    loadOnboardings();
    loadTemplates();
    loadTasks();
    setupEventListeners();
    
    // Set default start date to today
    document.getElementById('startDate').value = new Date().toISOString().split('T')[0];
});

function setupEventListeners() {
    const statusFilter = document.getElementById('statusFilter');
    statusFilter.addEventListener('change', filterOnboardings);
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

async function loadOnboardings() {
    try {
        const response = await fetch('http://localhost:5000/onboarding');
        onboardings = await response.json();
        updateOnboardingGrid();
        updateOnboardingStats();
    } catch (error) {
        console.error('Error loading onboardings:', error);
        showNotification('Error loading onboardings', 'error');
    }
}

async function loadTemplates() {
    try {
        const response = await fetch('http://localhost:5000/onboarding/templates');
        templates = await response.json();
        populateTemplateSelect();
    } catch (error) {
        console.error('Error loading templates:', error);
        showNotification('Error loading templates', 'error');
    }
}

async function loadTasks() {
    try {
        const response = await fetch('http://localhost:5000/onboarding/tasks/pending');
        tasks = await response.json();
        updateTasksTable();
    } catch (error) {
        console.error('Error loading tasks:', error);
        showNotification('Error loading tasks', 'error');
    }
}

function populateEmployeeSelects() {
    const employeeSelect = document.getElementById('employeeSelect');
    const mentorSelect = document.getElementById('mentorSelect');
    
    // Clear existing options
    employeeSelect.innerHTML = '<option value="">Choose an employee...</option>';
    mentorSelect.innerHTML = '<option value="">No mentor assigned</option>';
    
    // Filter employees who don't have active onboarding
    const activeEmployeeIds = onboardings
        .filter(o => o.status === 'in_progress')
        .map(o => o.employee_id);
    
    const availableEmployees = employees.filter(emp => 
        !activeEmployeeIds.includes(emp.id) && emp.status === 'active'
    );
    
    availableEmployees.forEach(emp => {
        const option = document.createElement('option');
        option.value = emp.id;
        option.textContent = `${emp.first_name} ${emp.last_name} - ${emp.position || 'No Position'}`;
        employeeSelect.appendChild(option);
    });
    
    // All active employees can be mentors
    employees.filter(emp => emp.status === 'active').forEach(emp => {
        const option = document.createElement('option');
        option.value = emp.id;
        option.textContent = `${emp.first_name} ${emp.last_name} - ${emp.position || 'No Position'}`;
        mentorSelect.appendChild(option);
    });
}

function populateTemplateSelect() {
    const templateSelect = document.getElementById('templateSelect');
    templateSelect.innerHTML = '<option value="">Choose a template...</option>';
    
    templates.filter(t => t.is_active).forEach(template => {
        const option = document.createElement('option');
        option.value = template.id;
        option.textContent = `${template.name} - ${template.description || ''}`;
        templateSelect.appendChild(option);
    });
}

function updateOnboardingGrid() {
    const grid = document.getElementById('onboardingGrid');
    
    if (onboardings.length === 0) {
        grid.innerHTML = '<div class="no-data">No onboarding processes found</div>';
        return;
    }
    
    const filteredOnboardings = filterOnboardingsByStatus();
    
    grid.innerHTML = filteredOnboardings.map(onboarding => {
        const progress = calculateProgress(onboarding);
        const statusClass = getStatusClass(onboarding.status);
        const daysRemaining = calculateDaysRemaining(onboarding);
        
        return `
            <div class="onboarding-card" onclick="viewOnboardingDetails(${onboarding.id})">
                <div class="onboarding-header">
                    <div class="employee-info">
                        <h4>${onboarding.employee_name}</h4>
                        <p>${onboarding.position || 'No Position'} • ${onboarding.department_name || 'No Department'}</p>
                    </div>
                    <div class="onboarding-status">
                        <span class="status-badge status-${statusClass}">${onboarding.status.replace('_', ' ')}</span>
                    </div>
                </div>
                <div class="onboarding-progress">
                    <div class="progress-info">
                        <span>Progress: ${progress.completed}/${progress.total} tasks</span>
                        <span>${Math.round(progress.percentage)}%</span>
                    </div>
                    <div class="progress-bar">
                        <div class="progress-fill" style="width: ${progress.percentage}%"></div>
                    </div>
                </div>
                <div class="onboarding-details">
                    <div class="detail-item">
                        <i class="fas fa-calendar-alt"></i>
                        <span>Started: ${formatDate(onboarding.start_date)}</span>
                    </div>
                    <div class="detail-item">
                        <i class="fas fa-clock"></i>
                        <span>${daysRemaining}</span>
                    </div>
                    ${onboarding.mentor_name ? `
                        <div class="detail-item">
                            <i class="fas fa-user-tie"></i>
                            <span>Mentor: ${onboarding.mentor_name}</span>
                        </div>
                    ` : ''}
                </div>
            </div>
        `;
    }).join('');
}

function filterOnboardingsByStatus() {
    const statusFilter = document.getElementById('statusFilter').value;
    
    if (statusFilter === 'all') {
        return onboardings;
    }
    
    if (statusFilter === 'overdue') {
        return onboardings.filter(o => {
            const expectedDate = new Date(o.expected_completion_date);
            const today = new Date();
            return o.status === 'in_progress' && expectedDate < today;
        });
    }
    
    return onboardings.filter(o => o.status === statusFilter);
}

function calculateProgress(onboarding) {
    const total = onboarding.total_tasks || 0;
    const completed = onboarding.completed_tasks || 0;
    const percentage = total > 0 ? (completed / total) * 100 : 0;
    
    return { total, completed, percentage };
}

function calculateDaysRemaining(onboarding) {
    if (onboarding.status === 'completed') {
        return 'Completed';
    }
    
    const expectedDate = new Date(onboarding.expected_completion_date);
    const today = new Date();
    const diffTime = expectedDate - today;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays < 0) {
        return `${Math.abs(diffDays)} days overdue`;
    } else if (diffDays === 0) {
        return 'Due today';
    } else {
        return `${diffDays} days remaining`;
    }
}

function getStatusClass(status) {
    const statusClasses = {
        'in_progress': 'info',
        'completed': 'success',
        'overdue': 'danger',
        'paused': 'warning'
    };
    return statusClasses[status] || 'secondary';
}

function updateTasksTable() {
    const tableBody = document.getElementById('tasksTable');
    
    if (tasks.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="7" class="text-center">No pending tasks found</td></tr>';
        return;
    }
    
    // Sort tasks by due date
    const sortedTasks = tasks.sort((a, b) => new Date(a.due_date) - new Date(b.due_date));
    
    tableBody.innerHTML = sortedTasks.map(task => {
        const isOverdue = new Date(task.due_date) < new Date();
        const statusClass = getTaskStatusClass(task.status, isOverdue);
        
        return `
            <tr class="${isOverdue ? 'overdue-row' : ''}">
                <td>
                    <div class="employee-cell">
                        <strong>${task.employee_name}</strong>
                        <div class="employee-id">${task.employee_id}</div>
                    </div>
                </td>
                <td>
                    <div class="task-cell">
                        <strong>${task.task_name}</strong>
                        <div class="task-description">${task.description || ''}</div>
                    </div>
                </td>
                <td>
                    <span class="category-badge category-${task.category}">
                        ${task.category.replace('_', ' ')}
                    </span>
                </td>
                <td>${task.assigned_to_name || task.assigned_to_role}</td>
                <td>
                    <div class="date-cell">
                        ${formatDate(task.due_date)}
                        ${isOverdue ? '<span class="overdue-indicator">OVERDUE</span>' : ''}
                    </div>
                </td>
                <td>
                    <span class="status-badge status-${statusClass}">
                        ${task.status.replace('_', ' ')}
                    </span>
                </td>
                <td>
                    <div class="action-buttons">
                        <button class="btn btn-sm btn-success" onclick="completeTask(${task.id})" title="Mark Complete">
                            <i class="fas fa-check"></i>
                        </button>
                        <button class="btn btn-sm btn-secondary" onclick="viewTaskDetails(${task.id})" title="View Details">
                            <i class="fas fa-eye"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

function getTaskStatusClass(status, isOverdue) {
    if (isOverdue && status === 'pending') return 'danger';
    
    const statusClasses = {
        'pending': 'warning',
        'in_progress': 'info',
        'completed': 'success',
        'skipped': 'secondary'
    };
    return statusClasses[status] || 'secondary';
}

function updateOnboardingStats() {
    const activeCount = onboardings.filter(o => o.status === 'in_progress').length;
    const completedThisMonth = onboardings.filter(o => {
        if (o.status !== 'completed' || !o.actual_completion_date) return false;
        const completedDate = new Date(o.actual_completion_date);
        const now = new Date();
        return completedDate.getMonth() === now.getMonth() && completedDate.getFullYear() === now.getFullYear();
    }).length;
    
    const overdueTasksCount = tasks.filter(task => {
        const dueDate = new Date(task.due_date);
        return dueDate < new Date() && task.status === 'pending';
    }).length;
    
    // Calculate average onboarding time
    const completedOnboardings = onboardings.filter(o => o.status === 'completed' && o.actual_completion_date);
    let avgDays = 0;
    if (completedOnboardings.length > 0) {
        const totalDays = completedOnboardings.reduce((sum, o) => {
            const start = new Date(o.start_date);
            const end = new Date(o.actual_completion_date);
            return sum + Math.ceil((end - start) / (1000 * 60 * 60 * 24));
        }, 0);
        avgDays = Math.round(totalDays / completedOnboardings.length);
    }
    
    document.getElementById('activeOnboardings').textContent = activeCount;
    document.getElementById('avgOnboardingTime').textContent = avgDays;
    document.getElementById('completedThisMonth').textContent = completedThisMonth;
    document.getElementById('overdueTasks').textContent = overdueTasksCount;
}

function showStartOnboardingModal() {
    populateEmployeeSelects();
    document.getElementById('startOnboardingModal').style.display = 'block';
}

function closeStartOnboardingModal() {
    document.getElementById('startOnboardingModal').style.display = 'none';
    document.getElementById('startOnboardingForm').reset();
}

async function startOnboarding() {
    const form = document.getElementById('startOnboardingForm');
    const formData = new FormData(form);
    
    const onboardingData = {
        employee_id: document.getElementById('employeeSelect').value,
        template_id: document.getElementById('templateSelect').value,
        start_date: document.getElementById('startDate').value,
        assigned_mentor_id: document.getElementById('mentorSelect').value || null,
        notes: document.getElementById('onboardingNotes').value
    };
    
    if (!onboardingData.employee_id || !onboardingData.template_id || !onboardingData.start_date) {
        showNotification('Please fill in all required fields', 'warning');
        return;
    }
    
    try {
        const response = await fetch('http://localhost:5000/onboarding/start', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(onboardingData)
        });
        
        if (response.ok) {
            const result = await response.json();
            showNotification('Onboarding started successfully', 'success');
            closeStartOnboardingModal();
            loadOnboardings();
            loadTasks();
        } else {
            const error = await response.json();
            showNotification(error.message || 'Error starting onboarding', 'error');
        }
    } catch (error) {
        console.error('Error starting onboarding:', error);
        showNotification('Error starting onboarding', 'error');
    }
}

async function viewOnboardingDetails(onboardingId) {
    try {
        const response = await fetch(`http://localhost:5000/onboarding/${onboardingId}/details`);
        const details = await response.json();
        
        currentOnboarding = details;
        
        document.getElementById('onboardingDetailTitle').textContent = 
            `${details.employee_name} - Onboarding Progress`;
        
        const content = document.getElementById('onboardingDetailContent');
        content.innerHTML = generateOnboardingDetailHTML(details);
        
        document.getElementById('onboardingDetailModal').style.display = 'block';
    } catch (error) {
        console.error('Error loading onboarding details:', error);
        showNotification('Error loading onboarding details', 'error');
    }
}

function generateOnboardingDetailHTML(details) {
    const progress = calculateProgress(details);
    
    return `
        <div class="onboarding-detail-header">
            <div class="employee-summary">
                <h4>${details.employee_name}</h4>
                <p>${details.position || 'No Position'} • ${details.department_name || 'No Department'}</p>
                <p>Started: ${formatDate(details.start_date)}</p>
                ${details.mentor_name ? `<p>Mentor: ${details.mentor_name}</p>` : ''}
            </div>
            <div class="progress-summary">
                <div class="progress-circle">
                    <div class="progress-text">${Math.round(progress.percentage)}%</div>
                </div>
                <p>${progress.completed} of ${progress.total} tasks completed</p>
            </div>
        </div>
        
        <div class="task-categories">
            ${generateTaskCategoriesHTML(details.tasks)}
        </div>
        
        ${details.notes ? `
            <div class="onboarding-notes">
                <h5>Notes</h5>
                <p>${details.notes}</p>
            </div>
        ` : ''}
    `;
}

function generateTaskCategoriesHTML(tasks) {
    const categories = {};
    
    tasks.forEach(task => {
        if (!categories[task.category]) {
            categories[task.category] = [];
        }
        categories[task.category].push(task);
    });
    
    return Object.entries(categories).map(([category, categoryTasks]) => `
        <div class="task-category">
            <h5 class="category-title">
                <i class="fas fa-${getCategoryIcon(category)}"></i>
                ${category.replace('_', ' ').toUpperCase()}
            </h5>
            <div class="task-list">
                ${categoryTasks.map(task => `
                    <div class="task-item ${task.status}">
                        <div class="task-checkbox">
                            <i class="fas fa-${task.status === 'completed' ? 'check-circle' : 'circle'}"></i>
                        </div>
                        <div class="task-content">
                            <div class="task-name">${task.task_name}</div>
                            <div class="task-meta">
                                Due: ${formatDate(task.due_date)} • 
                                Assigned to: ${task.assigned_to_name || task.assigned_to_role}
                                ${task.completed_date ? ` • Completed: ${formatDate(task.completed_date)}` : ''}
                            </div>
                            ${task.description ? `<div class="task-description">${task.description}</div>` : ''}
                        </div>
                        <div class="task-actions">
                            ${task.status !== 'completed' ? `
                                <button class="btn btn-sm btn-success" onclick="completeTask(${task.id})">
                                    <i class="fas fa-check"></i>
                                </button>
                            ` : ''}
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>
    `).join('');
}

function getCategoryIcon(category) {
    const icons = {
        'paperwork': 'file-alt',
        'it_setup': 'laptop',
        'orientation': 'handshake',
        'training': 'graduation-cap',
        'payroll': 'dollar-sign',
        'performance': 'chart-line',
        'mentorship': 'user-friends',
        'general': 'tasks'
    };
    return icons[category] || 'tasks';
}

function closeOnboardingDetailModal() {
    document.getElementById('onboardingDetailModal').style.display = 'none';
    currentOnboarding = null;
}

async function completeTask(taskId) {
    try {
        const response = await fetch(`http://localhost:5000/onboarding/tasks/${taskId}/complete`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                completed_by_id: 1, // TODO: Get from current user session
                notes: ''
            })
        });
        
        if (response.ok) {
            showNotification('Task marked as complete', 'success');
            loadTasks();
            loadOnboardings();
            
            // Refresh detail modal if open
            if (currentOnboarding) {
                viewOnboardingDetails(currentOnboarding.id);
            }
        } else {
            const error = await response.json();
            showNotification(error.message || 'Error completing task', 'error');
        }
    } catch (error) {
        console.error('Error completing task:', error);
        showNotification('Error completing task', 'error');
    }
}

async function generateWelcomePacket() {
    if (!currentOnboarding) return;
    
    try {
        const response = await fetch(`http://localhost:5000/onboarding/${currentOnboarding.id}/welcome-packet`, {
            method: 'POST'
        });
        
        if (response.ok) {
            showNotification('Welcome packet generated successfully', 'success');
        } else {
            const error = await response.json();
            showNotification(error.message || 'Error generating welcome packet', 'error');
        }
    } catch (error) {
        console.error('Error generating welcome packet:', error);
        showNotification('Error generating welcome packet', 'error');
    }
}

function showTemplateModal() {
    // Template management functionality
    showNotification('Template management coming soon', 'info');
}

function closeTemplateModal() {
    document.getElementById('templateModal').style.display = 'none';
}

function refreshOnboardings() {
    loadOnboardings();
    loadTasks();
    showNotification('Data refreshed', 'success');
}

function filterOnboardings() {
    updateOnboardingGrid();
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

// Close modals when clicking outside
window.onclick = function(event) {
    const modals = ['startOnboardingModal', 'onboardingDetailModal', 'templateModal'];
    modals.forEach(modalId => {
        const modal = document.getElementById(modalId);
        if (event.target === modal) {
            modal.style.display = 'none';
        }
    });
}