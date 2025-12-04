# Hướng dẫn triển khai E-Invoice Hub trên Windows Server

> **Môi trường:** Windows Server, Offline (không có internet), Nginx, PM2  
> **IP Server:** 10.190.0.17

---

## 1. Chuẩn bị trước khi triển khai

### Yêu cầu phần mềm (cài đặt offline)
- Node.js (v18+)
- PostgreSQL (v14+)
- Nginx
- PM2 (`npm install -g pm2`)

### Chuẩn bị file từ máy có internet
1. Clone/download toàn bộ source code (bao gồm `node_modules`)
2. Nén thành file zip và copy sang server

---

## 2. Cài đặt PostgreSQL

1. Cài đặt PostgreSQL từ file installer offline
2. Tạo database:
```sql
CREATE DATABASE einvoice;
CREATE USER einvoice_user WITH PASSWORD 'your_password';
GRANT ALL PRIVILEGES ON DATABASE einvoice TO einvoice_user;
```

3. Khởi tạo database schema:
```cmd
cd C:\E-Invoice-Hub
node scripts\init-database.js
```

4. Đặt mật khẩu xóa hóa đơn:
```cmd
node scripts\set-delete-password.js
```

---

## 3. Cấu hình ứng dụng

### Tạo file `.env`
```env
# Server
PORT=3000
NODE_ENV=production

# Database
DB_HOST=localhost
DB_PORT=5432
DB_NAME=einvoice
DB_USER=einvoice_user
DB_PASSWORD=your_password

# Upload
MAX_FILE_SIZE_MB=10
UPLOAD_DIR=./uploads
```

---

## 4. Cấu hình Nginx

### File: `C:\nginx\conf\nginx.conf`

```nginx
worker_processes  1;

events {
    worker_connections  1024;
}

http {
    include       mime.types;
    default_type  application/octet-stream;
    sendfile      on;
    keepalive_timeout  65;
    client_max_body_size 50M;

    upstream einvoice_app {
        server 127.0.0.1:3000;
    }

    server {
        listen       80;
        server_name  10.190.0.17;

        location / {
            proxy_pass http://einvoice_app;
            proxy_http_version 1.1;
            proxy_set_header Upgrade $http_upgrade;
            proxy_set_header Connection 'upgrade';
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_cache_bypass $http_upgrade;
        }
    }
}
```

### Khởi động Nginx
```cmd
cd C:\nginx
start nginx
```

### Các lệnh quản lý Nginx
```cmd
nginx -s reload    # Reload cấu hình
nginx -s stop      # Dừng nginx
nginx -s quit      # Thoát nginx
```

---

## 5. Chạy ứng dụng với PM2

### Khởi động ứng dụng
```cmd
cd C:\E-Invoice-Hub
pm2 start src\server.js --name einvoice
```

### Lưu cấu hình PM2
```cmd
pm2 save
```

### Cấu hình PM2 tự động chạy khi khởi động Windows
```cmd
pm2-startup install
```

### Các lệnh quản lý PM2
```cmd
pm2 list              # Xem danh sách ứng dụng
pm2 logs einvoice     # Xem logs
pm2 restart einvoice  # Khởi động lại
pm2 stop einvoice     # Dừng ứng dụng
pm2 delete einvoice   # Xóa ứng dụng
pm2 monit             # Giám sát realtime
```

---

## 6. Cấu hình Windows Firewall

Mở port 80 cho phép truy cập từ mạng nội bộ:

```cmd
netsh advfirewall firewall add rule name="HTTP" dir=in action=allow protocol=tcp localport=80
```

---

## 7. Kiểm tra triển khai

1. Kiểm tra PM2:
```cmd
pm2 status
```

2. Kiểm tra Nginx:
```cmd
tasklist | findstr nginx
```

3. Truy cập ứng dụng:
```
http://10.190.0.17
```

---

## 8. Cấu trúc thư mục khuyến nghị

```
C:\E-Invoice-Hub\
├── node_modules\
├── public\
├── scripts\
├── src\
├── uploads\
├── .env
├── package.json
└── README.md

C:\nginx\
├── conf\
│   └── nginx.conf
├── logs\
└── nginx.exe
```

---

## 9. Xử lý sự cố

### Ứng dụng không chạy
```cmd
pm2 logs einvoice --lines 100
```

### Nginx báo lỗi
```cmd
nginx -t                    # Kiểm tra cấu hình
type C:\nginx\logs\error.log  # Xem log lỗi
```

### Không kết nối được database
- Kiểm tra PostgreSQL service đang chạy
- Kiểm tra thông tin kết nối trong file `.env`
- Kiểm tra firewall cho port 5432

### Không truy cập được từ máy khác
- Kiểm tra Windows Firewall đã mở port 80
- Kiểm tra IP server: `ipconfig`
- Ping từ máy client: `ping 10.190.0.17`

---

## 10. Backup dữ liệu

### Backup database
```cmd
pg_dump -U einvoice_user -d einvoice > backup_%date:~-4,4%%date:~-10,2%%date:~-7,2%.sql
```

### Backup uploads
```cmd
xcopy C:\E-Invoice-Hub\uploads D:\Backup\uploads /E /I /Y
```

---

**Lưu ý:** Thay đổi `your_password` thành mật khẩu thực tế khi triển khai.
