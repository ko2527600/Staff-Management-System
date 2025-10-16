// Training & Certification Management System
let employees = [];
let courses = [];
let trainings = [];
let certifications = [];
let employeeCertifications = [];
let skills = [];
let employeeSkills = [];
let currentTraining = null;

// Initialize page
document.addEventListener('DOMContentLoaded', function() {
    loadEmployees();
    loadCourses();
    loadTrainings();
    loadCertifications();
    loadEmployeeCertifications();
    loadSkills();
    loadEmployeeSkills();
    setupEventListeners();
    
    // Set default due date to 30 days from now
    const defaultDueDate = new Date();
    defaultDueDate.setDate(defaultDueDate.getDate() + 30);
    document.getElementById('dueDate').value = defaultDueDate.toISOString().split('T')[0];
    
    // Set default issue date to today
    document.getElementById('issueDate').value = new Date().toISOString().split('T')[0];
});

function setupEventListeners() {
    const filterSelect = document.getElementById('filterSelect');
    filterSelect.addEventListener('change', filterData);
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

async function loadCourses() {
    try {
        const response = await fetch('http://localhost:5000/training/courses');
        courses = await response.json();
        populateCourseSelect();
        updateCoursesTab();
    } catch (error) {
        console.error('Error loading courses:', error);
        showNotification('Error loading courses', 'error');
    }
}

async function loadTrainings() {
    try {
        const response = await fetch('http://localhost:5000/training/assignments');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const data = await response.json();
        trainings = Array.isArray(data) ? data : [];
        updateTrainingTab();
        updateTrainingStats();
    } catch (error) {
        console.error('Error loading trainings:', error);
        trainings = []; // Ensure trainings is always an array
        updateTrainingTab(); // Still update the UI to show empty state
        showNotification('Error loading trainings. Please try again.', 'error');
    }
}

async function loadCertifications() {
    try {
        const response = await fetch('http://localhost:5000/certifications');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const data = await response.json();
        certifications = Array.isArray(data) ? data : [];
        populateCertificationSelect();
    } catch (error) {
        console.error('Error loading certifications:', error);
        certifications = []; // Ensure certifications is always an array
        populateCertificationSelect(); // Still update the UI
        showNotification('Error loading certifications. Please try again.', 'error');
    }
}

async function loadEmployeeCertifications() {
    try {
        const response = await fetch('http://localhost:5000/employee-certifications');
        employeeCertifications = await response.json();
        updateCertificationsTab();
    } catch (error) {
        console.error('Error loading employee certifications:', error);
        showNotification('Error loading employee certifications', 'error');
    }
}

async function loadSkills() {
    try {
        const response = await fetch('http://localhost:5000/skills');
        skills = await response.json();
    } catch (error) {
        console.error('Error loading skills:', error);
        showNotification('Error loading skills', 'error');
    }
}

async function loadEmployeeSkills() {
    try {
        const response = await fetch('http://localhost:5000/employee-skills');
        employeeSkills = await response.json();
        updateSkillsTab();
    } catch (error) {
        console.error('Error loading employee skills:', error);
        showNotification('Error loading employee skills', 'error');
    }
}

function populateEmployeeSelects() {
    const employeeSelect = document.getElementById('employeeSelect');
    const certEmployeeSelect = document.getElementById('certEmployeeSelect');
    
    // Clear existing options
    employeeSelect.innerHTML = '';
    certEmployeeSelect.innerHTML = '<option value="">Select employee...</option>';
    
    employees.filter(emp => emp.status === 'active').forEach(emp => {
        const option1 = document.createElement('option');
        option1.value = emp.id;
        option1.textContent = `${emp.first_name} ${emp.last_name} - ${emp.position || 'No Position'}`;
        employeeSelect.appendChild(option1);
        
        const option2 = document.createElement('option');
        option2.value = emp.id;
        option2.textContent = `${emp.first_name} ${emp.last_name} - ${emp.position || 'No Position'}`;
        certEmployeeSelect.appendChild(option2);
    });
}

function populateCourseSelect() {
    const courseSelect = document.getElementById('courseSelect');
    courseSelect.innerHTML = '<option value="">Choose a course...</option>';
    
    courses.filter(course => course.status === 'active').forEach(course => {
        const option = document.createElement('option');
        option.value = course.id;
        option.textContent = `${course.course_name} (${course.course_code}) - ${course.duration_hours}h`;
        courseSelect.appendChild(option);
    });
}

function populateCertificationSelect() {
    const certificationSelect = document.getElementById('certificationSelect');
    certificationSelect.innerHTML = '<option value="">Select certification...</option>';
    
    certifications.filter(cert => cert.status === 'active').forEach(cert => {
        const option = document.createElement('option');
        option.value = cert.id;
        option.textContent = `${cert.certification_name} - ${cert.issuing_organization}`;
        certificationSelect.appendChild(option);
    });
}

function updateTrainingTab() {
    const grid = document.getElementById('trainingGrid');
    
    if (!Array.isArray(trainings) || trainings.length === 0) {
        grid.innerHTML = '<div class="no-data">No training assignments found</div>';
        return;
    }
    
    const filteredTrainings = filterTrainingsByStatus();
    
    if (!Array.isArray(filteredTrainings) || filteredTrainings.length === 0) {
        grid.innerHTML = '<div class="no-data">No training assignments match the current filter</div>';
        return;
    }
    
    grid.innerHTML = filteredTrainings.map(training => {
        const statusClass = getTrainingStatusClass(training.status);
        const isOverdue = isTrainingOverdue(training);
        const progress = calculateTrainingProgress(training);
        
        return `
            <div class="training-card ${isOverdue ? 'overdue' : ''}" onclick="viewTrainingDetails(${training.id})" data-training-id="${training.id}">
                <div class="training-header">
                    <div class="training-info">
                        <h4>${training.course_name}</h4>
                        <p>${training.employee_name} • ${training.course_code}</p>
                        <div class="training-meta">
                            <span class="training-category">${training.category}</span>
                            <span class="training-duration">${training.duration_hours}h</span>
                            ${training.is_mandatory ? '<span class="mandatory-badge">Mandatory</span>' : ''}
                        </div>
                    </div>
                    <div class="training-status">
                        <span class="status-badge status-${statusClass}">${training.status.replace('_', ' ')}</span>
                    </div>
                </div>
                <div class="training-progress">
                    <div class="progress-info">
                        <span>Progress: ${progress}%</span>
                        <span>Due: ${formatDate(training.due_date)}</span>
                    </div>
                    <div class="progress-bar">
                        <div class="progress-fill" style="width: ${progress}%"></div>
                    </div>
                </div>
                <div class="training-details">
                    <div class="detail-item">
                        <i class="fas fa-calendar-alt"></i>
                        <span>Assigned: ${formatDate(training.assigned_date)}</span>
                    </div>
                    ${training.started_date ? `
                        <div class="detail-item">
                            <i class="fas fa-play"></i>
                            <span>Started: ${formatDate(training.started_date)}</span>
                        </div>
                    ` : ''}
                    ${training.completed_date ? `
                        <div class="detail-item">
                            <i class="fas fa-check"></i>
                            <span>Completed: ${formatDate(training.completed_date)}</span>
                        </div>
                    ` : ''}
                    ${isOverdue ? `
                        <div class="detail-item overdue">
                            <i class="fas fa-exclamation-triangle"></i>
                            <span>Overdue</span>
                        </div>
                    ` : ''}
                </div>
            </div>
        `;
    }).join('');
}

function updateCertificationsTab() {
    const grid = document.getElementById('certificationsGrid');
    
    if (employeeCertifications.length === 0) {
        grid.innerHTML = `
            <div class="no-data">
                <i class="fas fa-certificate"></i>
                <p>No certifications found</p>
                <button class="btn btn-primary" onclick="showCertificationModal()">
                    <i class="fas fa-plus"></i> Add Certification
                </button>
            </div>
        `;
        return;
    }
    
    grid.innerHTML = employeeCertifications.map(cert => {
        const isExpiring = isCertificationExpiring(cert);
        const isExpired = isCertificationExpired(cert);
        const statusClass = isExpired ? 'expired' : isExpiring ? 'expiring' : 'active';
        
        return `
            <div class="certification-card ${statusClass}">
                <div class="certification-header">
                    <div class="certification-info">
                        <h4>${cert.certification_name}</h4>
                        <p>${cert.employee_name}</p>
                        <div class="certification-org">${cert.issuing_organization}</div>
                    </div>
                    <div class="certification-status">
                        <span class="status-badge status-${statusClass}">
                            ${isExpired ? 'Expired' : isExpiring ? 'Expiring Soon' : 'Active'}
                        </span>
                    </div>
                </div>
                <div class="certification-details">
                    <div class="detail-item">
                        <i class="fas fa-calendar-check"></i>
                        <span>Issued: ${formatDate(cert.issue_date)}</span>
                    </div>
                    ${cert.expiry_date ? `
                        <div class="detail-item">
                            <i class="fas fa-calendar-times"></i>
                            <span>Expires: ${formatDate(cert.expiry_date)}</span>
                        </div>
                    ` : ''}
                    ${cert.certificate_number ? `
                        <div class="detail-item">
                            <i class="fas fa-hashtag"></i>
                            <span>Cert #: ${cert.certificate_number}</span>
                        </div>
                    ` : ''}
                    ${cert.verification_url ? `
                        <div class="detail-item">
                            <i class="fas fa-external-link-alt"></i>
                            <a href="${cert.verification_url}" target="_blank">Verify</a>
                        </div>
                    ` : ''}
                </div>
                <div class="certification-actions">
                    <button class="btn btn-sm btn-secondary" onclick="editCertification(${cert.id})">
                        <i class="fas fa-edit"></i> Edit
                    </button>
                    ${isExpiring || isExpired ? `
                        <button class="btn btn-sm btn-warning" onclick="renewCertification(${cert.id})">
                            <i class="fas fa-redo"></i> Renew
                        </button>
                    ` : ''}
                </div>
            </div>
        `;
    }).join('');
}

function updateSkillsTab() {
    const matrix = document.getElementById('skillsMatrix');
    
    if (employeeSkills.length === 0) {
        matrix.innerHTML = '<div class="no-data">No skills data found</div>';
        return;
    }
    
    // Group skills by employee
    const skillsByEmployee = {};
    employeeSkills.forEach(skill => {
        if (!skillsByEmployee[skill.employee_id]) {
            skillsByEmployee[skill.employee_id] = {
                employee_name: skill.employee_name,
                skills: []
            };
        }
        skillsByEmployee[skill.employee_id].skills.push(skill);
    });
    
    matrix.innerHTML = `
        <div class="skills-header">
            <h4>Employee Skills Matrix</h4>
            <button class="btn btn-primary" onclick="showSkillsModal()">
                <i class="fas fa-plus"></i> Add Skill
            </button>
        </div>
        <div class="skills-grid">
            ${Object.entries(skillsByEmployee).map(([employeeId, data]) => `
                <div class="employee-skills-card">
                    <div class="employee-header">
                        <h5>${data.employee_name}</h5>
                    </div>
                    <div class="skills-list">
                        ${data.skills.map(skill => `
                            <div class="skill-item">
                                <div class="skill-name">${skill.skill_name}</div>
                                <div class="skill-level">
                                    <div class="skill-progress">
                                        <div class="skill-bar" style="width: ${getSkillPercentage(skill.proficiency_level)}%"></div>
                                    </div>
                                    <span class="skill-text">${skill.proficiency_level}</span>
                                </div>
                                ${skill.years_of_experience ? `
                                    <div class="skill-experience">${skill.years_of_experience} years</div>
                                ` : ''}
                            </div>
                        `).join('')}
                    </div>
                </div>
            `).join('')}
        </div>
    `;
}

function updateCoursesTab() {
    const grid = document.getElementById('coursesGrid');
    
    if (courses.length === 0) {
        grid.innerHTML = '<div class="no-data">No courses found</div>';
        return;
    }
    
    grid.innerHTML = courses.map(course => `
        <div class="course-card">
            <div class="course-header">
                <div class="course-info">
                    <h4>${course.course_name}</h4>
                    <p class="course-code">${course.course_code}</p>
                    <div class="course-meta">
                        <span class="course-category">${course.category}</span>
                        <span class="course-type">${course.course_type}</span>
                        <span class="course-duration">${course.duration_hours}h</span>
                    </div>
                </div>
                <div class="course-badges">
                    ${course.is_mandatory ? '<span class="badge badge-mandatory">Mandatory</span>' : ''}
                    ${course.is_compliance_required ? '<span class="badge badge-compliance">Compliance</span>' : ''}
                </div>
            </div>
            <div class="course-description">
                ${course.description || 'No description available'}
            </div>
            <div class="course-details">
                ${course.instructor_name ? `
                    <div class="detail-item">
                        <i class="fas fa-user-tie"></i>
                        <span>Instructor: ${course.instructor_name}</span>
                    </div>
                ` : ''}
                ${course.learning_objectives ? `
                    <div class="detail-item">
                        <i class="fas fa-bullseye"></i>
                        <span>Objectives: ${course.learning_objectives}</span>
                    </div>
                ` : ''}
            </div>
            <div class="course-actions">
                <button class="btn btn-sm btn-info" onclick="manageMaterials(${course.id}, '${course.course_name}')">
                    <i class="fas fa-folder-open"></i> Materials
                </button>
                <button class="btn btn-sm btn-primary" onclick="assignCourseToEmployees(${course.id})">
                    <i class="fas fa-user-plus"></i> Assign
                </button>
                <button class="btn btn-sm btn-secondary" onclick="editCourse(${course.id})">
                    <i class="fas fa-edit"></i> Edit
                </button>
            </div>
        </div>
    `).join('');
}

function filterTrainingsByStatus() {
    const filter = document.getElementById('filterSelect')?.value || 'all';
    
    // Ensure trainings is always an array
    if (!Array.isArray(trainings)) {
        return [];
    }
    
    if (filter === 'all') {
        return trainings;
    }
    
    if (filter === 'overdue') {
        return trainings.filter(t => isTrainingOverdue(t));
    }
    
    return trainings.filter(t => t.status === filter);
}

function isTrainingOverdue(training) {
    if (training.status === 'completed') return false;
    const dueDate = new Date(training.due_date);
    const today = new Date();
    return dueDate < today;
}

function isCertificationExpiring(cert) {
    if (!cert.expiry_date) return false;
    const expiryDate = new Date(cert.expiry_date);
    const today = new Date();
    const thirtyDaysFromNow = new Date(today.getTime() + (30 * 24 * 60 * 60 * 1000));
    return expiryDate <= thirtyDaysFromNow && expiryDate > today;
}

function isCertificationExpired(cert) {
    if (!cert.expiry_date) return false;
    const expiryDate = new Date(cert.expiry_date);
    const today = new Date();
    return expiryDate < today;
}

function calculateTrainingProgress(training) {
    if (training.status === 'completed') return 100;
    if (training.status === 'in_progress') return 50;
    if (training.status === 'assigned') return 0;
    return 0;
}

function getTrainingStatusClass(status) {
    const statusClasses = {
        'assigned': 'warning',
        'in_progress': 'info',
        'completed': 'success',
        'overdue': 'danger'
    };
    return statusClasses[status] || 'secondary';
}

function getSkillPercentage(level) {
    const levels = {
        'Beginner': 25,
        'Intermediate': 50,
        'Advanced': 75,
        'Expert': 100
    };
    return levels[level] || 0;
}

function updateTrainingStats() {
    const activeCount = trainings.filter(t => t.status === 'assigned' || t.status === 'in_progress').length;
    const expiringCount = employeeCertifications.filter(cert => isCertificationExpiring(cert)).length;
    
    const completedThisMonth = trainings.filter(t => {
        if (t.status !== 'completed' || !t.completed_date) return false;
        const completedDate = new Date(t.completed_date);
        const now = new Date();
        return completedDate.getMonth() === now.getMonth() && completedDate.getFullYear() === now.getFullYear();
    }).length;
    
    const overdueCount = trainings.filter(t => isTrainingOverdue(t) && t.is_mandatory).length;
    
    document.getElementById('activeTrainings').textContent = activeCount;
    document.getElementById('expiringCertifications').textContent = expiringCount;
    document.getElementById('completedThisMonth').textContent = completedThisMonth;
    document.getElementById('overdueMandatory').textContent = overdueCount;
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

function showAssignTrainingModal() {
    document.getElementById('assignTrainingModal').style.display = 'block';
}

function closeAssignTrainingModal() {
    document.getElementById('assignTrainingModal').style.display = 'none';
    document.getElementById('assignTrainingForm').reset();
}

async function assignTraining() {
    const selectedEmployees = Array.from(document.getElementById('employeeSelect').selectedOptions).map(option => option.value);
    const courseId = document.getElementById('courseSelect').value;
    const dueDate = document.getElementById('dueDate').value;
    const notes = document.getElementById('trainingNotes').value;
    
    if (selectedEmployees.length === 0 || !courseId || !dueDate) {
        showNotification('Please fill in all required fields', 'warning');
        return;
    }
    
    try {
        const assignments = selectedEmployees.map(employeeId => ({
            employee_id: employeeId,
            course_id: courseId,
            due_date: dueDate,
            assigned_by_id: 1, // TODO: Get from current user session
            notes: notes
        }));
        
        const response = await fetch('http://localhost:5000/training/assign', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ assignments })
        });
        
        if (response.ok) {
            const result = await response.json();
            showNotification(`Training assigned to ${selectedEmployees.length} employee(s)`, 'success');
            closeAssignTrainingModal();
            loadTrainings();
        } else {
            const error = await response.json();
            showNotification(error.message || 'Error assigning training', 'error');
        }
    } catch (error) {
        console.error('Error assigning training:', error);
        showNotification('Error assigning training', 'error');
    }
}

function showAddCourseModal() {
    document.getElementById('addCourseModal').style.display = 'block';
}

function closeAddCourseModal() {
    document.getElementById('addCourseModal').style.display = 'none';
    document.getElementById('addCourseForm').reset();
}

async function addCourse() {
    const courseData = {
        course_name: document.getElementById('courseName').value,
        course_code: document.getElementById('courseCode').value,
        description: document.getElementById('courseDescription').value,
        category: document.getElementById('courseCategory').value,
        course_type: document.getElementById('courseType').value,
        duration_hours: parseFloat(document.getElementById('durationHours').value) || 0,
        instructor_name: document.getElementById('instructorName').value,
        is_mandatory: document.getElementById('isMandatory').checked,
        is_compliance_required: document.getElementById('isCompliance').checked,
        learning_objectives: document.getElementById('learningObjectives').value
    };
    
    if (!courseData.course_name || !courseData.course_code) {
        showNotification('Please fill in course name and code', 'warning');
        return;
    }
    
    try {
        const response = await fetch('http://localhost:5000/training/courses', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(courseData)
        });
        
        if (response.ok) {
            showNotification('Course added successfully', 'success');
            closeAddCourseModal();
            loadCourses();
        } else {
            const error = await response.json();
            showNotification(error.message || 'Error adding course', 'error');
        }
    } catch (error) {
        console.error('Error adding course:', error);
        showNotification('Error adding course', 'error');
    }
}

function showCertificationModal() {
    document.getElementById('certificationModal').style.display = 'block';
}

function closeCertificationModal() {
    document.getElementById('certificationModal').style.display = 'none';
    document.getElementById('certificationForm').reset();
}

async function addCertification() {
    const certData = {
        employee_id: document.getElementById('certEmployeeSelect').value,
        certification_id: document.getElementById('certificationSelect').value,
        issue_date: document.getElementById('issueDate').value,
        expiry_date: document.getElementById('expiryDate').value || null,
        certificate_number: document.getElementById('certificateNumber').value,
        verification_url: document.getElementById('verificationUrl').value
    };
    
    if (!certData.employee_id || !certData.certification_id || !certData.issue_date) {
        showNotification('Please fill in all required fields', 'warning');
        return;
    }
    
    try {
        const response = await fetch('http://localhost:5000/employee-certifications', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(certData)
        });
        
        if (response.ok) {
            showNotification('Certification added successfully', 'success');
            closeCertificationModal();
            loadEmployeeCertifications();
        } else {
            const error = await response.json();
            showNotification(error.message || 'Error adding certification', 'error');
        }
    } catch (error) {
        console.error('Error adding certification:', error);
        showNotification('Error adding certification', 'error');
    }
}

function refreshData() {
    loadTrainings();
    loadEmployeeCertifications();
    loadEmployeeSkills();
    showNotification('Data refreshed', 'success');
}

function filterData() {
    const activeTab = document.querySelector('.tab-btn.active').dataset.tab;
    
    if (activeTab === 'training') {
        updateTrainingTab();
    }
    // Add filtering for other tabs as needed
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

// Training Details Implementation
async function viewTrainingDetails(trainingId) {
    try {
        // Find the training in our current data
        const training = trainings.find(t => t.id === trainingId);
        if (!training) {
            showNotification('Training not found', 'error');
            return;
        }
        
        // Load course materials for this training
        const materialsResponse = await fetch(`http://localhost:5000/training/courses/${training.course_id}/materials`);
        const materials = materialsResponse.ok ? await materialsResponse.json() : [];
        
        // Load employee progress on materials
        const progressResponse = await fetch(`http://localhost:5000/training/materials/progress/${training.employee_id}?course_id=${training.course_id}`);
        const progress = progressResponse.ok ? await progressResponse.json() : [];
        
        // Populate the modal with training details
        populateTrainingDetailModal(training, materials, progress);
        
        // Show the modal and store training ID
        const modal = document.getElementById('trainingDetailModal');
        modal.dataset.trainingId = trainingId;
        modal.style.display = 'block';
        
    } catch (error) {
        console.error('Error loading training details:', error);
        showNotification('Error loading training details', 'error');
    }
}

function populateTrainingDetailModal(training, materials, progress) {
    // Update modal title
    document.getElementById('trainingDetailTitle').textContent = `${training.course_name} - ${training.employee_name}`;
    
    // Calculate overall progress
    const overallProgress = calculateTrainingProgress(training);
    const isOverdue = isTrainingOverdue(training);
    const statusClass = getTrainingStatusClass(training.status);
    
    // Create the detailed content
    const content = `
        <div class="training-detail-header">
            <div class="training-basic-info">
                <div class="info-grid">
                    <div class="info-item">
                        <label>Employee:</label>
                        <span>${training.employee_name}</span>
                    </div>
                    <div class="info-item">
                        <label>Course:</label>
                        <span>${training.course_name} (${training.course_code})</span>
                    </div>
                    <div class="info-item">
                        <label>Category:</label>
                        <span class="category-badge">${training.category}</span>
                    </div>
                    <div class="info-item">
                        <label>Type:</label>
                        <span>${training.course_type}</span>
                    </div>
                    <div class="info-item">
                        <label>Duration:</label>
                        <span>${training.duration_hours} hours</span>
                    </div>
                    <div class="info-item">
                        <label>Status:</label>
                        <span class="status-badge status-${statusClass}">${training.status.replace('_', ' ')}</span>
                    </div>
                </div>
            </div>
            
            <div class="training-progress-section">
                <div class="progress-header">
                    <h4>Progress Overview</h4>
                    <span class="progress-percentage">${overallProgress}%</span>
                </div>
                <div class="progress-bar-large">
                    <div class="progress-fill" style="width: ${overallProgress}%"></div>
                </div>
                ${isOverdue ? '<div class="overdue-warning"><i class="fas fa-exclamation-triangle"></i> This training is overdue!</div>' : ''}
            </div>
        </div>
        
        <div class="training-dates">
            <div class="date-item">
                <i class="fas fa-calendar-plus"></i>
                <div>
                    <label>Assigned Date:</label>
                    <span>${formatDate(training.assigned_date)}</span>
                </div>
            </div>
            ${training.started_date ? `
                <div class="date-item">
                    <i class="fas fa-play"></i>
                    <div>
                        <label>Started Date:</label>
                        <span>${formatDate(training.started_date)}</span>
                    </div>
                </div>
            ` : ''}
            <div class="date-item">
                <i class="fas fa-calendar-times"></i>
                <div>
                    <label>Due Date:</label>
                    <span class="${isOverdue ? 'overdue-text' : ''}">${formatDate(training.due_date)}</span>
                </div>
            </div>
            ${training.completed_date ? `
                <div class="date-item">
                    <i class="fas fa-check-circle"></i>
                    <div>
                        <label>Completed Date:</label>
                        <span>${formatDate(training.completed_date)}</span>
                    </div>
                </div>
            ` : ''}
        </div>
        
        ${training.notes ? `
            <div class="training-notes">
                <h4><i class="fas fa-sticky-note"></i> Notes</h4>
                <p>${training.notes}</p>
            </div>
        ` : ''}
        
        <div class="training-materials">
            <h4><i class="fas fa-folder-open"></i> Course Materials</h4>
            ${materials.length > 0 ? `
                <div class="materials-list">
                    ${materials.map(material => {
                        const materialProgress = progress.find(p => p.material_id === material.id);
                        const isCompleted = materialProgress?.completed || false;
                        
                        return `
                            <div class="material-detail-item ${isCompleted ? 'completed' : ''}">
                                <div class="material-icon">
                                    <i class="fas fa-${getMaterialIcon(material.material_type)}"></i>
                                </div>
                                <div class="material-content">
                                    <div class="material-header">
                                        <h5>${material.material_name}</h5>
                                        ${material.is_required ? '<span class="badge badge-required">Required</span>' : ''}
                                        ${isCompleted ? '<span class="badge badge-completed">Completed</span>' : ''}
                                    </div>
                                    ${material.description ? `<p class="material-description">${material.description}</p>` : ''}
                                    <div class="material-meta">
                                        <span class="material-type">${material.material_type}</span>
                                        ${material.estimated_duration ? `<span class="material-duration">${material.estimated_duration} min</span>` : ''}
                                    </div>
                                </div>
                                <div class="material-actions">
                                    ${material.file_url ? `
                                        <button class="btn btn-sm btn-info" onclick="viewMaterial('${material.file_url}')">
                                            <i class="fas fa-eye"></i> View
                                        </button>
                                    ` : ''}
                                    ${!isCompleted ? `
                                        <button class="btn btn-sm btn-success" onclick="markMaterialComplete(${material.id}, ${training.employee_id})">
                                            <i class="fas fa-check"></i> Mark Complete
                                        </button>
                                    ` : `
                                        <button class="btn btn-sm btn-secondary" onclick="markMaterialIncomplete(${material.id}, ${training.employee_id})">
                                            <i class="fas fa-undo"></i> Mark Incomplete
                                        </button>
                                    `}
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            ` : '<p class="no-materials">No materials available for this course.</p>'}
        </div>
        
        ${training.assigned_by_name ? `
            <div class="training-assignment-info">
                <p><strong>Assigned by:</strong> ${training.assigned_by_name}</p>
            </div>
        ` : ''}
    `;
    
    document.getElementById('trainingDetailContent').innerHTML = content;
    
    // Update the footer buttons based on training status
    updateTrainingDetailFooter(training);
}

function updateTrainingDetailFooter(training) {
    const footer = document.querySelector('#trainingDetailModal .modal-footer');
    let buttons = `<button class="btn btn-secondary" onclick="closeTrainingDetailModal()">Close</button>`;
    
    if (training.status === 'assigned') {
        buttons += `<button class="btn btn-info" onclick="startTraining(${training.id})">
            <i class="fas fa-play"></i> Start Training
        </button>`;
    }
    
    if (training.status === 'in_progress') {
        buttons += `<button class="btn btn-success" onclick="completeTraining(${training.id})">
            <i class="fas fa-check"></i> Mark Complete
        </button>`;
    }
    
    if (training.status === 'completed') {
        buttons += `<button class="btn btn-warning" onclick="reopenTraining(${training.id})">
            <i class="fas fa-redo"></i> Reopen Training
        </button>`;
    }
    
    footer.innerHTML = buttons;
}

function closeTrainingDetailModal() {
    document.getElementById('trainingDetailModal').style.display = 'none';
}

// Material progress functions
async function markMaterialComplete(materialId, employeeId) {
    try {
        const response = await fetch(`http://localhost:5000/training/materials/${materialId}/progress`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                employee_id: employeeId,
                completed: true,
                completion_date: new Date().toISOString()
            })
        });
        
        if (response.ok) {
            showNotification('Material marked as complete', 'success');
            // Refresh the training details
            const trainingId = getCurrentTrainingId();
            if (trainingId) {
                await viewTrainingDetails(trainingId);
            }
        } else {
            const error = await response.json();
            showNotification(error.message || 'Error updating material progress', 'error');
        }
    } catch (error) {
        console.error('Error marking material complete:', error);
        showNotification('Error updating material progress', 'error');
    }
}

async function markMaterialIncomplete(materialId, employeeId) {
    try {
        const response = await fetch(`http://localhost:5000/training/materials/${materialId}/progress`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                employee_id: employeeId,
                completed: false,
                completion_date: null
            })
        });
        
        if (response.ok) {
            showNotification('Material marked as incomplete', 'success');
            // Refresh the training details
            const trainingId = getCurrentTrainingId();
            if (trainingId) {
                await viewTrainingDetails(trainingId);
            }
        } else {
            const error = await response.json();
            showNotification(error.message || 'Error updating material progress', 'error');
        }
    } catch (error) {
        console.error('Error marking material incomplete:', error);
        showNotification('Error updating material progress', 'error');
    }
}

// Training status update functions
async function startTraining(trainingId) {
    await updateTrainingStatus(trainingId, 'in_progress', { started_date: new Date().toISOString().split('T')[0] });
}

async function completeTraining(trainingId) {
    await updateTrainingStatus(trainingId, 'completed', { 
        completed_date: new Date().toISOString().split('T')[0],
        completion_date: new Date().toISOString().split('T')[0]
    });
}

async function reopenTraining(trainingId) {
    await updateTrainingStatus(trainingId, 'in_progress', { 
        completed_date: null,
        completion_date: null
    });
}

async function updateTrainingStatus(trainingId, status, additionalData = {}) {
    try {
        const response = await fetch(`http://localhost:5000/training/assignments/${trainingId}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                status: status,
                ...additionalData
            })
        });
        
        if (response.ok) {
            showNotification(`Training ${status.replace('_', ' ')} successfully`, 'success');
            // Refresh data
            await loadTrainings();
            // Refresh the modal if it's open
            await viewTrainingDetails(trainingId);
        } else {
            const error = await response.json();
            showNotification(error.message || 'Error updating training status', 'error');
        }
    } catch (error) {
        console.error('Error updating training status:', error);
        showNotification('Error updating training status', 'error');
    }
}

// Helper function to get current training ID from modal
function getCurrentTrainingId() {
    const modal = document.getElementById('trainingDetailModal');
    return modal.dataset.trainingId || null;
}

function markTrainingComplete() {
    showNotification('Mark complete functionality coming soon', 'info');
}

function editCertification(certId) {
    showNotification('Edit certification coming soon', 'info');
}

function renewCertification(certId) {
    showNotification('Renew certification coming soon', 'info');
}

function showSkillsModal() {
    showNotification('Skills management coming soon', 'info');
}

function assignCourseToEmployees(courseId) {
    // Pre-select the course and open assign modal
    document.getElementById('courseSelect').value = courseId;
    showAssignTrainingModal();
}

function editCourse(courseId) {
    showNotification('Edit course coming soon', 'info');
}

// Course Materials Management
let currentCourseId = null;
let courseMaterials = [];

async function manageMaterials(courseId, courseName) {
    currentCourseId = courseId;
    document.getElementById('materialsModalTitle').textContent = `Materials - ${courseName}`;
    await loadCourseMaterials(courseId);
    document.getElementById('materialsModal').style.display = 'block';
}

async function loadCourseMaterials(courseId) {
    try {
        const response = await fetch(`http://localhost:5000/training/courses/${courseId}/materials`);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        courseMaterials = await response.json();
        updateMaterialsList();
    } catch (error) {
        console.error('Error loading course materials:', error);
        courseMaterials = [];
        updateMaterialsList();
        showNotification('Error loading course materials', 'error');
    }
}

function updateMaterialsList() {
    const container = document.getElementById('materialsList');
    
    if (courseMaterials.length === 0) {
        container.innerHTML = `
            <div class="no-data">
                <i class="fas fa-folder-open"></i>
                <p>No materials added yet</p>
                <button class="btn btn-primary" onclick="showAddMaterialForm()">
                    <i class="fas fa-plus"></i> Add First Material
                </button>
            </div>
        `;
        return;
    }
    
    container.innerHTML = courseMaterials.map(material => `
        <div class="material-item">
            <div class="material-info">
                <div class="material-header">
                    <i class="fas fa-${getMaterialIcon(material.material_type)}"></i>
                    <h5>${material.material_name}</h5>
                    ${material.is_required ? '<span class="badge badge-required">Required</span>' : ''}
                </div>
                <p class="material-description">${material.description || 'No description'}</p>
                <div class="material-meta">
                    <span class="material-type">${material.material_type}</span>
                    ${material.estimated_duration ? `<span class="material-duration">${material.estimated_duration} min</span>` : ''}
                    ${material.file_url ? `<span class="material-size">${formatFileSize(material.file_size)}</span>` : ''}
                </div>
            </div>
            <div class="material-actions">
                ${material.file_url ? `
                    <button class="btn btn-sm btn-info" onclick="viewMaterial('${material.file_url}')">
                        <i class="fas fa-eye"></i> View
                    </button>
                ` : ''}
                <button class="btn btn-sm btn-secondary" onclick="editMaterial(${material.id})">
                    <i class="fas fa-edit"></i> Edit
                </button>
                <button class="btn btn-sm btn-danger" onclick="deleteMaterial(${material.id})">
                    <i class="fas fa-trash"></i> Delete
                </button>
            </div>
        </div>
    `).join('');
}

function getMaterialIcon(type) {
    const icons = {
        'document': 'file-alt',
        'video': 'play-circle',
        'audio': 'volume-up',
        'presentation': 'file-powerpoint',
        'spreadsheet': 'file-excel',
        'pdf': 'file-pdf',
        'link': 'external-link-alt',
        'quiz': 'question-circle',
        'assignment': 'tasks'
    };
    return icons[type] || 'file';
}

function formatFileSize(bytes) {
    if (!bytes) return '';
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i];
}

function showAddMaterialForm() {
    document.getElementById('addMaterialForm').style.display = 'block';
    document.getElementById('materialsList').style.display = 'none';
    document.getElementById('materialsListFooter').style.display = 'none';
    document.getElementById('addMaterialFooter').style.display = 'flex';
}

function hideAddMaterialForm() {
    document.getElementById('addMaterialForm').style.display = 'none';
    document.getElementById('materialsList').style.display = 'block';
    document.getElementById('materialsListFooter').style.display = 'flex';
    document.getElementById('addMaterialFooter').style.display = 'none';
    document.getElementById('materialForm').reset();
}

async function addMaterial() {
    const materialData = {
        material_name: document.getElementById('materialName').value,
        material_type: document.getElementById('materialType').value,
        file_url: document.getElementById('materialUrl').value,
        description: document.getElementById('materialDescription').value,
        material_order: parseInt(document.getElementById('materialOrder').value) || 0,
        is_required: document.getElementById('materialRequired').checked,
        estimated_duration: parseInt(document.getElementById('materialDuration').value) || null
    };
    
    if (!materialData.material_name || !materialData.material_type) {
        showNotification('Please fill in material name and type', 'warning');
        return;
    }
    
    try {
        const response = await fetch(`http://localhost:5000/training/courses/${currentCourseId}/materials`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(materialData)
        });
        
        if (response.ok) {
            showNotification('Material added successfully', 'success');
            hideAddMaterialForm();
            await loadCourseMaterials(currentCourseId);
        } else {
            const error = await response.json();
            showNotification(error.message || 'Error adding material', 'error');
        }
    } catch (error) {
        console.error('Error adding material:', error);
        showNotification('Error adding material', 'error');
    }
}

async function deleteMaterial(materialId) {
    if (!confirm('Are you sure you want to delete this material?')) {
        return;
    }
    
    try {
        const response = await fetch(`http://localhost:5000/training/materials/${materialId}`, {
            method: 'DELETE'
        });
        
        if (response.ok) {
            showNotification('Material deleted successfully', 'success');
            await loadCourseMaterials(currentCourseId);
        } else {
            const error = await response.json();
            showNotification(error.message || 'Error deleting material', 'error');
        }
    } catch (error) {
        console.error('Error deleting material:', error);
        showNotification('Error deleting material', 'error');
    }
}

function viewMaterial(url) {
    window.open(url, '_blank');
}

function editMaterial(materialId) {
    showNotification('Edit material functionality coming soon', 'info');
}

function closeMaterialsModal() {
    document.getElementById('materialsModal').style.display = 'none';
    hideAddMaterialForm();
    // Reset to default state
    document.getElementById('materialsListFooter').style.display = 'flex';
    document.getElementById('addMaterialFooter').style.display = 'none';
}

// Close modals when clicking outside
window.onclick = function(event) {
    const modals = ['assignTrainingModal', 'addCourseModal', 'trainingDetailModal', 'certificationModal', 'materialsModal'];
    modals.forEach(modalId => {
        const modal = document.getElementById(modalId);
        if (event.target === modal) {
            modal.style.display = 'none';
        }
    });
}