/**
 * Set Delete Password Script
 * Run: npm run set-password
 */

require('dotenv').config();
const readline = require('readline');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const config = {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT) || 5432,
    database: process.env.DB_NAME || 'e_invoice',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
};

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function question(prompt) {
    return new Promise((resolve) => {
        rl.question(prompt, (answer) => {
            resolve(answer);
        });
    });
}

async function setPassword() {
    console.log('\n🔐 E-Invoice - Set Delete Password\n');
    console.log('═══════════════════════════════════════════════════════\n');

    try {
        const password = await question('Enter new delete password: ');

        if (!password || password.length < 6) {
            console.log('❌ Password must be at least 6 characters\n');
            rl.close();
            process.exit(1);
        }

        const confirmPassword = await question('Confirm password: ');

        if (password !== confirmPassword) {
            console.log('❌ Passwords do not match\n');
            rl.close();
            process.exit(1);
        }

        const pool = new Pool(config);

        const hash = await bcrypt.hash(password, 10);

        await pool.query(`
            INSERT INTO system_config (key, value, description) 
            VALUES ('delete_password_hash', $1, 'Mật khẩu xóa hóa đơn (bcrypt hash)')
            ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = NOW()
        `, [hash]);

        await pool.end();

        console.log('\n✅ Delete password updated successfully!\n');

    } catch (error) {
        console.error('❌ Error:', error.message);
        process.exit(1);
    } finally {
        rl.close();
    }
}

setPassword();
