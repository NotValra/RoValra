const {
    buildFeatures,
    buildCorpus,
    scorePair,
    describeSignals,
} = require('./similarity.js');

const MAINTAINERS = ['OWNER', 'MEMBER', 'COLLABORATOR'];
const MIN_MERGED_PRS = 2;
const LABEL = 'duplicate';
const MARKER = '<!-- rovalra-duplicate-check -->';
const LABEL_SCORE = 0.8;
const NOTE_SCORE = 0.5;
const MAX_LISTED = 3;
const CONCURRENCY = 6;

const isBot = (user) =>
    user?.type === 'Bot' || /\[bot\]$/.test(user?.login || '');

async function mapLimit(items, limit, fn) {
    const results = new Array(items.length);
    let next = 0;
    const worker = async () => {
        while (next < items.length) {
            const i = next++;
            results[i] = await fn(items[i]);
        }
    };
    await Promise.all(
        Array.from({ length: Math.min(limit, items.length) }, worker),
    );
    return results;
}

function listFiles(github, context, number) {
    return github.paginate(github.rest.pulls.listFiles, {
        ...context.repo,
        pull_number: number,
        per_page: 100,
    });
}

async function findMarkerComment(github, context, number) {
    const comments = await github.paginate(github.rest.issues.listComments, {
        ...context.repo,
        issue_number: number,
        per_page: 100,
    });
    return comments.find((c) => c.body?.includes(MARKER));
}

async function upsertComment(github, context, number, body) {
    const text = `${MARKER}\n${body}`;
    const existing = await findMarkerComment(github, context, number);
    if (existing) {
        await github.rest.issues.updateComment({
            ...context.repo,
            comment_id: existing.id,
            body: text,
        });
    } else {
        await github.rest.issues.createComment({
            ...context.repo,
            issue_number: number,
            body: text,
        });
    }
}

async function addLabel(github, context, number) {
    await github.rest.issues.addLabels({
        ...context.repo,
        issue_number: number,
        labels: [LABEL],
    });
}

async function hasEnoughMergedPrs(github, context, login) {
    const { data } = await github.rest.search.issuesAndPullRequests({
        q: `repo:${context.repo.owner}/${context.repo.repo} is:pr is:merged author:${login}`,
        per_page: 1,
    });
    return data.total_count >= MIN_MERGED_PRS;
}

function matchTable(matches) {
    const rows = matches.map(
        (m) =>
            `| #${m.number} | ${Math.round(m.score * 100)}% | ${describeSignals(m).join(', ')} |`,
    );
    return ['| PR | Match | Why |', '| --- | --- | --- |', ...rows].join('\n');
}

const FOOTER = '<sub>🤖 Automatic check</sub>';

function flaggedComment(matches) {
    return [
        '### 🔁 Is this a duplicate?',
        '',
        'This PR looks a lot like an open PR:',
        '',
        matchTable(matches),
        '',
        `I'll label it as \`${LABEL}\` for now...`,
        '',
        FOOTER,
    ].join('\n');
}

function overlapComment(matches) {
    return [
        '### 🔎 Possible overlap',
        '',
        'This PR might overlap with:',
        '',
        matchTable(matches),
        '',
        'Just a heads up..',
        '',
        FOOTER,
    ].join('\n');
}

function manualComment(login, original) {
    return [
        '### 🔁 Flagged as duplicate',
        '',
        `**${login}** marked this PR as a duplicate. Original: #${original}`,
        '',
    ].join('\n');
}

async function writeSummary(core, number, matches) {
    if (!core?.summary) return;
    await core.summary
        .addHeading(`Duplicate check for #${number}`, 3)
        .addTable([
            [
                { data: 'PR', header: true },
                { data: 'Score', header: true },
                { data: 'Why', header: true },
            ],
            ...matches.map((m) => [
                `#${m.number}`,
                m.score.toFixed(2),
                describeSignals(m).join(', ') || '-',
            ]),
        ])
        .write();
}

async function handleComment({ github, context, log }) {
    const { comment, issue } = context.payload;
    if (!issue.pull_request || isBot(comment.user)) return;
    if (comment.body.includes(MARKER)) return;

    const match = /\bduplicate of #(\d+)\b/i.exec(comment.body);
    if (!match) return;
    const original = Number(match[1]);
    if (original === issue.number) return;

    const login = comment.user.login;
    const allowed =
        MAINTAINERS.includes(comment.author_association) ||
        (await hasEnoughMergedPrs(github, context, login));
    if (!allowed) {
        log(`${login} needs ${MIN_MERGED_PRS}+ merged prs to mark duplicates`);
        return;
    }

    const target = await github.rest.issues
        .get({ ...context.repo, issue_number: original })
        .catch(() => null);
    if (!target) {
        log(`#${original} does not exist`);
        return;
    }

    await addLabel(github, context, issue.number);
    await upsertComment(
        github,
        context,
        issue.number,
        manualComment(login, original),
    );
}

async function handlePullRequest({ github, context, core, log }) {
    const pr = context.payload.pull_request;
    if (isBot(pr.user)) return;

    if (await findMarkerComment(github, context, pr.number)) {
        log('already checked, skipping');
        return;
    }

    const created = Date.parse(pr.created_at);
    const open = await github.paginate(github.rest.pulls.list, {
        ...context.repo,
        state: 'open',
        per_page: 100,
    });
    const candidates = open.filter(
        (o) =>
            o.number !== pr.number &&
            !isBot(o.user) &&
            Date.parse(o.created_at) < created,
    );
    if (!candidates.length) return;

    const prs = [pr, ...candidates];
    const files = await mapLimit(prs, CONCURRENCY, (p) =>
        listFiles(github, context, p.number),
    );
    const features = prs.map((p, i) => buildFeatures(p, files[i]));
    const corpus = buildCorpus(features);
    const [current, ...others] = features;

    const matches = others
        .map((other) => scorePair(current, other, corpus))
        .sort((a, b) => b.score - a.score);
    await writeSummary(core, pr.number, matches.slice(0, 5));

    const listed = matches
        .filter((m) => m.score >= NOTE_SCORE)
        .slice(0, MAX_LISTED);
    if (!listed.length) return;

    if (listed[0].score >= LABEL_SCORE) {
        await addLabel(github, context, pr.number);
        await upsertComment(github, context, pr.number, flaggedComment(listed));
    } else {
        await upsertComment(github, context, pr.number, overlapComment(listed));
    }
}

module.exports = async ({ github, context, core }) => {
    const log = (msg) => (core ? core.info(msg) : console.log(msg));
    if (context.eventName === 'issue_comment')
        return handleComment({ github, context, log });
    if (context.eventName === 'pull_request_target')
        return handlePullRequest({ github, context, core, log });
};

Object.assign(module.exports, { LABEL_SCORE, NOTE_SCORE, MARKER });
