const express = require('express');
const multer = require('multer');
const router = express.Router();
const invoiceController = require('../controllers/invoiceController');
const config = require('../config');

// Configure multer for file upload
const storage = multer.memoryStorage();
const upload = multer({
    storage: storage,
    limits: {
        fileSize: config.maxFileSizeMB * 1024 * 1024 // Convert MB to bytes
    },
    fileFilter: (req, file, cb) => {
        const allowedTypes = ['.xml', '.pdf'];
        const ext = file.originalname.toLowerCase().slice(file.originalname.lastIndexOf('.'));
        if (allowedTypes.includes(ext)) {
            cb(null, true);
        } else {
            cb(new Error('Chỉ chấp nhận file XML và PDF'));
        }
    }
});

// File upload fields
const uploadFields = upload.fields([
    { name: 'xml', maxCount: 10 },
    { name: 'pdf', maxCount: 10 }
]);

// Routes

/**
 * @route   POST /api/invoices/upload
 * @desc    Upload new invoice (XML + PDF)
 */
router.post('/upload', uploadFields, invoiceController.uploadInvoice);

/**
 * @route   GET /api/invoices/search
 * @desc    Search invoices with filters
 * @query   invoice_number, invoice_template, seller_tax_code, buyer_tax_code, 
 *          buyer_name, seller_name, from_date, to_date, min_amount, max_amount,
 *          page, limit
 */
router.get('/search', invoiceController.searchInvoices);

/**
 * @route   GET /api/invoices/stats
 * @desc    Get invoice statistics
 */
router.get('/stats', invoiceController.getStatistics);

/**
 * @route   GET /api/invoices/:id
 * @desc    Get invoice details by ID
 */
router.get('/:id', invoiceController.getInvoice);

/**
 * @route   GET /api/invoices/:id/pdf
 * @desc    Download PDF file
 */
router.get('/:id/pdf', invoiceController.downloadPdf);

/**
 * @route   GET /api/invoices/:id/xml
 * @desc    Download XML file
 */
router.get('/:id/xml', invoiceController.downloadXml);

/**
 * @route   PUT /api/invoices/:id/files
 * @desc    Update invoice files (XML and/or PDF)
 */
router.put('/:id/files', uploadFields, invoiceController.updateFiles);

/**
 * @route   DELETE /api/invoices/:id
 * @desc    Delete invoice (requires password)
 * @body    { password: string }
 */
router.delete('/:id', invoiceController.deleteInvoice);

/**
 * @route   GET /api/invoices/:id/logs
 * @desc    Get invoice action logs
 */
router.get('/:id/logs', invoiceController.getInvoiceLogs);

module.exports = router;
