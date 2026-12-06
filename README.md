# View_score — tra cứu điểm ICDL trên GitHub Pages

Giao diện được phục vụ tĩnh từ GitHub Pages. Google Apps Script trong `gas/Code.gs` xử lý tra cứu và tạo sheet ở phía máy chủ, nên khóa truy cập và toàn bộ bảng điểm không được đưa lên trình duyệt/GitHub.

## Bật trang GitHub Pages

1. Trong repo GitHub, mở **Settings → Pages**.
2. Chọn **Deploy from a branch**, nhánh `main`, thư mục `/ (root)`.
3. Lưu cấu hình. GitHub Pages sẽ phục vụ `index.html` tại `https://dungcaad.github.io/View_score/` và trang quản trị tại `https://dungcaad.github.io/View_score/admin/`.

## Kết nối Google Sheets

1. Mở [script.google.com](https://script.google.com/) bằng tài khoản có quyền chỉnh sửa bảng tính, tạo một Apps Script project.
2. Sao chép nội dung `gas/Code.gs` vào `Code.gs`. Trong **Project Settings**, bật hiển thị `appsscript.json`, rồi sao chép cấu hình từ `gas/appsscript.json`.
3. Đảm bảo bảng tính có sheet `Quantri` và đặt mật khẩu quản trị tại ô `B2`. Có thể đặt `SPREADSHEET_ID` trong **Project Settings → Script properties** nếu muốn dùng bảng khác; mặc định là bảng điểm đã cung cấp.
4. Chọn hàm `authorizeSpreadsheetAccess` trong trình soạn thảo, bấm **Run** và cấp quyền đọc/ghi bảng tính. Sau khi thêm xác minh CAPTCHA, chạy thêm `authorizeExternalRequest` để cấp quyền gọi backend xác minh.
5. reCAPTCHA v2 Checkbox dùng site key công khai đã có trong dự án Call. Secret key không đưa vào Apps Script hoặc GitHub; Apps Script chuyển token đến Cloudflare Worker của Call để xác minh.
6. Chọn **Deploy → Manage deployments → Edit → New version → Deploy** để cập nhật đúng web app URL đang dùng. Chọn **Execute as: Me** và quyền truy cập **Anyone** (ẩn danh).
7. `static/config.js` giữ URL Apps Script, site key reCAPTCHA công khai và được đẩy lên `main` để GitHub Pages phát hành.

> Mật khẩu trong `Quantri!B2` là văn bản thường. Người có quyền xem bảng tính có thể đọc và dùng nó để đăng nhập quản trị; chỉ cấp quyền bảng tính cho người đáng tin cậy.

> **Lưu ý:** GitHub Pages không chạy Python/Flask và không thể tự giữ bí mật truy cập Google Sheets. Vì vậy giao diện chạy tại GitHub Pages, còn Apps Script là backend Google miễn phí cần triển khai một lần. Không công khai bảng tính hoặc khóa Service Account để thay thế bước này.

## Cách hoạt động

- Học viên nhập CCCD và SBD; backend chỉ trả lại điểm module, không gửi thông tin cá nhân khác.
- Module có điểm trên 75% được tính đạt và được giữ đạt ở các kỳ tiếp theo. Kết quả tổng thể là `Pass` khi đủ năm module.
- Nếu từ đợt 2 trở đi còn module trượt, trang báo lệ phí `500.000 đồng × số module còn lại`.
- Trang `/View_score/admin/` yêu cầu mật khẩu và reCAPTCHA v2 Checkbox. Token CAPTCHA được xác minh qua Worker; Apps Script không lưu secret key. Phiên quản trị tạm thời hết hạn sau 30 phút.
- Tạo kỳ thi bằng ngày bắt đầu sẽ tạo sheet `KiThiICDL_NGAY_THANG_NAM` với 14 cột giống sheet hiện tại.

## Thay đổi giao diện

Các tệp HTML/CSS/JavaScript trong repo được GitHub Pages phục vụ trực tiếp. Đẩy commit lên nhánh `main` để phát hành bản mới.
