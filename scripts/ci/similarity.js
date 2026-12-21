const STOP_WORDS = new Set([
    'a',
    'an',
    'the',
    'and',
    'or',
    'to',
    'of',
    'in',
    'on',
    'for',
    'with',
    'from',
    'by',
    'at',
    'as',
    'is',
    'are',
    'be',
    'it',
    'its',
    'this',
    'that',
    'when',
    'if',
    'not',
    'no',
    'into',
    'via',
    'add',
    'fix',
    'feat',
    'feature',
    'make',
    'made',
    'use',
    'update',
    'improve',
    'improvement',
    'implement',
    'support',
    'new',
    'remove',
    'allow',
    'pr',
    'rovalra',
    'roblox',
]);

const CONVENTIONAL_PREFIX =
    /^\s*(?:feat|fix|chore|docs|refactor|perf|style|test|ci|build|revert|locale|i18n|security)(?:\(([^)]*)\))?!?\s*[:/]\s*/i;

const CLOSING_REF =
    /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\b\s*:?\s+(?:https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(?:issues|pull)\/|[\w.-]+\/[\w.-]+#|#)(\d+)/gi;
const MENTION_REF =
    /(?:^|[^\w&/])#(\d+)\b|https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(?:issues|pull)\/(\d+)/g;

const IGNORED_FILES =
    /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|npm-shrinkwrap\.json)$/;

function stem(word) {
    let w = word;
    if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);
    else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);
    else if (w.length > 3 && w.endsWith('es') && /(sh|ch|x|z|ss)es$/.test(w))
        w = w.slice(0, -2);
    else if (w.length >= 3 && w.endsWith('s') && !w.endsWith('ss'))
        w = w.slice(0, -1);
    if (w.length > 4 && /([bdfgklmnprt])\1$/.test(w)) w = w.slice(0, -1);
    return w;
}

function splitWords(text) {
    return text
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(Boolean);
}

function stripMarkup(text) {
    return (text || '')
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/```[\s\S]*?```/g, ' ');
}

function titleTokens(title) {
    const text = (title || '')
        .replace(CONVENTIONAL_PREFIX, (_, scope) => ` ${scope || ''} `)
        .replace(/https?:\/\/\S+/g, ' ')
        .replace(/#\d+/g, ' ');
    const tokens = splitWords(text)
        .map(stem)
        .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
    return [...new Set(tokens)];
}

function tokensMatch(a, b) {
    if (a === b) return true;
    if (a.length < 4 || b.length < 4) return false;
    return a.startsWith(b) || b.startsWith(a);
}

function trigrams(text) {
    const padded = `  ${text} `;
    const grams = new Set();
    for (let i = 0; i < padded.length - 2; i++)
        grams.add(padded.slice(i, i + 3));
    return grams;
}

function dice(a, b) {
    if (!a.size || !b.size) return 0;
    let shared = 0;
    for (const x of a) if (b.has(x)) shared++;
    return (2 * shared) / (a.size + b.size);
}

function titleSimilarity(a, b, weight = () => 1) {
    const ta = titleTokens(a);
    const tb = titleTokens(b);
    if (!ta.length || !tb.length) return 0;
    const used = new Set();
    let shared = 0;
    for (const x of ta) {
        const i = tb.findIndex((y, j) => !used.has(j) && tokensMatch(x, y));
        if (i !== -1) {
            used.add(i);
            shared += Math.min(weight(x), weight(tb[i]));
        }
    }
    const sum = (tokens) => tokens.reduce((n, t) => n + weight(t), 0);
    const wa = sum(ta);
    const wb = sum(tb);
    const diceScore = (2 * shared) / (wa + wb);
    const overlap = shared / Math.min(wa, wb);
    const tokenScore =
        Math.min(ta.length, tb.length) >= 2
            ? Math.max(diceScore, 0.85 * overlap)
            : diceScore;
    const charScore = dice(
        trigrams([...ta].sort().join(' ')),
        trigrams([...tb].sort().join(' ')),
    );
    return 0.7 * tokenScore + 0.3 * charScore;
}

function issueRefs(title, body) {
    const text = `${title || ''}\n${stripMarkup(body)}`;
    const closing = new Set();
    const mentions = new Set();
    for (const m of text.matchAll(CLOSING_REF)) closing.add(Number(m[1]));
    for (const m of text.matchAll(MENTION_REF))
        mentions.add(Number(m[1] || m[2]));
    for (const m of (title || '').matchAll(/\(#(\d+)\)/g))
        closing.add(Number(m[1]));
    return { closing, mentions };
}

function normalizeLine(line) {
    return line.trim().replace(/\s+/g, ' ').replace(/[;,]$/, '');
}

function isMeaningfulLine(line) {
    return line.length >= 12 && /[a-z0-9]/i.test(line);
}

function changedLines(files) {
    const lines = new Set();
    for (const file of files) {
        if (IGNORED_FILES.test(file.filename) || !file.patch) continue;
        for (const raw of file.patch.split('\n')) {
            const sign = raw[0];
            if (sign !== '+' && sign !== '-') continue;
            if (raw.startsWith('+++') || raw.startsWith('---')) continue;
            const line = normalizeLine(raw.slice(1));
            if (isMeaningfulLine(line)) lines.add(sign + line);
        }
    }
    return lines;
}

function fileSet(files) {
    return new Set(
        files.map((f) => f.filename).filter((f) => !IGNORED_FILES.test(f)),
    );
}

function buildFeatures(pr, files) {
    const refs = issueRefs(pr.title, pr.body);
    return {
        number: pr.number,
        title: pr.title || '',
        closing: refs.closing,
        mentions: refs.mentions,
        files: fileSet(files),
        lines: changedLines(files),
    };
}

function documentFrequency(sets) {
    const df = new Map();
    for (const set of sets)
        for (const item of set) df.set(item, (df.get(item) || 0) + 1);
    return df;
}

function buildCorpus(features) {
    const fileDf = documentFrequency(features.map((f) => f.files));
    const lineDf = documentFrequency(features.map((f) => f.lines));
    const tokenDf = documentFrequency(
        features.map((f) => new Set(titleTokens(f.title))),
    );
    return {
        size: features.length,
        tokenWeight: (token) =>
            Math.log(1 + features.length / (tokenDf.get(token) || 1)),
        fileWeight: (file) =>
            Math.log(1 + features.length / (fileDf.get(file) || 1)),
        isCommonLine: (line) =>
            (lineDf.get(line) || 0) >= Math.max(3, features.length * 0.05),
    };
}

function weightedJaccard(a, b, weight) {
    let shared = 0;
    let total = 0;
    for (const x of new Set([...a, ...b])) {
        const w = weight(x);
        total += w;
        if (a.has(x) && b.has(x)) shared += w;
    }
    return total ? shared / total : 0;
}

function codeSimilarity(current, other, corpus) {
    const lines = [...current].filter((l) => !corpus.isCommonLine(l));
    if (lines.length < 4) return { score: 0, shared: 0 };
    let shared = 0;
    for (const line of lines) if (other.has(line)) shared++;
    if (shared < 3) return { score: 0, shared };
    return { score: (shared / lines.length) * Math.min(1, shared / 8), shared };
}

const LINKED_CAP = 0.79;

const ramp = (x, lo, hi) => Math.min(1, Math.max(0, (x - lo) / (hi - lo)));

function scorePair(current, other, corpus) {
    const title = titleSimilarity(
        current.title,
        other.title,
        corpus.tokenWeight,
    );
    const sharedIssues = [...current.closing].filter(
        (n) =>
            other.closing.has(n) && n !== current.number && n !== other.number,
    );
    const linked = current.mentions.has(other.number);
    const files = weightedJaccard(
        current.files,
        other.files,
        corpus.fileWeight,
    );
    const code = codeSimilarity(current.lines, other.lines, corpus);

    const signals = [
        { key: 'title', value: title, weight: 0.8 * ramp(title, 0.45, 0.95) },
        {
            key: 'issue',
            value: sharedIssues,
            weight: sharedIssues.length ? 0.6 : 0,
        },
        { key: 'files', value: files, weight: 0.45 * ramp(files, 0.2, 0.9) },
        { key: 'code', value: code, weight: 0.9 * ramp(code.score, 0.15, 0.7) },
    ];
    const raw = 1 - signals.reduce((p, s) => p * (1 - s.weight), 1);
    const score = linked ? Math.min(raw, LINKED_CAP) : raw;
    return { number: other.number, score, linked, signals };
}

function describeSignals(match) {
    const pct = (x) => `${Math.round(x * 100)}%`;
    const reasons = [];
    for (const s of match.signals) {
        if (s.weight < 0.1) continue;
        if (s.key === 'title') reasons.push(`similar title (${pct(s.value)})`);
        if (s.key === 'issue')
            reasons.push(
                `same linked issue ${s.value.map((n) => `#${n}`).join(', ')}`,
            );
        if (s.key === 'files') reasons.push(`same files (${pct(s.value)})`);
        if (s.key === 'code')
            reasons.push(`${s.value.shared} identical changed lines`);
    }
    if (match.linked) reasons.push('already linked in the description');
    return reasons;
}

module.exports = {
    titleTokens,
    titleSimilarity,
    issueRefs,
    changedLines,
    buildFeatures,
    buildCorpus,
    weightedJaccard,
    codeSimilarity,
    scorePair,
    describeSignals,
};
