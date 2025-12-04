const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');

class InvoiceModel {
    /**
     * Create a new invoice with items and tax summary
     */
    async create(invoiceData, items, taxSummary, uploadInfo) {
        const client = await db.getClient();

        try {
            await client.query('BEGIN');

            // Insert invoice
            const invoiceQuery = `
                INSERT INTO invoices (
                    id, version, invoice_name, invoice_series, invoice_template, invoice_number,
                    issue_date, currency, exchange_rate, payment_method, tax_authority_code,
                    seller_name, seller_tax_code, seller_address, seller_phone, seller_email,
                    buyer_name, buyer_tax_code, buyer_address, buyer_code, buyer_email,
                    total_before_tax, total_tax, total_discount, total_amount, total_amount_words,
                    xml_file_path, pdf_file_path, xml_original_name, pdf_original_name,
                    ref_id, transaction_id, created_by_ip, created_by_user
                ) VALUES (
                    $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16,
                    $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30, $31, $32, $33, $34
                ) RETURNING *
            `;

            const invoiceId = uuidv4();
            const invoiceValues = [
                invoiceId,
                invoiceData.version,
                invoiceData.invoice_name,
                invoiceData.invoice_series,
                invoiceData.invoice_template,
                invoiceData.invoice_number,
                invoiceData.issue_date,
                invoiceData.currency,
                invoiceData.exchange_rate,
                invoiceData.payment_method,
                invoiceData.tax_authority_code,
                invoiceData.seller_name,
                invoiceData.seller_tax_code,
                invoiceData.seller_address,
                invoiceData.seller_phone,
                invoiceData.seller_email,
                invoiceData.buyer_name,
                invoiceData.buyer_tax_code,
                invoiceData.buyer_address,
                invoiceData.buyer_code,
                invoiceData.buyer_email,
                invoiceData.total_before_tax,
                invoiceData.total_tax,
                invoiceData.total_discount,
                invoiceData.total_amount,
                invoiceData.total_amount_words,
                uploadInfo.xmlFilePath,
                uploadInfo.pdfFilePath,
                uploadInfo.xmlOriginalName,
                uploadInfo.pdfOriginalName,
                invoiceData.ref_id,
                invoiceData.transaction_id,
                uploadInfo.ip,
                uploadInfo.userName
            ];

            const invoiceResult = await client.query(invoiceQuery, invoiceValues);

            // Insert items
            if (items && items.length > 0) {
                for (const item of items) {
                    const itemQuery = `
                        INSERT INTO invoice_items (
                            id, invoice_id, line_number, item_type, item_code, item_name,
                            unit, quantity, unit_price, discount_rate, discount_amount,
                            subtotal, vat_rate, vat_amount, amount_after_tax
                        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
                    `;
                    await client.query(itemQuery, [
                        uuidv4(), invoiceId, item.line_number, item.item_type, item.item_code,
                        item.item_name, item.unit, item.quantity, item.unit_price,
                        item.discount_rate, item.discount_amount, item.subtotal,
                        item.vat_rate, item.vat_amount, item.amount_after_tax
                    ]);
                }
            }

            // Insert tax summary
            if (taxSummary && taxSummary.length > 0) {
                for (const tax of taxSummary) {
                    const taxQuery = `
                        INSERT INTO invoice_tax_summary (id, invoice_id, vat_rate, taxable_amount, tax_amount)
                        VALUES ($1, $2, $3, $4, $5)
                    `;
                    await client.query(taxQuery, [
                        uuidv4(), invoiceId, tax.vat_rate, tax.taxable_amount, tax.tax_amount
                    ]);
                }
            }

            // Log upload action
            await this.logAction(client, invoiceId, 'upload', uploadInfo);

            await client.query('COMMIT');
            return invoiceResult.rows[0];

        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Find invoice by ID with items
     */
    async findById(id) {
        const invoiceQuery = `
            SELECT * FROM invoices WHERE id = $1 AND is_deleted = false
        `;
        const invoiceResult = await db.query(invoiceQuery, [id]);

        if (invoiceResult.rows.length === 0) {
            return null;
        }

        const invoice = invoiceResult.rows[0];

        // Get items
        const itemsQuery = `
            SELECT * FROM invoice_items WHERE invoice_id = $1 ORDER BY line_number
        `;
        const itemsResult = await db.query(itemsQuery, [id]);
        invoice.items = itemsResult.rows;

        // Get tax summary
        const taxQuery = `
            SELECT * FROM invoice_tax_summary WHERE invoice_id = $1
        `;
        const taxResult = await db.query(taxQuery, [id]);
        invoice.taxSummary = taxResult.rows;

        return invoice;
    }

    /**
     * Search invoices with filters and pagination
     */
    async search(filters = {}, page = 1, limit = 20) {
        let whereConditions = ['is_deleted = false'];
        let params = [];
        let paramIndex = 1;

        if (filters.invoice_number) {
            whereConditions.push(`invoice_number ILIKE $${paramIndex}`);
            params.push(`%${filters.invoice_number}%`);
            paramIndex++;
        }

        if (filters.invoice_template) {
            whereConditions.push(`invoice_template ILIKE $${paramIndex}`);
            params.push(`%${filters.invoice_template}%`);
            paramIndex++;
        }

        if (filters.seller_tax_code) {
            whereConditions.push(`seller_tax_code ILIKE $${paramIndex}`);
            params.push(`%${filters.seller_tax_code}%`);
            paramIndex++;
        }

        if (filters.buyer_tax_code) {
            whereConditions.push(`buyer_tax_code ILIKE $${paramIndex}`);
            params.push(`%${filters.buyer_tax_code}%`);
            paramIndex++;
        }

        if (filters.buyer_name) {
            whereConditions.push(`buyer_name ILIKE $${paramIndex}`);
            params.push(`%${filters.buyer_name}%`);
            paramIndex++;
        }

        if (filters.seller_name) {
            whereConditions.push(`seller_name ILIKE $${paramIndex}`);
            params.push(`%${filters.seller_name}%`);
            paramIndex++;
        }

        if (filters.issue_date) {
            whereConditions.push(`DATE(issue_date) = $${paramIndex}`);
            params.push(filters.issue_date);
            paramIndex++;
        }

        if (filters.from_date) {
            whereConditions.push(`issue_date >= $${paramIndex}`);
            params.push(filters.from_date);
            paramIndex++;
        }

        if (filters.to_date) {
            whereConditions.push(`issue_date <= $${paramIndex}`);
            params.push(filters.to_date);
            paramIndex++;
        }

        if (filters.min_amount) {
            whereConditions.push(`total_amount >= $${paramIndex}`);
            params.push(parseFloat(filters.min_amount));
            paramIndex++;
        }

        if (filters.max_amount) {
            whereConditions.push(`total_amount <= $${paramIndex}`);
            params.push(parseFloat(filters.max_amount));
            paramIndex++;
        }

        const whereClause = whereConditions.join(' AND ');
        const offset = (page - 1) * limit;

        // Get total count
        const countQuery = `SELECT COUNT(*) as total FROM invoices WHERE ${whereClause}`;
        const countResult = await db.query(countQuery, params);
        const total = parseInt(countResult.rows[0].total);

        // Get invoices
        const dataQuery = `
            SELECT id, invoice_template, invoice_number, issue_date, 
                   seller_name, seller_tax_code, buyer_name, buyer_tax_code,
                   total_before_tax, total_tax, total_amount, currency,
                   payment_method, created_at, pdf_file_path
            FROM invoices 
            WHERE ${whereClause}
            ORDER BY issue_date DESC, created_at DESC
            LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
        `;
        params.push(limit, offset);
        const dataResult = await db.query(dataQuery, params);

        return {
            data: dataResult.rows,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        };
    }

    /**
     * Update invoice files
     */
    async updateFiles(id, uploadInfo, updateInfo) {
        const client = await db.getClient();

        try {
            await client.query('BEGIN');

            const updates = [];
            const params = [];
            let paramIndex = 1;

            if (uploadInfo.xmlFilePath) {
                updates.push(`xml_file_path = $${paramIndex}`);
                params.push(uploadInfo.xmlFilePath);
                paramIndex++;

                updates.push(`xml_original_name = $${paramIndex}`);
                params.push(uploadInfo.xmlOriginalName);
                paramIndex++;
            }

            if (uploadInfo.pdfFilePath) {
                updates.push(`pdf_file_path = $${paramIndex}`);
                params.push(uploadInfo.pdfFilePath);
                paramIndex++;

                updates.push(`pdf_original_name = $${paramIndex}`);
                params.push(uploadInfo.pdfOriginalName);
                paramIndex++;
            }

            if (updates.length === 0) {
                throw new Error('No files to update');
            }

            params.push(id);
            const query = `
                UPDATE invoices SET ${updates.join(', ')} 
                WHERE id = $${paramIndex} AND is_deleted = false
                RETURNING *
            `;

            const result = await client.query(query, params);

            if (result.rows.length === 0) {
                throw new Error('Invoice not found');
            }

            // Log update action
            await this.logAction(client, id, 'update', updateInfo);

            await client.query('COMMIT');
            return result.rows[0];

        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Soft delete invoice
     */
    async softDelete(id, deleteInfo) {
        const client = await db.getClient();

        try {
            await client.query('BEGIN');

            const query = `
                UPDATE invoices 
                SET is_deleted = true, deleted_at = NOW(), deleted_by_ip = $1
                WHERE id = $2 AND is_deleted = false
                RETURNING *
            `;

            const result = await client.query(query, [deleteInfo.ip, id]);

            if (result.rows.length === 0) {
                throw new Error('Invoice not found');
            }

            // Log delete action
            await this.logAction(client, id, 'delete', deleteInfo);

            await client.query('COMMIT');
            return result.rows[0];

        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Check if invoice exists by template and number
     */
    async existsByTemplateAndNumber(template, number) {
        const query = `
            SELECT id FROM invoices 
            WHERE invoice_template = $1 AND invoice_number = $2 AND is_deleted = false
        `;
        const result = await db.query(query, [template, number]);
        return result.rows.length > 0 ? result.rows[0].id : null;
    }

    /**
     * Log action
     */
    async logAction(client, invoiceId, action, info) {
        const query = `
            INSERT INTO upload_logs (id, invoice_id, action, ip_address, user_agent, user_name, details)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
        `;
        await client.query(query, [
            uuidv4(),
            invoiceId,
            action,
            info.ip,
            info.userAgent,
            info.userName,
            JSON.stringify(info.details || {})
        ]);
    }

    /**
     * Log download action
     */
    async logDownload(invoiceId, info) {
        const query = `
            INSERT INTO upload_logs (id, invoice_id, action, ip_address, user_agent, user_name, details)
            VALUES ($1, $2, 'download', $3, $4, $5, $6)
        `;
        await db.query(query, [
            uuidv4(),
            invoiceId,
            info.ip,
            info.userAgent,
            info.userName,
            JSON.stringify(info.details || {})
        ]);
    }

    /**
     * Get upload logs for an invoice
     */
    async getLogs(invoiceId) {
        const query = `
            SELECT * FROM upload_logs 
            WHERE invoice_id = $1 
            ORDER BY created_at DESC
        `;
        const result = await db.query(query, [invoiceId]);
        return result.rows;
    }

    /**
     * Get statistics
     */
    async getStatistics() {
        const query = `
            SELECT 
                COUNT(*) as total_invoices,
                SUM(total_amount) as total_amount,
                SUM(total_tax) as total_tax,
                COUNT(DISTINCT seller_tax_code) as total_sellers,
                COUNT(DISTINCT buyer_tax_code) as total_buyers
            FROM invoices
            WHERE is_deleted = false
        `;
        const result = await db.query(query);
        return result.rows[0];
    }
}

module.exports = new InvoiceModel();
