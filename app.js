// Enterprise Expense Tracker - Main Application Logic
class ExpenseTracker {
    constructor() {
        this.expenses = JSON.parse(localStorage.getItem('expenses')) || [];
        this.currentUser = 'John Doe'; // In a real app, this would come from authentication
        this.budgetLimits = {
            travel: 2000,
            meals: 1000,
            office: 500,
            transport: 800,
            other: 300
        };
        
        this.initializeApp();
    }

    initializeApp() {
        this.setupEventListeners();
        this.setCurrentDate();
        this.renderExpenses();
        this.updateDashboardStats();
        this.initializeCharts();
    }

    setupEventListeners() {
        // Form submission
        document.getElementById('expenseForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.addExpense();
        });

        // Export functionality
        document.getElementById('exportBtn').addEventListener('click', () => {
            this.exportToCSV();
        });

        // Import functionality
        document.getElementById('importBtn').addEventListener('click', () => {
            document.getElementById('csvFileInput').click();
        });

        document.getElementById('csvFileInput').addEventListener('change', (e) => {
            this.importFromCSV(e.target.files[0]);
        });

        // Filters
        document.getElementById('statusFilter').addEventListener('change', () => {
            this.renderExpenses();
        });

        document.getElementById('categoryFilter').addEventListener('change', () => {
            this.renderExpenses();
        });

        // Modal controls
        document.getElementById('closeModal').addEventListener('click', () => {
            this.closeModal();
        });

        document.getElementById('approveBtn').addEventListener('click', () => {
            this.approveExpense();
        });

        document.getElementById('rejectBtn').addEventListener('click', () => {
            this.rejectExpense();
        });
    }

    setCurrentDate() {
        const today = new Date().toISOString().split('T')[0];
        document.getElementById('expenseDate').value = today;
    }

    addExpense() {
        const form = document.getElementById('expenseForm');
        const formData = new FormData(form);
        
        const expense = {
            id: Date.now().toString(),
            description: document.getElementById('description').value,
            amount: parseFloat(document.getElementById('amount').value),
            category: document.getElementById('category').value,
            date: document.getElementById('expenseDate').value,
            status: 'pending',
            submittedBy: this.currentUser,
            submittedAt: new Date().toISOString(),
            receiptFile: null // In a real app, you'd handle file upload
        };

        // Simple policy violation check
        const policyViolation = this.checkPolicyViolation(expense);
        if (policyViolation) {
            expense.policyViolation = policyViolation;
            expense.status = 'flagged';
        }

        this.expenses.unshift(expense);
        this.saveExpenses();
        
        // Reset form
        form.reset();
        this.setCurrentDate();
        
        // Update UI
        this.renderExpenses();
        this.updateDashboardStats();
        this.updateCharts();
        
        // Show success message
        this.showNotification('Expense added successfully!', 'success');
    }

    checkPolicyViolation(expense) {
        const violations = [];

        // Check daily meal limit ($75)
        if (expense.category === 'meals' && expense.amount > 75) {
            violations.push('Daily meal limit exceeded ($75)');
        }

        // Check travel expense threshold ($500 requires pre-approval)
        if (expense.category === 'travel' && expense.amount > 500) {
            violations.push('Travel expense over $500 requires pre-approval');
        }

        // Check weekend expenses (might be suspicious)
        const expenseDate = new Date(expense.date);
        const dayOfWeek = expenseDate.getDay();
        if ((dayOfWeek === 0 || dayOfWeek === 6) && expense.category !== 'travel') {
            violations.push('Weekend expense requires justification');
        }

        // Check duplicate expense (same amount, category, and date)
        const duplicate = this.expenses.find(e => 
            e.amount === expense.amount && 
            e.category === expense.category && 
            e.date === expense.date &&
            e.id !== expense.id
        );
        
        if (duplicate) {
            violations.push('Potential duplicate expense detected');
        }

        return violations.length > 0 ? violations : null;
    }

    renderExpenses() {
        const container = document.getElementById('expenseList');
        const statusFilter = document.getElementById('statusFilter').value;
        const categoryFilter = document.getElementById('categoryFilter').value;

        // Filter expenses
        let filteredExpenses = this.expenses;
        
        if (statusFilter) {
            filteredExpenses = filteredExpenses.filter(e => e.status === statusFilter);
        }
        
        if (categoryFilter) {
            filteredExpenses = filteredExpenses.filter(e => e.category === categoryFilter);
        }

        if (filteredExpenses.length === 0) {
            container.innerHTML = `
                <div class="p-8 text-center text-gray-500">
                    <i class="fas fa-inbox text-4xl mb-4"></i>
                    <p>No expenses found</p>
                </div>
            `;
            return;
        }

        container.innerHTML = filteredExpenses.map(expense => `
            <div class="expense-card p-6 hover:bg-gray-50 cursor-pointer" onclick="expenseTracker.showExpenseDetails('${expense.id}')">
                <div class="flex items-center justify-between">
                    <div class="flex-1">
                        <div class="flex items-center space-x-3 mb-2">
                            <h3 class="font-semibold text-gray-900">${expense.description}</h3>
                            <span class="status-${expense.status} px-2 py-1 text-xs font-medium rounded-full">
                                ${expense.status.charAt(0).toUpperCase() + expense.status.slice(1)}
                            </span>
                            <span class="category-${expense.category} px-2 py-1 text-xs font-medium rounded-full">
                                ${expense.category.charAt(0).toUpperCase() + expense.category.slice(1)}
                            </span>
                        </div>
                        <div class="flex items-center space-x-4 text-sm text-gray-600">
                            <span><i class="fas fa-calendar mr-1"></i>${this.formatDate(expense.date)}</span>
                            <span><i class="fas fa-user mr-1"></i>${expense.submittedBy}</span>
                            ${expense.policyViolation ? '<span class="text-red-600"><i class="fas fa-exclamation-triangle mr-1"></i>Policy Alert</span>' : ''}
                        </div>
                        ${expense.policyViolation ? `
                            <div class="mt-2 p-2 bg-red-50 border-l-4 border-red-400">
                                <div class="text-sm text-red-700">
                                    <strong>Policy Violations:</strong>
                                    <ul class="mt-1 ml-4 list-disc">
                                        ${expense.policyViolation.map(v => `<li>${v}</li>`).join('')}
                                    </ul>
                                </div>
                            </div>
                        ` : ''}
                    </div>
                    <div class="text-right">
                        <div class="text-2xl font-bold text-gray-900">$${expense.amount.toFixed(2)}</div>
                        ${expense.status === 'pending' ? `
                            <button onclick="event.stopPropagation(); expenseTracker.showApprovalModal('${expense.id}')" 
                                    class="mt-2 text-sm text-blue-600 hover:text-blue-800">
                                Review →
                            </button>
                        ` : ''}
                    </div>
                </div>
            </div>
        `).join('');
    }

    showExpenseDetails(expenseId) {
        const expense = this.expenses.find(e => e.id === expenseId);
        if (!expense) return;

        // In a real app, this would open a detailed view
        alert(`Expense Details:\n\nDescription: ${expense.description}\nAmount: $${expense.amount}\nCategory: ${expense.category}\nDate: ${expense.date}\nStatus: ${expense.status}`);
    }

    showApprovalModal(expenseId) {
        const expense = this.expenses.find(e => e.id === expenseId);
        if (!expense) return;

        this.currentExpenseId = expenseId;
        
        document.getElementById('modalExpenseDetails').innerHTML = `
            <div class="space-y-2">
                <p><strong>Description:</strong> ${expense.description}</p>
                <p><strong>Amount:</strong> $${expense.amount.toFixed(2)}</p>
                <p><strong>Category:</strong> ${expense.category}</p>
                <p><strong>Date:</strong> ${this.formatDate(expense.date)}</p>
                <p><strong>Submitted by:</strong> ${expense.submittedBy}</p>
                ${expense.policyViolation ? `
                    <div class="p-2 bg-red-50 border border-red-200 rounded">
                        <strong class="text-red-700">Policy Violations:</strong>
                        <ul class="mt-1 ml-4 list-disc text-red-600">
                            ${expense.policyViolation.map(v => `<li>${v}</li>`).join('')}
                        </ul>
                    </div>
                ` : ''}
            </div>
        `;
        
        document.getElementById('approvalModal').classList.remove('hidden');
    }

    closeModal() {
        document.getElementById('approvalModal').classList.add('hidden');
        this.currentExpenseId = null;
    }

    approveExpense() {
        if (!this.currentExpenseId) return;
        
        const expense = this.expenses.find(e => e.id === this.currentExpenseId);
        if (expense) {
            expense.status = 'approved';
            expense.approvedAt = new Date().toISOString();
            expense.approvedBy = this.currentUser; // In a real app, this would be the manager
            
            this.saveExpenses();
            this.renderExpenses();
            this.updateDashboardStats();
            this.updateCharts();
            this.closeModal();
            
            this.showNotification('Expense approved successfully!', 'success');
        }
    }

    rejectExpense() {
        if (!this.currentExpenseId) return;
        
        const expense = this.expenses.find(e => e.id === this.currentExpenseId);
        if (expense) {
            expense.status = 'rejected';
            expense.rejectedAt = new Date().toISOString();
            expense.rejectedBy = this.currentUser;
            
            this.saveExpenses();
            this.renderExpenses();
            this.updateDashboardStats();
            this.updateCharts();
            this.closeModal();
            
            this.showNotification('Expense rejected', 'warning');
        }
    }

    updateDashboardStats() {
        const totalExpenses = this.expenses
            .filter(e => e.status === 'approved')
            .reduce((sum, e) => sum + e.amount, 0);
        
        const pendingCount = this.expenses.filter(e => e.status === 'pending').length;
        const approvedCount = this.expenses.filter(e => e.status === 'approved').length;
        
        // Calculate this month's expenses
        const currentMonth = new Date().getMonth();
        const currentYear = new Date().getFullYear();
        const monthlyTotal = this.expenses
            .filter(e => {
                const expenseDate = new Date(e.date);
                return expenseDate.getMonth() === currentMonth && 
                       expenseDate.getFullYear() === currentYear &&
                       e.status === 'approved';
            })
            .reduce((sum, e) => sum + e.amount, 0);

        document.getElementById('totalExpenses').textContent = `$${totalExpenses.toFixed(2)}`;
        document.getElementById('pendingCount').textContent = pendingCount;
        document.getElementById('approvedCount').textContent = approvedCount;
        document.getElementById('monthlyTotal').textContent = `$${monthlyTotal.toFixed(2)}`;
    }

    initializeCharts() {
        this.createBudgetChart();
        this.createMonthlyChart();
        this.createCategoryChart();
    }

    updateCharts() {
        // Destroy existing charts if they exist
        if (this.budgetChart) this.budgetChart.destroy();
        if (this.monthlyChart) this.monthlyChart.destroy();
        if (this.categoryChart) this.categoryChart.destroy();
        
        // Recreate charts with updated data
        this.createBudgetChart();
        this.createMonthlyChart();
        this.createCategoryChart();
    }

    createBudgetChart() {
        const ctx = document.getElementById('budgetChart').getContext('2d');
        
        // Calculate spent amounts by category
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
                categorySpending[expense.category] = (categorySpending[expense.category] || 0) + expense.amount;
            });

        const categories = Object.keys(this.budgetLimits);
        const spentAmounts = categories.map(cat => categorySpending[cat] || 0);
        const budgetAmounts = categories.map(cat => this.budgetLimits[cat]);

        this.budgetChart = new Chart(ctx, {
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

    createMonthlyChart() {
        const ctx = document.getElementById('monthlyChart').getContext('2d');
        
        // Get last 6 months of data
        const monthlyData = this.getMonthlyExpenseData();
        
        this.monthlyChart = new Chart(ctx, {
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

    createCategoryChart() {
        const ctx = document.getElementById('categoryChart').getContext('2d');
        
        // Calculate category totals
        const categoryTotals = {};
        this.expenses
            .filter(e => e.status === 'approved')
            .forEach(expense => {
                categoryTotals[expense.category] = (categoryTotals[expense.category] || 0) + expense.amount;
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

        this.categoryChart = new Chart(ctx, {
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

    getMonthlyExpenseData() {
        const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 
                           'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const currentDate = new Date();
        const monthlyData = { labels: [], amounts: [] };

        // Get last 6 months
        for (let i = 5; i >= 0; i--) {
            const date = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1);
            const monthKey = `${date.getFullYear()}-${date.getMonth()}`;
            
            const monthTotal = this.expenses
                .filter(e => {
                    const expenseDate = new Date(e.date);
                    return expenseDate.getFullYear() === date.getFullYear() &&
                           expenseDate.getMonth() === date.getMonth() &&
                           e.status === 'approved';
                })
                .reduce((sum, e) => sum + e.amount, 0);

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
                `"${expense.submittedBy}"`,
                expense.policyViolation ? `"${expense.policyViolation.join('; ')}"` : ''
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

    importFromCSV(file) {
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const csv = e.target.result;
                const lines = csv.split('\n');
                const headers = lines[0].split(',').map(h => h.trim().replace(/"/g, ''));
                
                let importedCount = 0;
                let skippedCount = 0;

                for (let i = 1; i < lines.length; i++) {
                    const line = lines[i].trim();
                    if (!line) continue;

                    // Simple CSV parsing (handles basic quoted fields)
                    const values = this.parseCSVLine(line);
                    
                    if (values.length >= 6) {
                        const expense = {
                            id: Date.now().toString() + '_' + i,
                            date: values[0],
                            description: values[1].replace(/"/g, ''),
                            amount: parseFloat(values[2]),
                            category: values[3],
                            status: values[4] || 'pending',
                            submittedBy: values[5].replace(/"/g, ''),
                            submittedAt: new Date().toISOString(),
                            policyViolation: values[6] && values[6].trim() && values[6] !== '""' ? 
                                            [values[6].replace(/"/g, '')] : null
                        };

                        // Validate the expense data
                        if (this.validateImportedExpense(expense)) {
                            this.expenses.unshift(expense);
                            importedCount++;
                        } else {
                            skippedCount++;
                        }
                    }
                }

                this.saveExpenses();
                this.renderExpenses();
                this.updateDashboardStats();
                this.updateCharts();

                this.showNotification(
                    `Import completed! ${importedCount} expenses imported, ${skippedCount} skipped.`, 
                    'success'
                );

                // Clear the file input
                document.getElementById('csvFileInput').value = '';

            } catch (error) {
                console.error('Import error:', error);
                this.showNotification('Error importing CSV file. Please check the format.', 'error');
            }
        };

        reader.readAsText(file);
    }

    parseCSVLine(line) {
        const values = [];
        let current = '';
        let inQuotes = false;
        
        for (let i = 0; i < line.length; i++) {
            const char = line[i];
            
            if (char === '"') {
                inQuotes = !inQuotes;
            } else if (char === ',' && !inQuotes) {
                values.push(current);
                current = '';
            } else {
                current += char;
            }
        }
        
        values.push(current);
        return values;
    }

    validateImportedExpense(expense) {
        // Check required fields
        if (!expense.description || !expense.amount || !expense.category || !expense.date) {
            return false;
        }

        // Check if amount is valid
        if (isNaN(expense.amount) || expense.amount <= 0) {
            return false;
        }

        // Check if category is valid
        const validCategories = ['travel', 'meals', 'office', 'transport', 'other'];
        if (!validCategories.includes(expense.category)) {
            return false;
        }

        // Check date format
        const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
        if (!dateRegex.test(expense.date)) {
            return false;
        }

        return true;
    }

    formatDate(dateString) {
        return new Date(dateString).toLocaleDateString();
    }

    saveExpenses() {
        localStorage.setItem('expenses', JSON.stringify(this.expenses));
    }

    showNotification(message, type = 'info') {
        // Create notification element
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

        // Remove notification after 3 seconds
        setTimeout(() => {
            notification.style.transform = 'translateX(100%)';
            setTimeout(() => {
                document.body.removeChild(notification);
            }, 300);
        }, 3000);
    }

    // Demo data for testing
    loadDemoData() {
        const demoExpenses = [
            {
                id: '1',
                description: 'Client lunch at The Steakhouse',
                amount: 125.50,
                category: 'meals',
                date: '2025-08-05',
                status: 'pending',
                submittedBy: 'Alice Johnson',
                submittedAt: '2025-08-05T14:30:00Z'
            },
            {
                id: '2',
                description: 'Flight to New York for conference',
                amount: 650.00,
                category: 'travel',
                date: '2025-08-03',
                status: 'approved',
                submittedBy: 'Bob Smith',
                submittedAt: '2025-08-03T09:15:00Z',
                approvedAt: '2025-08-04T10:00:00Z',
                approvedBy: 'Manager'
            },
            {
                id: '3',
                description: 'Office supplies - printer paper',
                amount: 45.99,
                category: 'office',
                date: '2025-08-01',
                status: 'approved',
                submittedBy: 'Carol Davis',
                submittedAt: '2025-08-01T16:45:00Z'
            },
            {
                id: '4',
                description: 'Taxi to airport',
                amount: 35.00,
                category: 'transport',
                date: '2025-08-03',
                status: 'approved',
                submittedBy: 'Bob Smith',
                submittedAt: '2025-08-03T08:30:00Z'
            },
            {
                id: '5',
                description: 'Weekend dinner expense',
                amount: 89.75,
                category: 'meals',
                date: '2025-08-04',
                status: 'flagged',
                submittedBy: 'Dave Wilson',
                submittedAt: '2025-08-05T10:00:00Z',
                policyViolation: ['Weekend expense requires justification', 'Daily meal limit exceeded ($75)']
            }
        ];

        // Only load demo data if no expenses exist
        if (this.expenses.length === 0) {
            this.expenses = demoExpenses;
            this.saveExpenses();
            this.renderExpenses();
            this.updateDashboardStats();
            this.updateCharts();
        }
    }
}

// Initialize the application
let expenseTracker;
document.addEventListener('DOMContentLoaded', () => {
    expenseTracker = new ExpenseTracker();
    
    // Load demo data for demonstration
    expenseTracker.loadDemoData();
});
