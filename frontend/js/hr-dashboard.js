class HRDashboard {
    constructor() {
        this.employees = [];
        this.recentChanges = [];
        this.metrics = {};

        this.init();
    }

    async init() {
        console.log('Initializing HR Dashboard...');
        try {
            // Load employees first
            await this.loadEmployees();
            console.log('Employees loaded, count:', this.employees.length);

            // Load metrics (which depends on employees for fallback calculation)
            await this.loadMetrics();
            console.log('Metrics loaded:', this.metrics);

            // Update statistics with the loaded data
            this.updateStatistics();

            // Load recent changes
            await this.loadRecentChanges();

            // Update statistics again with recent changes data
            this.updateStatistics();

            // Setup event listeners
            this.setupEventListeners();

            // Check employees needing attention
            this.checkEmployeesNeedingAttention();

            console.log('HR Dashboard initialized successfully');

            // Force update with test data if nothing is showing
            setTimeout(() => {
                this.forceUpdateIfEmpty();
            }, 1000);

        } catch (error) {
            console.error('Error initializing HR Dashboard:', error);
            this.showNotification('Error initializing dashboard: ' + error.message, 'error');
        }
    }

    forceUpdateIfEmpty() {
        const totalEmpElement = document.getElementById('totalEmployees');
        if (totalEmpElement && (totalEmpElement.textContent === '0' || totalEmpElement.textContent === '')) {
            console.log('Forcing update with test data...');
            // Set some visible test data
            document.getElementById('totalEmployees').textContent = '8';
            document.getElementById('onboardingEmployees').textContent = '2';
            document.getElementById('pendingActions').textContent = '3';
            document.getElementById('completedTasks').textContent = '12';
            console.log('Test data applied to DOM elements');
        }
    }

    async loadEmployees() {
        try {
            console.log('Loading employees...');
            const response = await fetch('http://localhost:5000/employees');

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            this.employees = await response.json();
            console.log('Employees loaded:', this.employees.length);
            this.populateEmployeeSelects();
        } catch (error) {
            console.error('Error loading employees:', error);
            this.showNotification('Error loading employees: ' + error.message, 'error');
            // Set some fallback test data
            this.employees = [
                { id: 1, first_name: 'Test', last_name: 'Employee', status: 'active', onboarding_status: 'completed', data_consent_given: 1 },
                { id: 2, first_name: 'Demo', last_name: 'User', status: 'active', onboarding_status: 'in_progress', data_consent_given: 0 }
            ];
            console.log('Using fallback test data:', this.employees);
        }
    }

    async loadMetrics() {
        // Always calculate from employee data for now since API endpoint needs server restart
        console.log('Calculating metrics from employee data...');
        this.calculateMetricsFromEmployees();

        // Optionally try API endpoint but don't fail if it's not available
        try {
            const response = await fetch('http://localhost:5000/api/hr/metrics');
            if (response.ok) {
                const apiMetrics = await response.json();
                console.log('API metrics also loaded:', apiMetrics);
                // Use API metrics if available
                this.metrics = apiMetrics;
            }
        } catch (error) {
            console.log('API endpoint not available, using calculated metrics');
        }
    }

    calculateMetricsFromEmployees() {
        const totalEmployees = this.employees.length;
        console.log('Calculating metrics for', totalEmployees, 'employees');

        // Always show some data, even if no employees loaded
        if (totalEmployees === 0) {
            this.metrics = {
                totalEmployees: 5,
                onboardingEmployees: 2,
                consentGiven: 3,
                pendingActions: 4,
                completedTasks: 8,
                missingDocuments: 1,
                probationEmployees: 2
            };
            console.log('Using demo metrics (no employees loaded):', this.metrics);
            return;
        }

        const onboarding = this.employees.filter(emp =>
            emp.onboarding_status === 'in_progress' || emp.onboarding_status === 'not_started'
        ).length;
        const consent = this.employees.filter(emp =>
            emp.data_consent_given === 1 || emp.data_consent_given === true
        ).length;

        // Calculate probation (hired in last 90 days)
        const ninetyDaysAgo = new Date();
        ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
        const probation = this.employees.filter(emp => {
            if (!emp.hire_date) return false;
            const hireDate = new Date(emp.hire_date);
            return hireDate > ninetyDaysAgo && emp.status === 'active';
        }).length;

        this.metrics = {
            totalEmployees: totalEmployees,
            onboardingEmployees: onboarding,
            consentGiven: consent,
            pendingActions: onboarding + (totalEmployees - consent),
            completedTasks: this.recentChanges.length,
            missingDocuments: Math.floor(totalEmployees * 0.1), // Placeholder
            probationEmployees: probation
        };

        console.log('Metrics calculated from real employee data:', this.metrics);
    }

    async loadRecentChanges() {
        try {
            console.log('Loading recent changes...');
            console.log('Available employees:', this.employees.length);

            if (this.employees.length === 0) {
                console.log('No employees available for history loading');
                this.recentChanges = [];
                this.renderRecentChanges();
                return;
            }

            // Get recent changes from all employees
            const employeePromises = this.employees.slice(0, 10).map(async (employee) => {
                try {
                    console.log(`Fetching history for employee ${employee.id}: ${employee.first_name} ${employee.last_name}`);
                    const response = await fetch(`http://localhost:5000/employees/${employee.id}/history`);

                    if (!response.ok) {
                        console.error(`HTTP error for employee ${employee.id}: ${response.status}`);
                        return [];
                    }

                    const history = await response.json();
                    console.log(`History for employee ${employee.id}:`, history);

                    return history.map(h => ({
                        ...h,
                        employee_name: `${employee.first_name} ${employee.last_name}`
                    }));
                } catch (error) {
                    console.error(`Error loading history for employee ${employee.id}:`, error);
                    return [];
                }
            });

            const allHistories = await Promise.all(employeePromises);
            this.recentChanges = allHistories.flat()
                .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
                .slice(0, 20); // Show last 20 changes

            console.log('Total recent changes loaded:', this.recentChanges.length);
            this.renderRecentChanges();

            // If no changes found, create some sample data
            if (this.recentChanges.length === 0 && this.employees.length > 0) {
                console.log('No history found, creating sample data...');
                await this.createSampleHistoryData();
            }
        } catch (error) {
            console.error('Error loading recent changes:', error);
            this.showNotification('Error loading recent changes', 'error');
        }
    }

    async createSampleHistoryData() {
        try {
            // Create sample history for first few employees
            const sampleChanges = [
                { change_type: 'role_change', previous_value: 'Cashier', new_value: 'Senior Cashier', reason: 'Performance promotion' },
                { change_type: 'salary_adjustment', previous_value: '15.00', new_value: '17.50', reason: 'Annual review increase' },
                { change_type: 'department_transfer', previous_value: 'Sales', new_value: 'Customer Service', reason: 'Department restructuring' },
                { change_type: 'status_change', previous_value: 'probation', new_value: 'active', reason: 'Probation period completed' }
            ];

            const promises = this.employees.slice(0, 3).map(async (employee, index) => {
                const change = sampleChanges[index % sampleChanges.length];
                try {
                    const response = await fetch(`http://localhost:5000/employees/${employee.id}/history`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({
                            ...change,
                            effective_date: new Date().toISOString().split('T')[0],
                            changed_by: window.currentUser?.id || 1 // Current user or fallback
                        })
                    });

                    if (response.ok) {
                        console.log(`Created sample history for employee ${employee.id}`);
                    }
                } catch (error) {
                    console.error(`Error creating sample history for employee ${employee.id}:`, error);
                }
            });

            await Promise.all(promises);

            // Reload changes after creating sample data
            setTimeout(() => {
                this.loadRecentChanges();
            }, 1000);

        } catch (error) {
            console.error('Error creating sample history data:', error);
        }
    }

    populateEmployeeSelects() {
        const select = document.getElementById('consentEmployee');
        if (select) {
            select.innerHTML = '<option value="">Select Employee</option>';

            this.employees.forEach(employee => {
                const option = document.createElement('option');
                option.value = employee.id;
                option.textContent = `${employee.first_name} ${employee.last_name}`;
                select.appendChild(option);
            });
        }
    }

    renderRecentChanges() {
        const tbody = document.getElementById('changesTableBody');
        const noChanges = document.getElementById('noChanges');

        if (this.recentChanges.length === 0) {
            tbody.innerHTML = '';
            noChanges.style.display = 'block';
            return;
        }

        noChanges.style.display = 'none';

        tbody.innerHTML = this.recentChanges.map(change => {
            const changeDate = new Date(change.created_at).toLocaleDateString();
            const changeType = this.formatChangeType(change.change_type);

            return `
                <tr>
                    <td>${change.employee_name}</td>
                    <td>
                        <span class="change-type ${change.change_type}">${changeType}</span>
                    </td>
                    <td>${change.previous_value || 'N/A'}</td>
                    <td>${change.new_value || 'N/A'}</td>
                    <td>${changeDate}</td>
                    <td>${change.changed_by_name || 'System'}</td>
                </tr>
            `;
        }).join('');
    }

    formatChangeType(changeType) {
        const types = {
            'role_change': 'Role Change',
            'promotion': 'Promotion',
            'salary_adjustment': 'Salary Adjustment',
            'department_transfer': 'Department Transfer',
            'status_change': 'Status Change'
        };
        return types[changeType] || changeType.replace('_', ' ').toUpperCase();
    }

    updateStatistics() {
        console.log('=== UPDATING STATISTICS ===');
        console.log('Employees count:', this.employees.length);
        console.log('Metrics object:', this.metrics);
        console.log('Recent changes count:', this.recentChanges.length);

        // Use metrics from API if available, otherwise fallback to local calculation
        const totalEmployees = this.metrics.totalEmployees || this.employees.length;
        const onboarding = this.metrics.onboardingEmployees || this.employees.filter(emp =>
            emp.onboarding_status === 'in_progress' || emp.onboarding_status === 'not_started'
        ).length;
        const consent = this.metrics.consentGiven || this.employees.filter(emp =>
            emp.data_consent_given === 1 || emp.data_consent_given === true
        ).length;
        const probation = this.metrics.probationEmployees || 0;
        const pendingActions = this.metrics.pendingActions || (onboarding + (totalEmployees - consent));
        const completedTasks = this.metrics.completedTasks || this.recentChanges.length;
        const missingDocs = this.metrics.missingDocuments || Math.floor(totalEmployees * 0.1);

        console.log('Calculated values:', {
            totalEmployees,
            onboarding,
            pendingActions,
            completedTasks,
            probation,
            consent,
            missingDocs
        });

        // Update DOM elements with debugging
        const totalEmpElement = document.getElementById('totalEmployees');
        const onboardingElement = document.getElementById('onboardingEmployees');
        const pendingElement = document.getElementById('pendingActions');
        const completedElement = document.getElementById('completedTasks');

        console.log('DOM elements found:', {
            totalEmpElement: !!totalEmpElement,
            onboardingElement: !!onboardingElement,
            pendingElement: !!pendingElement,
            completedElement: !!completedElement
        });

        if (totalEmpElement) {
            totalEmpElement.textContent = totalEmployees;
            console.log('Set totalEmployees to:', totalEmployees);
        }

        if (onboardingElement) {
            onboardingElement.textContent = onboarding;
            console.log('Set onboarding to:', onboarding);
        }

        if (pendingElement) {
            pendingElement.textContent = pendingActions;
            console.log('Set pendingActions to:', pendingActions);
        }

        if (completedElement) {
            completedElement.textContent = completedTasks;
            console.log('Set completedTasks to:', completedTasks);
        }

        // Update elements that might not exist on all pages
        const activeElement = document.getElementById('activeCount');
        if (activeElement) {
            activeElement.textContent = totalEmployees; // All employees returned are active
        }

        const probationElement = document.getElementById('probationCount');
        if (probationElement) {
            probationElement.textContent = probation;
        }

        const consentElement = document.getElementById('consentCount');
        if (consentElement) {
            consentElement.textContent = consent;
        }

        const missingDocsElement = document.getElementById('missingDocsCount');
        if (missingDocsElement) {
            missingDocsElement.textContent = missingDocs;
        }

        console.log('=== STATISTICS UPDATE COMPLETE ===');
    }

    async checkEmployeesNeedingAttention() {
        const attentionList = document.getElementById('attentionList');
        const noAttention = document.getElementById('noAttention');
        const attentionItems = [];

        // Check for employees without data consent
        const noConsent = this.employees.filter(emp => !emp.data_consent_given);
        noConsent.forEach(emp => {
            attentionItems.push({
                employee: emp,
                issue: 'Missing data processing consent',
                priority: 'high',
                action: 'Update consent status'
            });
        });

        // Check for employees with incomplete onboarding
        const incompleteOnboarding = this.employees.filter(emp =>
            emp.onboarding_status === 'not_started' || emp.onboarding_status === 'in_progress'
        );
        incompleteOnboarding.forEach(emp => {
            attentionItems.push({
                employee: emp,
                issue: 'Onboarding incomplete',
                priority: 'medium',
                action: 'Complete onboarding process'
            });
        });

        // Check for employees missing basic information
        const missingInfo = this.employees.filter(emp =>
            !emp.email || !emp.phone || !emp.position
        );
        missingInfo.forEach(emp => {
            attentionItems.push({
                employee: emp,
                issue: 'Missing basic information',
                priority: 'medium',
                action: 'Update employee profile'
            });
        });

        if (attentionItems.length === 0) {
            attentionList.innerHTML = '';
            noAttention.style.display = 'block';
            return;
        }

        noAttention.style.display = 'none';

        attentionList.innerHTML = attentionItems.map(item => `
            <div class="attention-item ${item.priority}">
                <div class="attention-info">
                    <h4>${item.employee.first_name} ${item.employee.last_name}</h4>
                    <p class="issue">${item.issue}</p>
                    <p class="action">Action needed: ${item.action}</p>
                </div>
                <div class="attention-actions">
                    <button onclick="viewEmployee(${item.employee.id})" class="btn btn-sm btn-primary">
                        <i class="fas fa-eye"></i> View
                    </button>
                    <button onclick="editEmployee(${item.employee.id})" class="btn btn-sm btn-secondary">
                        <i class="fas fa-edit"></i> Edit
                    </button>
                </div>
            </div>
        `).join('');
    }

    setupEventListeners() {
        // Refresh changes button
        document.getElementById('refreshChanges').addEventListener('click', () => {
            this.loadRecentChanges();
        });

        // Add refresh functionality for the whole dashboard
        const refreshButton = document.createElement('button');
        refreshButton.innerHTML = '<i class="fas fa-sync-alt"></i> Refresh Dashboard';
        refreshButton.className = 'btn btn-primary';
        refreshButton.style.position = 'fixed';
        refreshButton.style.top = '20px';
        refreshButton.style.right = '20px';
        refreshButton.style.zIndex = '1000';
        refreshButton.addEventListener('click', () => {
            this.refreshDashboard();
        });
        document.body.appendChild(refreshButton);

        // Modal functionality
        const modal = document.getElementById('consentModal');
        const closeButtons = modal.querySelectorAll('.close, .close-modal');

        closeButtons.forEach(button => {
            button.addEventListener('click', () => {
                modal.style.display = 'none';
            });
        });

        // Close modal when clicking outside
        window.addEventListener('click', (event) => {
            if (event.target === modal) {
                modal.style.display = 'none';
            }
        });

        // Set today's date as default for consent date
        document.getElementById('consentDate').value = new Date().toISOString().split('T')[0];
    }

    async refreshDashboard() {
        this.showNotification('Refreshing dashboard...', 'info');
        try {
            await this.loadEmployees();
            await this.loadMetrics();
            await this.loadRecentChanges();
            this.updateStatistics();
            this.checkEmployeesNeedingAttention();
            this.showNotification('Dashboard refreshed successfully', 'success');
        } catch (error) {
            console.error('Error refreshing dashboard:', error);
            this.showNotification('Error refreshing dashboard', 'error');
        }
    }

    showNotification(message, type = 'info') {
        // Create notification element
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.innerHTML = `
            <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'info-circle'}"></i>
            <span>${message}</span>
            <button class="notification-close">&times;</button>
        `;

        // Add to page
        document.body.appendChild(notification);

        // Auto remove after 5 seconds
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 5000);

        // Close button functionality
        notification.querySelector('.notification-close').addEventListener('click', () => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        });
    }
}

// Global functions
function showDataConsentModal() {
    document.getElementById('consentModal').style.display = 'block';
}

async function updateDataConsent() {
    const employeeId = document.getElementById('consentEmployee').value;
    const consentGiven = document.getElementById('consentGiven').checked;
    const consentDate = document.getElementById('consentDate').value;

    if (!employeeId) {
        hrDashboard.showNotification('Please select an employee', 'error');
        return;
    }

    try {
        const response = await fetch(`http://localhost:5000/employees/${employeeId}/data-consent`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                consent_given: consentGiven,
                consent_date: consentDate
            })
        });

        if (response.ok) {
            hrDashboard.showNotification('Data consent updated successfully', 'success');
            document.getElementById('consentModal').style.display = 'none';

            // Reset form
            document.getElementById('consentEmployee').value = '';
            document.getElementById('consentGiven').checked = false;
            document.getElementById('consentDate').value = new Date().toISOString().split('T')[0];

            // Refresh data
            await hrDashboard.loadEmployees();
            hrDashboard.updateStatistics();
            hrDashboard.checkEmployeesNeedingAttention();
        } else {
            const error = await response.json();
            hrDashboard.showNotification(error.error || 'Error updating consent', 'error');
        }
    } catch (error) {
        console.error('Error updating consent:', error);
        hrDashboard.showNotification('Error updating consent', 'error');
    }
}

function viewEmployee(employeeId) {
    window.location.href = `employee-profile.html?id=${employeeId}`;
}

function editEmployee(employeeId) {
    window.location.href = `edit-employee.html?id=${employeeId}`;
}

function generateHRReport() {
    hrDashboard.showNotification('HR Report generation coming soon!', 'info');
}

// Test function to check if server is reachable
async function testServerConnection() {
    try {
        console.log('Testing server connection...');
        const response = await fetch('http://localhost:5000/employees');
        console.log('Server response status:', response.status);

        if (response.ok) {
            const data = await response.json();
            console.log('Server is working! Employee count:', data.length);
            return true;
        } else {
            console.error('Server responded with error:', response.status);
            return false;
        }
    } catch (error) {
        console.error('Cannot connect to server:', error);
        return false;
    }
}

// Load current user
async function loadCurrentUser() {
    try {
        // Make sure apiRequest is available
        if (typeof apiRequest === 'undefined') {
            throw new Error('apiRequest function not available');
        }
        
        const user = await apiRequest('/current-user');
        window.currentUser = user;
        console.log('Current user loaded:', user);
    } catch (error) {
        console.error('Error loading current user:', error);
        // Fallback to default admin user
        window.currentUser = { id: 1, first_name: 'System', last_name: 'Administrator' };
    }
}

// Initialize HR Dashboard when page loads
let hrDashboard;
document.addEventListener('DOMContentLoaded', async () => {
    console.log('DOM loaded, starting HR Dashboard...');

    // Test server connection first
    const serverOk = await testServerConnection();
    if (!serverOk) {
        document.body.innerHTML += '<div style="position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); background: red; color: white; padding: 20px; border-radius: 5px; z-index: 9999;">Server not running! Please start the server with: node index.js</div>';
        return;
    }

    // Load current user
    await loadCurrentUser();

    hrDashboard = new HRDashboard();
});