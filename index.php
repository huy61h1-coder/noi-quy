<?php
declare(strict_types=1);

function app_is_https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https');
}

session_name('noiquy_session');
session_set_cookie_params([
    'httponly' => true,
    'secure' => app_is_https(),
    'samesite' => 'Lax',
]);
session_start();

if (empty($_SESSION['csrf'])) {
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
}

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'");

$scriptDirectory = str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/'));
$basePath = ($scriptDirectory === '/' || $scriptDirectory === '.') ? '' : rtrim($scriptDirectory, '/');
$escape = static function (string $value): string {
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
};
?>
<!doctype html>
<html lang="vi">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#122438">
    <title>Trợ lý Nội quy Lao động | AEON Việt Nam</title>
    <link rel="stylesheet" href="<?= $escape($basePath . '/assets/styles.css') ?>">
    <script defer src="<?= $escape($basePath . '/assets/app.js') ?>"></script>
</head>
<body
    data-api-url="<?= $escape($basePath . '/api/chat.php') ?>"
    data-csrf="<?= $escape($_SESSION['csrf']) ?>"
>
    <div class="shell">
        <header class="topbar">
            <a class="brand" href="./" aria-label="Trợ lý Nội quy Lao động">
                <span class="brand-mark" aria-hidden="true">NQ</span>
                <span class="brand-copy">
                    <strong>Trợ lý Nội quy</strong>
                    <span>AEON Việt Nam</span>
                </span>
            </a>
            <span class="source-badge"><span class="badge-dot"></span> Tra cứu theo tài liệu</span>
        </header>

        <main class="layout">
            <aside class="intro">
                <p class="eyebrow">HỎI ĐÁP NỘI BỘ</p>
                <h1>Điều gì trong nội quy đang cần bạn tra cứu?</h1>
                <p class="intro-text">Hỏi bằng ngôn ngữ tự nhiên. Trợ lý tra cứu toàn văn đã chuyển thành chữ, tìm điều khoản liên quan và dẫn số Điều, trang in.</p>

                <section class="source-card" aria-labelledby="source-title">
                    <div class="card-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24"><path d="M6 3.75h8l4 4v12.5H6z"/><path d="M14 3.75v4h4M9 12h6M9 15.5h6"/></svg>
                    </div>
                    <div>
                        <h2 id="source-title">Nguồn đang dùng</h2>
                        <p>Nội Quy Lao Động AEON Việt Nam</p>
                        <span>Trang ký tên ghi 01/11/2023</span>
                    </div>
                </section>

                <section class="privacy-card" aria-labelledby="privacy-title">
                    <div class="privacy-heading">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 6v5c0 4.6 2.9 8.1 7 10 4.1-1.9 7-5.4 7-10V6z"/><path d="m9 12 2 2 4-4"/></svg>
                        <h2 id="privacy-title">Trước khi bắt đầu</h2>
                    </div>
                    <p>Câu hỏi, hội thoại gần đây và các đoạn văn bản OCR liên quan sẽ được gửi đến OpenAI API để tạo câu trả lời. Ảnh nội quy không được gửi. OCR có thể sai; không nhập mã nhân viên, thông tin sức khỏe hoặc dữ liệu cá nhân.</p>
                    <label class="consent-row">
                        <input id="privacyConsent" type="checkbox">
                        <span>Tôi hiểu và đồng ý gửi nội dung trên để tra cứu.</span>
                    </label>
                </section>

                <div class="scope-note">
                    <span class="scope-mark" aria-hidden="true">i</span>
                    <p>Trợ lý giải thích nội quy, không tự kết luận vi phạm hay quyết định hình thức xử lý. Với chữ hoặc số chưa rõ, hãy xác nhận với Nhân sự.</p>
                </div>
            </aside>

            <section class="chat-panel" aria-label="Trò chuyện về nội quy">
                <div class="chat-heading">
                    <div>
                        <p class="eyebrow">TRỢ LÝ TRA CỨU</p>
                        <h2>Trao đổi về nội quy</h2>
                    </div>
                    <button class="clear-button" id="clearChat" type="button" title="Xóa hội thoại trên trình duyệt">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>
                        <span>Làm mới</span>
                    </button>
                </div>

                <div class="suggestions" aria-label="Câu hỏi gợi ý">
                    <button type="button" class="suggestion" data-query="Quy định về thời giờ làm việc và nghỉ giữa ca như thế nào?">Thời giờ làm việc</button>
                    <button type="button" class="suggestion" data-query="Tôi cần làm gì để xin nghỉ hằng năm?">Nghỉ hằng năm</button>
                    <button type="button" class="suggestion" data-query="Quy định về trang phục khi làm việc ở đâu?">Trang phục</button>
                    <button type="button" class="suggestion" data-query="Tôi muốn khiếu nại thì bắt đầu từ đâu?">Thủ tục khiếu nại</button>
                </div>

                <div class="messages" id="messages" role="log" aria-live="polite" aria-relevant="additions text">
                    <article class="message assistant-message">
                        <span class="message-avatar" aria-hidden="true">NQ</span>
                        <div class="message-body">
                            <span class="message-label">TRỢ LÝ NỘI QUY</span>
                            <p>Chào bạn. Bạn có thể hỏi về giờ làm, nghỉ phép, tác phong, an toàn, kỷ luật hoặc khiếu nại. Mình sẽ tra cứu toàn văn và nêu Điều, trang in liên quan.</p>
                        </div>
                    </article>
                </div>

                <form class="composer" id="chatForm">
                    <label class="sr-only" for="question">Câu hỏi về nội quy</label>
                    <textarea id="question" name="question" rows="2" maxlength="1000" placeholder="Ví dụ: Tôi cần báo trước bao lâu khi xin nghỉ hằng năm?" required></textarea>
                    <div class="composer-bottom">
                        <span class="input-hint"><span id="charCount">0</span>/1000 · Hội thoại chỉ giữ trong tab này</span>
                        <button class="send-button" id="sendButton" type="submit" disabled>
                            <span>Gửi câu hỏi</span>
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 5l7 7-7 7"/></svg>
                        </button>
                    </div>
                </form>
                <p class="footnote">Câu trả lời dựa trên văn bản OCR từ tài liệu được cung cấp; trang ký tên ghi ngày 01/11/2023. Hãy xác nhận các chi tiết quan trọng với Nhân sự.</p>
            </section>
        </main>
        <footer class="footer">
            <span>Trợ lý phục vụ tra cứu nội quy lao động</span>
            <span>Không thay thế xác nhận chính thức từ Phòng Nhân sự</span>
        </footer>
    </div>
</body>
</html>
