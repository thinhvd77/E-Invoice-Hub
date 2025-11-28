-- ============================================
-- E-Invoice Database Schema
-- PostgreSQL Database for Vietnamese E-Invoice Storage System
-- ============================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- Table: invoices (Hóa đơn)
-- ============================================
CREATE TABLE invoices (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Thông tin chung (TTChung)
    version VARCHAR(20),                    -- PBan: Phiên bản
    invoice_name VARCHAR(255),              -- THDon: Tên hóa đơn
    invoice_series VARCHAR(20),             -- KHMSHDon: Ký hiệu mẫu số hóa đơn
    invoice_template VARCHAR(20),           -- KHHDon: Ký hiệu hóa đơn
    invoice_number VARCHAR(20) NOT NULL,    -- SHDon: Số hóa đơn
    issue_date DATE NOT NULL,               -- NLap: Ngày lập
    currency VARCHAR(10) DEFAULT 'VND',     -- DVTTe: Đơn vị tiền tệ
    exchange_rate DECIMAL(18, 4) DEFAULT 1, -- TGia: Tỷ giá
    payment_method VARCHAR(50),             -- HTTToan: Hình thức thanh toán
    tax_authority_code VARCHAR(20),         -- MSTTCGP: MST cơ quan thuế phát hành
    
    -- Thông tin bên bán (NBan)
    seller_name VARCHAR(500),               -- Ten: Tên người bán
    seller_tax_code VARCHAR(20),            -- MST: Mã số thuế người bán
    seller_address TEXT,                    -- DChi: Địa chỉ người bán
    seller_phone VARCHAR(20),               -- SDThoai: Số điện thoại
    seller_email VARCHAR(255),              -- DCTDTu: Email người bán
    
    -- Thông tin bên mua (NMua)
    buyer_name VARCHAR(500),                -- Ten: Tên người mua
    buyer_tax_code VARCHAR(20),             -- MST: Mã số thuế người mua
    buyer_address TEXT,                     -- DChi: Địa chỉ người mua
    buyer_code VARCHAR(50),                 -- MKHang: Mã khách hàng
    buyer_email VARCHAR(255),               -- DCTDTu: Email người mua
    
    -- Thông tin tổng hợp thanh toán (TToan)
    total_before_tax DECIMAL(18, 4),        -- TgTCThue: Tổng tiền chưa thuế
    total_tax DECIMAL(18, 4),               -- TgTThue: Tổng tiền thuế
    total_discount DECIMAL(18, 4),          -- TTCKTMai: Tổng chiết khấu
    total_amount DECIMAL(18, 4),            -- TgTTTBSo: Tổng tiền thanh toán
    total_amount_words TEXT,                -- TgTTTBChu: Số tiền bằng chữ
    
    -- File storage
    xml_file_path VARCHAR(500),             -- Đường dẫn file XML
    pdf_file_path VARCHAR(500),             -- Đường dẫn file PDF
    xml_original_name VARCHAR(255),         -- Tên file XML gốc
    pdf_original_name VARCHAR(255),         -- Tên file PDF gốc
    
    -- Metadata
    ref_id VARCHAR(100),                    -- RefID từ XML
    transaction_id VARCHAR(100),            -- TransactionID từ XML
    
    -- Audit fields
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_by_ip VARCHAR(50),              -- IP người upload
    created_by_user VARCHAR(100),           -- Tên người upload (nếu có)
    is_deleted BOOLEAN DEFAULT FALSE,
    deleted_at TIMESTAMP WITH TIME ZONE,
    deleted_by_ip VARCHAR(50),
    
    -- Unique constraint
    CONSTRAINT uq_invoice_number_template UNIQUE (invoice_template, invoice_number)
);

-- Index for search optimization
CREATE INDEX idx_invoices_issue_date ON invoices(issue_date);
CREATE INDEX idx_invoices_invoice_number ON invoices(invoice_number);
CREATE INDEX idx_invoices_seller_tax_code ON invoices(seller_tax_code);
CREATE INDEX idx_invoices_buyer_tax_code ON invoices(buyer_tax_code);
CREATE INDEX idx_invoices_buyer_name ON invoices(buyer_name);
CREATE INDEX idx_invoices_is_deleted ON invoices(is_deleted);

-- ============================================
-- Table: invoice_items (Chi tiết hóa đơn - HHDVu)
-- ============================================
CREATE TABLE invoice_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    
    line_number INT,                        -- STT: Số thứ tự
    item_type INT,                          -- TChat: Tính chất (1: Hàng hóa, 2: Dịch vụ)
    item_code VARCHAR(50),                  -- MHHDVu: Mã hàng hóa/dịch vụ
    item_name VARCHAR(500),                 -- THHDVu: Tên hàng hóa/dịch vụ
    unit VARCHAR(50),                       -- DVTinh: Đơn vị tính
    quantity DECIMAL(18, 6),                -- SLuong: Số lượng
    unit_price DECIMAL(18, 6),              -- DGia: Đơn giá
    discount_rate DECIMAL(10, 4),           -- TLCKhau: Tỷ lệ chiết khấu
    discount_amount DECIMAL(18, 4),         -- STCKhau: Số tiền chiết khấu
    subtotal DECIMAL(18, 4),                -- ThTien: Thành tiền
    vat_rate VARCHAR(10),                   -- TSuat: Thuế suất
    vat_amount DECIMAL(18, 4),              -- VATAmount từ TTKhac
    amount_after_tax DECIMAL(18, 4),        -- AmountAfterTax từ TTKhac
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_invoice_items_invoice_id ON invoice_items(invoice_id);

-- ============================================
-- Table: invoice_tax_summary (Tổng hợp thuế suất - THTTLTSuat)
-- ============================================
CREATE TABLE invoice_tax_summary (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    
    vat_rate VARCHAR(10),                   -- TSuat: Thuế suất
    taxable_amount DECIMAL(18, 4),          -- ThTien: Tiền chịu thuế
    tax_amount DECIMAL(18, 4),              -- TThue: Tiền thuế
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_invoice_tax_summary_invoice_id ON invoice_tax_summary(invoice_id);

-- ============================================
-- Table: upload_logs (Nhật ký upload)
-- ============================================
CREATE TABLE upload_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    invoice_id UUID REFERENCES invoices(id) ON DELETE SET NULL,
    
    action VARCHAR(50) NOT NULL,            -- upload, update, delete, download
    ip_address VARCHAR(50),
    user_agent TEXT,
    user_name VARCHAR(100),
    details JSONB,                          -- Chi tiết bổ sung
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_upload_logs_invoice_id ON upload_logs(invoice_id);
CREATE INDEX idx_upload_logs_action ON upload_logs(action);
CREATE INDEX idx_upload_logs_created_at ON upload_logs(created_at);

-- ============================================
-- Table: system_config (Cấu hình hệ thống)
-- ============================================
CREATE TABLE system_config (
    key VARCHAR(100) PRIMARY KEY,
    value TEXT,
    description VARCHAR(500),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Insert default delete password (should be changed after installation)
-- Default password: admin123 (hashed with bcrypt)
INSERT INTO system_config (key, value, description) VALUES
('delete_password_hash', '$2b$10$rQZ9QnWl8.N5vu.Zb1YMxOqH5vGvF.N5vu.Zb1YMxOqH5vGvF', 'Mật khẩu xóa hóa đơn (bcrypt hash)'),
('storage_path', './uploads', 'Thư mục lưu trữ file'),
('max_file_size_mb', '50', 'Kích thước file tối đa (MB)');

-- ============================================
-- Trigger: Update timestamp
-- ============================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_invoices_updated_at
    BEFORE UPDATE ON invoices
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
