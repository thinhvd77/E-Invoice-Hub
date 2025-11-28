const express = require('express');
const cors = require('cors');
const path = require('path');
const config = require('./config');
const fileHelper = require('./utils/fileHelper');

// Import routes
const invoiceRoutes = require('./routes/invoiceRoutes');

const app = express();

// Ensure upload directories exist
fileHelper.ensureUploadDirs();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Simple rate limiting
const requestCounts = new Map();
app.use((req, res, next) => {
    const ip = req.headers['x-forwarded-for']?.split(',')[0] ||
        req.connection?.remoteAddress || 'unknown';
    const now = Date.now();
    const windowStart = now - config.rateLimit.windowMs;

    if (!requestCounts.has(ip)) {
        requestCounts.set(ip, []);
    }

    const requests = requestCounts.get(ip).filter(time => time > windowStart);

    if (requests.length >= config.rateLimit.maxRequests) {
        return res.status(429).json({
            success: false,
            message: 'Quá nhiều request. Vui lòng thử lại sau.'
        });
    }

    requests.push(now);
    requestCounts.set(ip, requests);

    next();
});

// Cleanup rate limit map every 5 minutes
setInterval(() => {
    const now = Date.now();
    const windowStart = now - config.rateLimit.windowMs;

    for (const [ip, requests] of requestCounts) {
        const validRequests = requests.filter(time => time > windowStart);
        if (validRequests.length === 0) {
            requestCounts.delete(ip);
        } else {
            requestCounts.set(ip, validRequests);
        }
    }
}, 5 * 60 * 1000);

// Request logging
app.use((req, res, next) => {
    const ip = req.headers['x-forwarded-for']?.split(',')[0] ||
        req.connection?.remoteAddress || 'unknown';
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url} - IP: ${ip}`);
    next();
});

// API Routes
app.use('/api/invoices', invoiceRoutes);

// Serve static files (frontend)
app.use(express.static(path.join(__dirname, '../public')));

// Health check
app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        message: 'E-Invoice API is running',
        timestamp: new Date().toISOString()
    });
});

// SPA fallback - serve index.html for all other routes
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error('Error:', err);

    if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
                success: false,
                message: `File quá lớn. Kích thước tối đa: ${config.maxFileSizeMB}MB`
            });
        }
    }

    res.status(500).json({
        success: false,
        message: err.message || 'Lỗi server'
    });
});

// Start server
const PORT = config.port;
app.listen(PORT, () => {
    console.log(`
╔══════════════════════════════════════════════════════════════╗
║                                                              ║
║   🧾 E-Invoice Management System                             ║
║                                                              ║
║   Server running on port: ${PORT}                               ║
║   Environment: ${config.nodeEnv.padEnd(20)}                          ║
║                                                              ║
║   API Endpoints:                                             ║
║   - POST   /api/invoices/upload     Upload invoice           ║
║   - GET    /api/invoices/search     Search invoices          ║
║   - GET    /api/invoices/:id        Get invoice details      ║
║   - GET    /api/invoices/:id/pdf    Download PDF             ║
║   - GET    /api/invoices/:id/xml    Download XML             ║
║   - PUT    /api/invoices/:id/files  Update files             ║
║   - DELETE /api/invoices/:id        Delete invoice           ║
║   - GET    /api/invoices/stats      Get statistics           ║
║                                                              ║
╚══════════════════════════════════════════════════════════════╝
    `);
});
