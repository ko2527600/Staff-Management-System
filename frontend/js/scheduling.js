// Scheduling Management System
class SchedulingManager {
    constructor() {
        this.currentWeek = new Date();
        this.currentDepartment = null;
        this.currentSchedule = null;
        this.demandData = null;
        
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.loadDepartments().catch(console.error);
        this.setCurrentWeek();
        this.checkUrlParameters();
    }

    checkUrlParameters() {
        const urlParams = new URLSearchParams(window.location.search);
        const departmentId = urlParams.get('department');
        
        if (departmentId) {
            // Wait for departments to load, then select the specified department
            setTimeout(() => {
                const departmentSelect = document.getElementById('departmentSelect');
                if (departmentSelect) {
                    departmentSelect.value = departmentId;
                    this.currentDepartment = departmentId;
                    this.loadScheduleForWeek().catch(console.error);
                }
            }, 1000);
        }
    }

    setupEventListeners() {
        // Department selection
        document.getElementById('departmentSelect').addEventListener('change', (e) => {
            this.currentDepartment = e.target.value;
            if (this.currentDepartment) {
                this.loadScheduleForWeek().catch(console.error);
                this.loadDemandAnalysis();
            } else {
                this.clearScheduleGrid();
            }
        });

        // Week navigation
        document.getElementById('prevWeek').addEventListener('click', () => {
            this.currentWeek.setDate(this.currentWeek.getDate() - 7);
            this.updateWeekDisplay();
            if (this.currentDepartment) {
                this.loadScheduleForWeek().catch(console.error);
            }
        });

        document.getElementById('nextWeek').addEventListener('click', () => {
            this.currentWeek.setDate(this.currentWeek.getDate() + 7);
            this.updateWeekDisplay();
            if (this.currentDepartment) {
                this.loadScheduleForWeek().catch(console.error);
            }
        });

        // Action buttons
        document.getElementById('generateSchedule').addEventListener('click', () => {
            this.generateSchedule().catch(console.error);
        });

        document.getElementById('analyzeDemand').addEventListener('click', () => {
            this.showDemandAnalysis();
        });

        document.getElementById('publishSchedule').addEventListener('click', () => {
            this.publishSchedule().catch(console.error);
        });


    }

    async loadDepartments() {
        try {
            const response = await fetch(`${API_URL}/departments`);
            const departments = await response.json();
            
            const select = document.getElementById('departmentSelect');
            select.innerHTML = '<option value="">Select Department</option>';
            
            departments.forEach(dept => {
                const option = document.createElement('option');
                option.value = dept.id;
                option.textContent = `${dept.name} (${dept.employee_count} employees)`;
                select.appendChild(option);
            });
        } catch (error) {
            console.error('Error loading departments:', error);
            this.showMessage('Error loading departments', 'error');
        }
    }

    setCurrentWeek() {
        // Set to Monday of current week
        const today = new Date();
        const dayOfWeek = today.getDay();
        const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
        this.currentWeek = new Date(today);
        this.currentWeek.setDate(today.getDate() + mondayOffset);
        this.updateWeekDisplay();
    }

    updateWeekDisplay() {
        const weekStart = new Date(this.currentWeek);
        const weekEnd = new Date(this.currentWeek);
        weekEnd.setDate(weekStart.getDate() + 6);
        
        const formatDate = (date) => {
            return date.toLocaleDateString('en-US', { 
                month: 'short', 
                day: 'numeric' 
            });
        };
        
        document.getElementById('currentWeek').textContent = 
            `${formatDate(weekStart)} - ${formatDate(weekEnd)}`;
    }

    async loadScheduleForWeek() {
        if (!this.currentDepartment) return;

        try {
            const weekStart = this.formatDate(this.currentWeek);
            console.log('Loading schedule for week:', weekStart, 'department:', this.currentDepartment);
            
            const url = `${API_URL}/api/schedules/week/${weekStart}?departmentId=${this.currentDepartment}`;
            console.log('Fetching from URL:', url);
            
            const response = await fetch(url);
            
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const scheduleData = await response.json();
            console.log('Schedule data received:', scheduleData);
            console.log('Number of shifts:', scheduleData.length);
            
            this.currentSchedule = scheduleData.length > 0 ? scheduleData[0] : null;
            this.renderScheduleGrid(scheduleData);
            this.updateScheduleStats(scheduleData);
            this.updateScheduleStatus();
            
        } catch (error) {
            console.error('Error loading schedule:', error);
            this.showMessage('Error loading schedule data: ' + error.message, 'error');
        }
    }

    renderScheduleGrid(scheduleData) {
        const grid = document.getElementById('scheduleGrid');
        grid.innerHTML = '';

        // Create header row
        const timeHeader = document.createElement('div');
        timeHeader.className = 'time-slot';
        timeHeader.textContent = 'Time';
        grid.appendChild(timeHeader);

        const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
        days.forEach(day => {
            const dayHeader = document.createElement('div');
            dayHeader.className = 'day-header';
            dayHeader.textContent = day;
            grid.appendChild(dayHeader);
        });

        // Create time slots (9 AM to 6 PM)
        for (let hour = 9; hour <= 18; hour++) {
            // Time slot label
            const timeSlot = document.createElement('div');
            timeSlot.className = 'time-slot';
            timeSlot.textContent = `${hour}:00`;
            grid.appendChild(timeSlot);

            // Day cells for this hour
            for (let day = 0; day < 7; day++) {
                const cell = document.createElement('div');
                cell.className = 'shift-cell';
                cell.dataset.day = day;
                cell.dataset.hour = hour;
                
                // Add demand indicator
                const demandLevel = this.getDemandLevel(day + 1, hour);
                if (demandLevel) {
                    const indicator = document.createElement('div');
                    indicator.className = `demand-indicator demand-${demandLevel}`;
                    cell.appendChild(indicator);
                }

                // Find shifts for this time slot
                const currentDate = new Date(this.currentWeek);
                currentDate.setDate(this.currentWeek.getDate() + day);
                const dateStr = this.formatDate(currentDate);
                
                const shiftsForSlot = scheduleData.filter(shift => 
                    shift.date === dateStr && 
                    this.isTimeInShift(hour, shift.start_time, shift.end_time)
                );

                shiftsForSlot.forEach(shift => {
                    const shiftDiv = document.createElement('div');
                    shiftDiv.className = 'shift-assignment';
                    shiftDiv.textContent = shift.employee_name || 'Unassigned';
                    
                    if (shift.position && shift.position.toLowerCase().includes('manager')) {
                        shiftDiv.classList.add('manager');
                    }
                    
                    cell.appendChild(shiftDiv);
                });

                // Add click handler for manual assignment
                cell.addEventListener('click', () => {
                    this.handleCellClick(day, hour, currentDate);
                });

                grid.appendChild(cell);
            }
        }
    }

    getDemandLevel(dayOfWeek, hour) {
        if (!this.demandData || !this.peakHours || !this.offPeakHours) return null;
        
        // Check if this hour is identified as peak or off-peak
        const isPeakHour = this.peakHours.some(p => p.hour === hour);
        const isOffPeakHour = this.offPeakHours.some(p => p.hour === hour);
        
        if (isPeakHour) {
            const peakHour = this.peakHours.find(p => p.hour === hour);
            if (peakHour.intensity === 'very_high') return 'high';
            if (peakHour.intensity === 'high') return 'high';
            return 'medium';
        }
        
        if (isOffPeakHour) {
            return 'low';
        }
        
        // Default to medium for moderate periods
        return 'medium';
    }

    isTimeInShift(hour, startTime, endTime) {
        const start = parseInt(startTime.split(':')[0]);
        const end = parseInt(endTime.split(':')[0]);
        return hour >= start && hour < end;
    }

    handleCellClick(day, hour, date) {
        this.showShiftAssignmentModal(day, hour, date);
    }

    async showShiftAssignmentModal(day, hour, date) {
        if (!this.currentDepartment) {
            this.showMessage('Please select a department first', 'error');
            return;
        }

        // Load available employees for this department
        const employees = await this.loadDepartmentEmployees().catch(err => {
            console.error('Error loading employees:', err);
            return [];
        });
        
        const modal = document.createElement('div');
        modal.className = 'modal-overlay';
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3>Assign Employee to Shift</h3>
                    <button class="modal-close">&times;</button>
                </div>
                <div class="modal-body">
                    <div class="shift-details">
                        <p><strong>Date:</strong> ${date.toLocaleDateString()}</p>
                        <p><strong>Time:</strong> ${hour}:00 - ${hour + 1}:00</p>
                    </div>
                    
                    <form id="shiftAssignmentForm">
                        <div class="form-group">
                            <label for="employeeSelect">Select Employee:</label>
                            <select id="employeeSelect" required>
                                <option value="">Choose an employee...</option>
                                ${employees.map(emp => `
                                    <option value="${emp.id}" data-position="${emp.position}" data-hourly-rate="${emp.hourly_rate || 15}">
                                        ${emp.first_name} ${emp.last_name} - ${emp.position}
                                    </option>
                                `).join('')}
                            </select>
                        </div>
                        
                        <div class="form-row">
                            <div class="form-group">
                                <label for="startTime">Start Time:</label>
                                <input type="time" id="startTime" value="${hour.toString().padStart(2, '0')}:00" required>
                            </div>
                            <div class="form-group">
                                <label for="endTime">End Time:</label>
                                <input type="time" id="endTime" value="${(hour + 8).toString().padStart(2, '0')}:00" required>
                            </div>
                        </div>
                        
                        <div class="form-group">
                            <label for="shiftNotes">Notes (Optional):</label>
                            <textarea id="shiftNotes" rows="2" placeholder="Any special instructions or notes..."></textarea>
                        </div>
                        
                        <div class="employee-info" id="employeeInfo" style="display: none;">
                            <h4>Employee Information</h4>
                            <div id="employeeDetails"></div>
                        </div>
                        
                        <div class="form-actions">
                            <button type="submit" class="btn btn-primary">Assign Shift</button>
                            <button type="button" class="btn btn-secondary modal-cancel">Cancel</button>
                        </div>
                    </form>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        // Setup employee selection change handler
        const employeeSelect = modal.querySelector('#employeeSelect');
        const employeeInfo = modal.querySelector('#employeeInfo');
        const employeeDetails = modal.querySelector('#employeeDetails');

        employeeSelect.addEventListener('change', (e) => {
            const selectedOption = e.target.selectedOptions[0];
            if (selectedOption.value) {
                const employee = employees.find(emp => emp.id == selectedOption.value);
                if (employee) {
                    employeeInfo.style.display = 'block';
                    employeeDetails.innerHTML = `
                        <p><strong>Position:</strong> ${employee.position}</p>
                        <p><strong>Department:</strong> ${employee.department_name}</p>
                        <p><strong>Hourly Rate:</strong> $${employee.hourly_rate || 15}/hour</p>
                        <p><strong>Status:</strong> ${employee.status}</p>
                        ${employee.skills ? `<p><strong>Skills:</strong> ${employee.skills}</p>` : ''}
                    `;
                }
            } else {
                employeeInfo.style.display = 'none';
            }
        });

        // Close modal functionality
        const closeModal = () => {
            document.body.removeChild(modal);
        };

        modal.querySelector('.modal-close').addEventListener('click', closeModal);
        modal.querySelector('.modal-cancel').addEventListener('click', closeModal);
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeModal();
        });

        // Form submission
        modal.querySelector('#shiftAssignmentForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            await this.assignShift(date, employeeSelect.value, modal).catch(console.error);
            closeModal();
        });
    }

    async loadDepartmentEmployees() {
        try {
            console.log('Loading employees for department:', this.currentDepartment);
            const response = await fetch(`${API_URL}/departments/${this.currentDepartment}/employees`);
            
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const employees = await response.json();
            console.log('Loaded employees:', employees);
            
            // Filter for active employees (already filtered in backend, but double-check)
            const activeEmployees = employees.filter(emp => emp.status === 'active');
            console.log('Active employees:', activeEmployees);
            
            return activeEmployees;
        } catch (error) {
            console.error('Error loading department employees:', error);
            this.showMessage('Error loading employees: ' + error.message, 'error');
            return [];
        }
    }

    async assignShift(date, employeeId, modal) {
        const startTime = modal.querySelector('#startTime').value;
        const endTime = modal.querySelector('#endTime').value;
        const notes = modal.querySelector('#shiftNotes').value;

        if (!employeeId) {
            this.showMessage('Please select an employee', 'error');
            return;
        }

        try {
            console.log('Sending shift assignment request:', {
                employee_id: employeeId,
                department_id: this.currentDepartment,
                date: this.formatDate(date),
                start_time: startTime,
                end_time: endTime,
                notes: notes,
                created_by: 1
            });

            const response = await fetch(`${API_URL}/api/shifts`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    employee_id: employeeId,
                    department_id: this.currentDepartment,
                    date: this.formatDate(date),
                    start_time: startTime,
                    end_time: endTime,
                    notes: notes,
                    created_by: window.currentUser?.id || 1 // Current user or fallback
                })
            });

            console.log('Response status:', response.status);
            console.log('Response headers:', response.headers);

            if (!response.ok) {
                const errorText = await response.text();
                console.error('Server error response:', errorText);
                this.showMessage(`Server error (${response.status}): ${errorText}`, 'error');
                return;
            }

            const result = await response.json();
            console.log('Success response:', result);
            
            this.showMessage('Shift assigned successfully!', 'success');
            this.loadScheduleForWeek().catch(console.error); // Reload to show new assignment
            
        } catch (error) {
            console.error('Error assigning shift:', error);
            this.showMessage(`Network error: ${error.message}`, 'error');
        }
    }

    async generateSchedule() {
        if (!this.currentDepartment) {
            this.showMessage('Please select a department first', 'error');
            return;
        }

        try {
            const weekStart = this.formatDate(this.currentWeek);
            const response = await fetch(`${API_URL}/api/schedules/generate`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    department_id: this.currentDepartment,
                    week_start_date: weekStart,
                    created_by: window.currentUser?.id || 1 // Current user or fallback
                })
            });

            const result = await response.json();
            
            if (response.ok) {
                this.showMessage(`Schedule generated successfully! Created ${result.shifts_created} shifts.`, 'success');
                this.loadScheduleForWeek().catch(console.error); // Reload to show new schedule
                document.getElementById('publishSchedule').style.display = 'inline-flex';
            } else {
                this.showMessage(result.error || 'Error generating schedule', 'error');
            }
        } catch (error) {
            console.error('Error generating schedule:', error);
            this.showMessage('Error generating schedule', 'error');
        }
    }

    async publishSchedule() {
        if (!this.currentSchedule) {
            this.showMessage('No schedule to publish', 'error');
            return;
        }

        try {
            const response = await fetch(`${API_URL}/api/schedules/${this.currentSchedule.id}/publish`, {
                method: 'POST'
            });

            const result = await response.json();
            
            if (response.ok) {
                this.showMessage('Schedule published successfully!', 'success');
                this.loadScheduleForWeek().catch(console.error); // Reload to show updated status
                document.getElementById('publishSchedule').style.display = 'none';
            } else {
                this.showMessage(result.error || 'Error publishing schedule', 'error');
            }
        } catch (error) {
            console.error('Error publishing schedule:', error);
            this.showMessage('Error publishing schedule', 'error');
        }
    }

    async loadDemandAnalysis() {
        if (!this.currentDepartment) return;

        try {
            // Load comprehensive demand analysis
            const response = await fetch(`${API_URL}/api/demand/analysis/${this.currentDepartment}?days_back=30`);
            const analysis = await response.json();
            
            this.demandData = analysis;
            this.peakHours = analysis.peaks?.hourly?.peak || [];
            this.offPeakHours = analysis.peaks?.hourly?.offPeak || [];
            
        } catch (error) {
            console.error('Error loading demand analysis:', error);
        }
    }

    async showDemandAnalysis() {
        if (!this.currentDepartment) {
            this.showMessage('Please select a department first', 'error');
            return;
        }

        const analysisDiv = document.getElementById('demandAnalysis');
        const chartDiv = document.getElementById('demandChart');
        
        analysisDiv.style.display = 'block';
        chartDiv.innerHTML = '<div style="text-align: center; padding: 20px;">Loading peak/off-peak analysis...</div>';

        try {
            // First, ensure we have sample data for analysis
            await this.ensureSampleData();
            
            // Get comprehensive demand analysis with peak/off-peak identification
            const response = await fetch(`${API_URL}/api/demand/analysis/${this.currentDepartment}?days_back=30`);
            const analysis = await response.json();
            
            this.renderPeakAnalysis(analysis);
            
        } catch (error) {
            console.error('Error loading demand analysis:', error);
            chartDiv.innerHTML = '<div style="text-align: center; padding: 20px; color: #dc3545;">Error loading demand analysis. Please try again.</div>';
        }
    }

    async ensureSampleData() {
        try {
            await fetch(`${API_URL}/api/demand/sample-data/${this.currentDepartment}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ days: 14 })
            });
        } catch (error) {
            // Sample data might already exist, which is fine
            console.log('Sample data generation:', error.message);
        }
    }

    renderPeakAnalysis(analysis) {
        const chartDiv = document.getElementById('demandChart');
        
        if (!analysis.peaks) {
            chartDiv.innerHTML = '<div style="text-align: center; padding: 20px;">No peak analysis data available.</div>';
            return;
        }

        const peaks = analysis.peaks;
        
        let html = '<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 20px;">';
        
        // Peak Hours Section
        html += '<div style="background: #fff3cd; padding: 15px; border-radius: 8px; border-left: 4px solid #ffc107;">';
        html += '<h4 style="margin: 0 0 10px 0; color: #856404;">🔥 Peak Hours</h4>';
        if (peaks.hourly && peaks.hourly.peak.length > 0) {
            html += '<ul style="margin: 0; padding-left: 20px;">';
            peaks.hourly.peak.forEach(hour => {
                const intensity = hour.intensity === 'very_high' ? '🔴' : hour.intensity === 'high' ? '🟠' : '🟡';
                html += `<li>${hour.hour}:00 - ${Math.round(hour.customers)} avg customers ${intensity}</li>`;
            });
            html += '</ul>';
            
            // Show staffing recommendation
            const peakHours = peaks.hourly.peak.map(h => `${h.hour}:00`).join(', ');
            html += `<div style="margin-top: 10px; padding: 8px; background: rgba(255,193,7,0.2); border-radius: 4px; font-size: 0.9em;">
                <strong>💡 Recommendation:</strong> Increase staffing during ${peakHours}
            </div>`;
        } else {
            html += '<p style="margin: 0; color: #856404;">No peak hours identified</p>';
        }
        html += '</div>';

        // Off-Peak Hours Section
        html += '<div style="background: #d4edda; padding: 15px; border-radius: 8px; border-left: 4px solid #28a745;">';
        html += '<h4 style="margin: 0 0 10px 0; color: #155724;">📉 Off-Peak Hours</h4>';
        if (peaks.hourly && peaks.hourly.offPeak.length > 0) {
            html += '<ul style="margin: 0; padding-left: 20px;">';
            peaks.hourly.offPeak.forEach(hour => {
                const intensity = hour.intensity === 'very_low' ? '🟢' : hour.intensity === 'low' ? '🟡' : '🟠';
                html += `<li>${hour.hour}:00 - ${Math.round(hour.customers)} avg customers ${intensity}</li>`;
            });
            html += '</ul>';
            
            // Show cost optimization recommendation
            const offPeakHours = peaks.hourly.offPeak.map(h => `${h.hour}:00`).join(', ');
            html += `<div style="margin-top: 10px; padding: 8px; background: rgba(40,167,69,0.2); border-radius: 4px; font-size: 0.9em;">
                <strong>💰 Cost Optimization:</strong> Consider reduced staffing during ${offPeakHours}
            </div>`;
        } else {
            html += '<p style="margin: 0; color: #155724;">No off-peak hours identified</p>';
        }
        html += '</div>';

        html += '</div>';

        // Peak Days Section
        if (peaks.daily && (peaks.daily.peak.length > 0 || peaks.daily.offPeak.length > 0)) {
            html += '<div style="background: #f8f9fa; padding: 15px; border-radius: 8px; margin-bottom: 15px;">';
            html += '<h4 style="margin: 0 0 15px 0;">📅 Weekly Patterns</h4>';
            
            html += '<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">';
            
            // Peak Days
            if (peaks.daily.peak.length > 0) {
                html += '<div>';
                html += '<strong style="color: #dc3545;">High Demand Days:</strong>';
                html += '<ul style="margin: 5px 0 0 0; padding-left: 20px;">';
                peaks.daily.peak.forEach(day => {
                    html += `<li>${day.name} - ${Math.round(day.customers)} avg customers</li>`;
                });
                html += '</ul>';
                html += '</div>';
            }
            
            // Off-Peak Days
            if (peaks.daily.offPeak.length > 0) {
                html += '<div>';
                html += '<strong style="color: #28a745;">Low Demand Days:</strong>';
                html += '<ul style="margin: 5px 0 0 0; padding-left: 20px;">';
                peaks.daily.offPeak.forEach(day => {
                    html += `<li>${day.name} - ${Math.round(day.customers)} avg customers</li>`;
                });
                html += '</ul>';
                html += '</div>';
            }
            
            html += '</div>';
            html += '</div>';
        }

        // Statistics Section
        if (peaks.hourly && peaks.hourly.statistics) {
            const stats = peaks.hourly.statistics;
            html += '<div style="background: #e7f3ff; padding: 15px; border-radius: 8px; border-left: 4px solid #007bff;">';
            html += '<h4 style="margin: 0 0 10px 0; color: #004085;">📊 Statistical Analysis</h4>';
            html += `<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; font-size: 0.9em;">`;
            html += `<div><strong>Average:</strong> ${stats.mean} customers/hour</div>`;
            html += `<div><strong>Peak Threshold:</strong> ${stats.highThreshold} customers</div>`;
            html += `<div><strong>Off-Peak Threshold:</strong> ${stats.lowThreshold} customers</div>`;
            html += `</div>`;
            html += '</div>';
        }

        chartDiv.innerHTML = html;
        
        // Update the analysis title to show it's loaded
        const analysisDiv = document.getElementById('demandAnalysis');
        const titleElement = analysisDiv.querySelector('h3');
        if (titleElement) {
            titleElement.innerHTML = '📈 Peak/Off-Peak Analysis <span style="color: #28a745; font-size: 0.8em;">● Live Data</span>';
        }
    }

    updateScheduleStats(scheduleData) {
        const totalShifts = scheduleData.length;
        const totalHours = scheduleData.reduce((sum, shift) => {
            const start = parseInt(shift.start_time?.split(':')[0] || 0);
            const end = parseInt(shift.end_time?.split(':')[0] || 0);
            return sum + (end - start);
        }, 0);
        
        const avgHourlyRate = 15; // Default rate
        const laborCost = totalHours * avgHourlyRate;
        
        document.getElementById('totalShifts').textContent = totalShifts;
        document.getElementById('laborCost').textContent = `$${laborCost.toLocaleString()}`;
        document.getElementById('staffingLevel').textContent = '85%'; // Placeholder
        document.getElementById('demandScore').textContent = '4.2'; // Placeholder
        
        // Update change indicators (placeholder)
        document.getElementById('shiftsChange').textContent = '+12% vs last week';
        document.getElementById('shiftsChange').className = 'stat-change positive';
        
        document.getElementById('costChange').textContent = '-8% vs budget';
        document.getElementById('costChange').className = 'stat-change positive';
    }

    updateScheduleStatus() {
        const statusDiv = document.getElementById('scheduleStatus');
        
        if (this.currentSchedule) {
            statusDiv.style.display = 'block';
            
            const statusSpan = document.getElementById('currentStatus');
            statusSpan.textContent = this.currentSchedule.status || 'draft';
            statusSpan.className = `schedule-status status-${this.currentSchedule.status || 'draft'}`;
            
            document.getElementById('scheduleCreated').textContent = 
                new Date(this.currentSchedule.created_at).toLocaleDateString();
            
            // Show publish button for draft schedules
            if (this.currentSchedule.status === 'draft') {
                document.getElementById('publishSchedule').style.display = 'inline-flex';
            } else {
                document.getElementById('publishSchedule').style.display = 'none';
            }
        } else {
            statusDiv.style.display = 'none';
            document.getElementById('publishSchedule').style.display = 'none';
        }
    }

    clearScheduleGrid() {
        const grid = document.getElementById('scheduleGrid');
        grid.innerHTML = '<div class="loading">Select a department to view scheduling options</div>';
        
        // Reset stats
        document.getElementById('totalShifts').textContent = '-';
        document.getElementById('laborCost').textContent = '$-';
        document.getElementById('staffingLevel').textContent = '-%';
        document.getElementById('demandScore').textContent = '-';
        
        // Hide status
        document.getElementById('scheduleStatus').style.display = 'none';
        document.getElementById('publishSchedule').style.display = 'none';
    }

    showMessage(message, type = 'info') {
        const container = document.getElementById('messageContainer');
        const messageDiv = document.createElement('div');
        messageDiv.className = `${type}-message`;
        messageDiv.textContent = message;
        
        container.innerHTML = '';
        container.appendChild(messageDiv);
        
        // Auto-hide after 5 seconds
        setTimeout(() => {
            messageDiv.remove();
        }, 5000);
    }

    formatDate(date) {
        return date.toISOString().split('T')[0];
    }
}

// Initialize the scheduling manager when the page loads
document.addEventListener('DOMContentLoaded', () => {
    new SchedulingManager();
});