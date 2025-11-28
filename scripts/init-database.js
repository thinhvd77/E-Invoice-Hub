/**
 * Database Initialization Script
 * Run: npm run init-db
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const bcrypt = require('bcrypt');

const config = {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT) || 5432,
    database: process.env.DB_NAME || 'e_invoice',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
};

async function initDatabase() {
    console.log('🚀 Starting database initialization...\n');

    // First connect without database to create it
    const adminPool = new Pool({
        ...config,
        database: 'postgres'
    });

    try {
        // Check if database exists
        const dbCheck = await adminPool.query(
            "SELECT 1 FROM pg_database WHERE datname = $1",
            [config.database]
        );

        if (dbCheck.rows.length === 0) {
            console.log(`📦 Creating database: ${config.database}`);
            await adminPool.query(`CREATE DATABASE ${config.database}`);
            console.log('✅ Database created\n');
        } else {
            console.log(`📦 Database ${config.database} already exists\n`);
        }

    } finally {
        await adminPool.end();
    }

    // Connect to the target database
    const pool = new Pool(config);

    try {
        // Read and execute schema
        console.log('📝 Creating tables...');
        const schemaPath = path.join(__dirname, '../database/schema.sql');
        const schema = fs.readFileSync(schemaPath, 'utf-8');

        await pool.query(schema);
        console.log('✅ Tables created\n');

        // Set default delete password
        const defaultPassword = process.env.DELETE_PASSWORD || 'admin123';
        const hash = await bcrypt.hash(defaultPassword, 10);

        await pool.query(`
            INSERT INTO system_config (key, value, description) 
            VALUES ('delete_password_hash', $1, 'Mật khẩu xóa hóa đơn (bcrypt hash)')
            ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = NOW()
        `, [hash]);

        console.log('🔐 Default delete password set');
        console.log(`   Password: ${defaultPassword}`);
        console.log('   ⚠️  Please change this password using: npm run set-password\n');

        console.log('═══════════════════════════════════════════════════════');
        console.log('✅ Database initialization completed successfully!');
        console.log('═══════════════════════════════════════════════════════\n');

    } catch (error) {
        console.error('❌ Error initializing database:', error.message);

        if (error.message.includes('already exists')) {
            console.log('\n💡 Tables may already exist. If you want to reset, drop the tables first.');
        }

        process.exit(1);
    } finally {
        await pool.end();
    }
}

initDatabase();
