# Trợ lý Nội quy Lao động AEON Việt Nam

Chatbot hỏi đáp tiếng Việt chạy bằng PHP trên hosting Mắt Bão. Repo này được sắp xếp để **thư mục gốc của repo cũng là thư mục web**: index.php, api/ và assets/ nằm cùng cấp.

## Triển khai trên Mắt Bão cPanel

Mắt Bão hướng dẫn đặt mã nguồn website Linux trong public_html. Với domain phụ hoặc addon domain, hãy dùng đúng Document Root đang hiển thị trong cPanel.

1. Trong cPanel, mở **File Manager** và vào Document Root của domain (thường là public_html).
2. Có thể clone repo bằng Git Version Control của cPanel vào Document Root. Nếu tải Source code ZIP từ GitHub, GitHub giải nén vào một thư mục con; hãy chuyển nội dung bên trong thư mục đó vào Document Root. Thư mục này cần có trực tiếp index.php, .htaccess, api/, assets/ và private/. Không để ứng dụng nằm thêm một lớp thư mục như public_html/noi-quy-main/index.php.
3. .htaccess ưu tiên index.php trước index.html, để trang giữ lại từ trình dựng website không che ứng dụng. Nếu hosting không áp dụng .htaccess, hãy đổi tên trang giữ chỗ index.html.
4. Trong phần quản lý PHP của cPanel, chọn PHP 8.1 trở lên (nên chọn phiên bản mới nhất được hosting cung cấp) và bật extension cURL.
5. Sao chép private/config.example.php thành private/config.php rồi điền khóa OpenAI API vào openai_api_key. Tệp cấu hình thật bị loại khỏi Git bằng .gitignore; đừng commit khóa API.
6. Cấp quyền ghi cho private/storage/rate-limits/. Nếu cần, có thể chuyển private/ lên một cấp phía trên Document Root; API tự tìm kho dữ liệu ở vị trí đó. Khi để private/ bên trong Document Root, .htaccess trong thư mục chặn truy cập HTTP.
7. Mở domain bằng HTTPS. Tích chọn đồng ý về dữ liệu trước khi gửi câu hỏi.

Mắt Bão có hướng dẫn về [thư mục gốc website và quản lý PHP trên cPanel](https://wiki.matbao.net/kb/huong-dan-quan-tri-dich-vu-hosting-linux-premium/) và [đưa mã nguồn vào public_html](https://wiki.matbao.net/kb/huong-dan-di-chuyen-du-lieu-website/).

## Kho nội dung

- private/knowledge/articles.json: mục lục 69 Điều, từ khóa và vị trí trang in.
- private/knowledge/text/pages.json: 84 đoạn OCR theo trang in 6–88 và trang bìa sau; mỗi đoạn ghi ảnh nguồn, mặt trang và điểm OCR.
- private/knowledge/text/noi-quy-lao-dong-full-text.md: mục lục và bản chữ OCR đầy đủ để quản trị viên tra soát.
- private/knowledge/text/muc-luc.md: mục lục tra cứu Điều 1–69.
- private/knowledge/text/ocr-review.md: danh sách trang cần rà soát thêm.

Ảnh gốc và PDF không nằm trong gói triển khai. Bản chữ được nhận dạng từ ảnh chụp nên có thể sai dấu, từ hoặc số. Tám trang có điểm OCR dưới 80% được đánh dấu: trang in 7, 12, 29, 45, 75, 77, 79 và 81. Đối chiếu bản gốc trước khi chốt con số, thời hạn, mức tiền hoặc hình thức kỷ luật.

## Cách tra cứu và dữ liệu

- Máy chủ tìm cục bộ trong toàn bộ văn bản OCR và mục lục, sau đó gửi tối đa 4 cặp trang nguồn (tối đa 8 đoạn trang in) đến OpenAI API để tạo câu trả lời.
- Câu hỏi, tối đa 8 lượt hội thoại gần nhất và các đoạn OCR liên quan được gửi đến API. Ảnh/PDF không được gửi.
- Yêu cầu API đặt store=false; ứng dụng không lưu hội thoại vào cơ sở dữ liệu. Lịch sử chỉ nằm trong bộ nhớ tab trình duyệt.
- Không nhập mã nhân viên, thông tin sức khỏe hoặc dữ liệu cá nhân.
- Trợ lý dẫn Điều và trang in, không tự kết luận cá nhân vi phạm, hình thức kỷ luật hoặc trách nhiệm bồi thường.
- Trang ký tên ghi ngày 01/11/2023; chưa xác minh đó là ngày hiệu lực hoặc phiên bản mới nhất.

Chi phí phụ thuộc mô hình và lượng văn bản gửi mỗi lượt. Có thể đổi tên mô hình trong private/config.php.
