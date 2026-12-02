(function () {
    "use strict";

    const body = document.body;
    const apiUrl = body.dataset.apiUrl;
    const csrf = body.dataset.csrf;
    const form = document.getElementById("chatForm");
    const input = document.getElementById("question");
    const sendButton = document.getElementById("sendButton");
    const messagesBox = document.getElementById("messages");
    const consent = document.getElementById("privacyConsent");
    const charCount = document.getElementById("charCount");
    const clearButton = document.getElementById("clearChat");
    const aiAvailable = !body.classList.contains("ai-unavailable");
    const conversation = [];
    let busy = false;

    function addMessage(role, text, sources) {
        const article = document.createElement("article");
        article.className = role === "user" ? "message user-message" : "message assistant-message";

        const avatar = document.createElement("span");
        avatar.className = "message-avatar";
        avatar.setAttribute("aria-hidden", "true");
        avatar.textContent = role === "user" ? "BẠN" : "NQ";

        const bodyElement = document.createElement("div");
        bodyElement.className = "message-body";

        const label = document.createElement("span");
        label.className = "message-label";
        label.textContent = role === "user" ? "BẠN" : "TRỢ LÝ NỘI QUY";

        const paragraph = document.createElement("p");
        if (role === "user") {
            paragraph.textContent = text;
        } else {
            const parts = text.split(/\*\*([^\n*]+)\*\*/g);
            parts.forEach(function (part, index) {
                if (index % 2 === 0) {
                    paragraph.append(document.createTextNode(part));
                } else {
                    const strong = document.createElement("strong");
                    strong.textContent = part;
                    paragraph.append(strong);
                }
            });
        }

        bodyElement.appendChild(label);
        bodyElement.appendChild(paragraph);

        if (role !== "user" && Array.isArray(sources) && sources.length > 0) {
            const sourceList = document.createElement("div");
            sourceList.className = "source-list";
            sources.forEach(function (source) {
                const chip = document.createElement("span");
                chip.className = "source-chip";
                chip.textContent = source.article > 0 ? "Điều " + source.article : source.title;
                chip.title = source.title || "";
                sourceList.appendChild(chip);
            });
            bodyElement.appendChild(sourceList);
        }

        article.appendChild(avatar);
        article.appendChild(bodyElement);
        messagesBox.appendChild(article);
        messagesBox.scrollTop = messagesBox.scrollHeight;
        return article;
    }

    function setBusy(value) {
        busy = value;
        input.disabled = value;
        syncSendButton();
        document.querySelectorAll(".suggestion").forEach(function (button) {
            button.disabled = value;
        });
    }

    function syncSendButton() {
        sendButton.disabled = busy || input.value.trim().length === 0;
        sendButton.querySelector("span").textContent = busy ? "Đang tra cứu" :
            (aiAvailable && consent.checked ? "Hỏi AI" : "Tra cứu");
    }

    consent.addEventListener("change", syncSendButton);
    input.addEventListener("input", function () {
        charCount.textContent = String(input.value.length);
        syncSendButton();
    });

    input.addEventListener("keydown", function (event) {
        if (event.key !== "Enter" || event.isComposing || event.keyCode === 229) return;
        if (event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        if (event.repeat || busy) return;

        if (event.altKey) {
            const start = input.selectionStart;
            const end = input.selectionEnd;
            if (input.value.length - (end - start) >= input.maxLength) return;
            input.setRangeText("\n", start, end, "end");
            input.dispatchEvent(new Event("input", { bubbles: true }));
        } else if (!event.shiftKey && !sendButton.disabled && input.value.trim()) {
            form.requestSubmit(sendButton);
        }
    });

    document.querySelectorAll(".suggestion").forEach(function (button) {
        button.addEventListener("click", function () {
            input.value = button.dataset.query || "";
            input.dispatchEvent(new Event("input", { bubbles: true }));
            input.focus();
        });
    });

    clearButton.addEventListener("click", function () {
        if (busy) return;
        conversation.length = 0;
        messagesBox.innerHTML = "";
        addMessage("assistant", "Hội thoại đã được làm mới. Bạn có thể hỏi về giờ làm, nghỉ phép, tác phong, an toàn, kỷ luật hoặc khiếu nại.", []);
        input.value = "";
        charCount.textContent = "0";
        syncSendButton();
        input.focus();
    });

    form.addEventListener("submit", async function (event) {
        event.preventDefault();
        const question = input.value.trim();
        if (!question || busy) return;

        const history = conversation.slice(-8);
        conversation.push({ role: "user", content: question });
        addMessage("user", question, []);
        input.value = "";
        charCount.textContent = "0";
        setBusy(true);

        const loading = addMessage("assistant", "Đang tìm nội dung trong toàn văn nội quy…", []);
        loading.classList.add("typing-indicator");

        try {
            const response = await fetch(apiUrl, {
                method: "POST",
                credentials: "same-origin",
                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json"
                },
                body: JSON.stringify({
                    question: question,
                    history: history,
                    csrf: csrf,
                    consent: aiAvailable && consent.checked
                })
            });
            const result = await response.json().catch(function () { return null; });
            loading.remove();

            if (!response.ok || !result?.ok) {
                throw new Error(result?.error || "Máy chủ chưa trả được kết quả tra cứu. Vui lòng thử lại sau.");
            }

            conversation.push({ role: "assistant", content: result.answer });
            addMessage("assistant", result.answer, result.sources || []);
        } catch (error) {
            loading.remove();
            addMessage("assistant", error.message || "Có lỗi kết nối. Vui lòng thử lại sau.", []);
        } finally {
            setBusy(false);
            syncSendButton();
            input.focus();
        }
    });
})();
