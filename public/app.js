// Global state
let currentUser = null;
let currentPage = 'home';
let allLeads = [];
let allDeals = [];
let allTasks = [];

const API_BASE = 'http://localhost:3000/api';

// ==================== INITIALIZATION ====================

document.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
    // Auto-login as aryeh (no password required)
    currentUser = { id: 1, username: 'aryeh', name: 'Aryeh Brecher', email: 'aryehbrecherclawd@outlook.com', role: 'admin' };
    showDashboard();
    loadDashboardData();
});

function setupEventListeners() {
    // Login
    document.getElementById('login-form').addEventListener('submit', handleLogin);
    document.getElementById('logout-btn').addEventListener('click', handleLogout);

    // Navigation
    document.querySelectorAll('.nav-item').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const page = e.currentTarget.dataset.page;
            navigateToPage(page);
        });
    });

    // Quick actions
    document.querySelectorAll('[data-action]').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const action = e.currentTarget.dataset.action;
            handleQuickAction(action);
        });
    });

    // Add Lead Modal
    document.getElementById('add-lead-form').addEventListener('submit', handleAddLead);
    document.getElementById('lead-modal-cancel').addEventListener('click', closeModal);

    // Add Deal Modal
    document.getElementById('add-deal-form').addEventListener('submit', handleAddDeal);
    document.getElementById('deal-modal-cancel').addEventListener('click', closeModal);

    // Add Task Modal
    document.getElementById('add-task-form').addEventListener('submit', handleAddTask);
    document.getElementById('task-modal-cancel').addEventListener('click', closeModal);

    // Leads filters
    document.getElementById('search-leads').addEventListener('input', filterLeads);
    document.getElementById('filter-source').addEventListener('change', filterLeads);
    document.getElementById('filter-status').addEventListener('change', filterLeads);

    // Modal close buttons
    document.querySelectorAll('.modal-close').forEach(btn => {
        btn.addEventListener('click', closeModal);
    });

    // Close modal on outside click
    document.addEventListener('click', (e) => {
        if (e.target.classList.contains('modal') && e.target.classList.contains('active')) {
            closeModal();
        }
    });
}

// ==================== AUTHENTICATION ====================

async function handleLogin(e) {
    e.preventDefault();
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;

    try {
        const response = await fetch(`${API_BASE}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });

        const data = await response.json();

        if (data.success) {
            currentUser = data.user;
            showDashboard();
            loadDashboardData();
        } else {
            alert('Invalid credentials');
        }
    } catch (error) {
        console.error('Login error:', error);
        alert('Login failed');
    }
}

function handleLogout() {
    currentUser = null;
    showLoginScreen();
}

function showLoginScreen() {
    document.getElementById('login-screen').classList.add('active');
    document.getElementById('dashboard-screen').classList.remove('active');
}

function showDashboard() {
    document.getElementById('login-screen').classList.remove('active');
    document.getElementById('dashboard-screen').classList.add('active');
    document.getElementById('user-badge').textContent = currentUser.name.split(' ')[0];
}

function loadDashboardIfLoggedIn() {
    // Check if we have a stored session
    const stored = localStorage.getItem('crm_user');
    if (stored) {
        currentUser = JSON.parse(stored);
        showDashboard();
        loadDashboardData();
    }
}

// ==================== NAVIGATION ====================

function navigateToPage(page) {
    currentPage = page;

    // Update nav items
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
    });
    document.querySelector(`[data-page="${page}"]`).classList.add('active');

    // Show/hide pages
    document.querySelectorAll('.page').forEach(p => {
        p.classList.remove('active');
    });
    document.getElementById(`${page}-page`).classList.add('active');

    // Load page-specific data
    if (page === 'leads') {
        loadLeads();
    } else if (page === 'deals') {
        loadDeals();
    } else if (page === 'analytics') {
        loadAnalytics();
    } else if (page === 'home') {
        loadDashboardStats();
    } else if (page === 'tasks') {
        loadTasks();
    }
}

// ==================== DASHBOARD ====================

async function loadDashboardData() {
    loadDashboardStats();
    loadReminders();
    loadPipelineChart();
    // Save user to localStorage
    localStorage.setItem('crm_user', JSON.stringify(currentUser));
}

async function loadDashboardStats() {
    try {
        const response = await fetch(`${API_BASE}/stats`);
        const stats = await response.json();

        document.getElementById('stat-week').textContent = stats.leads_this_week || 0;
        document.getElementById('stat-month').textContent = stats.leads_this_month || 0;
        document.getElementById('stat-closed').textContent = stats.closed_this_month || 0;
        document.getElementById('stat-pipeline').textContent = '$' + formatNumber(stats.revenue_pipeline || 0);
    } catch (error) {
        console.error('Error loading stats:', error);
    }
}

async function loadPipelineChart() {
    try {
        const response = await fetch(`${API_BASE}/analytics/pipeline-health`);
        const pipeline = await response.json();

        const container = document.getElementById('pipeline-chart');
        container.innerHTML = '';

        const stages = ['pre-approval', 'disclosure', 'appraisal', 'processing', 'closing'];

        stages.forEach(stage => {
            const data = pipeline.find(p => p.status === stage) || { status: stage, count: 0, avg_days_in_stage: 0 };
            const maxCount = Math.max(...pipeline.map(p => p.count), 5);
            const height = (data.count / maxCount) * 100;

            const barContainer = document.createElement('div');
            barContainer.style.display = 'flex';
            barContainer.style.flexDirection = 'column';
            barContainer.style.alignItems = 'center';
            barContainer.style.flex = '1';

            const bar = document.createElement('div');
            bar.className = 'pipeline-bar';
            bar.style.height = height + '%';
            bar.textContent = data.count;

            const label = document.createElement('div');
            label.className = 'pipeline-label';
            label.textContent = stage.charAt(0).toUpperCase() + stage.slice(1).replace('-', ' ');

            barContainer.appendChild(bar);
            barContainer.appendChild(label);
            container.appendChild(barContainer);
        });
    } catch (error) {
        console.error('Error loading pipeline chart:', error);
    }
}

async function loadReminders() {
    try {
        const response = await fetch(`${API_BASE}/analytics/pre-approval-reminders`);
        const reminders = await response.json();

        const container = document.getElementById('reminders-list');

        if (!reminders || reminders.length === 0) {
            container.innerHTML = '<div class="reminder-empty">No pre-approvals due for follow-up</div>';
            return;
        }

        container.innerHTML = reminders.map(deal => {
            const daysAgo = Math.floor((new Date() - new Date(deal.pre_approval_date)) / (1000 * 60 * 60 * 24));
            return `
                <div class="reminder-item">
                    <div>
                        <div class="reminder-text">📞 ${deal.lead_name} - $${formatNumber(deal.loan_amount)}</div>
                        <div class="reminder-date">${daysAgo} days since pre-approval</div>
                    </div>
                    <button class="btn btn-small" onclick="navigateToPage('deals')">Follow Up</button>
                </div>
            `;
        }).join('');
    } catch (error) {
        console.error('Error loading reminders:', error);
    }
}

// ==================== LEADS MANAGEMENT ====================

async function loadLeads() {
    try {
        const response = await fetch(`${API_BASE}/leads`);
        allLeads = await response.json();
        displayLeads(allLeads);
        populateDealLeadSelect();
    } catch (error) {
        console.error('Error loading leads:', error);
    }
}

function filterLeads() {
    const search = document.getElementById('search-leads').value.toLowerCase();
    const source = document.getElementById('filter-source').value;
    const status = document.getElementById('filter-status').value;

    const filtered = allLeads.filter(lead => {
        const matchSearch = !search || 
            lead.name.toLowerCase().includes(search) ||
            (lead.email && lead.email.toLowerCase().includes(search)) ||
            (lead.phone && lead.phone.includes(search));
        
        const matchSource = !source || lead.source === source;
        const matchStatus = !status || lead.status === status;

        return matchSearch && matchSource && matchStatus;
    });

    displayLeads(filtered);
}

function displayLeads(leads) {
    const tbody = document.getElementById('leads-tbody');
    tbody.innerHTML = leads.map(lead => `
        <tr>
            <td><strong>${lead.name}</strong></td>
            <td>${lead.phone || '-'}</td>
            <td>${lead.email || '-'}</td>
            <td><span class="badge">${lead.source || '-'}</span></td>
            <td>$${lead.loan_amount ? formatNumber(lead.loan_amount) : '0'}</td>
            <td>
                <span class="status-badge" style="background: ${getStatusColor(lead.status)}; padding: 4px 8px; border-radius: 4px; color: white; font-size: 12px;">
                    ${lead.status}
                </span>
            </td>
            <td>${new Date(lead.created_at).toLocaleDateString()}</td>
            <td>
                <button class="btn btn-small" onclick="editLead(${lead.id})">Edit</button>
            </td>
        </tr>
    `).join('');
}

async function handleAddLead(e) {
    e.preventDefault();

    const leadData = {
        name: document.getElementById('lead-name').value,
        phone: document.getElementById('lead-phone').value,
        email: document.getElementById('lead-email').value,
        source: document.getElementById('lead-source').value,
        loan_amount: parseFloat(document.getElementById('lead-loan').value) || 0,
        property_address: document.getElementById('lead-address').value,
        property_city: document.getElementById('lead-city').value,
        property_state: document.getElementById('lead-state').value,
        status: document.getElementById('lead-status').value,
        notes: document.getElementById('lead-notes').value
    };

    try {
        const response = await fetch(`${API_BASE}/leads`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(leadData)
        });

        if (response.ok) {
            alert('Lead added successfully!');
            closeModal();
            document.getElementById('add-lead-form').reset();
            loadLeads();
        }
    } catch (error) {
        console.error('Error adding lead:', error);
        alert('Failed to add lead');
    }
}

function editLead(id) {
    // Simple edit - just open deal creation for this lead
    navigateToPage('deals');
}

function populateDealLeadSelect() {
    const select = document.getElementById('deal-lead');
    select.innerHTML = allLeads.map(lead => `
        <option value="${lead.id}">${lead.name} - $${formatNumber(lead.loan_amount || 0)}</option>
    `).join('');
}

// ==================== DEALS MANAGEMENT ====================

async function loadDeals() {
    try {
        const response = await fetch(`${API_BASE}/deals`);
        allDeals = await response.json();
        displayDeals(allDeals);
    } catch (error) {
        console.error('Error loading deals:', error);
    }
}

function displayDeals(deals) {
    const container = document.getElementById('deals-list');
    container.innerHTML = deals.map(deal => `
        <div class="deal-card" onclick="viewDealDetails(${deal.id})">
            <div class="deal-header">
                <h3 class="deal-title">${deal.deal_name}</h3>
                <span class="deal-status ${deal.status}">${deal.status.replace('-', ' ')}</span>
            </div>
            <div class="deal-info">
                <div class="deal-info-item">
                    <div class="deal-info-label">Lead</div>
                    <div class="deal-info-value">${deal.lead_name}</div>
                </div>
                <div class="deal-info-item">
                    <div class="deal-info-label">Loan Amount</div>
                    <div class="deal-info-value">$${formatNumber(deal.loan_amount)}</div>
                </div>
                <div class="deal-info-item">
                    <div class="deal-info-label">Source</div>
                    <div class="deal-info-value">${deal.source || '-'}</div>
                </div>
                <div class="deal-info-item">
                    <div class="deal-info-label">Days in Stage</div>
                    <div class="deal-info-value">${deal.days_in_stage || 0}</div>
                </div>
            </div>
            <div class="deal-footer">
                <button class="btn btn-small" onclick="event.stopPropagation(); editDealStatus(${deal.id})">Update Status</button>
                <button class="btn btn-small" onclick="event.stopPropagation(); viewDealDetails(${deal.id})">View Details</button>
            </div>
        </div>
    `).join('');
}

function viewDealDetails(dealId) {
    // Open detailed modal
    showModal('deal-details-modal');
    fetch(`${API_BASE}/deals/${dealId}`)
        .then(r => r.json())
        .then(deal => {
            document.getElementById('deal-details-title').textContent = deal.deal_name;
            document.getElementById('deal-details-content').innerHTML = `
                <div class="deal-details">
                    <div class="detail-row">
                        <div class="detail-item">
                            <label>Loan Amount</label>
                            <p>$${formatNumber(deal.loan_amount)}</p>
                        </div>
                        <div class="detail-item">
                            <label>Status</label>
                            <p>${deal.status}</p>
                        </div>
                    </div>
                    <div class="detail-row">
                        <div class="detail-item">
                            <label>Borrower</label>
                            <p>${deal.borrower_name || '-'}</p>
                        </div>
                        <div class="detail-item">
                            <label>Co-Borrower</label>
                            <p>${deal.co_borrower_name || '-'}</p>
                        </div>
                    </div>
                    <div class="detail-row">
                        <div class="detail-item full">
                            <label>Property Address</label>
                            <p>${deal.property_address || '-'}</p>
                        </div>
                    </div>
                    
                    <h4 style="margin-top: 25px; margin-bottom: 15px;">Items Needed</h4>
                    <div id="needs-list" style="margin-bottom: 20px;"></div>
                    
                    <form id="add-need-form" style="margin-top: 15px;">
                        <div style="display: flex; gap: 10px;">
                            <input type="text" placeholder="Add item needed..." id="new-need" style="flex: 1; padding: 10px; border: 1px solid #e2e8f0; border-radius: 4px;">
                            <button type="submit" class="btn btn-primary btn-small">Add</button>
                        </div>
                    </form>
                </div>
            `;

            // Load needs
            if (deal.needs && deal.needs.length > 0) {
                document.getElementById('needs-list').innerHTML = deal.needs.map(need => `
                    <div style="display: flex; gap: 10px; padding: 10px; background: #f7fafc; border-radius: 4px; margin-bottom: 10px;">
                        <input type="checkbox" ${need.completed ? 'checked' : ''} 
                               onchange="updateNeedCompletion(${need.id}, this.checked)">
                        <label style="flex: 1; cursor: pointer;">${need.item}</label>
                    </div>
                `).join('');
            } else {
                document.getElementById('needs-list').innerHTML = '<p style="color: #718096; font-size: 14px;">No items added yet</p>';
            }

            document.getElementById('add-need-form').onsubmit = (e) => {
                e.preventDefault();
                const item = document.getElementById('new-need').value;
                fetch(`${API_BASE}/deals/${dealId}/needs`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ item, due_date: null })
                }).then(() => {
                    viewDealDetails(dealId); // Refresh
                });
            };
        });
}

async function handleAddDeal(e) {
    e.preventDefault();

    const dealData = {
        lead_id: parseInt(document.getElementById('deal-lead').value),
        deal_name: document.getElementById('deal-name').value,
        loan_amount: parseFloat(document.getElementById('deal-loan-amount').value),
        borrower_name: document.getElementById('deal-borrower').value,
        co_borrower_name: document.getElementById('deal-coborrower').value,
        property_address: document.getElementById('deal-property').value,
        loan_type: document.getElementById('deal-type').value,
        notes: document.getElementById('deal-notes').value
    };

    try {
        const response = await fetch(`${API_BASE}/deals`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(dealData)
        });

        if (response.ok) {
            alert('Deal created successfully!');
            closeModal();
            document.getElementById('add-deal-form').reset();
            loadDeals();
        }
    } catch (error) {
        console.error('Error creating deal:', error);
        alert('Failed to create deal');
    }
}

function editDealStatus(dealId) {
    const stages = ['pre-approval', 'disclosure', 'appraisal', 'processing', 'closing'];
    const newStage = prompt('Move to stage:\n' + stages.join('\n'));
    
    if (newStage && stages.includes(newStage)) {
        fetch(`${API_BASE}/deals/${dealId}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: newStage })
        }).then(() => {
            loadDeals();
        });
    }
}

async function updateNeedCompletion(needId, completed) {
    try {
        await fetch(`${API_BASE}/deal-needs/${needId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ completed })
        });
    } catch (error) {
        console.error('Error updating need:', error);
    }
}

// ==================== ANALYTICS ====================

async function loadAnalytics() {
    try {
        // Load referral sources
        const refResponse = await fetch(`${API_BASE}/analytics/referral-sources`);
        const referrals = await refResponse.json();

        const refTbody = document.getElementById('referral-tbody');
        refTbody.innerHTML = referrals.map(source => `
            <tr>
                <td><strong>${source.name}</strong></td>
                <td>${source.total_leads}</td>
                <td>${source.closed_deals || 0}</td>
                <td>${source.close_rate || 0}%</td>
                <td>$${formatNumber(source.revenue || 0)}</td>
            </tr>
        `).join('');

        // Load pipeline health
        const pipelineResponse = await fetch(`${API_BASE}/analytics/pipeline-health`);
        const pipeline = await pipelineResponse.json();

        const pipelineTbody = document.getElementById('pipeline-health-tbody');
        pipelineTbody.innerHTML = pipeline.map(stage => `
            <tr>
                <td><strong>${stage.status.charAt(0).toUpperCase() + stage.status.slice(1).replace('-', ' ')}</strong></td>
                <td>${stage.count}</td>
                <td>${stage.avg_days_in_stage || 0}</td>
            </tr>
        `).join('');
    } catch (error) {
        console.error('Error loading analytics:', error);
    }
}

// ==================== QUICK ACTIONS ====================

function handleQuickAction(action) {
    if (action === 'add-lead') {
        showModal('add-lead-modal');
    } else if (action === 'add-deal') {
        if (allLeads.length === 0) {
            alert('Please add a lead first');
            navigateToPage('leads');
        } else {
            showModal('add-deal-modal');
        }
    } else if (action === 'view-reminders') {
        navigateToPage('home');
    } else if (action === 'add-lead-modal') {
        showModal('add-lead-modal');
    } else if (action === 'add-deal-modal') {
        showModal('add-deal-modal');
    } else if (action === 'add-task-modal') {
        openAddTaskModal();
    }
}

// ==================== TASKS MANAGEMENT ====================

async function loadTasks() {
    try {
        const response = await fetch(`${API_BASE}/tasks`);
        allTasks = await response.json();
        displayTasks(allTasks);
    } catch (error) {
        console.error('Error loading tasks:', error);
    }
}

function displayTasks(tasks) {
    const container = document.getElementById('tasks-list');
    if (!container) return;

    if (!tasks || tasks.length === 0) {
        container.innerHTML = '<div class="reminder-empty">No tasks yet. Click "Add Task" to create one.</div>';
        return;
    }

    container.innerHTML = tasks.map(task => {
        const dueDate = task.due_date
            ? new Date(task.due_date).toLocaleDateString()
            : 'No due date';
        const isOverdue = task.due_date
            && !task.completed
            && new Date(task.due_date) < new Date(new Date().toDateString());
        const priority = task.priority || 'medium';
        const priorityColor = {
            'high': '#e53e3e',
            'medium': '#ed8936',
            'low': '#48bb78'
        }[priority] || '#718096';

        return `
            <div class="task-card" style="${task.completed ? 'opacity: 0.6;' : ''}">
                <input type="checkbox" class="task-checkbox" ${task.completed ? 'checked' : ''}
                       onchange="toggleTaskCompletion(${task.id}, this.checked)">
                <div class="task-content">
                    <div class="task-title" style="${task.completed ? 'text-decoration: line-through;' : ''}">
                        ${escapeHtml(task.title)}
                    </div>
                    ${task.description ? `<div class="task-description">${escapeHtml(task.description)}</div>` : ''}
                    <div class="task-meta">
                        <span style="color: ${priorityColor}; font-weight: 600;">
                            ${priority.toUpperCase()}
                        </span>
                        <span style="${isOverdue ? 'color: #e53e3e; font-weight: 600;' : ''}">
                            📅 ${dueDate}${isOverdue ? ' (overdue)' : ''}
                        </span>
                        ${task.assigned_to ? `<span>👤 ${escapeHtml(task.assigned_to)}</span>` : ''}
                        ${task.deal_name ? `<span>🤝 ${escapeHtml(task.deal_name)}</span>` : ''}
                    </div>
                </div>
                <button class="btn btn-small" onclick="deleteTask(${task.id})">Delete</button>
            </div>
        `;
    }).join('');
}

function openAddTaskModal() {
    // Populate the related-deal dropdown with current deals
    const select = document.getElementById('task-deal');
    if (select) {
        const currentOptions = '<option value="">None</option>';
        const dealOptions = (allDeals || []).map(deal =>
            `<option value="${deal.id}">${escapeHtml(deal.deal_name)}</option>`
        ).join('');
        select.innerHTML = currentOptions + dealOptions;
    }

    // If deals haven't been loaded yet, fetch them so the dropdown is useful
    if (!allDeals || allDeals.length === 0) {
        fetch(`${API_BASE}/deals`)
            .then(r => r.json())
            .then(deals => {
                allDeals = deals;
                if (select) {
                    select.innerHTML = '<option value="">None</option>' +
                        deals.map(deal =>
                            `<option value="${deal.id}">${escapeHtml(deal.deal_name)}</option>`
                        ).join('');
                }
            })
            .catch(err => console.error('Error loading deals for task modal:', err));
    }

    showModal('add-task-modal');
}

async function handleAddTask(e) {
    e.preventDefault();

    const dealIdValue = document.getElementById('task-deal').value;
    const dueDateValue = document.getElementById('task-due-date').value;

    const taskData = {
        title: document.getElementById('task-title').value,
        description: document.getElementById('task-description').value,
        priority: document.getElementById('task-priority').value,
        due_date: dueDateValue || null,
        assigned_to: document.getElementById('task-assigned').value || null,
        deal_id: dealIdValue ? parseInt(dealIdValue) : null
    };

    try {
        const response = await fetch(`${API_BASE}/tasks`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(taskData)
        });

        if (response.ok) {
            closeModal();
            document.getElementById('add-task-form').reset();
            loadTasks();
        } else {
            const error = await response.json();
            alert(error.error || 'Failed to add task');
        }
    } catch (error) {
        console.error('Error adding task:', error);
        alert('Failed to add task');
    }
}

async function toggleTaskCompletion(taskId, completed) {
    try {
        await fetch(`${API_BASE}/tasks/${taskId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ completed })
        });
        // Update local cache and re-render so ordering updates
        const task = allTasks.find(t => t.id === taskId);
        if (task) task.completed = completed ? 1 : 0;
        loadTasks();
    } catch (error) {
        console.error('Error updating task:', error);
    }
}

async function deleteTask(taskId) {
    if (!confirm('Delete this task?')) return;

    try {
        const response = await fetch(`${API_BASE}/tasks/${taskId}`, { method: 'DELETE' });
        if (response.ok) {
            loadTasks();
        } else {
            alert('Failed to delete task');
        }
    } catch (error) {
        console.error('Error deleting task:', error);
    }
}

function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// ==================== MODAL UTILITIES ====================

function showModal(modalId) {
    document.getElementById(modalId).classList.add('active');
}

function closeModal(e) {
    if (e && e.target) {
        const modal = e.target.closest('.modal');
        if (modal) modal.classList.remove('active');
    } else {
        document.querySelectorAll('.modal.active').forEach(m => m.classList.remove('active'));
    }
}

// ==================== UTILITIES ====================

function formatNumber(num) {
    return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function getStatusColor(status) {
    const colors = {
        'new': '#4299e1',
        'active': '#ed8936',
        'closed': '#48bb78'
    };
    return colors[status] || '#718096';
}

// Close modal when clicking the close button (event delegation)
document.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal-close')) {
        e.target.closest('.modal').classList.remove('active');
    }
});
