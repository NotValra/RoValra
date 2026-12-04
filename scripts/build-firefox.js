// Creates a Firefox build in dist-firefox/ from the Chrome build in dist/.
// Firefox supports the chrome.* namespace; runtime differences are handled by
// src/content/core/firefoxCompat.js and src/firefox/. This adjusts the manifest, adds
// the background and MAIN world shims, the permission request page,
// and Firefox equivalents of ::-webkit-scrollbar CSS.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const esbuild = require('esbuild');

const root = path.join(__dirname, '..');
const srcDir = path.join(root, 'dist');
const outDir = path.join(root, 'dist-firefox');

if (!fs.existsSync(path.join(srcDir, 'manifest.json'))) {
    console.error('dist/manifest.json not found, run the Chrome build first.');
    process.exit(1);
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.cpSync(srcDir, outDir, { recursive: true });

// Point review links (review popup, extension popup, locale strings) at the
// Firefox Add-ons listing instead of the Chrome Web Store
const CHROME_REVIEW_URL =
    'https://chromewebstore.google.com/detail/rovalra-roblox-improved/njcickgebhnpgmoodjdgohkclfplejli/reviews';
const FIREFOX_REVIEW_URL =
    'https://addons.mozilla.org/en-US/firefox/addon/rovalra-roblox-improved-/reviews/';
function replaceReviewLinks(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const entryPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            replaceReviewLinks(entryPath);
            continue;
        }
        if (!/\.(js|html|json)$/.test(entry.name)) continue;
        const text = fs.readFileSync(entryPath, 'utf8');
        if (!text.includes(CHROME_REVIEW_URL)) continue;
        fs.writeFileSync(
            entryPath,
            text.replaceAll(CHROME_REVIEW_URL, FIREFOX_REVIEW_URL),
        );
    }
}
replaceReviewLinks(outDir);

const manifestPath = path.join(outDir, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

const copyFirefoxFile = (source, target) =>
    fs.copyFileSync(
        path.join(root, 'src', 'firefox', source),
        path.join(outDir, target),
    );

const BACKGROUND_COMPAT_FILE = 'firefox-background-compat.js';
copyFirefoxFile('backgroundCompat.js', BACKGROUND_COMPAT_FILE);
if (manifest.background?.service_worker) {
    manifest.background = {
        scripts: [BACKGROUND_COMPAT_FILE, manifest.background.service_worker],
    };
}

copyFirefoxFile('permissionRequest.html', 'firefox-permission-request.html');
copyFirefoxFile('permissionRequest.js', 'firefox-permission-request.js');

for (const permission of ['contextMenus', 'webNavigation']) {
    if (!manifest.optional_permissions?.includes(permission)) continue;
    manifest.optional_permissions = manifest.optional_permissions.filter(
        (optionalPermission) => optionalPermission !== permission,
    );
    if (!manifest.permissions.includes(permission)) {
        manifest.permissions.push(permission);
    }
}

const EVENT_REPLAY_FILE = 'firefox-event-replay.js';
copyFirefoxFile('eventReplay.js', EVENT_REPLAY_FILE);
manifest.content_scripts.unshift({
    matches: ['*://*.roblox.com/*'],
    js: [EVENT_REPLAY_FILE],
    run_at: 'document_start',
    world: 'MAIN',
    all_frames: false,
});

const CONTENT_CSS_FILE = 'firefox-content-css.js';
function linkContentScriptCss() {
    const cssFiles = [];
    for (const script of manifest.content_scripts) {
        if (!script.css?.length) continue;
        cssFiles.push(...script.css.filter((file) => !cssFiles.includes(file)));
        delete script.css;
    }
    if (!cssFiles.length) return;

    const loader = fs.readFileSync(
        path.join(root, 'src', 'firefox', 'contentCss.js'),
        'utf8',
    );
    fs.writeFileSync(
        path.join(outDir, CONTENT_CSS_FILE),
        `globalThis.ROVALRA_FIREFOX_CONTENT_CSS = ${JSON.stringify(cssFiles)};\n${loader}`,
    );
    const contentScript = manifest.content_scripts.find((script) =>
        script.js?.includes('content.js'),
    );
    contentScript.js.unshift(CONTENT_CSS_FILE);
}
linkContentScriptCss();

async function addFirefoxScrollbarCss() {
    const { convertWebkitScrollbarCss } = await import(
        pathToFileURL(path.join(root, 'src', 'firefox', 'scrollbarCss.mjs'))
            .href
    );
    const cssDir = path.join(outDir, 'css');
    if (!fs.existsSync(cssDir)) return;
    for (const file of fs.readdirSync(cssDir)) {
        if (!file.endsWith('.css')) continue;
        const filePath = path.join(cssDir, file);
        const css = fs.readFileSync(filePath, 'utf8');
        const firefoxCss = convertWebkitScrollbarCss(css);
        if (firefoxCss) fs.writeFileSync(filePath, `${css}\n${firefoxCss}`);
    }
}

// rovalra.com: RoValra's own APIs. rbxcdn.com: Roblox's CDN (avatar meshes and
// textures from fts.rbxcdn.com, thumbnails). Without host permission, Firefox makes
// content script requests there as CORS requests, which fail with "CORS header
// 'Origin' cannot be added".
for (const hostPermission of ['*://*.rovalra.com/*', '*://*.rbxcdn.com/*']) {
    if (!manifest.host_permissions.includes(hostPermission)) {
        manifest.host_permissions.push(hostPermission);
    }
}

// addons.mozilla.org's linter can't parse files over 5MB, and content.js is bigger
// than that even minified. So for Firefox, content.js is rebuilt from source with
// roavatar-renderer and three (about 2MB) split into their own content script,
// VENDOR_FILE, which puts their modules on globalThis.__rovalraVendor. The Draco
// decoder that build.js prepends to content.js gets its own file as well. All three
// load in order (Draco, vendor, content) and share the same content script sandbox.
// Everything is minified; keepNames keeps function/class names.
const DRACO_FILE = 'draco_decoder.js';
const VENDOR_FILE = 'rovalra-vendor.js';
const VENDOR_GLOBAL = '__rovalraVendor';
const VENDOR_IMPORT = /^(roavatar-renderer|three)(\/.*)?$/;

const minifyOptions = {
    minify: true,
    keepNames: true,
    legalComments: 'inline',
    charset: 'utf8',
};

async function splitAndMinifyContentScript() {
    const contentPath = path.join(outDir, 'content.js');
    const banner =
        fs.readFileSync(contentPath, 'utf8').match(/^\/\*![\s\S]*?\*\//)?.[0] ||
        '';
    const dracoSource = fs.readFileSync(
        path.join(
            root,
            'node_modules',
            'roavatar-renderer',
            'dist',
            'thirdparty',
            'draco',
            'javascript',
            'draco_decoder.js',
        ),
        'utf8',
    );
    fs.writeFileSync(
        path.join(outDir, DRACO_FILE),
        esbuild.transformSync(dracoSource, minifyOptions).code,
    );

    const vendorImports = new Set();
    const vendorPlugin = {
        name: 'rovalra-vendor-globals',
        setup(build) {
            build.onResolve({ filter: VENDOR_IMPORT }, (args) => {
                vendorImports.add(args.path);
                return { path: args.path, namespace: 'rovalra-vendor' };
            });
            build.onLoad(
                { filter: /.*/, namespace: 'rovalra-vendor' },
                (args) => ({
                    contents: `module.exports = globalThis.${VENDOR_GLOBAL}[${JSON.stringify(args.path)}];`,
                    loader: 'js',
                }),
            );
        },
    };

    const contentResult = await esbuild.build({
        entryPoints: [path.join(root, 'src', 'content', 'index.js')],
        bundle: true,
        write: false,
        outfile: contentPath,
        inject: [path.join(root, 'src', 'shared', 'preact-inject.js')],
        loader: { '.js': 'jsx' },
        jsx: 'automatic',
        jsxImportSource: 'preact',
        banner: { js: banner },
        plugins: [vendorPlugin],
        logLevel: 'warning',
        ...minifyOptions,
    });
    fs.writeFileSync(
        contentPath,
        contentResult.outputFiles[0].text.replaceAll(
            CHROME_REVIEW_URL,
            FIREFOX_REVIEW_URL,
        ),
    );

    const specifiers = [...vendorImports].sort();
    await esbuild.build({
        stdin: {
            contents: [
                ...specifiers.map(
                    (specifier, index) =>
                        `import * as m${index} from ${JSON.stringify(specifier)};`,
                ),
                `globalThis.${VENDOR_GLOBAL} = {`,
                ...specifiers.map(
                    (specifier, index) =>
                        `    ${JSON.stringify(specifier)}: m${index},`,
                ),
                '};',
            ].join('\n'),
            resolveDir: root,
            loader: 'js',
        },
        bundle: true,
        outfile: path.join(outDir, VENDOR_FILE),
        banner: { js: banner },
        logLevel: 'warning',
        ...minifyOptions,
    });

    const contentScript = manifest.content_scripts.find((script) =>
        script.js?.includes('content.js'),
    );
    contentScript.js.splice(
        contentScript.js.indexOf('content.js'),
        0,
        DRACO_FILE,
        VENDOR_FILE,
    );

    const MAX_PARSE_SIZE = 5 * 1024 * 1024;
    for (const file of [DRACO_FILE, VENDOR_FILE, 'content.js']) {
        const size = fs.statSync(path.join(outDir, file)).size;
        if (size > MAX_PARSE_SIZE) {
            throw new Error(
                `${file} is ${size} bytes, over the 5MB addons.mozilla.org parse limit`,
            );
        }
    }
}

manifest.browser_specific_settings = {
    gecko: {
        id: '{7f4e2a91-6c83-4d15-9b72-a0e5f3c8146d}',
        // 140 is the first Firefox that supports data_collection_permissions (also
        // needed for world: "MAIN" content scripts, which need 128+)
        strict_min_version: '140.0',
        // Required by addons.mozilla.org for new add-ons; must match the privacy
        // policy (https://www.rovalra.com/privacy/). Data sent to RoValra's servers
        // by default: OAuth tokens (authenticationInfo), Roblox user ID and username
        // (personallyIdentifyingInfo) and place/server IDs read from Roblox pages
        // (websiteContent). Playtime tracking is off by default and locked remotely,
        // so websiteActivity isn't declared; add it back if playtime is re-enabled.
        data_collection_permissions: {
            required: [
                'authenticationInfo',
                'personallyIdentifyingInfo',
                'websiteContent',
            ],
        },
    },
    // Firefox for Android supports data_collection_permissions from 142
    gecko_android: {
        strict_min_version: '142.0',
    },
};

splitAndMinifyContentScript()
    .then(() => {
        // Pretty-printed so the Firefox manifest is easy to read and diff
        fs.writeFileSync(
            manifestPath,
            `${JSON.stringify(manifest, null, 4)}\n`,
        );
        return addFirefoxScrollbarCss();
    })
    .then(() => console.log('Built Firefox extension: dist -> dist-firefox'))
    .catch((error) => {
        console.error('Failed to build Firefox extension', error);
        process.exit(1);
    });
