# PHẦN 1: HỆ THỐNG CLOUDDS (CLOUD DATA STORAGE)

## Giới thiệu tổng quan
- CloudDS (Cloud Data Storage) là hệ thống lưu trữ dữ liệu đám mây, cho phép người dùng quản lý thư mục, tải lên, tải xuống, khôi phục tệp từ thùng rác và theo dõi dung lượng lưu trữ thông qua giao diện web. Hệ thống được đóng gói và điều phối hoàn toàn bằng Docker Compose (compose.yaml, deploy/local/compose.yaml), kết hợp giữa Apache (máy chủ web/reverse proxy), Python Backend (quản lý API và nghiệp vụ), MySQL (lưu trữ dữ liệu có cấu trúc), và Garage (kho lưu trữ đối tượng tương thích chuẩn S3).
- Ngoài các tính năng lưu trữ cốt lõi, hệ thống còn hỗ trợ phân quyền người dùng/quản trị viên, quản lý hồ sơ cá nhân, theo dõi hạn mức dung lượng (quota), và tích hợp luồng mua gói dịch vụ, xuất hóa đơn, thanh toán trực tuyến qua cổng VNPay Sandbox.

## Giới thiệu về thành viên
|-----------------------------------------------------|
|  SST   |       MSSV      |        Họ và tên         |
|--------|-----------------|--------------------------|
|   1    |    2451012017   |      Phạm Minh Chấn      |
|   2    |    2451012116   |  Nguyễn Thị Huyền Trang  |  
|-----------------------------------------------------|

# PHẦN 2: CÀI ĐẶT LẦN ĐẦU

## Bước 1: Cài đặt phần mềm
Cài đặt các phần mềm sau:
    - Docker Desktop: https://www.docker.com/products/docker-desktop/
    - Ngrok: https://ngrok.com/download

## Bước 2: Tải và giải nén mã nguồn

## Bước 3. Cài Docker Desktop
Tải [Docker Desktop cho Windows](https://docs.docker.com/desktop/setup/install/windows-install/). Với máy dùng CPU Intel hoặc AMD 64-bit, chọn bản **x86_64 (AMD64)**. Cài đặt với WSL 2 và khởi động lại máy nếu được yêu cầu.

Mở Docker Desktop, chờ Docker Engine chạy rồi kiểm tra trong PowerShell.

```powershell/terminal
docker compose version
```

Dự án cần Docker Compose từ 2.20 trở lên.
## BƯỚC 4. Khởi động CloudDS
Tại thư mục gốc, chạy lệnh sau. Lần đầu có thể mất vài phút để tải các image.

```powershell/terminal
docker compose up -d --build --wait --wait-timeout 300
```

Mở `http://localhost:8080` và đăng ký tài khoản để thử lưu trữ. Tài khoản quản trị mặc định là `admin`, mật khẩu `admin`. **Đổi mật khẩu quản trị trước khi mở truy cập qua ngrok.**

Lần đầu chạy, dịch vụ `setup` tự tạo hai file sau:

| File                              | Công dụng                                                |
| --------------------------------- | -------------------------------------------------------- |
| `deploy/local/.env`               | Lưu khóa kết nối, cổng dịch vụ và cấu hình VNPay.        |
| `garage/config/garage.local.toml` | Cấu hình kho lưu trữ Garage. Giữ nguyên khi chạy cục bộ. |

## BƯỚC 5. Kiểm tra Garage và tải thử tệp
CloudDS tự khởi động Garage, tạo kho `cloudds-files` và cấp khóa truy cập cho backend. Không cần chạy Docker riêng trong thư mục `garage`.

```powershell/terminal
docker compose ps -a
docker compose exec garage /garage status
```

- Các dịch vụ `mysql`, `garage`, `backend` và `web` cần có trạng thái `healthy`. Dịch vụ `setup` hiện `Exited (0)` khi đã hoàn thành.
- Garage sẽ liệt kê máy chủ trong mục `HEALTHY NODES`.
- Trên website, mở **Tệp của tôi → Tải lên**, chọn một tệp nhỏ, tải lại trang rồi tải tệp xuống và mở thử.

Nếu gặp lỗi `port is already allocated`, chạy `docker ps` để xem container nào đang dùng cổng `8080` hoặc `3904`.

## BƯỚC 6. Thanh toán qua VNPay Sandbox (tùy chọn)

### Mở địa chỉ HTTPS bằng ngrok

Cài [ngrok cho Windows](https://ngrok.com/download/windows) và đăng nhập để lấy [Authtoken](https://dashboard.ngrok.com/get-started/your-authtoken). Mở **cửa sổ PowerShell thứ hai**. Thay `AUTHTOKEN_CUA_BAN` bằng token cá nhân. Lệnh đầu chỉ cần chạy khi thiết lập ngrok lần đầu.

```powershell/terminal
ngrok config add-authtoken "AUTHTOKEN_CUA_BAN"
ngrok http 8080
```

Giữ cửa sổ này mở!!!. Địa chỉ ở dòng **Forwarding** có thể dùng để truy cập website, có thể cho người mạng LAN truy cập luôn.
Lấy ví dụ địa chỉ ở dòng **Forwarding** của Ngrok: https://abc.ngrok-free.dev

### Kết nối CloudDS với VNPay
1. Tạo tài khoản VNPay Sandbox tại `https://pay.vnpaytest.vn/dev-registration`
VÍ DỤ ĐIỀN CÁC TRƯỜNG ĐĂNG KÝ


Tên Website / Thương hiệu        |  CloudDs
Địa chỉ Website                  |  Địa chỉ ở dòng **Forwarding** của Ngrok (https://abc.ngrok-free.dev)
Email đăng ký                    |  Email_Ca_Nhan@gmail.com
IPN URL                          |  [Địa chỉ ở dòng **Forwarding** của Ngrok](https://abc.ngrok-free.dev)/api/v1/payments/vnpay/ipn

sau khi tạo tài khoản và xác mình qua Email đăng ký thì nó sẽ gửi 1 mail chứa Thông tin cấu hình và Thẻ test để điền vào file .env ở bước tiếp theo

2. Mở `deploy/local/.env` bằng trình soạn thảo. Tìm và sửa ba dòng sau bằng mã và khóa VNPay Sandbox của nhóm. Giữ nguyên các dòng khác.

   ```.env
   CLOUDDS_VNPAY_TMN_CODE=MA_VNP(vnp_TmnCode)
   CLOUDDS_VNPAY_HASH_SECRET=KHOA_BI_MAT(vnp_HashSecret)
   CLOUDDS_VNPAY_RETURN_URL=https://abc.ngrok-free.dev/api/v1/payments/vnpay/return
   ```

3. Quay lại PowerShell ở thư mục gốc và áp dụng cấu hình mới.

   ```powershell/terminal
   docker compose --env-file .\deploy\local\.env up -d --wait --wait-timeout 300
   ```

### Thử thanh toán

Đăng nhập qua địa chỉ HTTPS của ngrok. Vào **Gói dịch vụ → Chọn gói → Thanh toán bằng VNPay Sandbox**. Chỉ dùng thẻ thử nghiệm. Sau khi hoàn tất, mở **Thanh toán** để kiểm tra trạng thái đơn, biên nhận và dung lượng mới.
*Thẻ thanh toán demo gửi qua mail, ví dụ trông như sau:
Thông tin thẻ thanh toán thử nghiệm:
        Ngân hàng	              NCB
        Số thẻ	                 9704198526191432198
        Tên chủ thẻ	           NGUYEN VAN A
        Ngày phát hành	        07/15
        Mật khẩu OTP	           123456

## Lưu ý

- VNPay Sandbox không sử dụng tiền thật.
- Không cần đăng ký lại VNPay khi đã có cấu hình chung.
- Không cần đăng ký lại Ngrok mỗi lần chạy.