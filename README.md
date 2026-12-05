# View_score — Tra cứu điểm ICDL

Ứng dụng Flask tra cứu kết quả theo CCCD và SBD, đọc từng sheet kỳ thi từ Google Sheets. Trang quản trị nằm tại `/admin`; trang tra cứu không có nút quản trị.

## Google Sheets

Ứng dụng dùng Google Sheets API ở phía máy chủ. Tạo Google Service Account, bật Google Sheets API trong Google Cloud, rồi chia sẻ bảng tính với địa chỉ email của Service Account với quyền **Editor**. Không đưa tệp khóa JSON lên GitHub.

Đặt các biến môi trường theo `.env.example`. Có thể cấu hình `GOOGLE_SERVICE_ACCOUNT_FILE` trỏ tới tệp khóa cục bộ; trên dịch vụ hosting, dùng `GOOGLE_SERVICE_ACCOUNT_JSON_B64` với nội dung JSON được mã hóa Base64. Bảng tính mặc định là bảng ICDL đã gắn trong yêu cầu.

Sheet đầu tiên tên `Sheet1` được tính là đợt hiện tại. Các kỳ tiếp theo phải có tên `KiThiICDL_NGAY_THANG_NAM`, ví dụ `KiThiICDL_05_12_2026`. Cột tiêu đề cần theo thứ tự của sheet hiện tại: `STT`, `CCCD`, `SBD`, `Họ và đệm`, `Tên`, `Giới tính`, `Ngày sinh`, `CE (%)`, `OE (%)`, `W (%)`, `PP (%)`, `EX (%)`, `Kết quả`, `Số module trượt`.

Trang quản trị `/admin` yêu cầu mật khẩu `ADMIN_PASSWORD` và CAPTCHA phép tính. Sau khi đăng nhập, chọn ngày bắt đầu để tạo sheet theo đúng cú pháp trên với hàng tiêu đề sẵn có.

## Chạy cục bộ

```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:FLASK_SECRET_KEY = "a-long-random-secret"
$env:ADMIN_PASSWORD = "a-strong-password"
$env:GOOGLE_SERVICE_ACCOUNT_FILE = "credentials/service-account.json"
py app.py
```

Mở `http://localhost:8000`. Khi triển khai qua HTTPS, đặt `COOKIE_SECURE=true`. Tạo các biến môi trường bí mật trên hosting trước khi mở ứng dụng cho người dùng.

## Quy tắc kết quả

Module có điểm **trên 75%** được đánh dấu đạt. Module đã đạt ở đợt trước tiếp tục được giữ đạt ở những đợt sau. Kết quả tổng thể là `Pass` khi cả năm module đều đạt. Nếu đợt mới nhất từ đợt 2 vẫn còn module trượt, trang hiển thị khoản lệ phí `500.000 đồng × số module trượt`.
