# CloudDS – Cloud Data Storage

CloudDS quản lý tệp, thư mục và dung lượng theo tài khoản. Hệ thống dùng Apache, Flask, MySQL và Garage S3. Người dùng có thể nâng cấp gói qua VNPay Sandbox. Quản trị viên quản lý tài khoản, gói dịch vụ, giao dịch và doanh thu.

## Khởi chạy bằng Docker Compose

Mở Docker Desktop và chạy lệnh sau trong thư mục chứa `compose.yaml`.

```powershell
docker compose up -d --build --wait --wait-timeout 300
```

Mở [CloudDS](http://localhost:8080). Lần khởi động đầu tiên, dịch vụ `setup` tạo `deploy/local/.env` và `garage/config/garage.local.toml`. Trạng thái `Exited (0)` của `setup` nghĩa là đã khởi tạo thành công.

Tài khoản quản trị mặc định cho bản chạy cục bộ là `admin`, mật khẩu `admin`. Đổi mật khẩu trước khi mở truy cập qua ngrok.

## Cập nhật khi đã có dữ liệu

Giữ nguyên `deploy/local/.env` và `garage/config/garage.local.toml` của lần cài đặt trước. Khi chuyển thư mục dự án, sao chép hai tệp này vào đúng vị trí trước khi chạy. Giữ nguyên các Docker volume và tránh dùng `docker compose down -v` nếu còn cần dữ liệu.

```powershell
docker compose --env-file .\deploy\local\.env up -d --build --wait --wait-timeout 300
```

Không đưa tệp chứa mật khẩu và khóa truy cập lên Git.

## VNPay Sandbox

Với cổng mặc định, chạy `ngrok http 8080`. Dùng địa chỉ HTTPS do ngrok cấp thay cho `YOUR_NGROK_DOMAIN`. Cấu hình IPN trên VNPay tại `https://YOUR_NGROK_DOMAIN/api/v1/payments/vnpay/ipn`.

Điền các biến sau trong `deploy/local/.env`. Giữ nguyên các khóa đã tạo cho MySQL, Flask và Garage.

```dotenv
CLOUDDS_VNPAY_TMN_CODE=
CLOUDDS_VNPAY_HASH_SECRET=
CLOUDDS_VNPAY_PAYMENT_URL=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html
CLOUDDS_VNPAY_RETURN_URL=https://YOUR_NGROK_DOMAIN/api/v1/payments/vnpay/return
```

Chạy lại lệnh cập nhật có `--env-file`. Đăng nhập qua cùng địa chỉ HTTPS dùng để kiểm thử thanh toán.

## Kiểm tra và dừng

```powershell
docker compose ps -a
docker compose logs --tail 100 setup backend
docker compose stop
```

## Kiểm thử backend

Trong môi trường Python riêng tại thư mục `backend`, cài thư viện kiểm thử và chạy pytest.

```powershell
python -m pip install -r requirements-dev.txt
python -m pytest -q
```
