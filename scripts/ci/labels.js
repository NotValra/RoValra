const AREA = 'c5def5';
const CODE = 'fbca04';
const META = 'ededed';
const TYPE = 'd4c5f9';

const LABELS = [
    {
        name: 'games',
        color: AREA,
        description: 'Experience pages, servers, game launch and play',
    },
    { name: 'home', color: AREA, description: 'Home page' },
    {
        name: 'profile',
        color: AREA,
        description: 'Profiles, frames and donator perks',
    },
    { name: 'avatar', color: AREA, description: 'Avatar editor' },
    {
        name: 'catalog',
        color: AREA,
        description: 'Catalog, items and inventory',
    },
    { name: 'trading', color: AREA, description: 'Trades' },
    {
        name: 'economy',
        color: AREA,
        description: 'Transactions, Robux and Premium',
    },
    { name: 'groups', color: AREA, description: 'Groups and communities' },
    {
        name: 'navigation',
        color: AREA,
        description: 'Navbar, search and privacy toggles',
    },
    {
        name: 'sitewide',
        color: AREA,
        description: 'Sitewide features, themes and onboarding',
    },
    { name: 'settings', color: AREA, description: 'RoValra settings page' },
    {
        name: 'developer',
        color: AREA,
        description: 'Developer tools and create.roblox.com',
    },
    {
        name: 'safety',
        color: AREA,
        description: 'Moderation and scam prevention',
    },
    {
        name: 'credits',
        color: AREA,
        description: 'Contributor credits and badges',
    },
    {
        name: 'core',
        color: CODE,
        description: 'Shared code used by many features',
    },
    {
        name: 'background',
        color: CODE,
        description: 'Background service worker',
    },
    {
        name: 'firefox',
        color: 'e66000',
        description: 'Firefox build and compatibility',
    },
    {
        name: 'manifest',
        color: 'b60205',
        description: 'manifest.json changed, check permissions',
    },
    { name: 'styles', color: 'f9d0c4', description: 'SCSS and CSS' },
    {
        name: 'translations',
        color: '0e8a16',
        description: 'Locales other than English',
    },
    {
        name: 'assets',
        color: 'bfdadc',
        description: 'Images, fonts and data files',
    },
    {
        name: 'build',
        color: META,
        description: 'Build scripts and tooling config',
    },
    { name: 'ci', color: META, description: 'Workflows and repo automation' },
    {
        name: 'dependencies',
        color: '0366d6',
        description: 'Pull requests that update a dependency file',
    },
    {
        name: 'documentation',
        color: '0075ca',
        description: 'Improvements or additions to documentation',
    },
    { name: 'bug', color: 'd73a4a', description: "Something isn't working" },
    {
        name: 'enhancement',
        color: 'a2eeef',
        description: 'New feature or request',
    },
    {
        name: 'refactor',
        color: TYPE,
        description: 'Code changes that keep behaviour the same',
    },
    { name: 'performance', color: TYPE, description: 'Faster or lighter' },
    {
        name: 'duplicate',
        color: 'cfd3d7',
        description: 'This issue or pull request already exists',
    },
    { name: 'size/XS', color: '3cbf00', description: 'Under 10 changed lines' },
    { name: 'size/S', color: '5d9801', description: '10 to 49 changed lines' },
    { name: 'size/M', color: '7f7203', description: '50 to 199 changed lines' },
    {
        name: 'size/L',
        color: 'a14c05',
        description: '200 to 499 changed lines',
    },
    { name: 'size/XL', color: 'c32607', description: '500+ changed lines' },
];

async function ensureLabels({ github, context }) {
    const existing = await github.paginate(
        github.rest.issues.listLabelsForRepo,
        {
            ...context.repo,
            per_page: 100,
        },
    );
    const names = new Set(existing.map((l) => l.name.toLowerCase()));
    for (const label of LABELS) {
        if (names.has(label.name.toLowerCase())) continue;
        await github.rest.issues.createLabel({ ...context.repo, ...label });
    }
}

module.exports = { LABELS, ensureLabels };
