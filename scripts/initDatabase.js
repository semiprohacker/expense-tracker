const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcrypt');
const path = require('path');

// Create database connection
const dbPath = path.join(__dirname, '..', 'expense_tracker.db');
const db = new sqlite3.Database(dbPath);

console.log('🗄️  Initializing Expense Tracker Database...');

db.serialize(() => {
    // Drop existing tables (for fresh start)
    console.log('Dropping existing tables...');
    db.run('DROP TABLE IF EXISTS expenses');
    db.run('DROP TABLE IF EXISTS budget_limits');
    db.run('DROP TABLE IF EXISTS policy_settings');
    db.run('DROP TABLE IF EXISTS users');

    // Create users table
    console.log('Creating users table...');
    db.run(`CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT DEFAULT 'employee',
        department TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Create expenses table
    console.log('Creating expenses table...');
    db.run(`CREATE TABLE expenses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        description TEXT NOT NULL,
        amount DECIMAL(10,2) NOT NULL,
        category TEXT NOT NULL,
        date DATE NOT NULL,
        status TEXT DEFAULT 'pending',
        receipt_path TEXT,
        policy_violations TEXT,
        submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        approved_by INTEGER,
        approved_at DATETIME,
        rejection_reason TEXT,
        FOREIGN KEY (user_id) REFERENCES users (id),
        FOREIGN KEY (approved_by) REFERENCES users (id)
    )`);

    // Create policy settings table
    console.log('Creating policy_settings table...');
    db.run(`CREATE TABLE policy_settings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        setting_key TEXT UNIQUE NOT NULL,
        setting_value TEXT NOT NULL,
        description TEXT,
        updated_by INTEGER,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (updated_by) REFERENCES users (id)
    )`);

    // Create budget limits table
    console.log('Creating budget_limits table...');
    db.run(`CREATE TABLE budget_limits (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        category TEXT NOT NULL,
        monthly_limit DECIMAL(10,2) NOT NULL,
        daily_limit DECIMAL(10,2),
        requires_approval_over DECIMAL(10,2),
        department TEXT,
        created_by INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (created_by) REFERENCES users (id)
    )`);

    // Insert default users
    console.log('Creating default users...');
    const adminPassword = bcrypt.hashSync('admin123', 10);
    const employeePassword = bcrypt.hashSync('employee123', 10);
    const managerPassword = bcrypt.hashSync('manager123', 10);

    db.run(`INSERT INTO users (username, email, password_hash, role, department) 
            VALUES ('admin', 'admin@company.com', ?, 'admin', 'IT')`, [adminPassword]);
    
    db.run(`INSERT INTO users (username, email, password_hash, role, department) 
            VALUES ('john.doe', 'john.doe@company.com', ?, 'employee', 'Sales')`, [employeePassword]);
            
    db.run(`INSERT INTO users (username, email, password_hash, role, department) 
            VALUES ('manager', 'manager@company.com', ?, 'admin', 'Finance')`, [managerPassword]);

    // Insert default policy settings
    console.log('Setting up default policies...');
    const defaultPolicies = [
        ['daily_meal_limit', '75.00', 'Maximum amount for daily meal expenses'],
        ['travel_approval_threshold', '500.00', 'Travel expenses over this amount require pre-approval'],
        ['weekend_expense_allowed', 'false', 'Whether non-travel expenses are allowed on weekends'],
        ['duplicate_detection_enabled', 'true', 'Enable automatic duplicate expense detection'],
        ['receipt_required_over', '25.00', 'Receipts required for expenses over this amount'],
        ['auto_approve_under', '50.00', 'Auto-approve expenses under this amount for office supplies'],
        ['max_daily_office_supplies', '200.00', 'Maximum daily spending on office supplies'],
        ['international_travel_approval', '1000.00', 'International travel expenses over this amount need special approval'],
        ['entertainment_client_limit', '150.00', 'Maximum amount for client entertainment expenses'],
        ['gas_mileage_rate', '0.65', 'Rate per mile for gas reimbursement']
    ];

    const insertPolicy = db.prepare(`INSERT INTO policy_settings 
        (setting_key, setting_value, description) VALUES (?, ?, ?)`);
    
    defaultPolicies.forEach(policy => {
        insertPolicy.run(policy);
    });
    insertPolicy.finalize();

    // Insert default budget limits
    console.log('Setting up default budget limits...');
    const defaultBudgets = [
        ['travel', 2500.00, 200.00, 500.00, 'General'],
        ['meals', 1200.00, 75.00, 100.00, 'General'],
        ['office', 800.00, 200.00, 300.00, 'General'],
        ['transport', 1000.00, 50.00, 100.00, 'General'],
        ['other', 400.00, 50.00, 150.00, 'General']
    ];

    const insertBudget = db.prepare(`INSERT INTO budget_limits 
        (category, monthly_limit, daily_limit, requires_approval_over, department) VALUES (?, ?, ?, ?, ?)`);
    
    defaultBudgets.forEach(budget => {
        insertBudget.run(budget);
    });
    insertBudget.finalize();

    // Insert sample expenses for demonstration
    console.log('Adding sample expense data...');
    const sampleExpenses = [
        {
            user_id: 2, // john.doe
            description: 'Client lunch at The Steakhouse',
            amount: 125.50,
            category: 'meals',
            date: '2025-08-05',
            status: 'flagged',
            policy_violations: JSON.stringify(['Daily meal limit exceeded ($75)'])
        },
        {
            user_id: 2,
            description: 'Flight to New York for conference',
            amount: 650.00,
            category: 'travel',
            date: '2025-08-03',
            status: 'approved',
            approved_by: 1,
            approved_at: '2025-08-04 10:00:00',
            policy_violations: JSON.stringify(['Travel expense over $500 requires pre-approval'])
        },
        {
            user_id: 2,
            description: 'Office supplies - printer paper',
            amount: 45.99,
            category: 'office',
            date: '2025-08-01',
            status: 'approved',
            approved_by: 1,
            approved_at: '2025-08-02 09:00:00'
        },
        {
            user_id: 2,
            description: 'Taxi to airport',
            amount: 35.00,
            category: 'transport',
            date: '2025-08-03',
            status: 'approved',
            approved_by: 1,
            approved_at: '2025-08-04 10:00:00'
        },
        {
            user_id: 2,
            description: 'Weekend training materials',
            amount: 89.99,
            category: 'office',
            date: '2025-08-04', // Saturday
            status: 'flagged',
            policy_violations: JSON.stringify(['Weekend expense requires justification'])
        },
        {
            user_id: 3, // manager
            description: 'Team building lunch',
            amount: 156.80,
            category: 'meals',
            date: '2025-08-05',
            status: 'pending',
            policy_violations: JSON.stringify(['Daily meal limit exceeded ($75)'])
        },
        {
            user_id: 3,
            description: 'Software license renewal',
            amount: 299.99,
            category: 'office',
            date: '2025-08-02',
            status: 'approved',
            approved_by: 1,
            approved_at: '2025-08-03 14:00:00',
            policy_violations: JSON.stringify(['Office expense over daily limit'])
        },
        {
            user_id: 2,
            description: 'Hotel accommodation - NYC',
            amount: 289.00,
            category: 'travel',
            date: '2025-08-03',
            status: 'approved',
            approved_by: 1,
            approved_at: '2025-08-04 10:00:00'
        },
        {
            user_id: 3,
            description: 'Business dinner with clients',
            amount: 89.75,
            category: 'meals',
            date: '2025-08-02',
            status: 'approved',
            approved_by: 1,
            approved_at: '2025-08-03 11:00:00',
            policy_violations: JSON.stringify(['Daily meal limit exceeded ($75)'])
        },
        {
            user_id: 2,
            description: 'Conference registration fee',
            amount: 450.00,
            category: 'travel',
            date: '2025-07-28',
            status: 'approved',
            approved_by: 1,
            approved_at: '2025-07-29 16:00:00'
        }
    ];

    const insertExpense = db.prepare(`INSERT INTO expenses 
        (user_id, description, amount, category, date, status, policy_violations, approved_by, approved_at) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    
    sampleExpenses.forEach(expense => {
        insertExpense.run([
            expense.user_id,
            expense.description,
            expense.amount,
            expense.category,
            expense.date,
            expense.status,
            expense.policy_violations,
            expense.approved_by || null,
            expense.approved_at || null
        ]);
    });
    insertExpense.finalize();

    console.log('✅ Database initialization completed successfully!');
    console.log('\n📋 Summary:');
    console.log('   • 3 users created (admin, john.doe, manager)');
    console.log('   • 10 policy settings configured');
    console.log('   • 5 budget categories set up');
    console.log('   • 10 sample expenses added');
    console.log('\n🔐 Login Credentials:');
    console.log('   Admin: admin / admin123');
    console.log('   Employee: john.doe / employee123');
    console.log('   Manager: manager / manager123');
    console.log('\n🚀 Ready to start the server with: npm start');
});

db.close((err) => {
    if (err) {
        console.error('Error closing database:', err);
    } else {
        console.log('Database connection closed.');
    }
});
