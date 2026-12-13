const MAINTAINERS = ['OWNER', 'MEMBER', 'COLLABORATOR'];

const normalize = (title) => title.trim().toLowerCase().replace(/\s+/g, ' ');

async function addDuplicateLabel(github, context, number) {
    await github.rest.issues.addLabels({
        ...context.repo,
        issue_number: number,
        labels: ['duplicate'],
    });
}

module.exports = async ({ github, context }) => {
    const { eventName, payload } = context;

    if (eventName === 'issue_comment') {
        if (!payload.issue.pull_request) return;
        if (!MAINTAINERS.includes(payload.comment.author_association)) return;
        if (!/duplicate of #\d+/i.test(payload.comment.body)) return;
        await addDuplicateLabel(github, context, payload.issue.number);
        return;
    }

    if (eventName !== 'pull_request_target') return;

    const current = payload.pull_request;
    const prs = await github.paginate(github.rest.pulls.list, {
        ...context.repo,
        state: 'open',
        per_page: 100,
    });

    const title = normalize(current.title);
    const isDuplicate = prs.some(
        (pr) => pr.number !== current.number && normalize(pr.title) === title,
    );

    if (isDuplicate) await addDuplicateLabel(github, context, current.number);
};
