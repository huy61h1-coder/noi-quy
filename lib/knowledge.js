"use strict";

const fs = require("node:fs");
const path = require("node:path");

const KNOWLEDGE_DIR = path.join(__dirname, "..", "private", "knowledge");
const MAX_CONTEXT_PAGES = 8;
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
    const pages = pagesDocument?.sections;
    if (!Array.isArray(articles) || !articles.length || !Array.isArray(pages) || !pages.length) {
        throw new Error("Kho nội quy thiếu mục lục hoặc nội dung điều khoản.");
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
    const coveredArticles = new Set();
    const pageIndex = pages.filter((entry) => entry?.article_number !== 0).map((entry) => {
        if (!entry || typeof entry.text !== "string" || !entry.text.trim()
            || !articleIndex.has(entry.article_number)) {
            throw new Error("Kho nội quy có đoạn không hợp lệ.");
        }
        coveredArticles.add(entry.article_number);
        const normalized = normalize(entry.text);
        const words = tokenize(normalized);
        for (const word of words) frequencies.set(word, (frequencies.get(word) || 0) + 1);
        return { entry, normalized, words };
    });
    for (const number of articleIndex.keys()) {
        if (!coveredArticles.has(number)) throw new Error("Thiếu văn bản Điều " + number);
    }
    return { articles: articleIndex, pages: pageIndex, frequencies };
}

function getQuery(question, history) {
    const current = normalize(question).replace(/\b(?:baonhie+u|bao nhie+u)\b/g, "bao nhieu")
        .replace(/\b(?:baolau|the nao vay|thenao)\b/g, value => value === "baolau" ? "bao lau" : "the nao");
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
    return page.entry.article_number === article.entry.article;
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
        const matchingArticles = articles.filter((article) => inArticle(page, article));
        if (explicit && !matchingArticles.length) continue;
        const { score: lexical, credible } = pageScore(knowledge, page, query);
        if (!explicit && !credible && !matchingArticles.length) continue;
        const score = lexical + (matchingArticles.length ? 4 : 0);
        ranked.push({ ...page, score, matchingArticles });
    }
    const byRelevance = ranked.sort((left, right) => right.score - left.score
        || left.entry.article_number - right.entry.article_number);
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
    const duration = /\b(?:bao lau|bao nhieu (?:ngay|gio|phut|thang|nam)|may (?:ngay|gio|phut|thang)|han bao truoc)\b/.test(query.text);
    const procedure = /\b(?:thu tuc|quy trinh|lam (?:gi|the nao)|nop cho ai|xin nhu the nao)\b/.test(query.text);
    const asksExtra = /\b(?:tham nien|tang them|ngoai quy dinh|cong them)\b/.test(query.text);
    const topicWords = new Set([...query.words].filter(word => !/^(?:bao|nhieu|lau|may|ngay|gio|phut|thang|nam|quy|trinh|thu|tuc)$/.test(word)));
    const phrases = [...query.text.matchAll(/(?=(\b[a-z]+ [a-z]+\b))/g)].map(match => match[1])
        .filter(phrase => phrase.split(" ").some(word => topicWords.has(word))
            && !/^(?:thoi gian|bao lau|bao nhieu|hang nam|nghi hang)$/.test(phrase));
    const scores = blocks.map((block) => {
        const normalized = normalize(block);
        if (!normalized || /^dieu \d+\b/.test(normalized)) return -Infinity;
        const overlap = lexicalMatches(tokenize(normalized), topicWords).length;
        const measuresTime = /\b\d+(?: [a-z]+)? (?:ngay|gio|tieng|phut|thang|nam)\b/.test(normalized);
        const hasStep = /\b(?:gui|nop|dang ky|thong bao|phe duyet|chap thuan|dien|bao cao)\b/.test(normalized);
        const incidentalExtra = !asksExtra && /\b(?:ngoai quy dinh tren|duoc huong them|tang them theo tham nien)\b/.test(normalized);
        const topicPhrase = phrases.some(phrase => includesPhrase(normalized, phrase));
        const sufficientTopic = overlap > 0 && (topicPhrase || overlap >= Math.max(1, Math.ceil(topicWords.size * 0.75)));
        if (!query.explicit.length && (!sufficientTopic || (duration && !measuresTime) || (procedure && !duration && !hasStep))) return -Infinity;
        return overlap * 4 + (topicPhrase ? 8 : 0) + (duration && measuresTime ? 5 : 0) + (procedure && hasStep ? 5 : 0)
            + (includesPhrase(normalized, query.text) ? 7 : 0) - (incidentalExtra ? 8 : 0);
    });
    const score = Math.max(...scores);
    if (!Number.isFinite(score)) return null;
    const best = scores.indexOf(score);
    const excerpt = blocks[best];
    const leadIn = /:\s*$/.test(excerpt) && blocks[best + 1];
    return {score, quote: clip(leadIn ? excerpt + "\n\n" + blocks[best + 1] : excerpt, 620)};
}



function annualLeaveQuota(knowledge, question) {
    const query = normalize(question);
    const compact = query.replace(/ /g, "");
    const asksQuantity = /baonhie+u|songay|mayngay|duocmay/.test(compact);
    const annualLeave = /phepnam|nghihangnam|nghihannam/.test(compact)
        || (/\b(?:moi nam|hang nam|mot nam)\b/.test(query) && /\bphep\b/.test(query));
    if (!asksQuantity || !annualLeave ||
        /\b(?:tham nien|tang them|con lai|chua du|thu viec|nghi viec|bao truoc|chuyen phep|lam duoi|lam chua|lam moi|lam them|da nghi|nghi roi)\b/.test(query) ||
        /\b\d+\s*(?:thang|nam)\b/.test(query)) return null;

    const article = knowledge.articles.get(6)?.entry;
    const clause = knowledge.pages.filter(({entry}) => entry.article_number === 6)
        .map(({entry}) => entry.text.match(/^2\. Nhân viên có đủ 12 tháng[\s\S]*?(?=^3\. |(?![\s\S]))/m)?.[0]?.trim())
        .find(Boolean);
    if (!article || !clause || ![12, 14, 16].every(days => clause.includes(days + " ngày làm việc"))) return null;

    const answer = "**Bạn có 12 ngày phép hưởng nguyên lương mỗi năm** nếu làm công việc trong điều kiện bình thường và đã làm đủ 12 tháng tại Công ty. Các nhóm thuộc diện riêng theo nội quy được **14 hoặc 16 ngày làm việc**, tùy trường hợp.";
    return {
        context: "[Khoản 2 Điều 6]\n" + clause,
        sources: [{article: 6, title: article.title}],
        localAnswer: answer + "\n\n**Dẫn chứng — Khoản 2 Điều 6**\n" + clause,
    };
}

function retrieve(knowledge, question, history = []) {
    const quota = annualLeaveQuota(knowledge, question);
    if (quota) return quota;
    const query = getQuery(question, history);
    const articles = rankArticles(knowledge, query);
    if (query.explicit.length ? !articles.length : !query.words.size && !articles.length) return null;
    const pages = rankPages(knowledge, query, articles).map(page => ({...page, excerpt: localExcerpt(page, query)}))
        .sort((left, right) => (right.excerpt?.score ?? -Infinity) - (left.excerpt?.score ?? -Infinity));
    if (!pages.length) return null;

    const byArticle = new Map();
    for (const {entry} of pages) {
        const number = entry.article_number;
        byArticle.set(number, { article: number, title: knowledge.articles.get(number).entry.title });
    }
    const sources = [...byArticle.values()];
    const sectionLabel = entry => "Điều " + entry.article_number;
    const context = ["Nguồn: bản Word đối chiếu Nội quy Lao động AEON Việt Nam.",
        ...pages.map(({entry}) => "[" + sectionLabel(entry) + "]\n" + entry.text)
    ].join("\n\n");
    const localPages = query.explicit.length
        ? query.explicit.map(number => pages.find(page => page.entry.article_number === number && page.excerpt)).filter(Boolean)
        : pages.filter(page => page.excerpt?.score > 0).slice(0, 1);
    const excerpts = localPages.map(page => {
        const quote = page.excerpt.quote;
        const [first, second] = quote.split("\n\n");
        const main = /^Điều\s+\d+\./i.test(first) && second ? second : first;
        const clean = main.replace(/^(?:\s*(?:\d+[.)]|[a-z][.)]|-)\s+)+/i, "")
            .replace(/^Ngoài quy định trên,\s*/i, "").replace(/\s+/g, " ");
        const answer = clean.charAt(0).toLocaleUpperCase("vi") + clean.slice(1);
        const clause = /^(\d+)\.\s/.exec(main)?.[1];
        const citation = (clause ? "Khoản " + clause + " " : "") + sectionLabel(page.entry);
        return { answer, citation, quote };
    });
    const localAnswer = excerpts.length ? [
        excerpts.map(({answer}) => "**" + answer + "**").join("\n\n"),
        excerpts.map(({citation, quote}) => "**Dẫn chứng — " + citation + "**\n“" + quote + "”").join("\n\n"),
    ].join("\n\n") : "Mình chưa tìm thấy đoạn nội quy trả lời trực tiếp câu hỏi này. Bạn có thể nói rõ trường hợp hoặc nội dung cần tra cứu không?";
    return { context, sources, localAnswer };
}

module.exports = { loadKnowledge, retrieve };
