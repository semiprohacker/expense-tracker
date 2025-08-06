// Enterprise Expense Tracker - Frontend Application with Backend Integration
class ExpenseTrackerApp {
    constructor() {
        console.log('ExpenseTrackerApp constructor called');
        this.API_BASE = '/api';
        this.token = localStorage.getItem('authToken');
        this.currentUser = null;
        this.expenses = [];
        this.policies = [];
        this.budgets = [];
        this.charts = {};
        
        console.log('Initial token:', this.token);
        
        // Set up login form listener immediately
        this.setupLoginEventListener();
        
        this.initializeApp();
    }

    async initializeApp() {
        console.log('initializeApp called, token:', this.token);
        if (!this.token) {
            console.log('No token found, showing login modal');
            this.showLoginModal();
            return;
        }

        try {
            console.log('Token found, validating...');
            await this.validateToken();
            this.hideLoginModal();
            this.setupEventListeners();
            this.setCurrentDate();
            await this.loadData();
            this.updateUI();
        } catch (error) {
            console.error('Initialization error:', error);
            this.showLoginModal();
        }
    }

    async validateToken() {
        const response = await fetch(`${this.API_BASE}/expenses`, {
            headers: {
                'Authorization': `Bearer ${this.token}`
            }
        });

        if (!response.ok) {
            throw new Error('Invalid token');
        }
    }

    setupLoginEventListener() {
        console.log('Setting up login event listener');
        const loginForm = document.getElementById('loginForm');
        if (loginForm) {
            console.log('Login form found, adding event listener');
            loginForm.addEventListener('submit', (e) => {
                console.log('Login form submitted');
                e.preventDefault();
                this.handleLogin();
            });
        } else {
            console.error('Login form not found!');
        }
    }

    setupEventListeners() {
        // Logout
        document.getElementById('logoutBtn').addEventListener('click', () => {
            this.handleLogout();
        });

        // Expense form
        document.getElementById('expenseForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.addExpense();
        });

        // Export functionality
        document.getElementById('exportBtn').addEventListener('click', () => {
            this.exportToCSV();
        });

        // Policy management (admin only)
        document.getElementById('policiesBtn').addEventListener('click', () => {
            this.showPolicyModal();
        });

        document.getElementById('closePolicyModal').addEventListener('click', () => {
            this.hidePolicyModal();
        });

        // Filters
        document.getElementById('statusFilter').addEventListener('change', () => {
            this.loadExpenses();
        });

        document.getElementById('categoryFilter').addEventListener('change', () => {
            this.loadExpenses();
        });

        // Modal controls
        document.getElementById('closeModal').addEventListener('click', () => {
            this.closeApprovalModal();
        });

        document.getElementById('approveBtn').addEventListener('click', () => {
            this.approveExpense();
        });

        document.getElementById('rejectBtn').addEventListener('click', () => {
            this.showRejectionForm();
        });

        // New enhanced approval modal handlers
        document.getElementById('requestJustificationBtn').addEventListener('click', () => {
            this.showJustificationForm();
        });

        document.getElementById('sendJustificationBtn').addEventListener('click', () => {
            this.sendJustificationRequest();
        });

        document.getElementById('cancelJustificationBtn').addEventListener('click', () => {
            this.hideJustificationForm();
        });

        document.getElementById('confirmRejectBtn').addEventListener('click', () => {
            this.confirmRejectExpense();
        });

        document.getElementById('cancelRejectBtn').addEventListener('click', () => {
            this.hideRejectionForm();
        });
    }

    async handleLogin() {
        const username = document.getElementById('loginUsername').value;
        const password = document.getElementById('loginPassword').value;

        console.log('Login attempt:', { username, password: password ? '***' : 'empty' });

        try {
            console.log('Making request to:', `${this.API_BASE}/auth/login`);
            
            const response = await fetch(`${this.API_BASE}/auth/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ username, password })
            });

            console.log('Response status:', response.status);
            const data = await response.json();
            console.log('Response data:', data);

            if (response.ok) {
                this.token = data.token;
                this.currentUser = data.user;
                localStorage.setItem('authToken', this.token);
                localStorage.setItem('currentUser', JSON.stringify(this.currentUser));
                
                this.hideLoginModal();
                this.setupEventListeners();
                this.setCurrentDate();
                await this.loadData();
                this.updateUI();
                this.showNotification('Login successful!', 'success');
            } else {
                console.error('Login failed:', data);
                this.showNotification(data.error || 'Login failed', 'error');
            }
        } catch (error) {
            console.error('Login error:', error);
            this.showNotification('Network error. Please try again.', 'error');
        }
    }

    handleLogout() {
        this.token = null;
        this.currentUser = null;
        localStorage.removeItem('authToken');
        localStorage.removeItem('currentUser');
        this.showLoginModal();
        this.showNotification('Logged out successfully', 'info');
    }

    showLoginModal() {
        console.log('showLoginModal called');
        const loginModal = document.getElementById('loginModal');
        console.log('loginModal element:', loginModal);
        if (loginModal) {
            loginModal.classList.remove('hidden');
            console.log('Login modal shown');
        } else {
            console.error('Login modal element not found!');
        }
    }

    hideLoginModal() {
        document.getElementById('loginModal').classList.add('hidden');
        
        // Update user info in nav
        if (this.currentUser) {
            document.getElementById('currentUser').textContent = this.currentUser.username;
            document.getElementById('userRole').textContent = this.currentUser.role.toUpperCase();
            
            // Show admin-only elements
            if (this.currentUser.role === 'admin') {
                document.querySelectorAll('.admin-only').forEach(el => {
                    el.classList.add('show');
                });
            }
        }
    }

    setCurrentDate() {
        const today = new Date().toISOString().split('T')[0];
        document.getElementById('expenseDate').value = today;
    }

    async loadData() {
        await Promise.all([
            this.loadExpenses(),
            this.loadDashboardStats(),
            this.loadPolicies(),
            this.loadBudgets()
        ]);
    }

    async loadExpenses() {
        try {
            const statusFilter = document.getElementById('statusFilter')?.value || '';
            const categoryFilter = document.getElementById('categoryFilter')?.value || '';
            
            let url = `${this.API_BASE}/expenses?`;
            if (statusFilter) url += `status=${statusFilter}&`;
            if (categoryFilter) url += `category=${categoryFilter}&`;

            const response = await fetch(url, {
                headers: {
                    'Authorization': `Bearer ${this.token}`
                }
            });

            if (response.ok) {
                this.expenses = await response.json();
                this.renderExpenses();
                this.updateCharts();
            } else {
                throw new Error('Failed to load expenses');
            }
        } catch (error) {
            console.error('Error loading expenses:', error);
            this.showNotification('Failed to load expenses', 'error');
        }
    }

    async loadDashboardStats() {
        try {
            const response = await fetch(`${this.API_BASE}/analytics/dashboard`, {
                headers: {
                    'Authorization': `Bearer ${this.token}`
                }
            });

            if (response.ok) {
                const stats = await response.json();
                document.getElementById('totalExpenses').textContent = `$${stats.totalExpenses.toFixed(2)}`;
                document.getElementById('pendingCount').textContent = stats.pendingCount;
                document.getElementById('approvedCount').textContent = stats.approvedCount;
                document.getElementById('monthlyTotal').textContent = `$${stats.monthlyTotal.toFixed(2)}`;
            }
        } catch (error) {
            console.error('Error loading dashboard stats:', error);
        }
    }

    async loadPolicies() {
        try {
            const response = await fetch(`${this.API_BASE}/policies`, {
                headers: {
                    'Authorization': `Bearer ${this.token}`
                }
            });

            if (response.ok) {
                this.policies = await response.json();
            }
        } catch (error) {
            console.error('Error loading policies:', error);
        }
    }

    async loadBudgets() {
        try {
            const response = await fetch(`${this.API_BASE}/budgets`, {
                headers: {
                    'Authorization': `Bearer ${this.token}`
                }
            });

            if (response.ok) {
                this.budgets = await response.json();
                this.createBudgetChart();
            }
        } catch (error) {
            console.error('Error loading budgets:', error);
        }
    }

    async addExpense() {
        const formData = new FormData();
        formData.append('description', document.getElementById('description').value);
        formData.append('amount', document.getElementById('amount').value);
        formData.append('category', document.getElementById('category').value);
        formData.append('date', document.getElementById('expenseDate').value);
        
        const receiptFile = document.getElementById('receipt').files[0];
        if (receiptFile) {
            formData.append('receipt', receiptFile);
        }

        try {
            const response = await fetch(`${this.API_BASE}/expenses`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${this.token}`
                },
                body: formData
            });

            const data = await response.json();

            if (response.ok) {
                // Reset form
                document.getElementById('expenseForm').reset();
                this.setCurrentDate();
                
                // Reload data
                await this.loadData();
                
                let message = 'Expense added successfully!';
                if (data.violations && data.violations.length > 0) {
                    message += ` (${data.violations.length} policy violation(s) detected)`;
                }
                
                this.showNotification(message, data.violations?.length > 0 ? 'warning' : 'success');
            } else {
                this.showNotification(data.error || 'Failed to add expense', 'error');
            }
        } catch (error) {
            console.error('Error adding expense:', error);
            this.showNotification('Network error. Please try again.', 'error');
        }
    }

    renderExpenses() {
        const container = document.getElementById('expenseList');

        if (this.expenses.length === 0) {
            container.innerHTML = `
                <div class="p-8 text-center text-gray-500">
                    <i class="fas fa-inbox text-4xl mb-4"></i>
                    <p>No expenses found</p>
                </div>
            `;
            return;
        }

        container.innerHTML = this.expenses.map(expense => `
            <div class="expense-card p-6 hover:bg-gray-50">
                <div class="flex items-center justify-between">
                    <div class="flex-1">
                        <div class="flex items-center space-x-3 mb-2">
                            <h3 class="font-semibold text-gray-900">${expense.description}</h3>
                            <span class="status-${expense.status} px-2 py-1 text-xs font-medium rounded-full">
                                ${this.formatStatus(expense.status)}
                            </span>
                            <span class="category-${expense.category} px-2 py-1 text-xs font-medium rounded-full">
                                ${expense.category.charAt(0).toUpperCase() + expense.category.slice(1)}
                            </span>
                        </div>
                        <div class="flex items-center space-x-4 text-sm text-gray-600">
                            <span><i class="fas fa-calendar mr-1"></i>${this.formatDate(expense.date)}</span>
                            <span><i class="fas fa-user mr-1"></i>${expense.submitted_by_username}</span>
                            ${expense.policy_violations ? '<span class="text-red-600"><i class="fas fa-exclamation-triangle mr-1"></i>Policy Alert</span>' : ''}
                        </div>
                        ${expense.policy_violations ? `
                            <div class="mt-2 p-2 bg-red-50 border-l-4 border-red-400">
                                <div class="text-sm text-red-700">
                                    <strong>Policy Violations:</strong>
                                    <ul class="mt-1 ml-4 list-disc">
                                        ${expense.policy_violations.map(v => `<li>${v}</li>`).join('')}
                                    </ul>
                                </div>
                            </div>
                        ` : ''}
                    </div>
                    <div class="text-right">
                        <div class="text-2xl font-bold text-gray-900">$${parseFloat(expense.amount).toFixed(2)}</div>
                        ${(expense.status === 'pending' || expense.status === 'flagged' || expense.status === 'justification_requested') && this.currentUser?.role === 'admin' ? `
                            <button onclick="expenseTracker.showApprovalModal(${expense.id})" 
                                    class="mt-2 text-sm text-blue-600 hover:text-blue-800">
                                Review →
                            </button>
                        ` : ''}
                    </div>
                </div>
            </div>
        `).join('');
    }

    showApprovalModal(expenseId) {
        console.log('showApprovalModal called with ID:', expenseId);
        const expense = this.expenses.find(e => e.id === expenseId);
        console.log('Found expense:', expense);
        if (!expense) return;

        this.currentExpenseId = expenseId;
        
        document.getElementById('modalExpenseDetails').innerHTML = `
            <div class="space-y-2">
                <p><strong>Description:</strong> ${expense.description}</p>
                <p><strong>Amount:</strong> $${parseFloat(expense.amount).toFixed(2)}</p>
                <p><strong>Category:</strong> ${expense.category}</p>
                <p><strong>Date:</strong> ${this.formatDate(expense.date)}</p>
                <p><strong>Submitted by:</strong> ${expense.submitted_by_username}</p>
                ${expense.policy_violations ? `
                    <div class="p-2 bg-red-50 border border-red-200 rounded">
                        <strong class="text-red-700">Policy Violations:</strong>
                        <ul class="mt-1 ml-4 list-disc text-red-600">
                            ${expense.policy_violations.map(v => `<li>${v}</li>`).join('')}
                        </ul>
                    </div>
                ` : ''}
            </div>
        `;

        // Show/hide policy actions based on violations
        const policyActions = document.getElementById('policyActions');
        if (expense.policy_violations && expense.policy_violations.length > 0) {
            policyActions.classList.remove('hidden');
        } else {
            policyActions.classList.add('hidden');
        }

        // Reset forms
        this.hideJustificationForm();
        this.hideRejectionForm();
        
        document.getElementById('approvalModal').classList.remove('hidden');
    }

    closeApprovalModal() {
        document.getElementById('approvalModal').classList.add('hidden');
        this.currentExpenseId = null;
        // Reset all forms
        this.hideJustificationForm();
        this.hideRejectionForm();
    }

    async approveExpense() {
        if (!this.currentExpenseId) return;
        
        try {
            const response = await fetch(`${this.API_BASE}/expenses/${this.currentExpenseId}/approve`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${this.token}`
                }
            });

            if (response.ok) {
                await this.loadData();
                this.closeApprovalModal();
                this.showNotification('Expense approved successfully!', 'success');
            } else {
                const data = await response.json();
                this.showNotification(data.error || 'Failed to approve expense', 'error');
            }
        } catch (error) {
            console.error('Error approving expense:', error);
            this.showNotification('Network error. Please try again.', 'error');
        }
    }

    // Enhanced approval modal methods
    showJustificationForm() {
        document.getElementById('justificationForm').classList.remove('hidden');
        const defaultMessage = `Please provide justification for why this expense exceeded the policy limits. This information will help us understand the business need and approve the expense if appropriate.`;
        document.getElementById('justificationMessage').value = defaultMessage;
    }

    hideJustificationForm() {
        document.getElementById('justificationForm').classList.add('hidden');
        document.getElementById('justificationMessage').value = '';
    }

    async sendJustificationRequest() {
        if (!this.currentExpenseId) return;
        
        const message = document.getElementById('justificationMessage').value.trim();
        if (!message) {
            this.showNotification('Please enter a justification request message.', 'error');
            return;
        }

        try {
            const response = await fetch(`${this.API_BASE}/expenses/${this.currentExpenseId}/request-justification`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${this.token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ message })
            });

            if (response.ok) {
                await this.loadData();
                this.closeApprovalModal();
                this.showNotification('Justification request sent to employee.', 'info');
            } else {
                const data = await response.json();
                this.showNotification(data.error || 'Failed to send justification request', 'error');
            }
        } catch (error) {
            console.error('Error sending justification request:', error);
            this.showNotification('Network error. Please try again.', 'error');
        }
    }

    showRejectionForm() {
        document.getElementById('rejectionForm').classList.remove('hidden');
    }

    hideRejectionForm() {
        document.getElementById('rejectionForm').classList.add('hidden');
        document.getElementById('rejectionReason').value = '';
    }

    async confirmRejectExpense() {
        if (!this.currentExpenseId) return;
        
        const reason = document.getElementById('rejectionReason').value.trim();
        if (!reason) {
            this.showNotification('Please provide a reason for rejection.', 'error');
            return;
        }

        try {
            const response = await fetch(`${this.API_BASE}/expenses/${this.currentExpenseId}/reject`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${this.token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ reason })
            });

            if (response.ok) {
                await this.loadData();
                this.closeApprovalModal();
                this.showNotification('Expense rejected successfully.', 'warning');
            } else {
                const data = await response.json();
                this.showNotification(data.error || 'Failed to reject expense', 'error');
            }
        } catch (error) {
            console.error('Error rejecting expense:', error);
            this.showNotification('Network error. Please try again.', 'error');
        }
    }

    showPolicyModal() {
        this.renderPolicySettings();
        this.renderBudgetLimits();
        document.getElementById('policyModal').classList.remove('hidden');
    }

    hidePolicyModal() {
        document.getElementById('policyModal').classList.add('hidden');
    }

    renderPolicySettings() {
        const container = document.getElementById('policySettings');
        
        container.innerHTML = this.policies.map(policy => `
            <div class="bg-gray-50 p-4 rounded-lg">
                <div class="flex justify-between items-start mb-2">
                    <label class="font-medium text-gray-700">${policy.setting_key.replace(/_/g, ' ').toUpperCase()}</label>
                    <button onclick="expenseTracker.editPolicy('${policy.setting_key}')" 
                            class="text-blue-600 hover:text-blue-800 text-sm">
                        <i class="fas fa-edit"></i>
                    </button>
                </div>
                <input type="text" id="policy_${policy.setting_key}" value="${policy.setting_value}" 
                       class="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                       onchange="expenseTracker.updatePolicy('${policy.setting_key}', this.value)">
                <p class="text-xs text-gray-600 mt-1">${policy.description || ''}</p>
            </div>
        `).join('');
    }

    renderBudgetLimits() {
        const container = document.getElementById('budgetLimits');
        
        container.innerHTML = this.budgets.map(budget => `
            <div class="bg-gray-50 p-4 rounded-lg">
                <h5 class="font-medium text-gray-700 mb-3">${budget.category.toUpperCase()}</h5>
                <div class="grid grid-cols-1 gap-2">
                    <div>
                        <label class="text-xs text-gray-600">Monthly Limit</label>
                        <input type="number" step="0.01" value="${budget.monthly_limit}" 
                               class="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                               onchange="expenseTracker.updateBudget(${budget.id}, 'monthly_limit', this.value)">
                    </div>
                    <div>
                        <label class="text-xs text-gray-600">Daily Limit</label>
                        <input type="number" step="0.01" value="${budget.daily_limit || ''}" 
                               class="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                               onchange="expenseTracker.updateBudget(${budget.id}, 'daily_limit', this.value)">
                    </div>
                    <div>
                        <label class="text-xs text-gray-600">Approval Threshold</label>
                        <input type="number" step="0.01" value="${budget.requires_approval_over || ''}" 
                               class="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                               onchange="expenseTracker.updateBudget(${budget.id}, 'requires_approval_over', this.value)">
                    </div>
                </div>
            </div>
        `).join('');
    }

    async updatePolicy(key, value) {
        try {
            const response = await fetch(`${this.API_BASE}/policies/${key}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${this.token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ 
                    setting_value: value,
                    description: this.policies.find(p => p.setting_key === key)?.description || ''
                })
            });

            if (response.ok) {
                this.showNotification('Policy updated successfully!', 'success');
                await this.loadPolicies();
            } else {
                const data = await response.json();
                this.showNotification(data.error || 'Failed to update policy', 'error');
            }
        } catch (error) {
            console.error('Error updating policy:', error);
            this.showNotification('Network error. Please try again.', 'error');
        }
    }

    async updateBudget(budgetId, field, value) {
        const budget = this.budgets.find(b => b.id === budgetId);
        if (!budget) return;

        const updatedBudget = { ...budget };
        updatedBudget[field] = value ? parseFloat(value) : null;

        try {
            const response = await fetch(`${this.API_BASE}/budgets/${budgetId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${this.token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    category: updatedBudget.category,
                    monthly_limit: updatedBudget.monthly_limit,
                    daily_limit: updatedBudget.daily_limit,
                    requires_approval_over: updatedBudget.requires_approval_over,
                    department: updatedBudget.department
                })
            });

            if (response.ok) {
                this.showNotification('Budget updated successfully!', 'success');
                await this.loadBudgets();
            } else {
                const data = await response.json();
                this.showNotification(data.error || 'Failed to update budget', 'error');
            }
        } catch (error) {
            console.error('Error updating budget:', error);
            this.showNotification('Network error. Please try again.', 'error');
        }
    }

    updateUI() {
        this.updateCharts();
    }

    updateCharts() {
        this.createCategoryChart();
        this.createMonthlyChart();
    }

    createBudgetChart() {
        if (this.charts.budgetChart) {
            this.charts.budgetChart.destroy();
        }

        const ctx = document.getElementById('budgetChart').getContext('2d');
        
        // Calculate current month spending by category
        const currentMonth = new Date().getMonth();
        const currentYear = new Date().getFullYear();
        const categorySpending = {};
        
        this.expenses
            .filter(e => {
                const expenseDate = new Date(e.date);
                return expenseDate.getMonth() === currentMonth && 
                       expenseDate.getFullYear() === currentYear &&
                       e.status === 'approved';
            })
            .forEach(expense => {
                categorySpending[expense.category] = (categorySpending[expense.category] || 0) + parseFloat(expense.amount);
            });

        const categories = this.budgets.map(b => b.category);
        const spentAmounts = categories.map(cat => categorySpending[cat] || 0);
        const budgetAmounts = categories.map(cat => {
            const budget = this.budgets.find(b => b.category === cat);
            return budget ? budget.monthly_limit : 0;
        });

        this.charts.budgetChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: categories.map(cat => cat.charAt(0).toUpperCase() + cat.slice(1)),
                datasets: [{
                    label: 'Spent',
                    data: spentAmounts,
                    backgroundColor: 'rgba(59, 130, 246, 0.5)',
                    borderColor: 'rgba(59, 130, 246, 1)',
                    borderWidth: 1
                }, {
                    label: 'Budget',
                    data: budgetAmounts,
                    backgroundColor: 'rgba(229, 231, 235, 0.5)',
                    borderColor: 'rgba(156, 163, 175, 1)',
                    borderWidth: 1
                }]
            },
            options: {
                responsive: true,
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            callback: function(value) {
                                return '$' + value;
                            }
                        }
                    }
                },
                plugins: {
                    legend: {
                        position: 'top',
                    },
                    title: {
                        display: true,
                        text: 'Budget vs Spending (This Month)'
                    }
                }
            }
        });
    }

    createCategoryChart() {
        if (this.charts.categoryChart) {
            this.charts.categoryChart.destroy();
        }

        const ctx = document.getElementById('categoryChart').getContext('2d');
        
        // Calculate category totals
        const categoryTotals = {};
        this.expenses
            .filter(e => e.status === 'approved')
            .forEach(expense => {
                categoryTotals[expense.category] = (categoryTotals[expense.category] || 0) + parseFloat(expense.amount);
            });

        const labels = Object.keys(categoryTotals);
        const data = Object.values(categoryTotals);
        const colors = [
            'rgba(59, 130, 246, 0.8)',   // blue
            'rgba(249, 115, 22, 0.8)',   // orange
            'rgba(139, 92, 246, 0.8)',   // purple
            'rgba(99, 102, 241, 0.8)',   // indigo
            'rgba(156, 163, 175, 0.8)'   // gray
        ];

        this.charts.categoryChart = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: labels.map(label => label.charAt(0).toUpperCase() + label.slice(1)),
                datasets: [{
                    data: data,
                    backgroundColor: colors.slice(0, labels.length),
                    borderWidth: 2,
                    borderColor: '#ffffff'
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: {
                        position: 'bottom',
                    },
                    title: {
                        display: true,
                        text: 'Expenses by Category'
                    }
                }
            }
        });
    }

    createMonthlyChart() {
        if (this.charts.monthlyChart) {
            this.charts.monthlyChart.destroy();
        }

        const ctx = document.getElementById('monthlyChart').getContext('2d');
        
        // Get last 6 months of data
        const monthlyData = this.getMonthlyExpenseData();
        
        this.charts.monthlyChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: monthlyData.labels,
                datasets: [{
                    label: 'Monthly Expenses',
                    data: monthlyData.amounts,
                    fill: false,
                    borderColor: 'rgba(34, 197, 94, 1)',
                    backgroundColor: 'rgba(34, 197, 94, 0.1)',
                    tension: 0.1
                }]
            },
            options: {
                responsive: true,
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            callback: function(value) {
                                return '$' + value;
                            }
                        }
                    }
                },
                plugins: {
                    legend: {
                        display: false
                    },
                    title: {
                        display: true,
                        text: 'Expense Trends'
                    }
                }
            }
        });
    }

    getMonthlyExpenseData() {
        const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 
                           'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const currentDate = new Date();
        const monthlyData = { labels: [], amounts: [] };

        // Get last 6 months
        for (let i = 5; i >= 0; i--) {
            const date = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1);
            
            const monthTotal = this.expenses
                .filter(e => {
                    const expenseDate = new Date(e.date);
                    return expenseDate.getFullYear() === date.getFullYear() &&
                           expenseDate.getMonth() === date.getMonth() &&
                           e.status === 'approved';
                })
                .reduce((sum, e) => sum + parseFloat(e.amount), 0);

            monthlyData.labels.push(monthNames[date.getMonth()]);
            monthlyData.amounts.push(monthTotal);
        }

        return monthlyData;
    }

    exportToCSV() {
        const headers = ['Date', 'Description', 'Amount', 'Category', 'Status', 'Submitted By', 'Policy Violations'];
        const csvContent = [
            headers.join(','),
            ...this.expenses.map(expense => [
                expense.date,
                `"${expense.description}"`,
                expense.amount,
                expense.category,
                expense.status,
                `"${expense.submitted_by_username}"`,
                expense.policy_violations ? `"${expense.policy_violations.join('; ')}"` : ''
            ].join(','))
        ].join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `expenses_${new Date().toISOString().split('T')[0]}.csv`;
        link.click();
        window.URL.revokeObjectURL(url);
        
        this.showNotification('Expenses exported successfully!', 'success');
    }

    formatDate(dateString) {
        return new Date(dateString).toLocaleDateString();
    }

    formatStatus(status) {
        const statusMap = {
            'pending': 'Pending',
            'approved': 'Approved',
            'rejected': 'Rejected',
            'flagged': 'Flagged',
            'justification_requested': 'Justification Requested'
        };
        return statusMap[status] || status.charAt(0).toUpperCase() + status.slice(1);
    }

    showNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.className = `fixed top-4 right-4 p-4 rounded-lg shadow-lg z-50 transition-all duration-300 ${
            type === 'success' ? 'bg-green-500 text-white' :
            type === 'warning' ? 'bg-yellow-500 text-white' :
            type === 'error' ? 'bg-red-500 text-white' :
            'bg-blue-500 text-white'
        }`;
        notification.innerHTML = `
            <div class="flex items-center">
                <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'warning' ? 'exclamation-triangle' : type === 'error' ? 'times-circle' : 'info-circle'} mr-2"></i>
                ${message}
            </div>
        `;

        document.body.appendChild(notification);

        setTimeout(() => {
            notification.style.transform = 'translateX(100%)';
            setTimeout(() => {
                document.body.removeChild(notification);
            }, 300);
        }, 3000);
    }
}

// Initialize the application
console.log('App.js is loading...');
window.expenseTracker = null; // Make it globally accessible
document.addEventListener('DOMContentLoaded', () => {
    console.log('DOM Content Loaded, initializing app...');
    window.expenseTracker = new ExpenseTrackerApp();
    console.log('App initialized:', window.expenseTracker);
});
