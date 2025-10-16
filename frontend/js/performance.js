// Performance Management System
let employees = [];
let reviews = [];
let templates = [];
let goals = [];
let improvementPlans = [];
let departments = [];
let currentReview = null;

// Initialize page
document.addEventListener('DOMContentLoaded', function() {
    loadEmployees();
    loadReviews();
    loadTemplates();
    loadGoals();
    loadImprovementPlans();
    loadDepartments();
    setupEventListeners();
    
    // Set default dates
    const today = new Date();
    const yearAgo = new Date(today.getFullYear() - 1, today.getMonth(), today.getDate());
    const monthFromNow = new Date(today.getFullYear(), today.getMonth() + 1, today.getDate());
    
    document.getElementById('periodStart').value = yearAgo.toISOString().split('T')[0];
    document.getElementById('periodEnd').value = today.toISOString().split('T')[0];
    document.getElementById('dueDate').value = monthFromNow.toISOString().split('T')[0];
    document.getElementById('scheduledDate').value = today.toISOString().split('T')[0];
    
    // Set goal target date to 3 months from now
    const threeMonthsFromNow = new Date(today.getFullYear(), today.getMonth() + 3, today.getDate());
    document.getElementById('goalTargetDate').value = threeMonthsFromNow.toISOString().split('T')[0];
});

function setupEventListeners() {
    const filterSelect = document.getElementById('filterSelect');
    filterSelect.addEventListener('change', filterData);
    
    // Department filter for bulk reviews
    const bulkDeptSelect = document.getElementById('bulkDepartmentSelect');
    bulkDeptSelect.addEventListener('change', loadEmployeeCheckboxes);
}

async function loadEmployees() {
    try {
        const response = await fetch('http://localhost:5000/employees');
        employees = await response.json();
        populateEmployeeSelects();
        loadEmployeeCheckboxes();
    } catch (error) {
        console.error('Error loading employees:', error);
        showNotification('Error loading employees', 'error');
    }
}async funct
ion loadReviews() {
    try {
        const response = await fetch('http://localhost:5000/performance/reviews');
        reviews = await response.json();
        updateReviewsTab();
        updatePerformanceStats();
    } catch (error) {
        console.error('Error loading reviews:', error);
    }
}

async function loadTemplates() {
    try {
        const response = await fetch('http://localhost:5000/performance/templates');
        templates = await response.json();
        populateTemplateSelects();
    } catch (error) {
        console.error('Error loading templates:', error);
    }
}

async function loadGoals() {
    try {
        const response = await fetch('http://localhost:5000/performance/goals');
        goals = await response.json();
        updateGoalsTab();
    } catch (error) {
        console.error('Error loading goals:', error);
    }
}

function populateEmployeeSelects() {
    const selects = ['reviewEmployeeSelect', 'reviewerSelect', 'goalEmployeeSelect'];
    selects.forEach(selectId => {
        const select = document.getElementById(selectId);
        select.innerHTML = '<option value="">Select employee...</option>';
        employees.forEach(emp => {
            const option = document.createElement('option');
            option.value = emp.id;
            option.textContent = `${emp.first_name} ${emp.last_name} - ${emp.position || 'No Position'}`;
            select.appendChild(option);
        });
    });
}

function populateTemplateSelects() {
    const selects = ['templateSelect', 'bulkTemplateSelect'];
    selects.forEach(selectId => {
        const select = document.getElementById(selectId);
        select.innerHTML = '<option value="">Choose template...</option>';
        templates.forEach(template => {
            const option = document.createElement('option');
            option.value = template.id;
            option.textContent = template.template_name;
            select.appendChild(option);
        });
    });
}

function updateReviewsTab() {
    const grid = document.getElementById('reviewsGrid');
    if (reviews.length === 0) {
        grid.innerHTML = '<div class="no-data">No performance reviews found</div>';
        return;
    }
    
    grid.innerHTML = reviews.map(review => `
        <div class="review-card" onclick="viewReviewDetails(${review.id})">
            <div class="review-header">
                <h4>${review.employee_name}</h4>
                <span class="status-badge status-${review.status}">${review.status}</span>
            </div>
            <div class="review-info">
                <p>Reviewer: ${review.reviewer_name}</p>
                <p>Period: ${formatDate(review.review_period_start)} - ${formatDate(review.review_period_end)}</p>
                <p>Due: ${formatDate(review.due_date)}</p>
                ${review.overall_rating ? `<p>Rating: ${review.overall_rating}/5</p>` : ''}
            </div>
        </div>
    `).join('');
}

function updateGoalsTab() {
    const grid = document.getElementById('goalsGrid');
    if (goals.length === 0) {
        grid.innerHTML = '<div class="no-data">No goals found</div>';
        return;
    }
    
    grid.innerHTML = goals.map(goal => `
        <div class="goal-card">
            <div class="goal-header">
                <h4>${goal.goal_title}</h4>
                <span class="priority-badge priority-${goal.priority_level}">${goal.priority_level}</span>
            </div>
            <div class="goal-info">
                <p>${goal.employee_name}</p>
                <p>Target: ${formatDate(goal.target_date)}</p>
                <div class="progress-bar">
                    <div class="progress-fill" style="width: ${goal.progress_percentage}%"></div>
                </div>
                <p>Progress: ${goal.progress_percentage}%</p>
            </div>
        </div>
    `).join('');
}

function updatePerformanceStats() {
    const activeCount = reviews.filter(r => r.status === 'in_progress').length;
    const overdueCount = reviews.filter(r => new Date(r.due_date) < new Date() && r.status !== 'completed').length;
    const activeGoalsCount = goals.filter(g => g.status === 'active').length;
    const avgRating = reviews.length > 0 ? 
        (reviews.reduce((sum, r) => sum + (r.overall_rating || 0), 0) / reviews.length).toFixed(1) : '0.0';
    
    document.getElementById('activeReviews').textContent = activeCount;
    document.getElementById('overdueReviews').textContent = overdueCount;
    document.getElementById('activeGoals').textContent = activeGoalsCount;
    document.getElementById('avgRating').textContent = avgRating;
}

function switchTab(tabName) {
    document.querySelectorAll('.tab-content').forEach(tab => tab.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    document.getElementById(tabName + 'Tab').classList.add('active');
    document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');
}

function showCreateReviewModal() {
    document.getElementById('createReviewModal').style.display = 'block';
}

function closeCreateReviewModal() {
    document.getElementById('createReviewModal').style.display = 'none';
}

async function createReview() {
    const reviewData = {
        employee_id: document.getElementById('reviewEmployeeSelect').value,
        reviewer_id: document.getElementById('reviewerSelect').value,
        template_id: document.getElementById('templateSelect').value,
        review_period_start: document.getElementById('periodStart').value,
        review_period_end: document.getElementById('periodEnd').value,
        scheduled_date: document.getElementById('scheduledDate').value,
        due_date: document.getElementById('dueDate').value,
        is_self_review: document.getElementById('isSelfReview').checked
    };
    
    try {
        const response = await fetch('http://localhost:5000/performance/reviews', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(reviewData)
        });
        
        if (response.ok) {
            showNotification('Review created successfully', 'success');
            closeCreateReviewModal();
            loadReviews();
        }
    } catch (error) {
        showNotification('Error creating review', 'error');
    }
}

function formatDate(dateString) {
    return new Date(dateString).toLocaleDateString();
}

function showNotification(message, type) {
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `<span>${message}</span>`;
    document.body.appendChild(notification);
    setTimeout(() => notification.remove(), 3000);
}

// Placeholder functions
function viewReviewDetails(id) { showNotification('Review details coming soon', 'info'); }
function showAddGoalModal() { document.getElementById('addGoalModal').style.display = 'block'; }
function closeAddGoalModal() { document.getElementById('addGoalModal').style.display = 'none'; }
function addGoal() { showNotification('Add goal functionality coming soon', 'info'); }
function showBulkReviewModal() { showNotification('Bulk reviews coming soon', 'info'); }
function refreshData() { loadReviews(); loadGoals(); }
function filterData() { updateReviewsTab(); }