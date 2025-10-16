class EmployeePortal {
    constructor() {
        this.currentEmployee = null;
        this.currentWeek = new Date();
        this.init();
    }

    init() {
        // Check if employee is already logged in
        const savedEmployee = localStorage.getItem('currentEmployee');
        if (savedEmployee) {
            this.currentEmployee = JSON.parse(savedEmployee);
            this.hideLoginModal();
            this.loadEmployeeData();
        }

        this.setupEventListeners();
        this.setCurrentWeek();
    }

    setupEventListeners() {
        // Login form
        document.getElementById('employeeLoginForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleLogin();
        });

        // Week navigation
        document.getElementById('prevWeek').addEventListener('click', () => {
            this.currentWeek.setDate(this.currentWeek.getDate() - 7);
            this.updateWeekDisplay();
            this.loadSchedule();
        });

        document.getElementById('nextWeek').addEventListener('click', () => {
            this.currentWeek.setDate(this.currentWeek.getDate() + 7);
            this.updateWeekDisplay();
            this.loadSchedule();
        });

        // Quick actions
        document.getElementById('updateProfileBtn').addEventListener('click', (e) => {
            e.preventDefault();
            this.showUpdateProfileModal();
        });

        document.getElementById('requestTimeOffBtn').addEventListener('click', (e) => {
            e.preventDefault();
            this.showTimeOffRequestModal();
        });

        document.getElementById('viewAllDocsBtn').addEventListener('click', (e) => {
            e.preventDefault();
            this.showDocumentsModal();
        });
    }

    async handleLogin() {
        const login = document.getElementById('employeeLogin').value;
        const pin = document.getElementById('employeePin').value;

        try {
            // Simple authentication - in production, use proper security
            const response = await apiRequest('/employee-login', {
                method: 'POST',
                body: { login, pin }
            });

            this.currentEmployee = response.employee;
            localStorage.setItem('currentEmployee', JSON.stringify(this.currentEmployee));
            
            this.hideLoginModal();
            this.loadEmployeeData();
            
        } catch (error) {
            alert('Invalid login credentials. Please try again.');
            console.error('Login error:', error);
        }
    }

    hideLoginModal() {
        document.getElementById('loginModal').style.display = 'none';
    }

    async loadEmployeeData() {
        if (!this.currentEmployee) return;

        try {
            // Load employee details
            const employee = await apiRequest(`/employees/${this.currentEmployee.id}`);
            this.displayEmployeeInfo(employee);

            // Load schedule
            await this.loadSchedule();

            // Load profile info
            this.displayProfileInfo(employee);

            // Load documents
            await this.loadDocuments();

            // Check for new schedule notifications
            this.checkScheduleNotifications();

        } catch (error) {
            console.error('Error loading employee data:', error);
        }
    }

    displayEmployeeInfo(employee) {
        const initials = (employee.first_name[0] + employee.last_name[0]).toUpperCase();
        document.getElementById('employeeAvatar').textContent = initials;
        document.getElementById('employeeName').textContent = `${employee.first_name} ${employee.last_name}`;
        document.getElementById('employeePosition').textContent = employee.position || 'Employee';
        document.getElementById('employeeDepartment').textContent = employee.department_name || 'Department';
    }

    displayProfileInfo(employee) {
        const profileInfo = document.getElementById('profileInfo');
        profileInfo.innerHTML = `
            <div style="display: grid; gap: 10px;">
                <div><strong>Employee ID:</strong> ${employee.employee_id || 'N/A'}</div>
                <div><strong>Email:</strong> ${employee.email || 'N/A'}</div>
                <div><strong>Phone:</strong> ${employee.phone || 'N/A'}</div>
                <div><strong>Hire Date:</strong> ${employee.hire_date ? new Date(employee.hire_date).toLocaleDateString() : 'N/A'}</div>
                <div><strong>Status:</strong> <span style="color: ${employee.status === 'active' ? 'green' : 'orange'}">${employee.status || 'Active'}</span></div>
            </div>
        `;
    }

    setCurrentWeek() {
        // Set to start of current week (Monday)
        const today = new Date();
        const dayOfWeek = today.getDay();
        const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
        this.currentWeek = new Date(today);
        this.currentWeek.setDate(today.getDate() + mondayOffset);
        this.updateWeekDisplay();
    }

    updateWeekDisplay() {
        const weekStart = new Date(this.currentWeek);
        const weekEnd = new Date(weekStart);
        weekEnd.setDate(weekStart.getDate() + 6);

        const formatDate = (date) => {
            return date.toLocaleDateString('en-US', { 
                month: 'short', 
                day: 'numeric',
                year: weekStart.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined
            });
        };

        document.getElementById('currentWeekDisplay').textContent = 
            `${formatDate(weekStart)} - ${formatDate(weekEnd)}`;
    }

    async loadSchedule() {
        if (!this.currentEmployee) return;

        try {
            const weekStart = this.formatDate(this.currentWeek);
            const response = await apiRequest(`/employees/${this.currentEmployee.id}/schedule/${weekStart}`);
            
            this.displaySchedule(response.shifts || []);
            
        } catch (error) {
            console.error('Error loading schedule:', error);
            this.displaySchedule([]);
        }
    }

    displaySchedule(shifts) {
        const grid = document.getElementById('scheduleGrid');
        const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
        
        let html = '';
        
        // Add day headers
        days.forEach(day => {
            html += `<div class="day-header">${day}</div>`;
        });

        // Add shifts for each day
        for (let i = 0; i < 7; i++) {
            const currentDate = new Date(this.currentWeek);
            currentDate.setDate(this.currentWeek.getDate() + i);
            const dateStr = this.formatDate(currentDate);
            
            const dayShifts = shifts.filter(shift => 
                shift.shift_date === dateStr || 
                shift.date === dateStr
            );

            if (dayShifts.length > 0) {
                const shift = dayShifts[0];
                const startTime = this.formatTime(shift.start_time);
                const endTime = this.formatTime(shift.end_time);
                const duration = this.calculateDuration(shift.start_time, shift.end_time);
                
                html += `
                    <div class="day-shift has-shift">
                        <div class="shift-time">${startTime} - ${endTime}</div>
                        <div class="shift-duration">${duration} hours</div>
                    </div>
                `;
            } else {
                html += `
                    <div class="day-shift no-shift">
                        <div>No Shift</div>
                    </div>
                `;
            }
        }

        grid.innerHTML = html;
    }

    async loadDocuments() {
        if (!this.currentEmployee) return;

        try {
            const documents = await apiRequest(`/employees/${this.currentEmployee.id}/documents`);
            this.displayDocuments(documents);
        } catch (error) {
            console.error('Error loading documents:', error);
            this.displayDocuments([]);
        }
    }

    displayDocuments(documents) {
        const docsList = document.getElementById('documentsList');
        
        if (documents.length === 0) {
            docsList.innerHTML = '<p style="color: #666; text-align: center;">No documents available</p>';
            return;
        }

        const recentDocs = documents.slice(0, 3);
        docsList.innerHTML = recentDocs.map(doc => `
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px; border-bottom: 1px solid #eee;">
                <div>
                    <div style="font-weight: bold;">${doc.document_name}</div>
                    <div style="font-size: 0.9rem; color: #666;">${new Date(doc.upload_date).toLocaleDateString()}</div>
                </div>
                <a href="/documents/${doc.file_path}" target="_blank" style="color: #007bff;">
                    <i class="fas fa-download"></i>
                </a>
            </div>
        `).join('');
    }

    checkScheduleNotifications() {
        // Check if there's a new published schedule
        const lastCheck = localStorage.getItem('lastScheduleCheck');
        const now = new Date().toISOString();
        
        if (!lastCheck || new Date(now) - new Date(lastCheck) > 24 * 60 * 60 * 1000) {
            // Show notification for new schedule (simplified logic)
            document.getElementById('scheduleNotification').style.display = 'flex';
            localStorage.setItem('lastScheduleCheck', now);
            
            // Hide notification after 10 seconds
            setTimeout(() => {
                document.getElementById('scheduleNotification').style.display = 'none';
            }, 10000);
        }
    }

    showUpdateProfileModal() {
        // Create and show profile update modal
        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3>Update Profile</h3>
                    <button class="close-btn">&times;</button>
                </div>
                <form id="updateProfileForm">
                    <div class="form-group">
                        <label>Email:</label>
                        <input type="email" id="updateEmail" value="${this.currentEmployee.email || ''}" required>
                    </div>
                    <div class="form-group">
                        <label>Phone:</label>
                        <input type="tel" id="updatePhone" value="${this.currentEmployee.phone || ''}">
                    </div>
                    <div class="form-group">
                        <label>Address:</label>
                        <textarea id="updateAddress">${this.currentEmployee.address || ''}</textarea>
                    </div>
                    <div class="form-actions">
                        <button type="button" class="btn btn-secondary" onclick="this.closest('.modal').remove()">Cancel</button>
                        <button type="submit" class="btn btn-primary">Update</button>
                    </div>
                </form>
            </div>
        `;

        document.body.appendChild(modal);
        modal.style.display = 'block';

        // Handle form submission
        modal.querySelector('#updateProfileForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            await this.handleProfileUpdate(modal);
        });

        // Handle close button
        modal.querySelector('.close-btn').addEventListener('click', () => {
            modal.remove();
        });
    }

    async handleProfileUpdate(modal) {
        try {
            const updateData = {
                email: modal.querySelector('#updateEmail').value,
                phone: modal.querySelector('#updatePhone').value,
                address: modal.querySelector('#updateAddress').value
            };

            await apiRequest(`/employees/${this.currentEmployee.id}`, {
                method: 'PUT',
                body: updateData
            });

            alert('Profile updated successfully!');
            modal.remove();
            this.loadEmployeeData(); // Refresh data

        } catch (error) {
            alert('Error updating profile. Please try again.');
            console.error('Profile update error:', error);
        }
    }

    showTimeOffRequestModal() {
        alert('Time off request feature coming soon!');
    }

    showDocumentsModal() {
        alert('Document management feature coming soon!');
    }

    // Utility functions
    formatDate(date) {
        return date.toISOString().split('T')[0];
    }

    formatTime(timeStr) {
        if (!timeStr) return '';
        const [hours, minutes] = timeStr.split(':');
        const hour = parseInt(hours);
        const ampm = hour >= 12 ? 'PM' : 'AM';
        const displayHour = hour % 12 || 12;
        return `${displayHour}:${minutes} ${ampm}`;
    }

    calculateDuration(startTime, endTime) {
        if (!startTime || !endTime) return '0';
        
        const start = new Date(`2000-01-01 ${startTime}`);
        const end = new Date(`2000-01-01 ${endTime}`);
        const diffMs = end - start;
        const diffHours = diffMs / (1000 * 60 * 60);
        
        return diffHours.toFixed(1);
    }
}

// Initialize the employee portal when page loads
document.addEventListener('DOMContentLoaded', () => {
    new EmployeePortal();
});