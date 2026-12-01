# Trợ lý Nội quy Lao động AEON Việt Nam

Gói chatbot hỏi đáp tiếng Việt cho website chạy PHP trên hosting Mắt Bão. Toàn bộ nội dung tra cứu nằm trong kho chữ OCR cục bộ; gói triển khai không chứa PDF hoặc ảnh nội quy.

## Kho nội dung

- `private/knowledge/articles.json`: mục lục 69 Điều, từ khóa và vị trí trang in.
- `private/knowledge/text/pages.json`: 84 đoạn OCR theo trang in 6–88 và trang bìa sau; mỗi đoạn ghi ảnh nguồn, mặt trang và điểm OCR.
- `private/knowledge/text/noi-quy-lao-dong-full-text.md`: mục lục và bản chữ OCR đầy đủ để người quản trị tra soát.
- `private/knowledge/text/muc-luc.md`: mục lục tra cứu Điều 1–69.
- `private/knowledge/text/ocr-review.md`: danh sách trang cần rà soát thêm.

Ảnh gốc và PDF được giữ ở workspace cục bộ, không nằm trong gói website. Bản chữ được nhận dạng từ ảnh chụp nên có thể sai dấu, từ hoặc số. Tám trang có điểm OCR dưới 80% được đánh dấu trong dữ liệu và báo cáo: trang in 7, 12, 29, 45, 75, 77, 79 và 81. Đối chiếu PDF gốc trước khi chốt con số, thời hạn, mức tiền hoặc hình thức kỷ luật.

## Điều kiện hosting

- PHP 8.1 trở lên; chọn nhánh PHP còn được cập nhật bảo mật.
- Extension cURL được bật.
- Hosting cho phép gọi HTTPS đến OpenAI API.
- API key có quyền gọi Responses API và hạn mức thanh toán phù hợp.

## Cấu trúc triển khai

Tải các tệp bên trong `public_html/` vào thư mục web của domain. Tải thư mục `private/` cạnh thư mục web, bên ngoài web root:

```text
/home/TEN_TAI_KHOAN/public_html/index.php
/home/TEN_TAI_KHOAN/private/config.php
/home/TEN_TAI_KHOAN/private/knowledge/articles.json
/home/TEN_TAI_KHOAN/private/knowledge/text/pages.json
```

Nếu Mắt Bão đặt thư mục riêng ở vị trí khác, cấu hình biến môi trường `NOI_QUY_PRIVATE_DIR` trỏ đến thư mục `private`.

## Cài đặt

1. Sao chép `private/config.example.php` thành `private/config.php`.
2. Điền API key vào `openai_api_key`; không đặt khóa trong `public_html`, JavaScript, ảnh chụp màn hình hoặc nơi lưu trữ công khai.
3. Bật HTTPS/SSL cho domain.
4. Cấp quyền ghi cho `private/storage/rate-limits`; các thư mục nội dung chỉ cần quyền đọc.
5. Mở website, đọc thông báo dữ liệu và chọn đồng ý trước khi gửi câu hỏi.

`private/.htaccess` và `private/storage/.htaccess` chặn truy cập HTTP nếu hosting không thể đặt `private` ngoài web root. Đặt ngoài web root vẫn là cấu hình được khuyến nghị.

## Cách tra cứu và xử lý dữ liệu

- Máy chủ tìm cục bộ trong toàn bộ văn bản OCR và mục lục Điều 1–69, sau đó gửi tối đa 4 cặp trang nguồn (tối đa 8 đoạn trang in) liên quan đến OpenAI API để tạo câu trả lời.
- Câu hỏi, tối đa 8 lượt hội thoại gần nhất và các đoạn OCR liên quan được gửi đến API. Ảnh và PDF không được gửi.
- Yêu cầu đặt `store=false`; ứng dụng không lưu nội dung hội thoại vào cơ sở dữ liệu. Lịch sử hội thoại chỉ nằm trong bộ nhớ tab trình duyệt.
- Không nhập mã nhân viên, thông tin sức khỏe hoặc dữ liệu cá nhân.
- Trợ lý dẫn Điều và trang in, không tự kết luận cá nhân vi phạm, hình thức kỷ luật hoặc trách nhiệm bồi thường.
- Văn bản ghi ngày trên trang ký là 01/11/2023; chưa xác minh đó là ngày hiệu lực hoặc phiên bản mới nhất.

Chi phí phụ thuộc mô hình và lượng văn bản gửi mỗi lượt. Có thể đổi tên mô hình trong `private/config.php`.

