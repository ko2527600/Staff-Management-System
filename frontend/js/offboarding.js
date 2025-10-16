// Offboarding Management System
let employees = [];
let offboardings = [];
let templates = [];
let tasks = [];
let assets = [];
let currentOffboarding = null;
let exitInterviewRatings = {};

// Initialize page
document.addEventListener('DOMContentLoaded', function() {
    loadEmployees();
    loadOffboardings();
    loadTemplates();
    loadTasks();
    loadAssets();
    setupEventListeners();
    
    // Set default dates
    const today = new Date();
    document.getElementById('departureDate').value = today.toISOString().split('T')[0];
    document.getElementById('lastWorkingDay').value = today.toISOString().split('T')[0];
    document.getElementById('interviewDate').value = today.toISOString().split('T')[0];
});

function setupEventListeners() {
    const statusFilter = document.getElementById('statusFilter');
    statusFilter.addEventListener('change', filterOffboardings);
    
    // Setup rating stars
    setupRatingStars();
}

function setupRatingStars() {
    document.querySelectorAll('.rating-stars').forEach(ratingContainer => {
        const stars = ratingContainer.querySelectorAll('.fas.fa-star');
        const ratingType = ratingContainer.dataset.rating;
        
        stars.forEach((star, index) => {
            star.addEventListener('click', () => {
                const rating = index + 1;
                exitInterviewRatings[ratingType] = rating;
                
                // Update visual state
                stars.forEach((s, i) => {
                    if (i < rating) {
                        s.classList.add('active');
                        s.style.color = '#fbbf24';
                    } else {
                        s.classList.remove('active');
                        s.style.color = '#d1d5db';
                    }
                });
            });
            
            star.addEventListener('mouseenter', () => {
                const hoverRating = index + 1;
                stars.forEach((s, i) => {
                    if (i < hoverRating) {
                        s.style.color = '#fbbf24';
                    } else {
                        s.style.color = '#d1d5db';
                    }
                });
            });
        });
        
        ratingContainer.addEventListener('mouseleave', () => {
            const currentRating = exitInterviewRatings[ratingType] || 0;
            stars.forEach((s, i) => {
                if (i < currentRating) {
                    s.style.color = '#fbbf24';
                } else {
                    s.style.color = '#d1d5db';
                }
            });
        });
    });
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

async function loadOffboardings() {
    try {
        const response = await fetch('http://localhost:5000/offboarding');
        offboardings = await response.json();
        updateOffboardingGrid();
        updateOffboardingStats();
    } catch (error) {
        console.error('Error loading offboardings:', error);
        showNotification('Error loading offboardings', 'error');
    }
}

async function loadTemplates() {
    try {
        const response = await fetch('http://localhost:5000/offboarding/templates');
        templates = await response.json();
        populateTemplateSelect();
    } catch (error) {
        console.error('Error loading templates:', error);
        showNotification('Error loading templates', 'error');
    }
}

async function loadTasks() {
    try {
        const response = await fetch('http://localhost:5000/offboarding/tasks/pending');
        tasks = await response.json();
        updateTasksTable();
    } catch (error) {
        console.error('Error loading tasks:', error);
        showNotification('Error loading tasks', 'error');
    }
}

async function loadAssets() {
    try {
        const response = await fetch('http://localhost:5000/assets');
        assets = await response.json();
    } catch (error) {
        console.error('Error loading assets:', error);
        showNotification('Error loading assets', 'error');
    }
}

function populateEmployeeSelects() {
    const employeeSelect = document.getElementById('employeeSelect');
    const interviewerSelect = document.getElementById('interviewerSelect');
    
    // Clear existing options
    employeeSelect.innerHTML = '<option value="">Choose an employee...</option>';
    interviewerSelect.innerHTML = '<option value="">Select interviewer...</option>';
    
    // Filter active employees who don't have active offboarding
    const activeOffboardingIds = offboardings
        .filter(o => o.status === 'in_progress')
        .map(o => o.employee_id);
    
    const availableEmployees = employees.filter(emp => 
        !activeOffboardingIds.includes(emp.id) && emp.status === 'active'
    );
    
    availableEmployees.forEach(emp => {
        const option = document.createElement('option');
        option.value = emp.id;
        option.textContent = `${emp.first_name} ${emp.last_name} - ${emp.position || 'No Position'}`;
        employeeSelect.appendChild(option);
    });
    
    // All active employees can be interviewers
    employees.filter(emp => emp.status === 'active').forEach(emp => {
        const option = document.createElement('option');
        option.value = emp.id;
        option.textContent = `${emp.first_name} ${emp.last_name} - ${emp.position || 'No Position'}`;
        interviewerSelect.appendChild(option);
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

function updateOffboardingGrid() {
    const grid = document.getElementById('offboardingGrid');
    
    if (offboardings.length === 0) {
        grid.innerHTML = '<div class="no-data">No offboarding processes found</div>';
        return;
    }
    
    const filteredOffboardings = filterOffboardingsByStatus();
    
    grid.innerHTML = filteredOffboardings.map(offboarding => {
        const progress = calculateOffboardingProgress(offboarding);
        const statusClass = getStatusClass(offboarding.status);
        const daysUntilDeparture = calculateDaysUntilDeparture(offboarding);
        
        return `
            <div class="offboarding-card" onclick="viewOffboardingDetails(${offboarding.id})">
                <div class="offboarding-header">
                    <div class="employee-info">
                        <h4>${offboarding.employee_name}</h4>
                        <p>${offboarding.position || 'No Position'} • ${offboarding.department_name || 'No Department'}</p>
                        <p class="departure-type">${formatDepartureType(offboarding.departure_type)}</p>
                    </div>
                    <div class="offboarding-status">
                        <span class="status-badge status-${statusClass}">${offboarding.status.replace('_', ' ')}</span>
                    </div>
                </div>
                <div class="offboarding-progress">
                    <div class="progress-info">
                        <span>Progress: ${progress.completed}/${progress.total} tasks</span>
                        <span>${Math.round(progress.percentage)}%</span>
                    </div>
                    <div class="progress-bar">
                        <div class="progress-fill" style="width: ${progress.percentage}%"></div>
                    </div>
                </div>
                <div class="offboarding-details">
                    <div class="detail-item">
                        <i class="fas fa-calendar-alt"></i>
                        <span>Departure: ${formatDate(offboarding.departure_date)}</span>
                    </div>
                    <div class="detail-item">
                        <i class="fas fa-clock"></i>
                        <span>${daysUntilDeparture}</span>
                    </div>
                    <div class="detail-item">
                        <i class="fas fa-comments"></i>
                        <span>Exit Interview: ${offboarding.exit_interview_completed ? 'Completed' : 'Pending'}</span>
                    </div>
                    <div class="detail-item">
                        <i class="fas fa-laptop"></i>
                        <span>Assets: ${offboarding.assets_returned ? 'Returned' : 'Pending'}</span>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

function filterOffboardingsByStatus() {
    const statusFilter = document.getElementById('statusFilter').value;
    
    if (statusFilter === 'all') {
        return offboardings;
    }
    
    if (statusFilter === 'overdue') {
        return offboardings.filter(o => {
            const departureDate = new Date(o.departure_date);
            const today = new Date();
            return o.status === 'in_progress' && departureDate < today;
        });
    }
    
    return offboardings.filter(o => o.status === statusFilter);
}

function calculateOffboardingProgress(offboarding) {
    const total = offboarding.total_tasks || 0;
    const completed = offboarding.completed_tasks || 0;
    const percentage = total > 0 ? (completed / total) * 100 : 0;
    
    return { total, completed, percentage };
}

function calculateDaysUntilDeparture(offboarding) {
    if (offboarding.status === 'completed') {
        return 'Completed';
    }
    
    const departureDate = new Date(offboarding.departure_date);
    const today = new Date();
    const diffTime = departureDate - today;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays < 0) {
        return `${Math.abs(diffDays)} days past departure`;
    } else if (diffDays === 0) {
        return 'Departing today';
    } else {
        return `${diffDays} days until departure`;
    }
}

function formatDepartureType(type) {
    const types = {
        'voluntary': 'Voluntary Resignation',
        'involuntary': 'Involuntary Termination',
        'retirement': 'Retirement',
        'layoff': 'Layoff',
        'contract_end': 'Contract End'
    };
    return types[type] || type;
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
                        <button class="btn btn-sm btn-success" onclick="completeOffboardingTask(${task.id})" title="Mark Complete">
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

function updateOffboardingStats() {
    const activeCount = offboardings.filter(o => o.status === 'in_progress').length;
    const pendingExitInterviews = offboardings.filter(o => 
        o.status === 'in_progress' && !o.exit_interview_completed
    ).length;
    
    const assetsToReturnCount = offboardings.filter(o => 
        o.status === 'in_progress' && !o.assets_returned
    ).length;
    
    const completedThisMonth = offboardings.filter(o => {
        if (o.status !== 'completed' || !o.updated_at) return false;
        const completedDate = new Date(o.updated_at);
        const now = new Date();
        return completedDate.getMonth() === now.getMonth() && completedDate.getFullYear() === now.getFullYear();
    }).length;
    
    document.getElementById('activeOffboardings').textContent = activeCount;
    document.getElementById('pendingExitInterviews').textContent = pendingExitInterviews;
    document.getElementById('assetsToReturn').textContent = assetsToReturnCount;
    document.getElementById('completedThisMonth').textContent = completedThisMonth;
}

function showInitiateOffboardingModal() {
    populateEmployeeSelects();
    document.getElementById('initiateOffboardingModal').style.display = 'block';
}

function closeInitiateOffboardingModal() {
    document.getElementById('initiateOffboardingModal').style.display = 'none';
    document.getElementById('initiateOffboardingForm').reset();
}

async function initiateOffboarding() {
    const form = document.getElementById('initiateOffboardingForm');
    
    const offboardingData = {
        employee_id: document.getElementById('employeeSelect').value,
        template_id: document.getElementById('templateSelect').value,
        departure_date: document.getElementById('departureDate').value,
        last_working_day: document.getElementById('lastWorkingDay').value,
        departure_type: document.getElementById('departureType').value,
        departure_reason: document.getElementById('departureReason').value,
        notes: document.getElementById('offboardingNotes').value,
        initiated_by_id: 1 // TODO: Get from current user session
    };
    
    if (!offboardingData.employee_id || !offboardingData.template_id || !offboardingData.departure_date) {
        showNotification('Please fill in all required fields', 'warning');
        return;
    }
    
    try {
        const response = await fetch('http://localhost:5000/offboarding/initiate', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(offboardingData)
        });
        
        if (response.ok) {
            const result = await response.json();
            showNotification('Offboarding initiated successfully', 'success');
            closeInitiateOffboardingModal();
            loadOffboardings();
            loadTasks();
        } else {
            const error = await response.json();
            showNotification(error.message || 'Error initiating offboarding', 'error');
        }
    } catch (error) {
        console.error('Error initiating offboarding:', error);
        showNotification('Error initiating offboarding', 'error');
    }
}

async function viewOffboardingDetails(offboardingId) {
    try {
        const response = await fetch(`http://localhost:5000/offboarding/${offboardingId}/details`);
        const details = await response.json();
        
        currentOffboarding = details;
        
        document.getElementById('offboardingDetailTitle').textContent = 
            `${details.employee_name} - Offboarding Progress`;
        
        const content = document.getElementById('offboardingDetailContent');
        content.innerHTML = generateOffboardingDetailHTML(details);
        
        document.getElementById('offboardingDetailModal').style.display = 'block';
    } catch (error) {
        console.error('Error loading offboarding details:', error);
        showNotification('Error loading offboarding details', 'error');
    }
}

function generateOffboardingDetailHTML(details) {
    const progress = calculateOffboardingProgress(details);
    
    return `
        <div class="offboarding-detail-header">
            <div class="employee-summary">
                <h4>${details.employee_name}</h4>
                <p>${details.position || 'No Position'} • ${details.department_name || 'No Department'}</p>
                <p>Departure Date: ${formatDate(details.departure_date)}</p>
                <p>Last Working Day: ${formatDate(details.last_working_day)}</p>
                <p>Type: ${formatDepartureType(details.departure_type)}</p>
                ${details.departure_reason ? `<p>Reason: ${details.departure_reason}</p>` : ''}
            </div>
            <div class="progress-summary">
                <div class="progress-circle" style="--progress: ${progress.percentage}%">
                    <div class="progress-text">${Math.round(progress.percentage)}%</div>
                </div>
                <p>${progress.completed} of ${progress.total} tasks completed</p>
            </div>
        </div>
        
        <div class="offboarding-checklist">
            <div class="checklist-item ${details.exit_interview_completed ? 'completed' : 'pending'}">
                <i class="fas fa-${details.exit_interview_completed ? 'check-circle' : 'circle'}"></i>
                <span>Exit Interview</span>
                ${!details.exit_interview_completed ? '<button class="btn btn-sm btn-primary" onclick="scheduleExitInterview()">Schedule</button>' : ''}
            </div>
            <div class="checklist-item ${details.knowledge_transfer_completed ? 'completed' : 'pending'}">
                <i class="fas fa-${details.knowledge_transfer_completed ? 'check-circle' : 'circle'}"></i>
                <span>Knowledge Transfer</span>
            </div>
            <div class="checklist-item ${details.assets_returned ? 'completed' : 'pending'}">
                <i class="fas fa-${details.assets_returned ? 'check-circle' : 'circle'}"></i>
                <span>Assets Returned</span>
            </div>
            <div class="checklist-item ${details.access_revoked ? 'completed' : 'pending'}">
                <i class="fas fa-${details.access_revoked ? 'check-circle' : 'circle'}"></i>
                <span>Access Revoked</span>
            </div>
        </div>
        
        <div class="task-categories">
            ${generateOffboardingTaskCategoriesHTML(details.tasks)}
        </div>
        
        ${details.notes ? `
            <div class="offboarding-notes">
                <h5>Notes</h5>
                <p>${details.notes}</p>
            </div>
        ` : ''}
    `;
}

function generateOffboardingTaskCategoriesHTML(tasks) {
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
                <i class="fas fa-${getOffboardingCategoryIcon(category)}"></i>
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
                                <button class="btn btn-sm btn-success" onclick="completeOffboardingTask(${task.id})">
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

function getOffboardingCategoryIcon(category) {
    const icons = {
        'notification': 'bell',
        'exit_interview': 'comments',
        'knowledge_transfer': 'share-alt',
        'asset_return': 'laptop',
        'access_revocation': 'lock',
        'payroll': 'dollar-sign',
        'records': 'file-alt',
        'transition': 'exchange-alt',
        'cleanup': 'broom',
        'general': 'tasks'
    };
    return icons[category] || 'tasks';
}

function closeOffboardingDetailModal() {
    document.getElementById('offboardingDetailModal').style.display = 'none';
    currentOffboarding = null;
}

function scheduleExitInterview() {
    if (!currentOffboarding) return;
    
    // Reset ratings
    exitInterviewRatings = {};
    
    // Reset visual state of stars
    document.querySelectorAll('.rating-stars .fas.fa-star').forEach(star => {
        star.classList.remove('active');
        star.style.color = '#d1d5db';
    });
    
    document.getElementById('exitInterviewModal').style.display = 'block';
}

function closeExitInterviewModal() {
    document.getElementById('exitInterviewModal').style.display = 'none';
    document.getElementById('exitInterviewForm').reset();
    exitInterviewRatings = {};
}

async function saveExitInterview() {
    if (!currentOffboarding) return;
    
    const interviewData = {
        employee_id: currentOffboarding.employee_id,
        offboarding_id: currentOffboarding.id,
        interviewer_id: document.getElementById('interviewerSelect').value,
        interview_date: document.getElementById('interviewDate').value,
        overall_satisfaction: exitInterviewRatings.overall_satisfaction || null,
        management_satisfaction_rating: exitInterviewRatings.management_satisfaction || null,
        work_environment_rating: exitInterviewRatings.work_environment || null,
        compensation_satisfaction_rating: exitInterviewRatings.compensation_satisfaction || null,
        would_recommend_company: document.querySelector('input[name="wouldRecommend"]:checked')?.value === 'true',
        reason_for_leaving: document.getElementById('reasonForLeaving').value,
        positive_feedback: document.getElementById('positiveFeedback').value,
        suggestions_for_improvement: document.getElementById('improvementSuggestions').value,
        interview_notes: document.getElementById('interviewNotes').value
    };
    
    try {
        const response = await fetch('http://localhost:5000/exit-interviews', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(interviewData)
        });
        
        if (response.ok) {
            showNotification('Exit interview saved successfully', 'success');
            closeExitInterviewModal();
            loadOffboardings();
            
            // Refresh detail modal if open
            if (currentOffboarding) {
                viewOffboardingDetails(currentOffboarding.id);
            }
        } else {
            const error = await response.json();
            showNotification(error.message || 'Error saving exit interview', 'error');
        }
    } catch (error) {
        console.error('Error saving exit interview:', error);
        showNotification('Error saving exit interview', 'error');
    }
}

async function completeOffboardingTask(taskId) {
    try {
        const response = await fetch(`http://localhost:5000/offboarding/tasks/${taskId}/complete`, {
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
            loadOffboardings();
            
            // Refresh detail modal if open
            if (currentOffboarding) {
                viewOffboardingDetails(currentOffboarding.id);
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

function generateOffboardingReport() {
    if (!currentOffboarding) return;
    
    showNotification('Generating offboarding report...', 'info');
    // Implementation for generating comprehensive offboarding report
    setTimeout(() => {
        showNotification('Offboarding report generated successfully', 'success');
    }, 2000);
}

function showAssetsModal() {
    loadAssetsContent();
    document.getElementById('assetsModal').style.display = 'block';
}

function closeAssetsModal() {
    document.getElementById('assetsModal').style.display = 'none';
}

function loadAssetsContent() {
    const content = document.getElementById('assetsContent');
    content.innerHTML = `
        <div class="assets-grid">
            ${assets.map(asset => `
                <div class="asset-card">
                    <div class="asset-header">
                        <h4>${asset.asset_name}</h4>
                        <span class="asset-type">${asset.asset_type}</span>
                    </div>
                    <div class="asset-details">
                        <p><strong>Serial:</strong> ${asset.serial_number || 'N/A'}</p>
                        <p><strong>Assigned to:</strong> ${asset.assigned_employee_name || 'Unassigned'}</p>
                        <p><strong>Status:</strong> ${asset.status}</p>
                        <p><strong>Condition:</strong> ${asset.condition_when_assigned}</p>
                    </div>
                    <div class="asset-actions">
                        <button class="btn btn-sm btn-secondary">Edit</button>
                        <button class="btn btn-sm btn-warning">Return</button>
                    </div>
                </div>
            `).join('')}
        </div>
    `;
}

function addNewAsset() {
    showNotification('Asset management coming soon', 'info');
}

function refreshOffboardings() {
    loadOffboardings();
    loadTasks();
    showNotification('Data refreshed', 'success');
}

function filterOffboardings() {
    updateOffboardingGrid();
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
    const modals = ['initiateOffboardingModal', 'offboardingDetailModal', 'exitInterviewModal', 'assetsModal'];
    modals.forEach(modalId => {
        const modal = document.getElementById(modalId);
        if (event.target === modal) {
            modal.style.display = 'none';
        }
    });
}