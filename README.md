# CloudDS - Cloud Data Storage

## 1. Giới thiệu

CloudDS là hệ thống lưu trữ và quản lý dữ liệu
trực tuyến, được xây dựng bằng Flask, MySQL
và Garage S3.

## 2. Chức năng

- Đăng ký, đăng nhập và đăng xuất.
- Quản lý thông tin tài khoản.
- Thay đổi mật khẩu và ảnh đại diện.
- Tạo và quản lý thư mục.
- Tải tệp lên và tải tệp xuống.
- Tìm kiếm tệp tin.
- Khôi phục và xóa vĩnh viễn tệp tin.
- Quản lý dung lượng lưu trữ.
- Nâng cấp gói dịch vụ.
- Thanh toán qua VNPay Sandbox.
- Quản lý đơn hàng và biên nhận.

## 3. Công nghệ sử dụng

- Frontend: HTML, CSS, JavaScript.
- Backend: Python, Flask.
- Database: MySQL 8.
- Object Storage: Garage S3.
- Payment Gateway: VNPay Sandbox.
- Docker Desktop.
- Ngrok.

## 4. Yêu cầu cài đặt

Cài đặt các phần mềm:

- Git
- Visual Studio Code
- Python 3.11 trở lên
- Docker Desktop
- MySQL Workbench
- Ngrok (nếu kiểm thử thanh toán)

## 5. Cài đặt Backend

Mở Terminal tại thư mục gốc dự án:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Tạo file cấu hình:

```powershell
Copy-Item .env.example .env
```

Tạo SECRET_KEY:

```powershell
python -c "import secrets; print(secrets.token_hex(32))"
```

Điền khóa vừa tạo vào file backend/.env.

## 6. Cài đặt MySQL

Khởi động Docker Desktop.

Nếu chưa có MySQL, tạo container mới:

```powershell
docker run -d --name cloudds_mysql -p 127.0.0.1:3307:3306 -e MYSQL_ROOT_PASSWORD=CHANGE_ME -e MYSQL_DATABASE=cloudds -v cloudds_mysql_data:/var/lib/mysql mysql:8.0
```

Thay CHANGE_ME bằng mật khẩu riêng.

Cấu hình backend/.env:

```env
DATABASE_URL=mysql+pymysql://root:CHANGE_ME@127.0.0.1:3307/cloudds
COOKIE_SECURE=false
SERVE_FRONTEND=true
```

Chạy migration và tạo các gói dịch vụ:

```powershell
flask --app wsgi db upgrade
flask --app wsgi seed-plans
```

Kiểm tra migration:

```powershell
flask --app wsgi db current
```

Không cần tạo các bảng thủ công.

## 7. Cài đặt Garage S3

Tại thư mục gốc dự án:

```powershell
Copy-Item garage/config/garage.local.toml.example garage/config/garage.local.toml
```

Tạo RPC Secret:

```powershell
python -c "import secrets; print(secrets.token_hex(32))"
```

Điền giá trị vừa tạo vào rpc_secret trong
garage/config/garage.local.toml.

Cấu hình Docker Compose tương ứng với phiên
bản Garage được sử dụng.

Khởi tạo node, layout, bucket cloudds-files
và API key có quyền đọc, ghi, quản lý bucket.

Cấu hình backend/.env:

```env
GARAGE_ENDPOINT=http://127.0.0.1:3900
GARAGE_REGION=garage
GARAGE_BUCKET=cloudds-files
GARAGE_ACCESS_KEY=
GARAGE_SECRET_KEY=
```

Điền Access Key và Secret Key của Garage
trên máy đang sử dụng.

## 8. Cấu hình VNPay Sandbox

Đăng ký tài khoản Merchant Test tại:

https://pay.vnpaytest.vn/dev-registration

Cài đặt Ngrok và cấu hình authtoken
theo hướng dẫn trên dashboard Ngrok.

Mở Terminal riêng:

```powershell
ngrok http 5000
```

Sử dụng địa chỉ HTTPS tại dòng Forwarding.

Cấu hình IPN URL:

https://YOUR_NGROK_DOMAIN/api/v1/payments/vnpay/ipn

Cập nhật backend/.env:

```env
VNPAY_TMN_CODE=
VNPAY_HASH_SECRET=
VNPAY_PAYMENT_URL=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html
VNPAY_RETURN_URL=https://YOUR_NGROK_DOMAIN/api/v1/payments/vnpay/return
```

Điền TMN Code và Hash Secret được VNPay cấp.

Thay YOUR_NGROK_DOMAIN bằng tên miền Ngrok
của máy đang chạy hệ thống.

VNPay Sandbox chỉ dùng để kiểm thử,
không thanh toán bằng tiền thật.

## 9. Khởi chạy hệ thống

Tại thư mục backend, kích hoạt môi trường ảo:

```powershell
.\.venv\Scripts\Activate.ps1
flask --app wsgi run --no-debug --port 5000
```

Truy cập website:

http://127.0.0.1:5000

Khi kiểm thử VNPay, truy cập website bằng
địa chỉ HTTPS của Ngrok ngay từ lúc đăng nhập.

Giữ Flask, Ngrok, MySQL và Garage hoạt động
trong suốt quá trình kiểm thử thanh toán.

## 10. Các gói dịch vụ

| Gói | Dung lượng | Giá |
|---|---|---|
| Free | 500 MB | Miễn phí |
| Basic | 2 GB | 10.000đ/30 ngày |
| VIP | 5 GB | 20.000đ/30 ngày |

## 11. Lưu ý bảo mật

Không đưa các file sau lên GitHub:

- backend/.env
- backend/.venv/
- garage/config/garage.local.toml
- File sao lưu chứa khóa bí mật.
- Dữ liệu cá nhân và thông tin thanh toán.

Mỗi thành viên cần cấu hình môi trường riêng.

Không sử dụng Flask development server
cho môi trường production.

## 12. Cập nhật code từ GitHub

```powershell
git pull
cd backend
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
flask --app wsgi db upgrade
```

Sau đó khởi động lại Flask.

## 13. Tài liệu bổ sung

Xem thư mục docs/ để biết thêm thông tin
về kiến trúc, API và cách triển khai hệ thống.