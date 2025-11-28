# E-Invoice - Hệ thống Quản lý Hóa đơn Điện tử

Ứng dụng lưu trữ và quản lý hóa đơn điện tử Việt Nam cho mạng nội bộ.

## 📋 Tính năng

- ✅ Upload hóa đơn (file XML + PDF)
- ✅ Tự động parse thông tin từ file XML
- ✅ Lưu trữ file trên server local
- ✅ Tra cứu hóa đơn theo nhiều tiêu chí
- ✅ Tải file PDF/XML
- ✅ Cập nhật file hóa đơn
- ✅ Xóa hóa đơn (yêu cầu mật khẩu)
- ✅ Ghi log thao tác (IP, thời gian, user)
- ✅ Thống kê tổng quan

## 🔧 Yêu cầu hệ thống

- **Node.js** >= 16.x
- **PostgreSQL** >= 12.x
- **Nginx** (optional, cho production)
- **Windows Server** hoặc **Linux**

## 📁 Cấu trúc thư mục

```
E-Invoice/
├── database/
│   └── schema.sql          # Database schema
├── nginx/
│   └── e-invoice.conf      # Nginx configuration
├── public/
│   ├── index.html          # Frontend HTML
│   └── js/
│       └── app.js          # Frontend JavaScript
├── scripts/
│   ├── init-database.js    # Initialize database
│   └── set-delete-password.js  # Set delete password
├── src/
│   ├── config/
│   │   ├── index.js        # App configuration
│   │   └── database.js     # Database connection
│   ├── controllers/
│   │   └── invoiceController.js
│   ├── models/
│   │   ├── invoiceModel.js
│   │   └── authModel.js
│   ├── routes/
│   │   └── invoiceRoutes.js
│   ├── utils/
│   │   ├── xmlParser.js    # Parse XML invoice
│   │   └── fileHelper.js   # File operations
│   └── server.js           # Express server
├── uploads/                # Uploaded files (auto-created)
│   ├── xml/
│   └── pdf/
├── .env.example            # Environment template
├── package.json
└── README.md
```

## 🚀 Cài đặt

### 1. Clone hoặc copy project

```bash
cd /path/to/E-Invoice
```

### 2. Cài đặt dependencies

```bash
npm install
```

### 3. Cấu hình environment

```bash
# Copy file cấu hình mẫu
cp .env.example .env

# Chỉnh sửa file .env
nano .env  # hoặc notepad .env trên Windows
```

Cập nhật các thông số:

```env
# Server
PORT=3000
NODE_ENV=production

# Database
DB_HOST=localhost
DB_PORT=5432
DB_NAME=e_invoice
DB_USER=postgres
DB_PASSWORD=your_password_here

# File Storage
UPLOAD_DIR=./uploads
MAX_FILE_SIZE_MB=50

# Security
DELETE_PASSWORD=admin123
```

### 4. Khởi tạo Database

```bash
# Tạo database và tables
npm run init-db
```

### 5. Đổi mật khẩu xóa (khuyến nghị)

```bash
npm run set-password
```

### 6. Chạy ứng dụng

```bash
# Development
npm run dev

# Production
npm start
```

Truy cập: http://localhost:3000

## 🔧 Cấu hình Nginx (Production)

### Windows Server

1. Cài đặt Nginx cho Windows
2. Copy file `nginx/e-invoice.conf` vào `C:\nginx\conf\sites-enabled\`
3. Chỉnh sửa đường dẫn trong file config
4. Restart Nginx

### Linux

```bash
# Copy config
sudo cp nginx/e-invoice.conf /etc/nginx/sites-available/e-invoice
sudo ln -s /etc/nginx/sites-available/e-invoice /etc/nginx/sites-enabled/

# Test và restart
sudo nginx -t
sudo systemctl restart nginx
```

## 📚 API Endpoints

| Method | Endpoint | Mô tả |
|--------|----------|-------|
| POST | `/api/invoices/upload` | Upload hóa đơn mới (XML + PDF) |
| GET | `/api/invoices/search` | Tìm kiếm hóa đơn |
| GET | `/api/invoices/stats` | Thống kê |
| GET | `/api/invoices/:id` | Chi tiết hóa đơn |
| GET | `/api/invoices/:id/pdf` | Tải file PDF |
| GET | `/api/invoices/:id/xml` | Tải file XML |
| PUT | `/api/invoices/:id/files` | Cập nhật file |
| DELETE | `/api/invoices/:id` | Xóa hóa đơn (cần password) |
| GET | `/api/invoices/:id/logs` | Lịch sử thao tác |

### Ví dụ Search Parameters

```
GET /api/invoices/search?
    invoice_number=00000001&
    invoice_template=C25MHY&
    seller_tax_code=0202020202&
    buyer_tax_code=0404040404&
    buyer_name=NGÂN HÀNG&
    from_date=2025-01-01&
    to_date=2025-12-31&
    min_amount=1000000&
    max_amount=5000000&
    page=1&
    limit=20
```

## 🔒 Bảo mật

- Xóa hóa đơn yêu cầu mật khẩu
- Tất cả thao tác được ghi log (IP, thời gian, user)
- Soft delete - không xóa vĩnh viễn
- Rate limiting để chống spam

## 📝 Ghi chú

- Ứng dụng được thiết kế cho mạng nội bộ
- File được lưu trên local server
- Database dùng PostgreSQL để đảm bảo tính toàn vẹn dữ liệu
- Hỗ trợ định dạng XML hóa đơn điện tử theo chuẩn của Tổng cục Thuế Việt Nam

## 🐛 Troubleshooting

### Lỗi kết nối database
```
- Kiểm tra PostgreSQL đang chạy
- Kiểm tra thông tin kết nối trong .env
- Kiểm tra user có quyền truy cập database
```

### Lỗi upload file
```
- Kiểm tra kích thước file < MAX_FILE_SIZE_MB
- Kiểm tra định dạng file (XML, PDF)
- Kiểm tra quyền ghi thư mục uploads/
```

### Lỗi parse XML
```
- Kiểm tra file XML đúng định dạng hóa đơn điện tử VN
- Kiểm tra encoding UTF-8
```

## 📄 License

MIT License
