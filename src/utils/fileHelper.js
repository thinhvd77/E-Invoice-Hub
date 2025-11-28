const fs = require('fs');
const path = require('path');
const config = require('../config');

/**
 * Ensure upload directories exist
 */
function ensureUploadDirs() {
    const dirs = [
        config.uploadDir,
        path.join(config.uploadDir, 'xml'),
        path.join(config.uploadDir, 'pdf')
    ];

    dirs.forEach(dir => {
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
            console.log(`📁 Created directory: ${dir}`);
        }
    });
}

/**
 * Generate unique filename
 * @param {string} originalName - Original filename
 * @param {string} type - 'xml' or 'pdf'
 * @param {string} invoiceNumber - Invoice number for naming
 * @returns {Object} - { filename, filepath }
 */
function generateFilePath(originalName, type, invoiceNumber, invoiceTemplate) {
    const ext = path.extname(originalName).toLowerCase();
    const timestamp = Date.now();
    const sanitizedTemplate = (invoiceTemplate || 'unknown').replace(/[^a-zA-Z0-9]/g, '');
    const sanitizedNumber = (invoiceNumber || 'unknown').replace(/[^a-zA-Z0-9]/g, '');
    const filename = `${sanitizedTemplate}_${sanitizedNumber}_${timestamp}${ext}`;
    const filepath = path.join(config.uploadDir, type, filename);

    return { filename, filepath };
}

/**
 * Save uploaded file to disk
 * @param {Buffer} buffer - File buffer
 * @param {string} filepath - Destination path
 */
async function saveFile(buffer, filepath) {
    return new Promise((resolve, reject) => {
        fs.writeFile(filepath, buffer, (err) => {
            if (err) reject(err);
            else resolve(filepath);
        });
    });
}

/**
 * Delete file from disk
 * @param {string} filepath - File path to delete
 */
async function deleteFile(filepath) {
    return new Promise((resolve, reject) => {
        if (!filepath || !fs.existsSync(filepath)) {
            resolve(false);
            return;
        }
        fs.unlink(filepath, (err) => {
            if (err) reject(err);
            else resolve(true);
        });
    });
}

/**
 * Get file stream for download
 * @param {string} filepath - File path
 * @returns {fs.ReadStream}
 */
function getFileStream(filepath) {
    if (!fs.existsSync(filepath)) {
        throw new Error('File not found');
    }
    return fs.createReadStream(filepath);
}

/**
 * Check if file exists
 * @param {string} filepath - File path
 * @returns {boolean}
 */
function fileExists(filepath) {
    return fs.existsSync(filepath);
}

module.exports = {
    ensureUploadDirs,
    generateFilePath,
    saveFile,
    deleteFile,
    getFileStream,
    fileExists
};
