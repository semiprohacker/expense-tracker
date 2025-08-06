const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const Joi = require('joi');
const multer = require('multer');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-in-production';

// Database initialization
const db = new sqlite3.Database('./expense_tracker.db');

// Middleware
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc: [
                "'self'", 
                "'unsafe-inline'",
                "https://cdn.jsdelivr.net",
                "https://cdnjs.cloudflare.com"
            ],
            styleSrc: [
                "'self'", 
                "'unsafe-inline'",
                "https://cdn.jsdelivr.net",
                "https://cdnjs.cloudflare.com"
            ],
            fontSrc: [
                "'self'",
                "https://cdnjs.cloudflare.com"
            ],
            imgSrc: ["'self'", "data:", "https:"],
            connectSrc: ["'self'"]
        }
    }
}));
app.use(cors());
app.use(morgan('combined'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// Rate limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100 // limit each IP to 100 requests per windowMs
});
app.use('/api/', limiter);

// File upload configuration
const storage = multer.diskStorage({
    destination: './uploads/',
    filename: (req, file, cb) => {
        cb(null, Date.now() + '-' + file.originalname);
    }
});
const upload = multer({ storage });

// Initialize database tables
function initializeDatabase() {
    db.serialize(() => {
        // Users table
        db.run(`CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT DEFAULT 'employee',
            department TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`);

        // Expenses table
        db.run(`CREATE TABLE IF NOT EXISTS expenses (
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

        // Policy settings table
        db.run(`CREATE TABLE IF NOT EXISTS policy_settings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            setting_key TEXT UNIQUE NOT NULL,
            setting_value TEXT NOT NULL,
            description TEXT,
            updated_by INTEGER,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (updated_by) REFERENCES users (id)
        )`);

        // Budget limits table
        db.run(`CREATE TABLE IF NOT EXISTS budget_limits (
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

        // Insert default policy settings
        const defaultPolicies = [
            ['daily_meal_limit', '75.00', 'Maximum amount for daily meal expenses'],
            ['travel_approval_threshold', '500.00', 'Travel expenses over this amount require pre-approval'],
            ['weekend_expense_allowed', 'false', 'Whether non-travel expenses are allowed on weekends'],
            ['duplicate_detection_enabled', 'true', 'Enable automatic duplicate expense detection'],
            ['receipt_required_over', '25.00', 'Receipts required for expenses over this amount'],
            ['auto_approve_under', '50.00', 'Auto-approve expenses under this amount for office supplies']
        ];

        const insertPolicy = db.prepare(`INSERT OR IGNORE INTO policy_settings 
            (setting_key, setting_value, description) VALUES (?, ?, ?)`);
        
        defaultPolicies.forEach(policy => {
            insertPolicy.run(policy);
        });
        insertPolicy.finalize();

        // Insert default budget limits
        const defaultBudgets = [
            ['travel', 2000.00, 200.00, 500.00],
            ['meals', 1000.00, 75.00, 100.00],
            ['office', 500.00, 100.00, 200.00],
            ['transport', 800.00, 50.00, 100.00],
            ['other', 300.00, 50.00, 150.00]
        ];

        const insertBudget = db.prepare(`INSERT OR IGNORE INTO budget_limits 
            (category, monthly_limit, daily_limit, requires_approval_over) VALUES (?, ?, ?, ?)`);
        
        defaultBudgets.forEach(budget => {
            insertBudget.run(budget);
        });
        insertBudget.finalize();

        // Create default admin user
        const adminPassword = bcrypt.hashSync('admin123', 10);
        db.run(`INSERT OR IGNORE INTO users (username, email, password_hash, role) 
                VALUES ('admin', 'admin@company.com', ?, 'admin')`, [adminPassword]);
        
        // Create default employee user
        const employeePassword = bcrypt.hashSync('employee123', 10);
        db.run(`INSERT OR IGNORE INTO users (username, email, password_hash, role) 
                VALUES ('john.doe', 'john.doe@company.com', ?, 'employee')`, [employeePassword]);
    });
}

// Authentication middleware
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'Access token required' });
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ error: 'Invalid or expired token' });
        }
        req.user = user;
        next();
    });
};

// Admin middleware
const requireAdmin = (req, res, next) => {
    if (req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Admin access required' });
    }
    next();
};

// Validation schemas
const expenseSchema = Joi.object({
    description: Joi.string().required().max(255),
    amount: Joi.number().positive().required(),
    category: Joi.string().valid('travel', 'meals', 'office', 'transport', 'other').required(),
    date: Joi.date().required()
});

const policySchema = Joi.object({
    setting_key: Joi.string().required(),
    setting_value: Joi.string().required(),
    description: Joi.string().allow('')
});

const budgetSchema = Joi.object({
    category: Joi.string().valid('travel', 'meals', 'office', 'transport', 'other').required(),
    monthly_limit: Joi.number().positive().required(),
    daily_limit: Joi.number().positive().allow(null),
    requires_approval_over: Joi.number().positive().allow(null),
    department: Joi.string().allow(null)
});

// AUTH ROUTES
app.post('/api/auth/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        
        db.get('SELECT * FROM users WHERE username = ?', [username], async (err, user) => {
            if (err) {
                return res.status(500).json({ error: 'Database error' });
            }
            
            if (!user || !await bcrypt.compare(password, user.password_hash)) {
                return res.status(401).json({ error: 'Invalid credentials' });
            }
            
            const token = jwt.sign(
                { userId: user.id, username: user.username, role: user.role },
                JWT_SECRET,
                { expiresIn: '8h' }
            );
            
            res.json({
                token,
                user: {
                    id: user.id,
                    username: user.username,
                    email: user.email,
                    role: user.role,
                    department: user.department
                }
            });
        });
    } catch (error) {
        res.status(500).json({ error: 'Server error' });
    }
});

app.post('/api/auth/register', async (req, res) => {
    try {
        const { username, email, password, department } = req.body;
        const passwordHash = await bcrypt.hash(password, 10);
        
        db.run(
            'INSERT INTO users (username, email, password_hash, department) VALUES (?, ?, ?, ?)',
            [username, email, passwordHash, department],
            function(err) {
                if (err) {
                    if (err.message.includes('UNIQUE constraint failed')) {
                        return res.status(400).json({ error: 'Username or email already exists' });
                    }
                    return res.status(500).json({ error: 'Database error' });
                }
                res.status(201).json({ message: 'User created successfully', userId: this.lastID });
            }
        );
    } catch (error) {
        res.status(500).json({ error: 'Server error' });
    }
});

// EXPENSE ROUTES
app.get('/api/expenses', authenticateToken, (req, res) => {
    const { status, category, startDate, endDate, userId } = req.query;
    let query = `SELECT e.*, u.username as submitted_by_username 
                 FROM expenses e 
                 JOIN users u ON e.user_id = u.id`;
    let params = [];
    let conditions = [];

    // Non-admin users can only see their own expenses
    if (req.user.role !== 'admin') {
        conditions.push('e.user_id = ?');
        params.push(req.user.userId);
    } else if (userId) {
        conditions.push('e.user_id = ?');
        params.push(userId);
    }

    if (status) {
        conditions.push('e.status = ?');
        params.push(status);
    }
    
    if (category) {
        conditions.push('e.category = ?');
        params.push(category);
    }
    
    if (startDate) {
        conditions.push('e.date >= ?');
        params.push(startDate);
    }
    
    if (endDate) {
        conditions.push('e.date <= ?');
        params.push(endDate);
    }

    if (conditions.length > 0) {
        query += ' WHERE ' + conditions.join(' AND ');
    }
    
    query += ' ORDER BY e.submitted_at DESC';

    db.all(query, params, (err, rows) => {
        if (err) {
            return res.status(500).json({ error: 'Database error' });
        }
        
        const expenses = rows.map(row => ({
            ...row,
            policy_violations: row.policy_violations ? JSON.parse(row.policy_violations) : null
        }));
        
        res.json(expenses);
    });
});

app.post('/api/expenses', authenticateToken, upload.single('receipt'), async (req, res) => {
    try {
        const { error } = expenseSchema.validate(req.body);
        if (error) {
            return res.status(400).json({ error: error.details[0].message });
        }

        const { description, amount, category, date } = req.body;
        const receiptPath = req.file ? req.file.path : null;
        
        // Check policy violations
        const violations = await checkPolicyViolations({
            userId: req.user.userId,
            amount: parseFloat(amount),
            category,
            date,
            description
        });

        const status = violations.length > 0 ? 'flagged' : 'pending';

        db.run(
            `INSERT INTO expenses (user_id, description, amount, category, date, receipt_path, policy_violations, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [req.user.userId, description, amount, category, date, receiptPath, 
             violations.length > 0 ? JSON.stringify(violations) : null, status],
            function(err) {
                if (err) {
                    return res.status(500).json({ error: 'Database error' });
                }
                res.status(201).json({ 
                    message: 'Expense created successfully', 
                    expenseId: this.lastID,
                    violations,
                    status
                });
            }
        );
    } catch (error) {
        res.status(500).json({ error: 'Server error' });
    }
});

app.put('/api/expenses/:id/approve', authenticateToken, requireAdmin, (req, res) => {
    const expenseId = req.params.id;
    
    db.run(
        'UPDATE expenses SET status = ?, approved_by = ?, approved_at = CURRENT_TIMESTAMP WHERE id = ?',
        ['approved', req.user.userId, expenseId],
        function(err) {
            if (err) {
                return res.status(500).json({ error: 'Database error' });
            }
            if (this.changes === 0) {
                return res.status(404).json({ error: 'Expense not found' });
            }
            res.json({ message: 'Expense approved successfully' });
        }
    );
});

app.put('/api/expenses/:id/reject', authenticateToken, requireAdmin, (req, res) => {
    const expenseId = req.params.id;
    const { reason } = req.body;
    
    db.run(
        'UPDATE expenses SET status = ?, approved_by = ?, approved_at = CURRENT_TIMESTAMP, rejection_reason = ? WHERE id = ?',
        ['rejected', req.user.userId, reason, expenseId],
        function(err) {
            if (err) {
                return res.status(500).json({ error: 'Database error' });
            }
            if (this.changes === 0) {
                return res.status(404).json({ error: 'Expense not found' });
            }
            res.json({ message: 'Expense rejected successfully' });
        }
    );
});

// Request justification from employee
app.put('/api/expenses/:id/request-justification', authenticateToken, requireAdmin, (req, res) => {
    const expenseId = req.params.id;
    const { message } = req.body;
    
    // Update expense status to indicate justification is requested
    db.run(
        'UPDATE expenses SET status = ?, rejection_reason = ? WHERE id = ?',
        ['justification_requested', `Justification requested: ${message}`, expenseId],
        function(err) {
            if (err) {
                return res.status(500).json({ error: 'Database error' });
            }
            if (this.changes === 0) {
                return res.status(404).json({ error: 'Expense not found' });
            }
            res.json({ message: 'Justification request sent successfully' });
        }
    );
});

// POLICY MANAGEMENT ROUTES
app.get('/api/policies', authenticateToken, (req, res) => {
    db.all('SELECT * FROM policy_settings ORDER BY setting_key', (err, rows) => {
        if (err) {
            return res.status(500).json({ error: 'Database error' });
        }
        res.json(rows);
    });
});

app.put('/api/policies/:key', authenticateToken, requireAdmin, (req, res) => {
    const { error } = policySchema.validate(req.body);
    if (error) {
        return res.status(400).json({ error: error.details[0].message });
    }

    const { setting_value, description } = req.body;
    const settingKey = req.params.key;

    db.run(
        'UPDATE policy_settings SET setting_value = ?, description = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP WHERE setting_key = ?',
        [setting_value, description, req.user.userId, settingKey],
        function(err) {
            if (err) {
                return res.status(500).json({ error: 'Database error' });
            }
            if (this.changes === 0) {
                return res.status(404).json({ error: 'Policy setting not found' });
            }
            res.json({ message: 'Policy updated successfully' });
        }
    );
});

app.post('/api/policies', authenticateToken, requireAdmin, (req, res) => {
    const { error } = policySchema.validate(req.body);
    if (error) {
        return res.status(400).json({ error: error.details[0].message });
    }

    const { setting_key, setting_value, description } = req.body;

    db.run(
        'INSERT INTO policy_settings (setting_key, setting_value, description, updated_by) VALUES (?, ?, ?, ?)',
        [setting_key, setting_value, description, req.user.userId],
        function(err) {
            if (err) {
                if (err.message.includes('UNIQUE constraint failed')) {
                    return res.status(400).json({ error: 'Policy setting already exists' });
                }
                return res.status(500).json({ error: 'Database error' });
            }
            res.status(201).json({ message: 'Policy created successfully', id: this.lastID });
        }
    );
});

// BUDGET MANAGEMENT ROUTES
app.get('/api/budgets', authenticateToken, (req, res) => {
    db.all('SELECT * FROM budget_limits ORDER BY category', (err, rows) => {
        if (err) {
            return res.status(500).json({ error: 'Database error' });
        }
        res.json(rows);
    });
});

app.put('/api/budgets/:id', authenticateToken, requireAdmin, (req, res) => {
    const { error } = budgetSchema.validate(req.body);
    if (error) {
        return res.status(400).json({ error: error.details[0].message });
    }

    const { monthly_limit, daily_limit, requires_approval_over, department } = req.body;
    const budgetId = req.params.id;

    db.run(
        'UPDATE budget_limits SET monthly_limit = ?, daily_limit = ?, requires_approval_over = ?, department = ? WHERE id = ?',
        [monthly_limit, daily_limit, requires_approval_over, department, budgetId],
        function(err) {
            if (err) {
                return res.status(500).json({ error: 'Database error' });
            }
            if (this.changes === 0) {
                return res.status(404).json({ error: 'Budget limit not found' });
            }
            res.json({ message: 'Budget limit updated successfully' });
        }
    );
});

// ANALYTICS ROUTES
app.get('/api/analytics/dashboard', authenticateToken, (req, res) => {
    const userId = req.user.role === 'admin' ? null : req.user.userId;
    const userCondition = userId ? 'WHERE user_id = ? AND' : 'WHERE';
    const params = userId ? [userId] : [];

    db.serialize(() => {
        const analytics = {};

        // Total expenses
        db.get(`SELECT SUM(amount) as total FROM expenses ${userCondition} status = 'approved'`, 
               params, (err, row) => {
            analytics.totalExpenses = row ? row.total || 0 : 0;
        });

        // Pending count
        db.get(`SELECT COUNT(*) as count FROM expenses ${userCondition} status = 'pending'`, 
               params, (err, row) => {
            analytics.pendingCount = row ? row.count : 0;
        });

        // Approved count
        db.get(`SELECT COUNT(*) as count FROM expenses ${userCondition} status = 'approved'`, 
               params, (err, row) => {
            analytics.approvedCount = row ? row.count : 0;
        });

        // This month's total
        db.get(`SELECT SUM(amount) as total FROM expenses ${userCondition} 
                status = 'approved' AND date >= date('now', 'start of month')`, 
               params, (err, row) => {
            analytics.monthlyTotal = row ? row.total || 0 : 0;
            res.json(analytics);
        });
    });
});

app.get('/api/analytics/categories', authenticateToken, (req, res) => {
    const userId = req.user.role === 'admin' ? null : req.user.userId;
    const userCondition = userId ? 'WHERE user_id = ? AND' : 'WHERE';
    const params = userId ? [userId] : [];

    db.all(`SELECT category, SUM(amount) as total FROM expenses 
            ${userCondition} status = 'approved' 
            GROUP BY category ORDER BY total DESC`, 
           params, (err, rows) => {
        if (err) {
            return res.status(500).json({ error: 'Database error' });
        }
        res.json(rows);
    });
});

// Policy violation checking function
async function checkPolicyViolations(expense) {
    return new Promise((resolve) => {
        const violations = [];
        
        db.serialize(() => {
            // Get all policy settings
            db.all('SELECT * FROM policy_settings', (err, policies) => {
                if (err) return resolve(violations);
                
                const policyMap = {};
                policies.forEach(policy => {
                    policyMap[policy.setting_key] = policy.setting_value;
                });

                // Check daily meal limit
                if (expense.category === 'meals' && 
                    expense.amount > parseFloat(policyMap.daily_meal_limit || 75)) {
                    violations.push(`Daily meal limit exceeded ($${policyMap.daily_meal_limit})`);
                }

                // Check travel approval threshold
                if (expense.category === 'travel' && 
                    expense.amount > parseFloat(policyMap.travel_approval_threshold || 500)) {
                    violations.push(`Travel expense over $${policyMap.travel_approval_threshold} requires pre-approval`);
                }

                // Check weekend expenses
                if (policyMap.weekend_expense_allowed === 'false') {
                    const expenseDate = new Date(expense.date);
                    const dayOfWeek = expenseDate.getDay();
                    if ((dayOfWeek === 0 || dayOfWeek === 6) && expense.category !== 'travel') {
                        violations.push('Weekend expense requires justification');
                    }
                }

                // Check for duplicates if enabled
                if (policyMap.duplicate_detection_enabled === 'true') {
                    db.get(
                        'SELECT id FROM expenses WHERE user_id = ? AND amount = ? AND category = ? AND date = ? AND id != ?',
                        [expense.userId, expense.amount, expense.category, expense.date, expense.id || 0],
                        (err, duplicate) => {
                            if (duplicate) {
                                violations.push('Potential duplicate expense detected');
                            }
                            resolve(violations);
                        }
                    );
                } else {
                    resolve(violations);
                }
            });
        });
    });
}

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));

// Catch-all handler for client-side routing
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: 'Something went wrong!' });
});

// Initialize database and start server
initializeDatabase();

app.listen(PORT, () => {
    console.log(`🚀 Expense Tracker Server running on port ${PORT}`);
    console.log(`📊 Dashboard: http://localhost:${PORT}`);
    console.log(`🔧 API: http://localhost:${PORT}/api`);
    console.log(`\n📝 Default login credentials:`);
    console.log(`   Admin: admin / admin123`);
    console.log(`   Employee: john.doe / employee123`);
});

module.exports = app;
