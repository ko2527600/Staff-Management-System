// Payroll Management System
let employees = [];
let payrollRecords = [];
let currentPeriod = getCurrentPayPeriod();

// Initialize page
document.addEventListener('DOMContentLoaded', function() {
    loadEmployees();
    loadPayrollData();
    setupEventListeners();
    updatePeriodDisplay();
});

function setupEventListeners() {
    const payPeriodSelect = document.getElementById('payPeriod');
    payPeriodSelect.addEventListener('change', function() {
        if (this.value === 'custom') {
            document.getElementById('customDateRange').style.display = 'block';
        } else {
            document.getElementById('customDateRange').style.display = 'none';
            loadPayrollData();
        }
    });
}

function getCurrentPayPeriod() {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    
    return {
        start: startOfMonth.toISOString().split('T')[0],
        end: endOfMonth.toISOString().split('T')[0]
    };
}

function getPreviousPayPeriod() {
    const now = new Date();
    const startOfPrevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const endOfPrevMonth = new Date(now.getFullYear(), now.getMonth(), 0);
    
    return {
        start: startOfPrevMonth.toISOString().split('T')[0],
        end: endOfPrevMonth.toISOString().split('T')[0]
    };
}

function updatePeriodDisplay() {
    const periodSelect = document.getElementById('payPeriod').value;
    const periodDisplay = document.getElementById('periodDisplay');
    
    let period;
    if (periodSelect === 'current') {
        period = getCurrentPayPeriod();
        periodDisplay.textContent = `Current Period: ${formatDate(period.start)} - ${formatDate(period.end)}`;
    } else if (periodSelect === 'previous') {
        period = getPreviousPayPeriod();
        periodDisplay.textContent = `Previous Period: ${formatDate(period.start)} - ${formatDate(period.end)}`;
    } else {
        periodDisplay.textContent = 'Custom Period Selected';
    }
}

async function loadEmployees() {
    try {
        const response = await fetch('http://localhost:5000/employees');
        employees = await response.json();
    } catch (error) {
        console.error('Error loading employees:', error);
        showNotification('Error loading employees', 'error');
    }
}

async function loadPayrollData() {
    try {
        const periodSelect = document.getElementById('payPeriod').value;
        let period;
        
        if (periodSelect === 'current') {
            period = getCurrentPayPeriod();
        } else if (periodSelect === 'previous') {
            period = getPreviousPayPeriod();
        } else if (periodSelect === 'custom') {
            const startDate = document.getElementById('startDate').value;
            const endDate = document.getElementById('endDate').value;
            if (!startDate || !endDate) {
                showNotification('Please select both start and end dates', 'warning');
                return;
            }
            period = { start: startDate, end: endDate };
        }
        
        currentPeriod = period;
        updatePeriodDisplay();
        
        const response = await fetch(`http://localhost:5000/payroll?pay_period_start=${period.start}&pay_period_end=${period.end}`);
        payrollRecords = await response.json();
        
        updatePayrollTable();
        updatePayrollStats();
        updatePayrollSummary();
    } catch (error) {
        console.error('Error loading payroll data:', error);
        showNotification('Error loading payroll data', 'error');
    }
}

function updatePayrollTable() {
    const tableBody = document.getElementById('payrollTable');
    
    if (payrollRecords.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="9" class="text-center">No payroll records found for this period</td></tr>';
        return;
    }
    
    tableBody.innerHTML = payrollRecords.map(record => {
        const statusClass = getStatusClass(record.status);
        
        return `
            <tr>
                <td>
                    <div class="employee-cell">
                        <strong>${record.employee_name}</strong>
                        <div class="employee-id">${record.employee_id}</div>
                        <div class="employee-position">${record.position || 'N/A'}</div>
                    </div>
                </td>
                <td>${(parseFloat(record.regular_hours) + parseFloat(record.overtime_hours)).toFixed(2)}h</td>
                <td>$${parseFloat(record.regular_hours * record.regular_rate).toFixed(2)}</td>
                <td>$${parseFloat(record.overtime_hours * record.overtime_rate).toFixed(2)}</td>
                <td>$${(parseFloat(record.tax_deductions) + parseFloat(record.other_deductions)).toFixed(2)}</td>
                <td>$${parseFloat(record.gross_pay).toFixed(2)}</td>
                <td>$${parseFloat(record.net_pay).toFixed(2)}</td>
                <td>
                    <span class="status-badge status-${statusClass}">
                        ${record.status.charAt(0).toUpperCase() + record.status.slice(1)}
                    </span>
                </td>
                <td>
                    <div class="action-buttons">
                        <button class="btn btn-sm btn-secondary" onclick="viewPayrollDetails(${record.id})" title="View Details">
                            <i class="fas fa-eye"></i>
                        </button>
                        ${record.status === 'calculated' ? `
                            <button class="btn btn-sm btn-success" onclick="approvePayroll(${record.id})" title="Approve">
                                <i class="fas fa-check"></i>
                            </button>
                        ` : ''}
                        ${record.status === 'approved' ? `
                            <button class="btn btn-sm btn-primary" onclick="processPayroll([${record.id}])" title="Process Payment">
                                <i class="fas fa-dollar-sign"></i>
                            </button>
                        ` : ''}
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

function getStatusClass(status) {
    const statusClasses = {
        'pending': 'warning',
        'calculated': 'info',
        'approved': 'success',
        'processed': 'primary',
        'paid': 'success'
    };
    return statusClasses[status] || 'secondary';
}

function updatePayrollStats() {
    const totalPayroll = payrollRecords.reduce((sum, record) => sum + parseFloat(record.net_pay), 0);
    const employeeCount = payrollRecords.length;
    const totalHours = payrollRecords.reduce((sum, record) => 
        sum + parseFloat(record.regular_hours) + parseFloat(record.overtime_hours), 0);
    const pendingCount = payrollRecords.filter(record => record.status === 'calculated').length;
    
    document.getElementById('totalPayroll').textContent = `$${totalPayroll.toFixed(2)}`;
    document.getElementById('employeeCount').textContent = employeeCount;
    document.getElementById('totalHours').textContent = `${totalHours.toFixed(1)}h`;
    document.getElementById('pendingPayroll').textContent = pendingCount;
}

function updatePayrollSummary() {
    const totalRegularHours = payrollRecords.reduce((sum, record) => sum + parseFloat(record.regular_hours), 0);
    const totalOvertimeHours = payrollRecords.reduce((sum, record) => sum + parseFloat(record.overtime_hours), 0);
    const totalGrossPay = payrollRecords.reduce((sum, record) => sum + parseFloat(record.gross_pay), 0);
    const totalDeductions = payrollRecords.reduce((sum, record) => 
        sum + parseFloat(record.tax_deductions) + parseFloat(record.other_deductions), 0);
    const totalNetPay = payrollRecords.reduce((sum, record) => sum + parseFloat(record.net_pay), 0);
    const employerTaxes = totalGrossPay * 0.0765; // Approximate employer FICA taxes
    
    document.getElementById('totalRegularHours').textContent = `${totalRegularHours.toFixed(1)}h`;
    document.getElementById('totalOvertimeHours').textContent = `${totalOvertimeHours.toFixed(1)}h`;
    document.getElementById('totalGrossPay').textContent = `$${totalGrossPay.toFixed(2)}`;
    document.getElementById('totalDeductions').textContent = `$${totalDeductions.toFixed(2)}`;
    document.getElementById('totalNetPay').textContent = `$${totalNetPay.toFixed(2)}`;
    document.getElementById('employerTaxes').textContent = `$${employerTaxes.toFixed(2)}`;
}

async function calculateAllPayroll() {
    try {
        showNotification('Calculating payroll...', 'info');
        
        const response = await fetch('http://localhost:5000/payroll/calculate', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                pay_period_start: currentPeriod.start,
                pay_period_end: currentPeriod.end
            })
        });
        
        const result = await response.json();
        
        if (response.ok) {
            showNotification(`Payroll calculated for ${result.results.length} employees`, 'success');
            loadPayrollData();
        } else {
            showNotification(result.error || 'Error calculating payroll', 'error');
        }
    } catch (error) {
        console.error('Error calculating payroll:', error);
        showNotification('Error calculating payroll', 'error');
    }
}

async function approvePayroll(recordId) {
    try {
        const response = await fetch(`http://localhost:5000/payroll/${recordId}/approve`, {
            method: 'POST'
        });
        
        if (response.ok) {
            showNotification('Payroll approved successfully', 'success');
            loadPayrollData();
        } else {
            const error = await response.json();
            showNotification(error.message || 'Error approving payroll', 'error');
        }
    } catch (error) {
        console.error('Error approving payroll:', error);
        showNotification('Error approving payroll', 'error');
    }
}

async function approveAllPayroll() {
    if (!confirm('Are you sure you want to approve all calculated payroll records?')) {
        return;
    }
    
    try {
        const response = await fetch('http://localhost:5000/payroll/approve-all', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                pay_period_start: currentPeriod.start,
                pay_period_end: currentPeriod.end
            })
        });
        
        if (response.ok) {
            const result = await response.json();
            showNotification(result.message, 'success');
            loadPayrollData();
        } else {
            const error = await response.json();
            showNotification(error.message || 'Error approving payroll', 'error');
        }
    } catch (error) {
        console.error('Error approving all payroll:', error);
        showNotification('Error approving all payroll', 'error');
    }
}

async function processPayroll(recordIds = null) {
    const idsToProcess = recordIds || payrollRecords
        .filter(record => record.status === 'approved')
        .map(record => record.id);
    
    if (idsToProcess.length === 0) {
        showNotification('No approved payroll records to process', 'warning');
        return;
    }
    
    if (!confirm(`Are you sure you want to process ${idsToProcess.length} payroll record(s)?`)) {
        return;
    }
    
    try {
        const response = await fetch('http://localhost:5000/payroll/process', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                payroll_ids: idsToProcess
            })
        });
        
        if (response.ok) {
            const result = await response.json();
            showNotification(result.message, 'success');
            loadPayrollData();
        } else {
            const error = await response.json();
            showNotification(error.message || 'Error processing payroll', 'error');
        }
    } catch (error) {
        console.error('Error processing payroll:', error);
        showNotification('Error processing payroll', 'error');
    }
}

function viewPayrollDetails(recordId) {
    const record = payrollRecords.find(r => r.id === recordId);
    if (!record) return;
    
    const modal = document.getElementById('payrollModal');
    const detailsContainer = document.getElementById('payrollDetails');
    
    detailsContainer.innerHTML = `
        <div class="payroll-details-grid">
            <div class="detail-section">
                <h4>Employee Information</h4>
                <div class="detail-item">
                    <label>Name:</label>
                    <span>${record.employee_name}</span>
                </div>
                <div class="detail-item">
                    <label>Employee ID:</label>
                    <span>${record.employee_id}</span>
                </div>
                <div class="detail-item">
                    <label>Position:</label>
                    <span>${record.position || 'N/A'}</span>
                </div>
                <div class="detail-item">
                    <label>Department:</label>
                    <span>${record.department_name || 'N/A'}</span>
                </div>
            </div>
            
            <div class="detail-section">
                <h4>Pay Period</h4>
                <div class="detail-item">
                    <label>Start Date:</label>
                    <span>${formatDate(record.pay_period_start)}</span>
                </div>
                <div class="detail-item">
                    <label>End Date:</label>
                    <span>${formatDate(record.pay_period_end)}</span>
                </div>
            </div>
            
            <div class="detail-section">
                <h4>Hours & Rates</h4>
                <div class="detail-item">
                    <label>Regular Hours:</label>
                    <span>${parseFloat(record.regular_hours).toFixed(2)}h</span>
                </div>
                <div class="detail-item">
                    <label>Overtime Hours:</label>
                    <span>${parseFloat(record.overtime_hours).toFixed(2)}h</span>
                </div>
                <div class="detail-item">
                    <label>Regular Rate:</label>
                    <span>$${parseFloat(record.regular_rate).toFixed(2)}/hr</span>
                </div>
                <div class="detail-item">
                    <label>Overtime Rate:</label>
                    <span>$${parseFloat(record.overtime_rate).toFixed(2)}/hr</span>
                </div>
            </div>
            
            <div class="detail-section">
                <h4>Pay Calculation</h4>
                <div class="detail-item">
                    <label>Regular Pay:</label>
                    <span>$${(parseFloat(record.regular_hours) * parseFloat(record.regular_rate)).toFixed(2)}</span>
                </div>
                <div class="detail-item">
                    <label>Overtime Pay:</label>
                    <span>$${(parseFloat(record.overtime_hours) * parseFloat(record.overtime_rate)).toFixed(2)}</span>
                </div>
                <div class="detail-item">
                    <label>Gross Pay:</label>
                    <span>$${parseFloat(record.gross_pay).toFixed(2)}</span>
                </div>
                <div class="detail-item">
                    <label>Tax Deductions:</label>
                    <span>$${parseFloat(record.tax_deductions).toFixed(2)}</span>
                </div>
                <div class="detail-item">
                    <label>Other Deductions:</label>
                    <span>$${parseFloat(record.other_deductions).toFixed(2)}</span>
                </div>
                <div class="detail-item total">
                    <label>Net Pay:</label>
                    <span>$${parseFloat(record.net_pay).toFixed(2)}</span>
                </div>
            </div>
        </div>
    `;
    
    modal.style.display = 'block';
}

function closePayrollModal() {
    document.getElementById('payrollModal').style.display = 'none';
}

function savePayrollChanges() {
    // Implementation for editing payroll records
    showNotification('Edit functionality coming soon', 'info');
    closePayrollModal();
}

function exportPayrollData() {
    const filename = `payroll-${currentPeriod.start}-to-${currentPeriod.end}.csv`;
    const csvContent = generatePayrollCSV(payrollRecords);
    downloadCSV(csvContent, filename);
    showNotification('Payroll data exported successfully', 'success');
}

function generatePayrollCSV(records) {
    const headers = [
        'Employee Name', 'Employee ID', 'Position', 'Department',
        'Pay Period Start', 'Pay Period End', 'Regular Hours', 'Overtime Hours',
        'Regular Rate', 'Overtime Rate', 'Regular Pay', 'Overtime Pay',
        'Gross Pay', 'Tax Deductions', 'Other Deductions', 'Net Pay', 'Status'
    ];
    
    const rows = records.map(record => [
        record.employee_name,
        record.employee_id,
        record.position || '',
        record.department_name || '',
        record.pay_period_start,
        record.pay_period_end,
        parseFloat(record.regular_hours).toFixed(2),
        parseFloat(record.overtime_hours).toFixed(2),
        parseFloat(record.regular_rate).toFixed(2),
        parseFloat(record.overtime_rate).toFixed(2),
        (parseFloat(record.regular_hours) * parseFloat(record.regular_rate)).toFixed(2),
        (parseFloat(record.overtime_hours) * parseFloat(record.overtime_rate)).toFixed(2),
        parseFloat(record.gross_pay).toFixed(2),
        parseFloat(record.tax_deductions).toFixed(2),
        parseFloat(record.other_deductions).toFixed(2),
        parseFloat(record.net_pay).toFixed(2),
        record.status
    ]);
    
    return [headers, ...rows].map(row => row.join(',')).join('\n');
}

function downloadCSV(content, filename) {
    const blob = new Blob([content], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    window.URL.revokeObjectURL(url);
}

function formatDate(dateString) {
    return new Date(dateString).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });
}

function showNotification(message, type = 'info') {
    // Create notification element
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `
        <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : type === 'warning' ? 'exclamation-triangle' : 'info-circle'}"></i>
        <span>${message}</span>
    `;
    
    // Add to page
    document.body.appendChild(notification);
    
    // Remove after 3 seconds
    setTimeout(() => {
        notification.remove();
    }, 3000);
}

// Close modal when clicking outside
window.onclick = function(event) {
    const modal = document.getElementById('payrollModal');
    if (event.target === modal) {
        closePayrollModal();
    }
}