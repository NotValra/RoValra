const IGNORED_FILES =
    /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|npm-shrinkwrap\.json)$/;

const CONVENTIONAL = /^\s*([a-z]+)(?:\([^)]*\))?!?\s*[:/-]/i;

const TYPES = [
    {
        label: 'bug',
        types: ['fix', 'hotfix'],
        words: /^(fix(e[sd]|ing)?|bugfix|hotfix|bug)\b/i,
    },
    {
        label: 'enhancement',
        types: ['feat'],
        words: /^(feat(ure)?|add(s|ed|ing)?|implement(s|ed)?|introduce[sd]?|improve[sd]?|new)\b/i,
    },
    { label: 'refactor', types: ['refactor'], words: /^refactor/i },
    {
        label: 'performance',
        types: ['perf'],
        words: /^(perf|optimi[sz]e[sd]?)\b/i,
    },
];

const SIZES = [
    ['size/XS', 10],
    ['size/S', 50],
    ['size/M', 200],
    ['size/L', 500],
    ['size/XL', Infinity],
];

const CONVENTIONAL_TYPES = new Set([
    'chore',
    'docs',
    'style',
    'test',
    'ci',
    'build',
    'revert',
    'locale',
    'i18n',
]);

function typeLabels(title) {
    const text = (title || '').replace(/^\s*(\([^)]*\)|\[[^\]]*\])\s*/, '');
    const type = CONVENTIONAL.exec(text)?.[1]?.toLowerCase();
    const byType = TYPES.filter((t) => t.types.includes(type));
    if (byType.length) return new Set(byType.map((t) => t.label));
    if (type && CONVENTIONAL_TYPES.has(type)) return new Set();
    return new Set(
        TYPES.filter((t) => t.words.test(text.trim())).map((t) => t.label),
    );
}

function sizeLabel(files) {
    const lines = files
        .filter((f) => !IGNORED_FILES.test(f.filename))
        .reduce((n, f) => n + f.additions + f.deletions, 0);
    return SIZES.find(([, max]) => lines < max)[0];
}

module.exports = async ({ github, context }) => {
    const pr = context.payload.pull_request;
    const action = context.payload.action;
    const current = new Set(pr.labels.map((l) => l.name));
    const add = new Set(typeLabels(pr.title));
    const remove = new Set();

    const oldTitle = context.payload.changes?.title?.from;
    if (action === 'edited' && oldTitle !== undefined) {
        for (const label of typeLabels(oldTitle))
            if (!add.has(label)) remove.add(label);
    }

    if (action !== 'edited') {
        const files = await github.paginate(github.rest.pulls.listFiles, {
            ...context.repo,
            pull_number: pr.number,
            per_page: 100,
        });
        const size = sizeLabel(files);
        add.add(size);
        for (const label of current)
            if (label.startsWith('size/') && label !== size) remove.add(label);
    }

    const toAdd = [...add].filter((l) => !current.has(l));
    if (toAdd.length) {
        await github.rest.issues.addLabels({
            ...context.repo,
            issue_number: pr.number,
            labels: toAdd,
        });
    }
    for (const label of remove) {
        if (!current.has(label)) continue;
        await github.rest.issues
            .removeLabel({
                ...context.repo,
                issue_number: pr.number,
                name: label,
            })
            .catch((e) => {
                if (e.status !== 404) throw e;
            });
    }
};

Object.assign(module.exports, { typeLabels, sizeLabel });
