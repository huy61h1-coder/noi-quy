"use strict";

const fs = require("node:fs");
const path = require("node:path");

const KNOWLEDGE_DIR = path.join(__dirname, "..", "private", "knowledge");
const MAX_CONTEXT_PAGES = 8;
const MAX_LOCAL_EXCERPTS = 3;
const STOP_WORDS = new Set((
    "ai anh bao ban biet bao nhieu cam can cac chao chi cho chung co con cong cua " +
    "da dang day den dieu do dong duoc gi giup gioi hay het hoi khac khong khi la lao " +
    "lam lai len luc minh mot muon nao nay ngay neu nguoi nhan nhieu nhu noi o on " +
    "phai quy ra rang roi sao se sau so tai tat te theo the thi thoi toi trong truong tu " +
    "tuan ty va van vao vay ve vien viec voi xin"
).split(/\s+/));

function normalize(text) {
    return text.toLowerCase().normalize("NFD")
        .replace(/\p{M}+/gu, "")
        .replace(/đ/g, "d")
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
}

function tokenize(text) {
    return new Set(text.split(" ").filter((word) =>
        word.length >= 2 && /[a-z]/.test(word) && !STOP_WORDS.has(word)));
}

function includesPhrase(text, phrase) {
    return phrase.length >= 4 && (" " + text + " ").includes(" " + phrase + " ");
}

function readJson(filename) {
    return JSON.parse(fs.readFileSync(path.join(KNOWLEDGE_DIR, filename), "utf8").replace(/^\uFEFF/, ""));
}

function loadKnowledge() {
    const articles = readJson("articles.json");
    const pagesDocument = readJson(path.join("text", "pages.json"));
    const pages = pagesDocument?.pages;
    if (!Array.isArray(articles) || !articles.length || !Array.isArray(pages) || !pages.length) {
        throw new Error("Kho nội dung OCR thiếu mục lục hoặc văn bản theo trang.");
    }
    const articleIndex = new Map();
    for (const entry of articles) {
        if (!Number.isInteger(entry?.article) || entry.article < 1 || articleIndex.has(entry.article)
            || typeof entry.title !== "string" || !entry.title.trim() || !Number.isInteger(entry.page_start)
            || !Number.isInteger(entry.page_search_end) || entry.page_search_end < entry.page_start
            || !Array.isArray(entry.keywords) || entry.keywords.some((keyword) => typeof keyword !== "string")) {
            throw new Error("Mục lục nội quy có điều khoản không hợp lệ.");
        }
        const title = normalize(entry.title);
        const keywords = entry.keywords.map(normalize);
        const words = tokenize([title, ...keywords].join(" "));
        articleIndex.set(entry.article, { entry, title, keywords, words });
    }
    const frequencies = new Map();
    const printedPages = new Set();
    const pageIndex = pages.map((entry) => {
        if (!entry || typeof entry.text !== "string" || !entry.text.trim()
            || !(entry.printed_page === null || Number.isInteger(entry.printed_page))) {
            throw new Error("Kho OCR có trang không hợp lệ.");
        }
        if (Number.isInteger(entry.printed_page)) {
            if (printedPages.has(entry.printed_page)) throw new Error("Kho OCR có số trang trùng lặp.");
            printedPages.add(entry.printed_page);
        }
        const normalized = normalize(entry.text);
        const words = tokenize(normalized);
        for (const word of words) frequencies.set(word, (frequencies.get(word) || 0) + 1);
        return { entry, normalized, words };
    });
    for (const { entry } of articleIndex.values()) {
        if (!printedPages.has(entry.page_start) || !printedPages.has(entry.page_search_end)) {
            throw new Error("Kho OCR thiếu trang được tham chiếu trong mục lục.");
        }
    }
    return { articles: articleIndex, pages: pageIndex, frequencies };
}

function getQuery(question, history) {
    const current = normalize(question);
    if (!current || /^(?:xin chao|chao|cam on|ok|tam biet)(?: (?:ban|nhe|nha|a|em|anh|chi))*$/.test(current)) {
        return { text: "", words: new Set(), explicit: [] };
    }
    let text = current;
    const words = tokenize(current);
    const continuation = /^(?:vay|the con|con neu|con toi|truong hop do)\b/.test(current)
        || (words.size <= 2 && /\b(?:bao nhieu|bao lau|the nao|tao sao|tai sao|duoc khong|khi nao)\b/.test(current));
    if (continuation && !/\bdieu [0-9]+\b/.test(current) && Array.isArray(history)) {
        const lastTopic = [...history].reverse().find((message) =>
            message?.role === "user" && typeof message.content === "string" && message.content.trim());
        if (lastTopic) text = normalize(lastTopic.content) + " " + current;
    }
    const explicit = [...new Set(Array.from(text.matchAll(/\bdieu ([0-9]{1,6})\b/g), (hit) => Number(hit[1])))];
    return { text, words: tokenize(text), explicit };
}

function lexicalMatches(words, queryWords) {
    return [...queryWords].filter((word) => words.has(word));
}

function rankArticles(knowledge, query) {
    if (query.explicit.length) {
        return query.explicit.map((number) => knowledge.articles.get(number)).filter(Boolean);
    }
    return [...knowledge.articles.values()].map((article) => {
        const matches = lexicalMatches(article.words, query.words);
        const titleMatch = includesPhrase(query.text, article.title);
        const keywordMatches = article.keywords.filter((word) => includesPhrase(query.text, word));
        const eligible = titleMatch || keywordMatches.length > 0 || matches.length >= 2;
        const score = (titleMatch ? 12 : 0) + keywordMatches.length * 6 + matches.length * 2;
        return { ...article, eligible, score };
    }).filter((article) => article.eligible)
        .sort((left, right) => right.score - left.score)
        .slice(0, 2);
}

function inArticle(page, article) {
    const number = page.entry.printed_page;
    return number !== null && number >= article.entry.page_start && number <= article.entry.page_search_end;
}

function pageScore(knowledge, page, query) {
    const matches = lexicalMatches(page.words, query.words);
    const score = matches.reduce((sum, word) => {
        const rarity = Math.log(1 + knowledge.pages.length / (1 + knowledge.frequencies.get(word)));
        return sum + rarity;
    }, 0);
    const exact = query.text.length >= 10 && includesPhrase(page.normalized, query.text);
    const credible = exact || matches.length >= 2
        || matches.some((word) => word.length >= 4 && knowledge.frequencies.get(word) <= knowledge.pages.length / 3);
    return { score: score + (exact ? 6 : 0), credible };
}

function rankPages(knowledge, query, articles) {
    const explicit = query.explicit.length > 0;
    const ranked = [];
    for (const page of knowledge.pages) {
        if (page.entry.printed_page === null) continue;
        const matchingArticles = articles.filter((article) => inArticle(page, article));
        if (explicit && !matchingArticles.length) continue;
        const { score: lexical, credible } = pageScore(knowledge, page, query);
        if (!explicit && !credible && !matchingArticles.length) continue;
        const firstPage = matchingArticles.some((article) => article.entry.page_start === page.entry.printed_page);
        const score = lexical + (matchingArticles.length ? 4 : 0) + (firstPage ? 3 : 0);
        ranked.push({ ...page, score, matchingArticles });
    }
    const byRelevance = ranked.sort((left, right) => right.score - left.score
        || left.entry.printed_page - right.entry.printed_page);
    if (!explicit) return byRelevance.slice(0, MAX_CONTEXT_PAGES);
    const bestPerArticle = new Set(articles.map((article) =>
        byRelevance.find((page) => inArticle(page, article))).filter(Boolean));
    return [...bestPerArticle, ...byRelevance.filter((page) => !bestPerArticle.has(page))].slice(0, MAX_CONTEXT_PAGES);
}

function clip(text, limit) {
    if (text.length <= limit) return text;
    const boundary = text.lastIndexOf(" ", limit);
    return text.slice(0, boundary >= limit * 0.75 ? boundary : limit).trimEnd() + "…";
}

function articleExcerpt(page, article) {
    const lines = page.entry.text.split(/\r?\n/);
    const headings = lines.map((line) => Number(normalize(line).match(/^dieu ([0-9]{1,3})\b/)?.[1] || 0));
    const start = headings.indexOf(article.entry.article);
    const next = headings.findIndex((number, index) => number > article.entry.article && index > start);
    if (start < 0 && next === 0) return page.entry.text;
    return lines.slice(Math.max(0, start), next < 0 ? undefined : next).join("\n").trim() || page.entry.text;
}

function localExcerpt(page, query) {
    const article = page.matchingArticles[0];
    const text = article ? articleExcerpt(page, article) : page.entry.text;
    const blocks = text.trim().split(/\r?\n\s*\r?\n/).map((block) => block.replace(/\s+/g, " ").trim()).filter(Boolean);
    if (!blocks.length) return clip(page.entry.text.trim(), 560);
    const scores = blocks.map((block) => {
        const normalized = normalize(block);
        const overlap = lexicalMatches(tokenize(normalized), query.words).length;
        const heading = article && normalized.startsWith("dieu " + article.entry.article + " ");
        return overlap * 3 + (heading ? 2 : 0) + (includesPhrase(normalized, query.text) ? 5 : 0);
    });
    const best = scores.indexOf(Math.max(...scores));
    const excerpt = blocks[best];
    const next = blocks[best + 1];
    return clip(excerpt.length < 170 && next ? excerpt + "\n\n" + next : excerpt, 620);
}

function sortedNumbers(numbers) {
    return [...new Set(numbers)].sort((left, right) => left - right);
}

function retrieve(knowledge, question, history = []) {
    const query = getQuery(question, history);
    const articles = rankArticles(knowledge, query);
    if (query.explicit.length ? !articles.length : !query.words.size && !articles.length) return null;
    const pages = rankPages(knowledge, query, articles);
    if (!pages.length) return null;

    const sources = articles.flatMap((article) => {
        const printedPages = sortedNumbers(pages.filter((page) => inArticle(page, article))
            .map((page) => page.entry.printed_page));
        return printedPages.length ? [{
            article: article.entry.article,
            title: article.entry.title,
            page_start: article.entry.page_start,
            printed_pages: printedPages,
        }] : [];
    });
    if (sources.length === 0) sources.push({
        article: 0,
        title: "Văn bản Nội quy Lao động",
        page_start: 0,
        printed_pages: sortedNumbers(pages.map((page) => page.entry.printed_page)),
    });

    const indexLines = sources.filter((source) => source.article > 0).map((source) =>
        "Điều " + source.article + ". " + source.title + " (mục lục bắt đầu ở trang in " + source.page_start + ").");
    const orderedPages = [...pages].sort((left, right) => left.entry.printed_page - right.entry.printed_page);
    const pageText = orderedPages.map(({ entry }) => {
        const confidence = Number.isFinite(entry.confidence) ? ", độ tin cậy OCR " + entry.confidence + "%" : "";
        const review = entry.review_needed ? ", OCR cần rà soát" : "";
        return "[Trang in " + entry.printed_page + confidence + review + "]\n" + entry.text.trim();
    });
    const context = [
        ...(indexLines.length ? ["Mục lục tham khảo:\n" + indexLines.join("\n")] : []),
        "Đoạn văn bản OCR từ Nội quy Lao động AEON Việt Nam. Số trang là số in trên tài liệu.",
        ...pageText,
    ].join("\n\n");
    const excerpts = pages.slice(0, MAX_LOCAL_EXCERPTS).map((page) =>
        "Trang in " + page.entry.printed_page + (page.entry.review_needed ? " (OCR cần rà soát)" : "") +
        "\n" + localExcerpt(page, query));
    const localAnswer = [
        "Các đoạn OCR liên quan trong Nội quy Lao động AEON Việt Nam.",
        ...(indexLines.length ? [indexLines.join("\n")] : []),
        ...excerpts,
        "Bản OCR có thể nhận dạng sai chữ hoặc số. Hãy đối chiếu bản gốc hoặc hỏi Nhân sự trước khi áp dụng.",
    ].join("\n\n");
    return { context, sources, localAnswer };
}

module.exports = { loadKnowledge, retrieve };
