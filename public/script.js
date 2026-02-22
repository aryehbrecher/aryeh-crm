// Global data storage
let appData = {
    realtors: [],
    deals: { mortgage: [], pharmbills: [] },
    referrals: [],
    preapprovals: [],
    stats: {}
};

// Initialize app when DOM loads
document.addEventListener('DOMContentLoaded', () => {
    initializeApp();
    loadAllData();
    
    // Auto-refresh every 5 minutes
    setInterval(loadAllData, 5 * 60 * 1000);
});

// Initialize event listeners and UI
function initializeApp() {
    // Tab navigation
    const tabButtons = document.querySelectorAll('.tab-button');
    const tabContents = document.querySelectorAll('.tab-content');
    
    tabButtons.forEach(button => {
        button.addEventListener('click', () => {
            const tabName = button.getAttribute('data-tab');
            
            // Update active tab
            tabButtons.forEach(btn => btn.classList.remove('active'));
            tabContents.forEach(content => content.classList.remove('active'));
            
            button.classList.add('active');
            document.getElementById(tabName).classList.add('active');
        });
    });
    
    // Refresh button
    document.getElementById('refresh-btn').addEventListener('click', () => {
        loadAllData();
        showNotification('Data refreshed! 🐾');
    });
    
    // Search functionality
    setupSearchFilters();
}

// Setup search filters for each section
function setupSearchFilters() {
    // Realtors search
    document.getElementById('realtor-search').addEventListener('input', (e) => {
        filterTable('realtors-table', e.target.value);
    });
    
    // Deals search
    document.getElementById('deals-search').addEventListener('input', (e) => {
        filterTable('mortgage-deals-table', e.target.value);
        filterTable('pharmbills-deals-table', e.target.value);
    });
    
    // Referrals search
    document.getElementById('referrals-search').addEventListener('input', (e) => {
        filterTable('referrals-table', e.target.value);
    });
    
    // Pre-approvals search
    document.getElementById('preapprovals-search').addEventListener('input', (e) => {
        filterTable('preapprovals-table', e.target.value);
    });
}

// Filter table rows based on search term
function filterTable(tableId, searchTerm) {
    const table = document.getElementById(tableId);
    const rows = table.querySelectorAll('tbody tr');
    
    if (!rows.length) return;
    
    rows.forEach(row => {
        const text = row.textContent.toLowerCase();
        const matches = text.includes(searchTerm.toLowerCase());
        row.style.display = matches ? '' : 'none';
    });
}

// Load all data from APIs
async function loadAllData() {
    try {
        showLoadingStates();
        
        // Load all data in parallel
        const [stats, realtors, deals, referrals, preapprovals] = await Promise.all([
            fetchData('/api/stats'),
            fetchData('/api/realtors'),
            fetchData('/api/deals'),
            fetchData('/api/referrals'),
            fetchData('/api/preapprovals')
        ]);
        
        // Store data globally
        appData = { stats, realtors, deals, referrals, preapprovals };
        
        // Update UI
        updateDashboardStats(stats);
        updateRealtorsTable(realtors);
        updateDealsTable(deals);
        updateReferralsTable(referrals);
        updatePreapprovalsTable(preapprovals);
        
    } catch (error) {
        console.error('Error loading data:', error);
        showNotification('Error loading data. Please check console.', 'error');
    }
}

// Fetch data from API endpoint
async function fetchData(endpoint) {
    const response = await fetch(endpoint);
    if (!response.ok) {
        throw new Error(`Failed to fetch ${endpoint}: ${response.status}`);
    }
    return await response.json();
}

// Show loading states
function showLoadingStates() {
    const loadingElements = document.querySelectorAll('.table-container');
    loadingElements.forEach(el => {
        el.innerHTML = '<p class="loading">Loading data...</p>';
    });
}

// Update dashboard stats
function updateDashboardStats(stats) {
    document.getElementById('total-realtors').textContent = stats.total_realtors || 0;
    document.getElementById('active-deals').textContent = stats.active_deals || 0;
    document.getElementById('mortgage-deals').textContent = stats.mortgage_deals || 0;
    document.getElementById('pharmbills-deals').textContent = stats.pharmbills_deals || 0;
    document.getElementById('preapprovals').textContent = stats.preapprovals || 0;
    document.getElementById('referral-sources').textContent = stats.referral_sources || 0;
}

// Update realtors table
function updateRealtorsTable(realtors) {
    const container = document.getElementById('realtors-table');
    
    if (!realtors || realtors.length === 0) {
        container.innerHTML = createEmptyState('No realtors found', 'Add some realtor contacts to see them here.');
        return;
    }
    
    const table = `
        <table class="data-table">
            <thead>
                <tr>
                    <th>Name</th>
                    <th>Company</th>
                    <th>Phone</th>
                    <th>Email</th>
                    <th>Tier</th>
                    <th>Total Deals</th>
                    <th>Last Contact</th>
                </tr>
            </thead>
            <tbody>
                ${realtors.map(realtor => `
                    <tr>
                        <td><strong>${realtor.display_name || realtor.name || 'Unknown'}</strong></td>
                        <td>${realtor.company || '-'}</td>
                        <td>${realtor.phone || '-'}</td>
                        <td>${realtor.email || '-'}</td>
                        <td>${createTierBadge(realtor.tier)}</td>
                        <td>${realtor.total_deals_together || '-'}</td>
                        <td>${formatDate(realtor.last_contact) || '-'}</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
    
    container.innerHTML = table;
}

// Update deals tables
function updateDealsTable(deals) {
    updateMortgageDealsTable(deals.mortgage || []);
    updatePharmbillsDealsTable(deals.pharmbills || []);
}

function updateMortgageDealsTable(mortgageDeals) {
    const container = document.getElementById('mortgage-deals-table');
    
    if (!mortgageDeals || mortgageDeals.length === 0) {
        container.innerHTML = createEmptyState('No mortgage deals', 'Active mortgage deals will appear here.');
        return;
    }
    
    const table = `
        <table class="data-table">
            <thead>
                <tr>
                    <th>Client</th>
                    <th>Status</th>
                    <th>Start Date</th>
                    <th>Days Active</th>
                    <th>Last Updated</th>
                </tr>
            </thead>
            <tbody>
                ${mortgageDeals.map(deal => `
                    <tr>
                        <td><strong>${deal.display_name || 'Unknown Client'}</strong></td>
                        <td>${createStatusBadge(deal.status)}</td>
                        <td>${formatDate(deal.start_date) || '-'}</td>
                        <td>${deal.days_active || '-'}</td>
                        <td>${formatDate(deal.last_updated) || '-'}</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
    
    container.innerHTML = table;
}

function updatePharmbillsDealsTable(pharmbillsDeals) {
    const container = document.getElementById('pharmbills-deals-table');
    
    if (!pharmbillsDeals || pharmbillsDeals.length === 0) {
        container.innerHTML = createEmptyState('No pharmbills deals', 'Active pharmbills deals will appear here.');
        return;
    }
    
    const table = `
        <table class="data-table">
            <thead>
                <tr>
                    <th>Client</th>
                    <th>Status</th>
                    <th>Start Date</th>
                    <th>Days Active</th>
                    <th>Last Updated</th>
                </tr>
            </thead>
            <tbody>
                ${pharmbillsDeals.map(deal => `
                    <tr>
                        <td><strong>${deal.display_name || 'Unknown Client'}</strong></td>
                        <td>${createStatusBadge(deal.status)}</td>
                        <td>${formatDate(deal.start_date) || '-'}</td>
                        <td>${deal.days_active || '-'}</td>
                        <td>${formatDate(deal.last_updated) || '-'}</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
    
    container.innerHTML = table;
}

// Update referrals table
function updateReferralsTable(referrals) {
    const container = document.getElementById('referrals-table');
    
    if (!referrals || referrals.length === 0) {
        container.innerHTML = createEmptyState('No referral sources', 'Referral source tracking will appear here.');
        return;
    }
    
    const table = `
        <table class="data-table">
            <thead>
                <tr>
                    <th>Source Name</th>
                    <th>Type</th>
                    <th>Total Referrals</th>
                    <th>Closed Deals</th>
                    <th>Success Rate</th>
                    <th>Total Volume</th>
                </tr>
            </thead>
            <tbody>
                ${referrals.map(referral => `
                    <tr>
                        <td><strong>${referral.display_name || referral.name || 'Unknown'}</strong></td>
                        <td>${referral.type || '-'}</td>
                        <td>${referral.total_referrals_sent || '-'}</td>
                        <td>${referral.total_deals_closed || '-'}</td>
                        <td>${referral.success_rate || '-'}</td>
                        <td>${formatCurrency(referral.total_volume) || '-'}</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
    
    container.innerHTML = table;
}

// Update pre-approvals table
function updatePreapprovalsTable(preapprovals) {
    const container = document.getElementById('preapprovals-table');
    
    if (!preapprovals || preapprovals.length === 0) {
        container.innerHTML = createEmptyState('No pre-approvals', 'Pre-approved borrowers will appear here.');
        return;
    }
    
    const table = `
        <table class="data-table">
            <thead>
                <tr>
                    <th>Borrower</th>
                    <th>Email</th>
                    <th>Approval Amount</th>
                    <th>Date Issued</th>
                    <th>Expiration</th>
                    <th>Program</th>
                </tr>
            </thead>
            <tbody>
                ${preapprovals.map(approval => `
                    <tr>
                        <td><strong>${approval.display_name || approval.name || 'Unknown'}</strong></td>
                        <td>${approval.email || '-'}</td>
                        <td>${formatCurrency(approval.approval_amount) || '-'}</td>
                        <td>${formatDate(approval.date_issued) || '-'}</td>
                        <td>${formatDate(approval.expiration_date) || '-'}</td>
                        <td>${approval.program || '-'}</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
    
    container.innerHTML = table;
}

// Helper functions
function createTierBadge(tier) {
    if (!tier) return '-';
    
    const tierClass = tier.toLowerCase().replace(/\+/, '-plus').replace(/\s+/g, '-');
    return `<span class="tier-badge tier-${tierClass}">${tier}</span>`;
}

function createStatusBadge(status) {
    if (!status) return '-';
    
    const statusClass = status.toLowerCase().replace(/\s+/g, '-');
    return `<span class="status-badge status-${statusClass}">${status}</span>`;
}

function formatDate(dateString) {
    if (!dateString) return null;
    
    try {
        const date = new Date(dateString);
        if (isNaN(date.getTime())) return dateString; // Return original if not a valid date
        
        return date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
    } catch (error) {
        return dateString;
    }
}

function formatCurrency(amount) {
    if (!amount) return null;
    
    // Remove any non-digit characters except decimal point
    const numericAmount = parseFloat(amount.toString().replace(/[^0-9.-]/g, ''));
    
    if (isNaN(numericAmount)) return amount;
    
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
    }).format(numericAmount);
}

function createEmptyState(title, description) {
    return `
        <div class="empty-state">
            <h3>${title}</h3>
            <p>${description}</p>
        </div>
    `;
}

function showNotification(message, type = 'success') {
    // Create notification element
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: ${type === 'error' ? '#ef4444' : '#10b981'};
        color: white;
        padding: 15px 20px;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        z-index: 1000;
        transform: translateX(300px);
        transition: transform 0.3s ease;
    `;
    notification.textContent = message;
    
    document.body.appendChild(notification);
    
    // Animate in
    setTimeout(() => {
        notification.style.transform = 'translateX(0)';
    }, 100);
    
    // Remove after 3 seconds
    setTimeout(() => {
        notification.style.transform = 'translateX(300px)';
        setTimeout(() => {
            document.body.removeChild(notification);
        }, 300);
    }, 3000);
}