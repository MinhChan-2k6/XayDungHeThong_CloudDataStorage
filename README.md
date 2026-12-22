# PHẦN 1: CÀI ĐẶT LẦN ĐẦU

## Bước 1: Cài đặt phần mềm
Cài đặt các phần mềm sau:
    - Git: https://git-scm.com/downloads
    - Python 3.11 hoặc 3.12: https://www.python.org/downloads/
    - VS Code: https://code.visualstudio.com/
    - Docker Desktop: https://www.docker.com/products/docker-desktop/
    - MySQL Workbench: https://dev.mysql.com/downloads/workbench/
    - Ngrok: https://ngrok.com/download

Lưu ý:
    - Khi cài Python, chọn Add Python to PATH.
    - MySQL Workbench dùng để kiểm tra dữ liệu, không bắt buộc phải mở khi chạy website.
    - Ngrok cần thiết nếu muốn kiểm thử VNPay bằng đường dẫn công khai từ máy cá nhân.

## Bước 2: Tải mã nguồn từ github
Mở Temiral hoặc Poweshell để chạy lần lượt các lệnh sau:

    git clone -b main https://github.com/MinhChan-2k6/XayDungHeThong_CloudDataStorage.git

- Di chuyển vào thư mục dự án:
    cd XayDungHeThong_CloudDataStorage
- Mở dự án bằng VS Code
    code .
- Nếu lệnh code không hoạt động, mở VS code, chọn File > Open Folder và chọn thư mục dự án

## Bước 3: Khởi tạo MySQL bằng Docker
- Mở Docker Desktop và chờ Docker Engine hoạt động
- Mở Temiral trong VS Code
- Tạo container MySQL cho dự án như sau:
    docker run -d --name cloudds_mysql -p 127.0.0.1:3307:3306 -e MYSQL_ROOT_PASSWORD=MAT_KHAU_CUA_BAN -e MYSQL_DATABASE=cloudds -v cloudds_mysql_data:/var/lib/mysql mysql:8.0

    (Thay MAT_KHAU_CUA_BAN thành mật khẩu riêng của bạn)
- Kiểm tra container
    docker ps
- Nếu đã có  container cloudds_mysql thì không cần tạo lại, chỉ cần chạy:
    docker start cloudds_mysql
- Chờ MySQL khởi động hoàn tất

## Bước 4: Cài đặt garage
Garage được dùng để lưu trữ nội dung thực tée của các tệp được đăng tải lên web

- Mở thư mục garage trong dự ắn
- Chuẩn bị file cấu hình:
    garage/config/garage.local.toml
    garage/.env nếu compose.yaml yêu cầu.
- Sao chép file cấu hình nếu có
- Tạo RPC secret riêng cho máy bạnh
- Khởi động Garage theo cấu hình compose bằng cách chạy lần lượt các lệnh sau trong temiral:
    cd garage
    docker compose up -d
    docker compose ps
- Sau khi garage hoạt động, cần thực hiện:
    1. Khởi tạo node và storage layout.
    2. Tạo bucket cloudds-files.
    3. Tạo API key cloudds-app-key.
    4. Cấp quyền đọc, ghi và quản lý bucket cho key.
    5. Lấy Access Key và Secret Key.
- Không sử dụng khóa Garage của người khác nếu máy hoạt động độc lập

## Bước 5. Tạo môi trường Python

- Từ thư mục gốc dự án, chạy:
    cd backend
    py -m venv .venv
- Kích hoạt môi trường:
    .\.venv\Scripts\Activate.ps1
- Khi Terminal xuất hiện (.venv) là thành công.
- Cài đặt thư viện:
    python -m pip install -r requirements.txt
- Cài Pillow nếu chưa có trong requirements.txt:
    python -m pip install Pillow
(Pillow được sử dụng để xử lý ảnh đại diện.)

## Bước 6. Tạo file cấu hình backend
- Đảm bảo Terminal đang ở thư mục backend.
    Copy-Item .env.example .env
- Tạo SECRET_KEY riêng:
    python -c "import secrets; print(secrets.token_hex(32))"
- Sao chép kết quả vừa tạo.
- Mở file backend/.env và cấu hình:
    SECRET_KEY=CHUOI_SECRET_VUA_TAO
    DATABASE_URL=mysql+pymysql://root:MAT_KHAU_CUA_BAN@127.0.0.1:3307/cloudds

    COOKIE_SECURE=false
    SERVE_FRONTEND=true

    GARAGE_ENDPOINT=http://127.0.0.1:3900
    GARAGE_REGION=garage
    GARAGE_BUCKET=cloudds-files
    GARAGE_ACCESS_KEY=ACCESS_KEY_CUA_BAN
    GARAGE_SECRET_KEY=SECRET_KEY_GARAGE_CUA_BAN

    VNPAY_TMN_CODE=
    VNPAY_HASH_SECRET=
    VNPAY_PAYMENT_URL=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html
    VNPAY_RETURN_URL=
- Thay các giá trị minh họa bằng thông tin thực tế trên máy của bạn.
(Nếu Garage sử dụng port khác, cần sửa GARAGE_ENDPOINT tương ứng.)

## Bước 7. Khởi tạo cơ sở dữ liệu
- Trong thư mục backend, chạy:
    flask --app wsgi db upgrade
- Tạo dữ liệu các gói dịch vụ mặc định:
    flask --app wsgi seed-plans

## Bước 8. Khởi động website
- Chạy:
    flask --app wsgi run --no-debug --port 5000
- Khi Terminal xuất hiện:
    Running on http://127.0.0.1:5000
- Truy cập website:
    http://127.0.0.1:5000
- Đăng ký tài khoản CloudDS mới để sử dụng.
- Không tắt Terminal đang chạy Flask.


# PHẦN 2. CẤU HÌNH THANH TOÁN VNPAY
## Bước 1. Cài đặt và cấu hình Ngrok
- Tải Ngrok tại:
    https://ngrok.com/download
- Đăng ký hoặc đăng nhập tài khoản tại:
    https://dashboard.ngrok.com/
- Lấy Authtoken trong trang quản lý Ngrok.
- Mở Terminal mới và chạy:
    ngrok config add-authtoken TOKEN_CUA_BAN
(Chỉ cần thực hiện lệnh trên trong lần đầu tiên.)
- Đảm bảo Backend Flask đang chạy tại port 5000.
- Khởi động Ngrok:
    ngrok http 5000
- Khi Session Status hiển thị online, sao chép đường dẫn HTTPS tại dòng Forwarding.
(Không tắt Terminal đang chạy Ngrok.)

## Bước 2. Sử dụng thông tin VNPay có sẵn
- Nhóm đã đăng ký và thiết lập VNPay Sandbox.
    1. VNPAY_TMN_CODE: U6BJET6H
    2. VNPAY_HASH_SECRET: WWZWGRBDDGBYAVVSJPJDPOYRNNRHCBSN
    3. Thông tin thẻ thanh toán thử nghiệm:
        Ngân hàng	               NCB
        Số thẻ	                   9704198526191432198
        Tên chủ thẻ	               NGUYEN VAN A
        Ngày phát hành	           07/15
        Mật khẩu OTP	           123456

## Bước 3. Cấu hình VNPay trong Backend
- Mở file:
    backend/.env
- Tìm và cập nhật các thông tin sau:
    VNPAY_TMN_CODE= U6BJET6H
    VNPAY_HASH_SECRET= WWZWGRBDDGBYAVVSJPJDPOYRNNRHCBSN
    VNPAY_PAYMENT_URL=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html
    VNPAY_RETURN_URL=https://example.ngrok-free.dev/api/v1/payments/vnpay/return


Trong đó:

- VNPAY_TMN_CODE: Mã tích hợp VNPay của nhóm.
- VNPAY_HASH_SECRET: Khóa bí mật VNPay của nhóm.
- VNPAY_PAYMENT_URL: Đường dẫn thanh toán Sandbox.
- VNPAY_RETURN_URL: Đường dẫn trả người dùng về CloudDS.

## Bước 4. Kiểm tra Return URL và IPN URL
- Return URL:
    https://example.ngrok-free.dev/api/v1/payments/vnpay/return
- IPN URL:
    https://example.ngrok-free.dev/api/v1/payments/vnpay/ipn
- Return URL được cấu hình trong backend/.env.
- IPN URL cần được cập nhật trong cấu hình tích hợp VNPay Sandbox bởi thành viên phụ trách.
- Nếu sử dụng chung bộ thông tin VNPay, nên kiểm thử lần lượt trên từng máy để tránh kết quả thanh toán được gửi về sai máy.

## Bước 5. Khởi động lại Backend
- Sau khi cập nhật file .env, nhấn Ctrl + S.
- Quay lại Terminal đang chạy Flask.
- Nhấn Ctrl + C để dừng Backend.
- Khởi động lại:
    flask --app wsgi run --no-debug --port 5000
- Đảm bảo các thành phần đang hoạt động:
    MySQL.
    Garage S3.
    Backend Flask.
    Ngrok.

## Bước 6. Thực hiện thanh toán thử nghiệm

1. Mở trình duyệt.
2. Truy cập đường dẫn Ngrok.
3. Chọn Visit Site nếu xuất hiện.
4. Đăng ký hoặc đăng nhập tài khoản CloudDS.
5. Chọn mục Gói dịch vụ.
6. Chọn gói dung lượng muốn nâng cấp.
7. Chọn thanh toán qua VNPay.
8. Chọn phương thức thanh toán phù hợp với thẻ thử nghiệm.
9. Nhập thông tin thẻ do nhóm cung cấp.
10. Xác nhận thanh toán.
11. Quay lại website CloudDS.
12. Kiểm tra dung lượng và lịch sử giao dịch.

### Thông tin thẻ thanh toán thử nghiệm

| Thông tin       | Giá trị                        |
|-----------------|--------------------------------|
| Ngân hàng       | NCB                            |
| Số thẻ          | 9704198526191432198            |
| Tên chủ thẻ     | NGUYEN VAN A                   |
| Ngày phát hành  | 07/15                          |
| Mã OTP          | 123456                         |

(Không sử dụng thẻ ngân hàng thật.)

## Bước 7. Kiểm tra kết quả thanh toán

Sau khi thanh toán thành công, kiểm tra:

- Gói dịch vụ đã được nâng cấp.
- Dung lượng lưu trữ đã được cập nhật.
- Giao dịch xuất hiện trong lịch sử thanh toán.
- Hóa đơn được tạo thành công.

Có thể sử dụng MySQL Workbench để kiểm tra
dữ liệu bằng các câu lệnh sau:

    USE cloudds;

    SELECT * FROM orders;
    SELECT * FROM payments;
    SELECT * FROM subscriptions;
    SELECT * FROM invoices;


## Lưu ý

- VNPay Sandbox không sử dụng tiền thật.
- Không cần đăng ký lại VNPay khi đã có cấu hình chung.
- Không cần đăng ký lại Ngrok mỗi lần chạy.
- Không công khai VNPAY_HASH_SECRET trên GitHub.
- Không công khai Ngrok Authtoken trên GitHub.
- Không đưa file backend/.env lên GitHub.
- Nếu địa chỉ Ngrok thay đổi, cần cập nhật Return URL và IPN URL tương ứng.
