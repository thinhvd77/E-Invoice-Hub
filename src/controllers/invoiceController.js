const path = require('path');
const invoiceModel = require('../models/invoiceModel');
const authModel = require('../models/authModel');
const { parseInvoiceXml } = require('../utils/xmlParser');
const fileHelper = require('../utils/fileHelper');

/**
 * Get client IP address
 */
function getClientIp(req) {
    return req.headers['x-forwarded-for']?.split(',')[0] ||
        req.headers['x-real-ip'] ||
        req.connection?.remoteAddress ||
        req.socket?.remoteAddress ||
        'unknown';
}

/**
 * Upload new invoice (supports batch upload up to 10 invoices)
 */
async function uploadInvoice(req, res) {
    try {
        const files = req.files;

        if (!files || !files.xml || !files.pdf) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng upload cả file XML và PDF'
            });
        }

        const xmlFiles = files.xml;
        const pdfFiles = files.pdf;

        // Validate file counts match
        if (xmlFiles.length !== pdfFiles.length) {
            return res.status(400).json({
                success: false,
                message: `Số lượng file XML (${xmlFiles.length}) và PDF (${pdfFiles.length}) không khớp`
            });
        }

        // Validate max 10 files
        if (xmlFiles.length > 10) {
            return res.status(400).json({
                success: false,
                message: 'Tối đa 10 hóa đơn mỗi lần upload'
            });
        }

        const results = [];
        const errors = [];

        // Process each pair of files
        for (let i = 0; i < xmlFiles.length; i++) {
            const xmlFile = xmlFiles[i];
            const pdfFile = pdfFiles[i];

            try {
                // Validate file types
                if (!xmlFile.originalname.toLowerCase().endsWith('.xml')) {
                    errors.push(`File ${xmlFile.originalname} không phải file XML`);
                    continue;
                }

                if (!pdfFile.originalname.toLowerCase().endsWith('.pdf')) {
                    errors.push(`File ${pdfFile.originalname} không phải file PDF`);
                    continue;
                }

                // Parse XML
                const xmlContent = xmlFile.buffer.toString('utf-8');
                const { invoice, items, taxSummary } = await parseInvoiceXml(xmlContent);

                // Check if invoice already exists
                const existingId = await invoiceModel.existsByTemplateAndNumber(
                    invoice.invoice_template,
                    invoice.invoice_number
                );

                if (existingId) {
                    errors.push(`Hóa đơn ${invoice.invoice_template}-${invoice.invoice_number} đã tồn tại`);
                    continue;
                }

                // Generate file paths
                const xmlPath = fileHelper.generateFilePath(
                    xmlFile.originalname, 'xml',
                    invoice.invoice_number, invoice.invoice_template
                );
                const pdfPath = fileHelper.generateFilePath(
                    pdfFile.originalname, 'pdf',
                    invoice.invoice_number, invoice.invoice_template
                );

                // Save files
                await fileHelper.saveFile(xmlFile.buffer, xmlPath.filepath);
                await fileHelper.saveFile(pdfFile.buffer, pdfPath.filepath);

                // Prepare upload info
                const uploadInfo = {
                    xmlFilePath: xmlPath.filepath,
                    pdfFilePath: pdfPath.filepath,
                    xmlOriginalName: xmlFile.originalname,
                    pdfOriginalName: pdfFile.originalname,
                    ip: getClientIp(req),
                    userAgent: req.headers['user-agent'],
                    userName: req.body.userName || 'Anonymous',
                    details: {
                        xmlSize: xmlFile.size,
                        pdfSize: pdfFile.size
                    }
                };

                // Save to database
                const result = await invoiceModel.create(invoice, items, taxSummary, uploadInfo);

                results.push({
                    id: result.id,
                    invoice_template: result.invoice_template,
                    invoice_number: result.invoice_number,
                    issue_date: result.issue_date,
                    total_amount: result.total_amount
                });

            } catch (fileError) {
                errors.push(`Lỗi xử lý ${xmlFile.originalname}: ${fileError.message}`);
            }
        }

        // Determine response status
        if (results.length === 0 && errors.length > 0) {
            return res.status(400).json({
                success: false,
                message: errors.join('; '),
                errors
            });
        }

        res.status(201).json({
            success: true,
            message: results.length === 1 
                ? 'Upload hóa đơn thành công'
                : `Upload thành công ${results.length} hóa đơn` + (errors.length > 0 ? `, ${errors.length} lỗi` : ''),
            data: results,
            errors: errors.length > 0 ? errors : undefined
        });

    } catch (error) {
        console.error('Upload error:', error);
        res.status(500).json({
            success: false,
            message: 'Lỗi khi upload hóa đơn: ' + error.message
        });
    }
}

/**
 * Search invoices
 */
async function searchInvoices(req, res) {
    try {
        const {
            invoice_number,
            invoice_template,
            seller_tax_code,
            buyer_tax_code,
            buyer_name,
            seller_name,
            issue_date,
            from_date,
            to_date,
            min_amount,
            max_amount,
            page = 1,
            limit = 20
        } = req.query;

        const filters = {
            invoice_number,
            invoice_template,
            seller_tax_code,
            buyer_tax_code,
            buyer_name,
            seller_name,
            issue_date,
            from_date,
            to_date,
            min_amount,
            max_amount
        };

        // Remove empty filters
        Object.keys(filters).forEach(key => {
            if (!filters[key]) delete filters[key];
        });

        const result = await invoiceModel.search(
            filters,
            parseInt(page),
            Math.min(parseInt(limit), 100)
        );

        res.json({
            success: true,
            ...result
        });

    } catch (error) {
        console.error('Search error:', error);
        res.status(500).json({
            success: false,
            message: 'Lỗi khi tìm kiếm: ' + error.message
        });
    }
}

/**
 * Get invoice details
 */
async function getInvoice(req, res) {
    try {
        const { id } = req.params;
        const invoice = await invoiceModel.findById(id);

        if (!invoice) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy hóa đơn'
            });
        }

        res.json({
            success: true,
            data: invoice
        });

    } catch (error) {
        console.error('Get invoice error:', error);
        res.status(500).json({
            success: false,
            message: 'Lỗi khi lấy thông tin hóa đơn: ' + error.message
        });
    }
}

/**
 * Download PDF file
 */
async function downloadPdf(req, res) {
    try {
        const { id } = req.params;
        const invoice = await invoiceModel.findById(id);

        if (!invoice) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy hóa đơn'
            });
        }

        if (!invoice.pdf_file_path || !fileHelper.fileExists(invoice.pdf_file_path)) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy file PDF'
            });
        }

        // Log download
        await invoiceModel.logDownload(id, {
            ip: getClientIp(req),
            userAgent: req.headers['user-agent'],
            userName: req.query.userName || 'Anonymous',
            details: { fileType: 'pdf' }
        });

        const filename = invoice.pdf_original_name || `${invoice.invoice_template}_${invoice.invoice_number}.pdf`;
        res.setHeader('Content-Type', 'application/pdf');

        const disposition = req.query.inline === 'true' ? 'inline' : 'attachment';
        res.setHeader('Content-Disposition', `${disposition}; filename="${encodeURIComponent(filename)}"`);

        const stream = fileHelper.getFileStream(invoice.pdf_file_path);
        stream.pipe(res);

    } catch (error) {
        console.error('Download PDF error:', error);
        res.status(500).json({
            success: false,
            message: 'Lỗi khi tải file PDF: ' + error.message
        });
    }
}

/**
 * Download XML file
 */
async function downloadXml(req, res) {
    try {
        const { id } = req.params;
        const invoice = await invoiceModel.findById(id);

        if (!invoice) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy hóa đơn'
            });
        }

        if (!invoice.xml_file_path || !fileHelper.fileExists(invoice.xml_file_path)) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy file XML'
            });
        }

        // Log download
        await invoiceModel.logDownload(id, {
            ip: getClientIp(req),
            userAgent: req.headers['user-agent'],
            userName: req.query.userName || 'Anonymous',
            details: { fileType: 'xml' }
        });

        const filename = invoice.xml_original_name || `${invoice.invoice_template}_${invoice.invoice_number}.xml`;
        res.setHeader('Content-Type', 'application/xml');
        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);

        const stream = fileHelper.getFileStream(invoice.xml_file_path);
        stream.pipe(res);

    } catch (error) {
        console.error('Download XML error:', error);
        res.status(500).json({
            success: false,
            message: 'Lỗi khi tải file XML: ' + error.message
        });
    }
}

/**
 * Update invoice files
 */
async function updateFiles(req, res) {
    try {
        const { id } = req.params;
        const files = req.files;

        if (!files || (!files.xml && !files.pdf)) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng upload ít nhất một file (XML hoặc PDF)'
            });
        }

        const invoice = await invoiceModel.findById(id);
        if (!invoice) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy hóa đơn'
            });
        }

        const uploadInfo = {};
        const updateInfo = {
            ip: getClientIp(req),
            userAgent: req.headers['user-agent'],
            userName: req.body.userName || 'Anonymous',
            details: {}
        };

        // Update XML file
        if (files.xml && files.xml[0]) {
            const xmlFile = files.xml[0];
            const xmlPath = fileHelper.generateFilePath(
                xmlFile.originalname, 'xml',
                invoice.invoice_number, invoice.invoice_template
            );

            // Delete old file
            if (invoice.xml_file_path) {
                await fileHelper.deleteFile(invoice.xml_file_path).catch(() => { });
            }

            await fileHelper.saveFile(xmlFile.buffer, xmlPath.filepath);
            uploadInfo.xmlFilePath = xmlPath.filepath;
            uploadInfo.xmlOriginalName = xmlFile.originalname;
            updateInfo.details.xmlUpdated = true;
        }

        // Update PDF file
        if (files.pdf && files.pdf[0]) {
            const pdfFile = files.pdf[0];
            const pdfPath = fileHelper.generateFilePath(
                pdfFile.originalname, 'pdf',
                invoice.invoice_number, invoice.invoice_template
            );

            // Delete old file
            if (invoice.pdf_file_path) {
                await fileHelper.deleteFile(invoice.pdf_file_path).catch(() => { });
            }

            await fileHelper.saveFile(pdfFile.buffer, pdfPath.filepath);
            uploadInfo.pdfFilePath = pdfPath.filepath;
            uploadInfo.pdfOriginalName = pdfFile.originalname;
            updateInfo.details.pdfUpdated = true;
        }

        const result = await invoiceModel.updateFiles(id, uploadInfo, updateInfo);

        res.json({
            success: true,
            message: 'Cập nhật file thành công',
            data: {
                id: result.id,
                invoice_template: result.invoice_template,
                invoice_number: result.invoice_number
            }
        });

    } catch (error) {
        console.error('Update files error:', error);
        res.status(500).json({
            success: false,
            message: 'Lỗi khi cập nhật file: ' + error.message
        });
    }
}

/**
 * Delete invoice (requires password)
 */
async function deleteInvoice(req, res) {
    try {
        const { id } = req.params;
        const { password } = req.body;

        if (!password) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng nhập mật khẩu xóa'
            });
        }

        // Verify password
        const isValid = await authModel.verifyDeletePassword(password);
        if (!isValid) {
            return res.status(401).json({
                success: false,
                message: 'Mật khẩu không chính xác'
            });
        }

        const invoice = await invoiceModel.findById(id);
        if (!invoice) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy hóa đơn'
            });
        }

        const deleteInfo = {
            ip: getClientIp(req),
            userAgent: req.headers['user-agent'],
            userName: req.body.userName || 'Anonymous',
            details: {
                invoice_template: invoice.invoice_template,
                invoice_number: invoice.invoice_number
            }
        };

        // Soft delete
        await invoiceModel.softDelete(id, deleteInfo);

        // Note: We don't delete physical files in case of recovery needs
        // To fully delete files, uncomment below:
        // await fileHelper.deleteFile(invoice.xml_file_path).catch(() => {});
        // await fileHelper.deleteFile(invoice.pdf_file_path).catch(() => {});

        res.json({
            success: true,
            message: 'Xóa hóa đơn thành công'
        });

    } catch (error) {
        console.error('Delete invoice error:', error);
        res.status(500).json({
            success: false,
            message: 'Lỗi khi xóa hóa đơn: ' + error.message
        });
    }
}

/**
 * Get invoice logs
 */
async function getInvoiceLogs(req, res) {
    try {
        const { id } = req.params;
        const logs = await invoiceModel.getLogs(id);

        res.json({
            success: true,
            data: logs
        });

    } catch (error) {
        console.error('Get logs error:', error);
        res.status(500).json({
            success: false,
            message: 'Lỗi khi lấy nhật ký: ' + error.message
        });
    }
}

/**
 * Get statistics
 */
async function getStatistics(req, res) {
    try {
        const stats = await invoiceModel.getStatistics();

        res.json({
            success: true,
            data: stats
        });

    } catch (error) {
        console.error('Get statistics error:', error);
        res.status(500).json({
            success: false,
            message: 'Lỗi khi lấy thống kê: ' + error.message
        });
    }
}

module.exports = {
    uploadInvoice,
    searchInvoices,
    getInvoice,
    downloadPdf,
    downloadXml,
    updateFiles,
    deleteInvoice,
    getInvoiceLogs,
    getStatistics
};
