// Time Tracking System
let employees = [];
let timeRecords = [];
let selectedEmployee = null;

// Initialize page
document.addEventListener('DOMContentLoaded', function() {
    loadEmployees();
    loadTimeRecords();
    updateCurrentTime();
    setupEventListeners();
    
    // Update time every second
    setInterval(updateCurrentTime, 1000);
    
    // Refresh data every 30 seconds
    setInterval(() => {
        loadTimeRecords();
        updateStats();
    }, 30000);
});

function setupEventListeners() {
    const employeeSearch = document.getElementById('employeeSearch');
    const dateFilter = document.getElementById('dateFilter');
    
    employeeSearch.addEventListener('input', searchEmployees);
    dateFilter.addEventListener('change', loadTimeRecords);
    
    // Hide search results when clicking outside
    document.addEventListener('click', function(e) {
        if (!e.target.closest('.employee-search')) {
            document.getElementById('employeeResults').style.display = 'none';
        }
    });
}

function updateCurrentTime() {
    const now = new Date();
    const timeString = now.toLocaleTimeString('en-US', {
        hour12: true,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });
    document.getElementById('currentTime').textContent = timeString;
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

async function loadTimeRecords() {
    try {
        const filter = document.getElementById('dateFilter').value;
        let endpoint = '/time-records';
        
        if (filter === 'today') {
            const today = new Date().toISOString().split('T')[0];
            endpoint += `?date=${today}`;
        } else if (filter === 'week') {
            const startOfWeek = getStartOfWeek();
            endpoint += `?start_date=${startOfWeek}`;
        } else if (filter === 'month') {
            const startOfMonth = getStartOfMonth();
            endpoint += `?start_date=${startOfMonth}`;
        }
        
        const response = await fetch(`http://localhost:5000${endpoint}`);
        timeRecords = await response.json();
        
        updateTimeRecordsTable();
        updateStats();
        updateActiveEmployees();
    } catch (error) {
        console.error('Error loading time records:', error);
        showNotification('Error loading time records', 'error');
    }
}

function searchEmployees() {
    const searchTerm = document.getElementById('employeeSearch').value.toLowerCase();
    const resultsContainer = document.getElementById('employeeResults');
    
    if (searchTerm.length < 2) {
        resultsContainer.style.display = 'none';
        return;
    }
    
    const filteredEmployees = employees.filter(emp => 
        `${emp.first_name} ${emp.last_name}`.toLowerCase().includes(searchTerm) ||
        emp.employee_id.toLowerCase().includes(searchTerm)
    );
    
    if (filteredEmployees.length === 0) {
        resultsContainer.innerHTML = '<div class="search-result">No employees found</div>';
    } else {
        resultsContainer.innerHTML = filteredEmployees.map(emp => `
            <div class="search-result" onclick="selectEmployee(${emp.id})">
                <div class="employee-info">
                    <strong>${emp.first_name} ${emp.last_name}</strong>
                    <span class="employee-id">${emp.employee_id}</span>
                </div>
                <div class="employee-dept">${emp.department_name || 'No Department'}</div>
            </div>
        `).join('');
    }
    
    resultsContainer.style.display = 'block';
}

function selectEmployee(employeeId) {
    selectedEmployee = employees.find(emp => emp.id === employeeId);
    document.getElementById('employeeSearch').value = `${selectedEmployee.first_name} ${selectedEmployee.last_name}`;
    document.getElementById('employeeResults').style.display = 'none';
}

async function clockIn() {
    if (!selectedEmployee) {
        showNotification('Please select an employee first', 'warning');
        return;
    }
    
    try {
        const response = await fetch('http://localhost:5000/time-records/clock-in', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                employee_id: selectedEmployee.id,
                clock_in_time: new Date().toISOString()
            })
        });
        
        if (response.ok) {
            showNotification(`${selectedEmployee.first_name} ${selectedEmployee.last_name} clocked in successfully`, 'success');
            loadTimeRecords();
            clearSelection();
        } else {
            const error = await response.json();
            showNotification(error.message || 'Error clocking in', 'error');
        }
    } catch (error) {
        console.error('Error clocking in:', error);
        showNotification('Error clocking in', 'error');
    }
}

async function clockOut() {
    if (!selectedEmployee) {
        showNotification('Please select an employee first', 'warning');
        return;
    }
    
    try {
        const response = await fetch('http://localhost:5000/time-records/clock-out', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                employee_id: selectedEmployee.id,
                clock_out_time: new Date().toISOString()
            })
        });
        
        if (response.ok) {
            showNotification(`${selectedEmployee.first_name} ${selectedEmployee.last_name} clocked out successfully`, 'success');
            loadTimeRecords();
            clearSelection();
        } else {
            const error = await response.json();
            showNotification(error.message || 'Error clocking out', 'error');
        }
    } catch (error) {
        console.error('Error clocking out:', error);
        showNotification('Error clocking out', 'error');
    }
}

function clearSelection() {
    selectedEmployee = null;
    document.getElementById('employeeSearch').value = '';
}

function updateTimeRecordsTable() {
    const tableBody = document.getElementById('timeRecordsTable');
    
    if (timeRecords.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="8" class="text-center">No time records found</td></tr>';
        return;
    }
    
    tableBody.innerHTML = timeRecords.map(record => {
        const clockIn = record.clock_in_time ? new Date(record.clock_in_time).toLocaleTimeString() : '-';
        const clockOut = record.clock_out_time ? new Date(record.clock_out_time).toLocaleTimeString() : '-';
        const totalHours = calculateTotalHours(record);
        const status = getRecordStatus(record);
        
        return `
            <tr>
                <td>
                    <div class="employee-cell">
                        <strong>${record.employee_name}</strong>
                        <div class="employee-id">${record.employee_id}</div>
                    </div>
                </td>
                <td>${new Date(record.date).toLocaleDateString()}</td>
                <td>${clockIn}</td>
                <td>${clockOut}</td>
                <td>${record.break_minutes || 0} min</td>
                <td>${totalHours}</td>
                <td>
                    <span class="status-badge status-${status.class}">
                        ${status.text}
                    </span>
                </td>
                <td>
                    <button class="btn btn-sm btn-secondary" onclick="editTimeRecord(${record.id})">
                        <i class="fas fa-edit"></i>
                    </button>
                </td>
            </tr>
        `;
    }).join('');
}

function calculateTotalHours(record) {
    if (!record.clock_in_time || !record.clock_out_time) {
        return record.clock_in_time && !record.clock_out_time ? 'In Progress' : '-';
    }
    
    const clockIn = new Date(record.clock_in_time);
    const clockOut = new Date(record.clock_out_time);
    const diffMs = clockOut - clockIn;
    const diffHours = diffMs / (1000 * 60 * 60);
    const breakHours = (record.break_minutes || 0) / 60;
    const totalHours = Math.max(0, diffHours - breakHours);
    
    return totalHours.toFixed(2) + 'h';
}

function getRecordStatus(record) {
    if (!record.clock_in_time) {
        return { class: 'inactive', text: 'Not Started' };
    }
    if (!record.clock_out_time) {
        return { class: 'active', text: 'In Progress' };
    }
    
    const totalHours = parseFloat(calculateTotalHours(record));
    if (totalHours >= 8) {
        return { class: 'success', text: 'Complete' };
    } else if (totalHours >= 6) {
        return { class: 'warning', text: 'Partial' };
    } else {
        return { class: 'danger', text: 'Short' };
    }
}

function updateStats() {
    // Currently working
    const currentlyWorking = timeRecords.filter(record => 
        record.clock_in_time && !record.clock_out_time
    ).length;
    document.getElementById('currentlyWorking').textContent = currentlyWorking;
    
    // Total hours today
    const today = new Date().toISOString().split('T')[0];
    const todayRecords = timeRecords.filter(record => 
        record.date.startsWith(today) && record.clock_out_time
    );
    const totalHoursToday = todayRecords.reduce((sum, record) => {
        const hours = parseFloat(calculateTotalHours(record)) || 0;
        return sum + hours;
    }, 0);
    document.getElementById('totalHoursToday').textContent = totalHoursToday.toFixed(1) + 'h';
    
    // Total hours this week
    const startOfWeek = getStartOfWeek();
    const weekRecords = timeRecords.filter(record => 
        new Date(record.date) >= new Date(startOfWeek) && record.clock_out_time
    );
    const totalHoursWeek = weekRecords.reduce((sum, record) => {
        const hours = parseFloat(calculateTotalHours(record)) || 0;
        return sum + hours;
    }, 0);
    document.getElementById('totalHoursWeek').textContent = totalHoursWeek.toFixed(1) + 'h';
    
    // Late arrivals (assuming 9 AM start time)
    const lateArrivals = todayRecords.filter(record => {
        if (!record.clock_in_time) return false;
        const clockInTime = new Date(record.clock_in_time);
        const scheduledStart = new Date(clockInTime);
        scheduledStart.setHours(9, 0, 0, 0);
        return clockInTime > scheduledStart;
    }).length;
    document.getElementById('lateArrivals').textContent = lateArrivals;
}

function updateActiveEmployees() {
    const activeContainer = document.getElementById('activeEmployees');
    const activeRecords = timeRecords.filter(record => 
        record.clock_in_time && !record.clock_out_time
    );
    
    if (activeRecords.length === 0) {
        activeContainer.innerHTML = '<div class="no-data">No employees currently working</div>';
        return;
    }
    
    activeContainer.innerHTML = activeRecords.map(record => {
        const clockInTime = new Date(record.clock_in_time);
        const hoursWorked = (new Date() - clockInTime) / (1000 * 60 * 60);
        
        return `
            <div class="active-employee">
                <div class="employee-info">
                    <strong>${record.employee_name}</strong>
                    <div class="work-duration">${hoursWorked.toFixed(1)}h worked</div>
                </div>
                <div class="clock-in-time">
                    Started: ${clockInTime.toLocaleTimeString()}
                </div>
            </div>
        `;
    }).join('');
}

function refreshTimeRecords() {
    loadTimeRecords();
    showNotification('Time records refreshed', 'success');
}

function exportTimeData() {
    const filter = document.getElementById('dateFilter').value;
    const filename = `time-records-${filter}-${new Date().toISOString().split('T')[0]}.csv`;
    
    const csvContent = generateCSV(timeRecords);
    downloadCSV(csvContent, filename);
    showNotification('Time data exported successfully', 'success');
}

function generateCSV(records) {
    const headers = ['Employee Name', 'Employee ID', 'Date', 'Clock In', 'Clock Out', 'Break Minutes', 'Total Hours', 'Status'];
    const rows = records.map(record => [
        record.employee_name,
        record.employee_id,
        new Date(record.date).toLocaleDateString(),
        record.clock_in_time ? new Date(record.clock_in_time).toLocaleTimeString() : '',
        record.clock_out_time ? new Date(record.clock_out_time).toLocaleTimeString() : '',
        record.break_minutes || 0,
        calculateTotalHours(record),
        getRecordStatus(record).text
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

function getStartOfWeek() {
    const now = new Date();
    const startOfWeek = new Date(now.setDate(now.getDate() - now.getDay()));
    return startOfWeek.toISOString().split('T')[0];
}

function getStartOfMonth() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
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

function editTimeRecord(recordId) {
    // Implementation for editing time records
    showNotification('Edit functionality coming soon', 'info');
}