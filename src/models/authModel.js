const bcrypt = require('bcryptjs');
const db = require('../config/database');

class AuthModel {
    /**
     * Verify delete password
     */
    async verifyDeletePassword(password) {
        const query = `SELECT value FROM system_config WHERE key = 'delete_password_hash'`;
        const result = await db.query(query);

        if (result.rows.length === 0) {
            throw new Error('Delete password not configured');
        }

        const hash = result.rows[0].value;
        return await bcrypt.compare(password, hash);
    }

    /**
     * Set new delete password
     */
    async setDeletePassword(newPassword) {
        const hash = await bcrypt.hash(newPassword, 10);
        const query = `
            INSERT INTO system_config (key, value, description) 
            VALUES ('delete_password_hash', $1, 'Mật khẩu xóa hóa đơn (bcrypt hash)')
            ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = NOW()
        `;
        await db.query(query, [hash]);
        return true;
    }

    /**
     * Get system config
     */
    async getConfig(key) {
        const query = `SELECT value FROM system_config WHERE key = $1`;
        const result = await db.query(query, [key]);
        return result.rows.length > 0 ? result.rows[0].value : null;
    }
}

module.exports = new AuthModel();
