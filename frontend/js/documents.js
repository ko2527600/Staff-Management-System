class DocumentManager {
    constructor() {
        this.documents = [];
        this.employees = [];
        this.documentCategories = [];
        this.currentDocumentId = null;
        
        this.init();
    }

    async init() {
        await this.loadEmployees();
        await this.loadDocumentCategories();
        this.checkUrlParameters();
        await this.loadDocuments();
        this.setupEventListeners();
        this.updateStatistics();
    }

    checkUrlParameters() {
        const urlParams = new URLSearchParams(window.location.search);
        const employeeId = urlParams.get('employee');
        
        if (employeeId) {
            // Pre-select the employee in the filter
            const employeeFilter = document.getElementById('employeeFilter');
            if (employeeFilter) {
                employeeFilter.value = employeeId;
            }
            
            // Pre-select the employee in the upload form
            const uploadEmployee = document.getElementById('uploadEmployee');
            if (uploadEmployee) {
                uploadEmployee.value = employeeId;
            }
        }
    }

    async loadEmployees() {
        try {
            const response = await fetch('http://localhost:5000/employees');
            this.employees = await response.json();
            this.populateEmployeeSelects();
        } catch (error) {
            console.error('Error loading employees:', error);
            this.showNotification('Error loading employees', 'error');
        }
    }

    async loadDocumentCategories() {
        try {
            const response = await fetch('http://localhost:5000/document-categories');
            this.documentCategories = await response.json();
            this.populateTypeSelects();
        } catch (error) {
            console.error('Error loading document categories:', error);
            this.showNotification('Error loading document categories', 'error');
        }
    }

    async loadDocuments() {
        try {
            // Check if we have a specific employee from URL parameters
            const urlParams = new URLSearchParams(window.location.search);
            const employeeId = urlParams.get('employee');
            
            let url = 'http://localhost:5000/documents/search';
            if (employeeId) {
                url += `?employee_id=${employeeId}`;
            }
            
            const response = await fetch(url);
            this.documents = await response.json();
            this.renderDocuments();
            this.updateStatistics();
        } catch (error) {
            console.error('Error loading documents:', error);
            this.showNotification('Error loading documents', 'error');
        }
    }

    populateEmployeeSelects() {
        const selects = ['employeeFilter', 'uploadEmployee'];
        
        selects.forEach(selectId => {
            const select = document.getElementById(selectId);
            if (select) {
                // Clear existing options (except first one for filter)
                if (selectId === 'employeeFilter') {
                    select.innerHTML = '<option value="">All Employees</option>';
                } else {
                    select.innerHTML = '<option value="">Select Employee</option>';
                }
                
                this.employees.forEach(employee => {
                    const option = document.createElement('option');
                    option.value = employee.id;
                    option.textContent = `${employee.first_name} ${employee.last_name}`;
                    select.appendChild(option);
                });
            }
        });
    }

    populateTypeSelects() {
        const selects = ['typeFilter', 'uploadType'];
        
        selects.forEach(selectId => {
            const select = document.getElementById(selectId);
            if (select) {
                // Clear existing options (except first one for filter)
                if (selectId === 'typeFilter') {
                    select.innerHTML = '<option value="">All Types</option>';
                } else {
                    select.innerHTML = '<option value="">Select Type</option>';
                }
                
                this.documentCategories.forEach(category => {
                    const option = document.createElement('option');
                    option.value = category.name;
                    option.textContent = category.name;
                    select.appendChild(option);
                });
            }
        });
    }

    renderDocuments() {
        const tbody = document.getElementById('documentsTableBody');
        const noDocuments = document.getElementById('noDocuments');
        
        if (this.documents.length === 0) {
            tbody.innerHTML = '';
            noDocuments.style.display = 'block';
            return;
        }

        noDocuments.style.display = 'none';
        
        tbody.innerHTML = this.documents.map(doc => {
            const uploadDate = new Date(doc.created_at).toLocaleDateString();
            const expirationDate = doc.expiration_date ? 
                new Date(doc.expiration_date).toLocaleDateString() : 'No expiration';
            
            const fileSize = this.formatFileSize(doc.file_size);
            const status = this.getDocumentStatus(doc);
            const statusClass = this.getStatusClass(status);
            
            return `
                <tr>
                    <td>
                        <div class="document-info">
                            <i class="${this.getFileIcon(doc.mime_type)}"></i>
                            <span>${doc.document_name}</span>
                            ${doc.is_confidential ? '<i class="fas fa-lock confidential-icon" title="Confidential"></i>' : ''}
                        </div>
                    </td>
                    <td>${doc.employee_name || 'Unknown'}</td>
                    <td>
                        <span class="document-type">${doc.document_type}</span>
                    </td>
                    <td>${uploadDate}</td>
                    <td>${expirationDate}</td>
                    <td>${fileSize}</td>
                    <td>
                        <span class="status-badge ${statusClass}">${status}</span>
                    </td>
                    <td>
                        <div class="action-buttons">
                            <button class="btn btn-sm btn-primary" onclick="documentManager.downloadDocument(${doc.id})" title="Download">
                                <i class="fas fa-download"></i>
                            </button>
                            <button class="btn btn-sm btn-info" onclick="documentManager.showVersionHistory(${doc.id})" title="Version History">
                                <i class="fas fa-history"></i>
                            </button>
                            <button class="btn btn-sm btn-warning" onclick="documentManager.uploadNewVersion(${doc.id})" title="Upload New Version">
                                <i class="fas fa-upload"></i>
                            </button>
                            <button class="btn btn-sm btn-secondary" onclick="documentManager.managePermissions(${doc.id})" title="Manage Permissions">
                                <i class="fas fa-users"></i>
                            </button>
                            <button class="btn btn-sm btn-info" onclick="documentManager.viewAuditTrail(${doc.id})" title="View Audit Trail">
                                <i class="fas fa-clipboard-list"></i>
                            </button>
                            <button class="btn btn-sm btn-success" onclick="documentManager.shareDocument(${doc.id})" title="Share Document">
                                <i class="fas fa-share-alt"></i>
                            </button>
                            <button class="btn btn-sm btn-primary" onclick="documentManager.previewDocument(${doc.id})" title="Preview Document">
                                <i class="fas fa-eye"></i>
                            </button>
                            <button class="btn btn-sm btn-danger" onclick="documentManager.deleteDocument(${doc.id})" title="Delete">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    }

    getDocumentStatus(doc) {
        if (!doc.expiration_date) return 'Active';
        
        const now = new Date();
        const expiration = new Date(doc.expiration_date);
        const daysUntilExpiry = Math.ceil((expiration - now) / (1000 * 60 * 60 * 24));
        
        if (daysUntilExpiry < 0) return 'Expired';
        if (daysUntilExpiry <= 7) return 'Expiring Soon';
        if (daysUntilExpiry <= 30) return 'Expires This Month';
        return 'Active';
    }

    getStatusClass(status) {
        switch (status) {
            case 'Expired': return 'status-danger';
            case 'Expiring Soon': return 'status-warning';
            case 'Expires This Month': return 'status-info';
            default: return 'status-success';
        }
    }

    getFileIcon(mimeType) {
        if (mimeType.includes('pdf')) return 'fas fa-file-pdf';
        if (mimeType.includes('word')) return 'fas fa-file-word';
        if (mimeType.includes('excel') || mimeType.includes('spreadsheet')) return 'fas fa-file-excel';
        if (mimeType.includes('image')) return 'fas fa-file-image';
        if (mimeType.includes('text')) return 'fas fa-file-alt';
        return 'fas fa-file';
    }

    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    updateStatistics() {
        const totalDocs = this.documents.length;
        const confidentialDocs = this.documents.filter(doc => doc.is_confidential).length;
        const certificationDocs = this.documents.filter(doc => 
            doc.document_type && doc.document_type.toLowerCase().includes('certification')).length;
        
        // Count expiring documents
        const now = new Date();
        const expiringDocs = this.documents.filter(doc => {
            if (!doc.expiration_date) return false;
            const expiration = new Date(doc.expiration_date);
            const daysUntilExpiry = Math.ceil((expiration - now) / (1000 * 60 * 60 * 24));
            return daysUntilExpiry <= 30 && daysUntilExpiry >= 0;
        }).length;

        document.getElementById('totalDocuments').textContent = totalDocs;
        document.getElementById('expiringDocuments').textContent = expiringDocs;
        document.getElementById('confidentialDocuments').textContent = confidentialDocs;
        document.getElementById('certificationDocuments').textContent = certificationDocs;
    }

    async searchDocuments() {
        const query = document.getElementById('searchQuery').value;
        const employeeId = document.getElementById('employeeFilter').value;
        const type = document.getElementById('typeFilter').value;
        const expiring = document.getElementById('expiringFilter').value;

        try {
            let url = 'http://localhost:5000/documents/search?';
            const params = new URLSearchParams();
            
            if (query) params.append('query', query);
            if (employeeId) params.append('employee_id', employeeId);
            if (type) params.append('type', type);
            
            if (expiring) {
                // Use expiring documents endpoint
                url = `http://localhost:5000/documents/expiring?days=${expiring}`;
                if (employeeId) params.append('employee_id', employeeId);
                if (type) params.append('type', type);
            }
            
            if (params.toString()) {
                url += params.toString();
            }

            const response = await fetch(url);
            this.documents = await response.json();
            this.renderDocuments();
            this.updateStatistics();
        } catch (error) {
            console.error('Error searching documents:', error);
            this.showNotification('Error searching documents', 'error');
        }
    }

    clearSearch() {
        document.getElementById('searchQuery').value = '';
        document.getElementById('employeeFilter').value = '';
        document.getElementById('typeFilter').value = '';
        document.getElementById('expiringFilter').value = '';
        this.loadDocuments();
    }

    async uploadDocument() {
        const form = document.getElementById('uploadForm');
        const formData = new FormData();
        
        const employeeId = document.getElementById('uploadEmployee').value;
        const documentType = document.getElementById('uploadType').value;
        const expirationDate = document.getElementById('uploadExpiration').value;
        const isConfidential = document.getElementById('uploadConfidential').checked;
        const fileInput = document.getElementById('documentFile');
        
        if (!employeeId || !documentType || !fileInput.files[0]) {
            this.showNotification('Please fill in all required fields', 'error');
            return;
        }

        formData.append('document', fileInput.files[0]);
        formData.append('document_type', documentType);
        formData.append('is_confidential', isConfidential);
        if (expirationDate) {
            formData.append('expiration_date', expirationDate);
        }

        try {
            const response = await fetch(`http://localhost:5000/employees/${employeeId}/documents`, {
                method: 'POST',
                body: formData
            });

            if (response.ok) {
                const result = await response.json();
                this.showNotification('Document uploaded successfully', 'success');
                form.reset();
                await this.loadDocuments();
            } else {
                const error = await response.json();
                this.showNotification(error.error || 'Error uploading document', 'error');
            }
        } catch (error) {
            console.error('Error uploading document:', error);
            this.showNotification('Error uploading document', 'error');
        }
    }

    async downloadDocument(documentId) {
        try {
            window.open(`http://localhost:5000/documents/${documentId}/download`, '_blank');
        } catch (error) {
            console.error('Error downloading document:', error);
            this.showNotification('Error downloading document', 'error');
        }
    }

    async deleteDocument(documentId) {
        if (!confirm('Are you sure you want to delete this document? This action cannot be undone.')) {
            return;
        }

        try {
            const response = await fetch(`http://localhost:5000/documents/${documentId}`, {
                method: 'DELETE'
            });

            if (response.ok) {
                this.showNotification('Document deleted successfully', 'success');
                await this.loadDocuments();
            } else {
                const error = await response.json();
                this.showNotification(error.error || 'Error deleting document', 'error');
            }
        } catch (error) {
            console.error('Error deleting document:', error);
            this.showNotification('Error deleting document', 'error');
        }
    }

    async showVersionHistory(documentId) {
        try {
            const response = await fetch(`http://localhost:5000/documents/${documentId}/versions`);
            const versions = await response.json();
            
            this.displayVersionHistoryModal(versions);
        } catch (error) {
            console.error('Error loading version history:', error);
            this.showNotification('Error loading version history', 'error');
        }
    }

    displayVersionHistoryModal(versions) {
        const modal = document.createElement('div');
        modal.className = 'modal-overlay';
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3>Document Version History</h3>
                    <button class="modal-close">&times;</button>
                </div>
                <div class="modal-body">
                    <div class="version-list">
                        ${versions.map(version => `
                            <div class="version-item ${version.is_current_version ? 'current-version' : ''}">
                                <div class="version-info">
                                    <span class="version-number">Version ${version.version}</span>
                                    ${version.is_current_version ? '<span class="current-badge">Current</span>' : ''}
                                    <span class="version-date">${new Date(version.created_at).toLocaleDateString()}</span>
                                </div>
                                <div class="version-details">
                                    <p><strong>Uploaded by:</strong> ${version.uploaded_by_name || 'Unknown'}</p>
                                    <p><strong>File size:</strong> ${this.formatFileSize(version.file_size)}</p>
                                    ${version.version_notes ? `<p><strong>Notes:</strong> ${version.version_notes}</p>` : ''}
                                </div>
                                <div class="version-actions">
                                    <button class="btn btn-sm btn-primary" onclick="documentManager.downloadDocument(${version.id})">
                                        <i class="fas fa-download"></i> Download
                                    </button>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        // Close modal functionality
        const closeModal = () => {
            document.body.removeChild(modal);
        };

        modal.querySelector('.modal-close').addEventListener('click', closeModal);
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeModal();
        });
    }

    uploadNewVersion(documentId) {
        // Store the document ID for version upload
        this.currentDocumentId = documentId;
        
        // Create version upload modal
        const modal = document.createElement('div');
        modal.className = 'modal-overlay';
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3>Upload New Version</h3>
                    <button class="modal-close">&times;</button>
                </div>
                <div class="modal-body">
                    <form id="versionUploadForm">
                        <div class="form-group">
                            <label for="versionFile">Select File:</label>
                            <input type="file" id="versionFile" name="document" required>
                        </div>
                        <div class="form-group">
                            <label for="versionNotes">Version Notes:</label>
                            <textarea id="versionNotes" name="version_notes" rows="3" 
                                placeholder="Describe what changed in this version..."></textarea>
                        </div>
                        <div class="form-actions">
                            <button type="submit" class="btn btn-primary">Upload Version</button>
                            <button type="button" class="btn btn-secondary modal-cancel">Cancel</button>
                        </div>
                    </form>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        // Close modal functionality
        const closeModal = () => {
            document.body.removeChild(modal);
            this.currentDocumentId = null;
        };

        modal.querySelector('.modal-close').addEventListener('click', closeModal);
        modal.querySelector('.modal-cancel').addEventListener('click', closeModal);
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeModal();
        });

        // Form submission
        modal.querySelector('#versionUploadForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            await this.uploadDocumentVersion(documentId);
            closeModal();
        });
    }

    async uploadDocumentVersion(parentDocumentId) {
        const form = document.getElementById('versionUploadForm');
        const formData = new FormData();
        
        const fileInput = document.getElementById('versionFile');
        const versionNotes = document.getElementById('versionNotes').value;
        
        if (!fileInput.files[0]) {
            this.showNotification('Please select a file', 'error');
            return;
        }

        // Get the original document details to maintain consistency
        try {
            const docResponse = await fetch(`http://localhost:5000/documents/${parentDocumentId}/versions`);
            const versions = await docResponse.json();
            const originalDoc = versions.find(v => v.version === 1) || versions[0];

            formData.append('document', fileInput.files[0]);
            formData.append('document_type', originalDoc.document_type);
            formData.append('is_confidential', originalDoc.is_confidential);
            formData.append('parent_document_id', parentDocumentId);
            formData.append('version_notes', versionNotes);
            
            if (originalDoc.expiration_date) {
                formData.append('expiration_date', originalDoc.expiration_date);
            }

            const response = await fetch(`http://localhost:5000/employees/${originalDoc.employee_id}/documents`, {
                method: 'POST',
                body: formData
            });

            if (response.ok) {
                const result = await response.json();
                this.showNotification('New document version uploaded successfully', 'success');
                await this.loadDocuments();
            } else {
                const error = await response.json();
                this.showNotification(error.error || 'Error uploading document version', 'error');
            }
        } catch (error) {
            console.error('Error uploading document version:', error);
            this.showNotification('Error uploading document version', 'error');
        }
    }

    async managePermissions(documentId) {
        try {
            const response = await fetch(`http://localhost:5000/documents/${documentId}/permissions`);
            const permissions = await response.json();
            
            this.displayPermissionsModal(documentId, permissions);
        } catch (error) {
            console.error('Error loading permissions:', error);
            this.showNotification('Error loading permissions', 'error');
        }
    }

    displayPermissionsModal(documentId, permissions) {
        const modal = document.createElement('div');
        modal.className = 'modal-overlay';
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3>Document Permissions</h3>
                    <button class="modal-close">&times;</button>
                </div>
                <div class="modal-body">
                    <div class="permissions-section">
                        <h4>Current Permissions</h4>
                        <div class="permissions-list">
                            ${permissions.length > 0 ? permissions.map(perm => `
                                <div class="permission-item">
                                    <div class="permission-info">
                                        <span class="permission-target">
                                            ${perm.user_name ? `User: ${perm.user_name}` : 
                                              perm.role ? `Role: ${perm.role}` : 
                                              perm.department_name ? `Department: ${perm.department_name}` : 'Unknown'}
                                        </span>
                                        <span class="permission-type">${perm.permission_type}</span>
                                        <span class="permission-granted">Granted by: ${perm.granted_by_name || 'System'}</span>
                                    </div>
                                    <button class="btn btn-sm btn-danger" onclick="documentManager.revokePermission(${documentId}, ${perm.id})">
                                        <i class="fas fa-times"></i>
                                    </button>
                                </div>
                            `).join('') : '<p>No explicit permissions set. Default role-based access applies.</p>'}
                        </div>
                    </div>
                    
                    <div class="add-permission-section">
                        <h4>Grant New Permission</h4>
                        <form id="permissionForm">
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Grant to:</label>
                                    <select id="permissionTarget" required>
                                        <option value="">Select target...</option>
                                        <option value="user">Specific User</option>
                                        <option value="role">Role</option>
                                        <option value="department">Department</option>
                                    </select>
                                </div>
                                <div class="form-group">
                                    <label>Permission:</label>
                                    <select id="permissionType" required>
                                        <option value="">Select permission...</option>
                                        <option value="read">Read</option>
                                        <option value="write">Write</option>
                                        <option value="delete">Delete</option>
                                    </select>
                                </div>
                            </div>
                            
                            <div id="targetDetails" class="form-group" style="display: none;">
                                <label id="targetLabel">Select:</label>
                                <select id="targetValue">
                                    <option value="">Select...</option>
                                </select>
                            </div>
                            
                            <div class="form-actions">
                                <button type="submit" class="btn btn-primary">Grant Permission</button>
                                <button type="button" class="btn btn-secondary modal-cancel">Close</button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        // Setup form behavior
        const targetSelect = modal.querySelector('#permissionTarget');
        const targetDetails = modal.querySelector('#targetDetails');
        const targetLabel = modal.querySelector('#targetLabel');
        const targetValue = modal.querySelector('#targetValue');

        targetSelect.addEventListener('change', async (e) => {
            const target = e.target.value;
            if (target) {
                targetDetails.style.display = 'block';
                targetValue.innerHTML = '<option value="">Loading...</option>';
                
                if (target === 'user') {
                    targetLabel.textContent = 'Select User:';
                    const users = await this.loadUsers();
                    targetValue.innerHTML = '<option value="">Select user...</option>' +
                        users.map(user => `<option value="${user.id}">${user.first_name} ${user.last_name}</option>`).join('');
                } else if (target === 'role') {
                    targetLabel.textContent = 'Select Role:';
                    targetValue.innerHTML = `
                        <option value="">Select role...</option>
                        <option value="admin">Admin</option>
                        <option value="hr">HR</option>
                        <option value="manager">Manager</option>
                        <option value="employee">Employee</option>
                    `;
                } else if (target === 'department') {
                    targetLabel.textContent = 'Select Department:';
                    const departments = await this.loadDepartments();
                    targetValue.innerHTML = '<option value="">Select department...</option>' +
                        departments.map(dept => `<option value="${dept.id}">${dept.name}</option>`).join('');
                }
            } else {
                targetDetails.style.display = 'none';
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
        modal.querySelector('#permissionForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            await this.grantPermission(documentId);
            closeModal();
            // Refresh permissions
            this.managePermissions(documentId);
        });
    }

    async loadUsers() {
        try {
            const response = await fetch('http://localhost:5000/employees');
            return await response.json();
        } catch (error) {
            console.error('Error loading users:', error);
            return [];
        }
    }

    async loadDepartments() {
        try {
            const response = await fetch('http://localhost:5000/departments');
            return await response.json();
        } catch (error) {
            console.error('Error loading departments:', error);
            return [];
        }
    }

    async grantPermission(documentId) {
        const target = document.getElementById('permissionTarget').value;
        const permissionType = document.getElementById('permissionType').value;
        const targetValue = document.getElementById('targetValue').value;

        if (!target || !permissionType || !targetValue) {
            this.showNotification('Please fill in all fields', 'error');
            return;
        }

        const data = {
            permission_type: permissionType
        };

        if (target === 'user') {
            data.user_id = targetValue;
        } else if (target === 'role') {
            data.role = targetValue;
        } else if (target === 'department') {
            data.department_id = targetValue;
        }

        try {
            const response = await fetch(`http://localhost:5000/documents/${documentId}/permissions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'user-id': '1' // TODO: Get from session
                },
                body: JSON.stringify(data)
            });

            if (response.ok) {
                this.showNotification('Permission granted successfully', 'success');
            } else {
                const error = await response.json();
                this.showNotification(error.error || 'Error granting permission', 'error');
            }
        } catch (error) {
            console.error('Error granting permission:', error);
            this.showNotification('Error granting permission', 'error');
        }
    }

    async revokePermission(documentId, permissionId) {
        if (!confirm('Are you sure you want to revoke this permission?')) {
            return;
        }

        try {
            const response = await fetch(`http://localhost:5000/documents/${documentId}/permissions/${permissionId}`, {
                method: 'DELETE',
                headers: {
                    'user-id': '1' // TODO: Get from session
                }
            });

            if (response.ok) {
                this.showNotification('Permission revoked successfully', 'success');
                // Refresh permissions
                this.managePermissions(documentId);
            } else {
                const error = await response.json();
                this.showNotification(error.error || 'Error revoking permission', 'error');
            }
        } catch (error) {
            console.error('Error revoking permission:', error);
            this.showNotification('Error revoking permission', 'error');
        }
    }

    async viewAuditTrail(documentId) {
        try {
            const response = await fetch(`http://localhost:5000/documents/${documentId}/audit`);
            const auditLogs = await response.json();
            
            this.displayAuditTrailModal(auditLogs);
        } catch (error) {
            console.error('Error loading audit trail:', error);
            this.showNotification('Error loading audit trail', 'error');
        }
    }

    displayAuditTrailModal(auditLogs) {
        const modal = document.createElement('div');
        modal.className = 'modal-overlay';
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3>Document Audit Trail</h3>
                    <button class="modal-close">&times;</button>
                </div>
                <div class="modal-body">
                    <div class="audit-trail-list">
                        ${auditLogs.length > 0 ? auditLogs.map(log => `
                            <div class="audit-item">
                                <div class="audit-header">
                                    <span class="audit-action ${this.getAuditActionClass(log.action)}">${this.formatAuditAction(log.action)}</span>
                                    <span class="audit-date">${new Date(log.created_at).toLocaleString()}</span>
                                </div>
                                <div class="audit-details">
                                    <p><strong>User:</strong> ${log.user_name || 'System'}</p>
                                    ${log.ip_address ? `<p><strong>IP Address:</strong> ${log.ip_address}</p>` : ''}
                                    ${log.old_values ? `<p><strong>Previous:</strong> ${this.formatAuditValues(log.old_values)}</p>` : ''}
                                    ${log.new_values ? `<p><strong>New:</strong> ${this.formatAuditValues(log.new_values)}</p>` : ''}
                                </div>
                            </div>
                        `).join('') : '<p>No audit trail entries found.</p>'}
                    </div>
                </div>
                <div class="modal-footer">
                    <button class="btn btn-secondary modal-close">Close</button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        // Close modal functionality
        const closeModal = () => {
            document.body.removeChild(modal);
        };

        modal.querySelectorAll('.modal-close').forEach(btn => {
            btn.addEventListener('click', closeModal);
        });
        
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeModal();
        });
    }

    getAuditActionClass(action) {
        if (action.includes('create')) return 'audit-create';
        if (action.includes('delete')) return 'audit-delete';
        if (action.includes('access')) return 'audit-access';
        return 'audit-update';
    }

    formatAuditAction(action) {
        const actionMap = {
            'create': 'Document Created',
            'create_version': 'New Version Created',
            'delete': 'Document Deleted',
            'access_read': 'Document Accessed',
            'access_write': 'Document Modified',
            'access_delete': 'Delete Attempted'
        };
        return actionMap[action] || action.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
    }

    formatAuditValues(values) {
        if (typeof values === 'object') {
            return Object.entries(values)
                .map(([key, value]) => `${key}: ${value}`)
                .join(', ');
        }
        return String(values);
    }

    async shareDocument(documentId) {
        try {
            const modal = document.createElement('div');
            modal.className = 'modal-overlay';
            modal.innerHTML = `
                <div class="modal-content">
                    <div class="modal-header">
                        <h3>Share Document</h3>
                        <button class="modal-close">&times;</button>
                    </div>
                    <div class="modal-body">
                        <form id="shareForm">
                            <div class="form-group">
                                <label>Share Type:</label>
                                <select id="shareType" required>
                                    <option value="internal">Internal (Employee)</option>
                                    <option value="external">External Link</option>
                                    <option value="public">Public Link</option>
                                </select>
                            </div>
                            
                            <div id="employeeSelect" class="form-group">
                                <label>Share with Employee:</label>
                                <select id="sharedWith">
                                    <option value="">Select employee...</option>
                                </select>
                            </div>
                            
                            <div class="form-group">
                                <label>Access Level:</label>
                                <select id="accessLevel" required>
                                    <option value="read">Read Only</option>
                                    <option value="comment">Read & Comment</option>
                                    <option value="edit">Read & Edit</option>
                                </select>
                            </div>
                            
                            <div class="form-group">
                                <label>Expires in (hours):</label>
                                <input type="number" id="expiresIn" min="1" max="8760" placeholder="Leave empty for no expiration">
                            </div>
                            
                            <div class="form-actions">
                                <button type="submit" class="btn btn-primary">Share Document</button>
                                <button type="button" class="btn btn-secondary modal-cancel">Cancel</button>
                            </div>
                        </form>
                        
                        <div id="shareResult" style="display: none; margin-top: 1rem;">
                            <h4>Share Created</h4>
                            <div class="share-link">
                                <input type="text" id="shareUrl" readonly style="width: 100%; margin-bottom: 0.5rem;">
                                <button type="button" class="btn btn-sm btn-secondary" onclick="documentManager.copyToClipboard('shareUrl')">
                                    <i class="fas fa-copy"></i> Copy Link
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            `;

            document.body.appendChild(modal);

            // Load employees for internal sharing
            const employees = await this.loadUsers();
            const employeeSelect = modal.querySelector('#sharedWith');
            employees.forEach(emp => {
                const option = document.createElement('option');
                option.value = emp.id;
                option.textContent = `${emp.first_name} ${emp.last_name}`;
                employeeSelect.appendChild(option);
            });

            // Handle share type change
            modal.querySelector('#shareType').addEventListener('change', (e) => {
                const employeeDiv = modal.querySelector('#employeeSelect');
                employeeDiv.style.display = e.target.value === 'internal' ? 'block' : 'none';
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
            modal.querySelector('#shareForm').addEventListener('submit', async (e) => {
                e.preventDefault();
                await this.createDocumentShare(documentId, modal);
            });

        } catch (error) {
            console.error('Error opening share dialog:', error);
            this.showNotification('Error opening share dialog', 'error');
        }
    }

    async createDocumentShare(documentId, modal) {
        const shareType = modal.querySelector('#shareType').value;
        const sharedWith = modal.querySelector('#sharedWith').value;
        const accessLevel = modal.querySelector('#accessLevel').value;
        const expiresIn = modal.querySelector('#expiresIn').value;

        const data = {
            share_type: shareType,
            access_level: accessLevel
        };

        if (shareType === 'internal' && sharedWith) {
            data.shared_with = sharedWith;
        }

        if (expiresIn) {
            data.expires_in_hours = parseInt(expiresIn);
        }

        try {
            const response = await fetch(`http://localhost:5000/documents/${documentId}/share`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'user-id': '1'
                },
                body: JSON.stringify(data)
            });

            if (response.ok) {
                const result = await response.json();
                this.showNotification('Document shared successfully', 'success');
                
                // Show share result
                if (result.shareUrl) {
                    const shareResult = modal.querySelector('#shareResult');
                    const shareUrl = modal.querySelector('#shareUrl');
                    shareUrl.value = result.shareUrl;
                    shareResult.style.display = 'block';
                }
            } else {
                const error = await response.json();
                this.showNotification(error.error || 'Error sharing document', 'error');
            }
        } catch (error) {
            console.error('Error sharing document:', error);
            this.showNotification('Error sharing document', 'error');
        }
    }

    copyToClipboard(elementId) {
        const element = document.getElementById(elementId);
        element.select();
        document.execCommand('copy');
        this.showNotification('Link copied to clipboard', 'success');
    }

    async previewDocument(documentId) {
        try {
            // Get document info first
            const docResponse = await fetch(`http://localhost:5000/documents/${documentId}/versions`);
            const versions = await docResponse.json();
            const currentDoc = versions.find(v => v.is_current_version) || versions[0];

            if (!currentDoc) {
                this.showNotification('Document not found', 'error');
                return;
            }

            const modal = document.createElement('div');
            modal.className = 'modal-overlay';
            modal.innerHTML = `
                <div class="modal-content document-preview">
                    <div class="modal-header">
                        <h3>Document Preview: ${currentDoc.document_name}</h3>
                        <button class="modal-close">&times;</button>
                    </div>
                    <div class="modal-body">
                        <div class="document-info">
                            <p><strong>Type:</strong> ${currentDoc.document_type}</p>
                            <p><strong>Size:</strong> ${this.formatFileSize(currentDoc.file_size)}</p>
                            <p><strong>Version:</strong> ${currentDoc.version}</p>
                            <p><strong>Uploaded:</strong> ${new Date(currentDoc.created_at).toLocaleDateString()}</p>
                        </div>
                        
                        <div class="preview-container">
                            ${this.generatePreviewContent(currentDoc)}
                        </div>
                        
                        <div class="preview-actions">
                            <button class="btn btn-primary" onclick="documentManager.downloadDocument(${documentId})">
                                <i class="fas fa-download"></i> Download
                            </button>
                            <button class="btn btn-secondary" onclick="documentManager.showComments(${documentId})">
                                <i class="fas fa-comments"></i> Comments
                            </button>
                        </div>
                    </div>
                </div>
            `;

            document.body.appendChild(modal);

            // Close modal functionality
            const closeModal = () => {
                document.body.removeChild(modal);
            };

            modal.querySelector('.modal-close').addEventListener('click', closeModal);
            modal.addEventListener('click', (e) => {
                if (e.target === modal) closeModal();
            });

        } catch (error) {
            console.error('Error previewing document:', error);
            this.showNotification('Error previewing document', 'error');
        }
    }

    generatePreviewContent(doc) {
        const mimeType = doc.mime_type;
        
        if (mimeType.startsWith('image/')) {
            return `<img src="http://localhost:5000/documents/${doc.id}/download" alt="${doc.document_name}" style="max-width: 100%; height: auto;">`;
        } else if (mimeType === 'application/pdf') {
            return `
                <div class="pdf-preview">
                    <p><i class="fas fa-file-pdf"></i> PDF Document</p>
                    <p>Click download to view the full PDF document.</p>
                </div>
            `;
        } else if (mimeType.startsWith('text/')) {
            return `
                <div class="text-preview">
                    <p><i class="fas fa-file-alt"></i> Text Document</p>
                    <p>Click download to view the full document content.</p>
                </div>
            `;
        } else {
            return `
                <div class="generic-preview">
                    <p><i class="${this.getFileIcon(mimeType)}"></i> ${doc.document_name}</p>
                    <p>Preview not available for this file type. Click download to open.</p>
                </div>
            `;
        }
    }

    async showComments(documentId) {
        try {
            const response = await fetch(`http://localhost:5000/documents/${documentId}/comments`);
            const comments = await response.json();
            
            const modal = document.createElement('div');
            modal.className = 'modal-overlay';
            modal.innerHTML = `
                <div class="modal-content">
                    <div class="modal-header">
                        <h3>Document Comments</h3>
                        <button class="modal-close">&times;</button>
                    </div>
                    <div class="modal-body">
                        <div class="comments-section">
                            <div class="add-comment">
                                <textarea id="newComment" placeholder="Add a comment..." rows="3"></textarea>
                                <button class="btn btn-primary" onclick="documentManager.addComment(${documentId})">
                                    <i class="fas fa-plus"></i> Add Comment
                                </button>
                            </div>
                            
                            <div class="comments-list">
                                ${comments.length > 0 ? comments.map(comment => `
                                    <div class="comment-item">
                                        <div class="comment-header">
                                            <strong>${comment.user_name || 'Unknown User'}</strong>
                                            <span class="comment-date">${new Date(comment.created_at).toLocaleString()}</span>
                                        </div>
                                        <div class="comment-text">${comment.comment_text}</div>
                                    </div>
                                `).join('') : '<p>No comments yet.</p>'}
                            </div>
                        </div>
                    </div>
                </div>
            `;

            document.body.appendChild(modal);

            // Close modal functionality
            const closeModal = () => {
                document.body.removeChild(modal);
            };

            modal.querySelector('.modal-close').addEventListener('click', closeModal);
            modal.addEventListener('click', (e) => {
                if (e.target === modal) closeModal();
            });

        } catch (error) {
            console.error('Error loading comments:', error);
            this.showNotification('Error loading comments', 'error');
        }
    }

    async addComment(documentId) {
        const commentText = document.getElementById('newComment').value.trim();
        
        if (!commentText) {
            this.showNotification('Please enter a comment', 'error');
            return;
        }

        try {
            const response = await fetch(`http://localhost:5000/documents/${documentId}/comments`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'user-id': '1'
                },
                body: JSON.stringify({ comment_text: commentText })
            });

            if (response.ok) {
                this.showNotification('Comment added successfully', 'success');
                // Refresh comments
                document.querySelector('.modal-overlay').remove();
                this.showComments(documentId);
            } else {
                const error = await response.json();
                this.showNotification(error.error || 'Error adding comment', 'error');
            }
        } catch (error) {
            console.error('Error adding comment:', error);
            this.showNotification('Error adding comment', 'error');
        }
    }

    setupEventListeners() {
        // Search functionality
        document.getElementById('searchBtn').addEventListener('click', () => this.searchDocuments());
        document.getElementById('clearBtn').addEventListener('click', () => this.clearSearch());
        
        // Enter key for search
        document.getElementById('searchQuery').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.searchDocuments();
            }
        });

        // Upload form
        document.getElementById('uploadForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.uploadDocument();
        });

        // Refresh button
        document.getElementById('refreshBtn').addEventListener('click', () => this.loadDocuments());

        // File input validation
        document.getElementById('documentFile').addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file && file.size > 10 * 1024 * 1024) { // 10MB limit
                this.showNotification('File size must be less than 10MB', 'error');
                e.target.value = '';
            }
        });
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

// Initialize document manager when page loads
let documentManager;
document.addEventListener('DOMContentLoaded', () => {
    documentManager = new DocumentManager();
});