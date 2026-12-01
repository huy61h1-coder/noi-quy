# Trợ lý Nội quy Lao động AEON Việt Nam

Ứng dụng Node.js tra cứu văn bản OCR của 69 Điều. Giao diện, API và dữ liệu chạy cùng một dịch vụ. Kho OCR nằm ở thư mục private và được máy chủ đọc khi khởi động.

## Triển khai trên Mắt Bão Vibe Host

1. Trong **Triển khai website**, chọn **GitHub** hoặc **Git URL** và chọn repo **huy61h1-coder/noi-quy**, nhánh **main**, thư mục gốc. Với file ZIP, chọn **Tải file** và chọn gói **matbao-noiquy-vibehost.zip**.
2. Nếu website hiện tại được tạo bằng **Dán HTML**, hãy dùng nguồn Git hoặc ZIP cho bản ứng dụng Node.js. Nếu Vibe Host yêu cầu cấu hình, chọn Node.js 20 trở lên, đặt lệnh chạy là **npm start**. Ứng dụng không cần bước build riêng và lắng nghe trên **PORT** do nền tảng cấp, mặc định 3000.
3. Bấm **Triển khai** hoặc **Triển khai lại** nếu website đã nối đúng nguồn Git. Mở địa chỉ tạm Vibe Host cấp và thử tìm **Điều 7**. Đường dẫn **/healthz** trả JSON có trường **ok** khi máy chủ đã nạp kho nội quy.
4. Để bật hỏi đáp AI, vào **Biến môi trường** của website, điền **OPENAI_API_KEY**, lưu và bấm **Triển khai lại**. Có thể đặt **OPENAI_MODEL** nếu cần đổi mô hình. Sau khi tải lại trang, tích đồng ý và bấm **Hỏi AI**.
5. Để dùng **noi-quy.tinhgon.xyz**, gắn domain đó cho website Node.js trong **Cấu hình → Tên miền**, rồi kiểm tra DNS trong Vibe Host. Nếu domain đang gắn với dự án giữ chỗ, hãy kiểm tra website Node.js qua địa chỉ tạm trước khi đổi nơi gắn domain.

Xem [hướng dẫn chính thức của Mắt Bão về Vibe Host](https://wiki.matbao.net/huong-dan-su-dung-trien-khai-website-nhanh-de-dang-nen-tang-deploy-website-tu-dong-tren-nen-tang-vibe-host-v2/).

## Tra cứu và dữ liệu

Chế độ **Tra cứu** tìm các đoạn OCR và hiện trang in mà không gọi OpenAI. Chế độ **Hỏi AI** gửi câu hỏi, tối đa tám tin nhắn gần đây và các đoạn OCR có liên quan sau khi người dùng đồng ý. Máy chủ đọc khóa từ biến môi trường. Mô hình mặc định là **gpt-4.1-mini**.

Phiên và giới hạn yêu cầu nằm trong bộ nhớ máy chủ, có thể đặt lại khi triển khai phiên bản mới. Hội thoại nằm trong bộ nhớ của tab. Kho OCR và mục lục nằm trong mã nguồn, nên tra cứu không cần cơ sở dữ liệu. Ảnh và PDF gốc được giữ riêng.

Tám trang có điểm OCR thấp được liệt kê trong **private/knowledge/text/ocr-review.md**. Hãy đối chiếu tài liệu gốc khi cần xác nhận số liệu hoặc thời hạn.
