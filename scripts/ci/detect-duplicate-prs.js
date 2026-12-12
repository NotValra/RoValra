const MAINTAINERS = ['OWNER', 'MEMBER', 'COLLABORATOR'];

const normalize = (title) => title.trim().toLowerCase().replace(/\s+/g, ' ');

async function addDuplicateLabel(github, context, number) {
    await github.rest.issues.addLabels({
        ...context.repo,
        issue_number: number,
        labels: ['duplicate'],
    });
}

async function hasSufficientMergedPRs(github, context, username) {
    const query = `repo:${context.repo.owner}/${context.repo.repo} is:pr is:merged author:${username}`;
    const response = await github.rest.search.issuesAndPullRequests({
        q: query,
        per_page: 1, // to save bandwidth
    });
    return response.data.total_count >= 2;
}

module.exports = async ({ github, context }) => {
    const { eventName, payload } = context;

    if (eventName === 'issue_comment') {
        if (!payload.issue.pull_request) return;
        if (!/duplicate of #\d+/i.test(payload.comment.body)) return;

        const isMaintainer = MAINTAINERS.includes(payload.comment.author_association);
        
        if (!isMaintainer) {
            const isTrustedContributor = await hasSufficientMergedPRs(github, context, payload.comment.user.login);
            if (!isTrustedContributor) {
                console.log(`@${payload.comment.user.login}: no 2+ merged prs.`);
                return;
            }
        }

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
