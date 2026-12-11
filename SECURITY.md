# Security Policy
## Supported versions

Only the **latest** release of RoValra gets security fixes. That's the version on the [Chrome Web Store](https://chromewebstore.google.com/detail/RoValra%20-%20Roblox%20Improved/njcickgebhnpgmoodjdgohkclfplejli), [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/rovalra-roblox-improved-/) and [GitHub releases](https://github.com/NotValra/RoValra/releases).

## Reporting a vulnerability

**Please don't open a public issue or PR for security problems.** Users run the extension on their Roblox account, so a public report would show everyone how to exploit the issue **before** it is fixed.

Instead:

1. Report it privately using [GitHub's private vulnerability reporting](https://github.com/NotValra/RoValra/security/advisories/new).
2. If that doesn't work, DM maintainer in the [Discord](https://discord.gg/GHd5cSKJRk) and ask for a **private way** to send the details. Don't post the details in a public channel!!!

A good report has:

- What the issue is and what someone could do with it
- Steps to reproduce it, starting from a fresh install with default settings if possible
- A **harmless** proof of concept, not something that actually steals, buys or deletes anything
- The RoValra version and browser you tested on
- Which files/lines are involved, if you know 
- Whether anything depends on the RoValra API, so we know if it needs a server side fix too

If you used AI to find the issue or write the report, please say so, same as in [CONTRIBUTING.md](CONTRIBUTING.md).

## What to expect

RoValra is maintained by real people in their free time, so please be patient. We will try to respond within a few days and provide updates while the issue is being resolved. In the meantime, please **don't share** the details publicly.
If you want, you can be credited once it's fixed.

## Scope

**In scope:**

- The RoValra extension in this repository
- Things another user or a _crafted link_ can do to a RoValra user, for example:
  - HTML/CSS injection on **Roblox** pages
  - Links that trigger actions (joins, purchases, setting changes) without the user meaning to
  - Leaking the user's Roblox session, RoValra token or other data
  - Settings files or imports that do something harmful when someone else imports them
  - Bypassing RoValra's own safeguards (account standing, donator perks, remote feature locks) in a way that affects other users or the RoValra API

**Out of scope:**

- Issues in Roblox itself, report those to [Roblox](https://hackerone.com/roblox)
- Issues that need the user to paste code into DevTools, or a malicious extension/program already running on their computer
- Changing your own local settings or storage in a way that **only affects yourself**
- Missing best practices with no realistic way to abuse them
- Spam, ddos, or scrapping `apis.rovalra.com`

## Testing rules

- Only test with your own Roblox and RoValra accounts
-** Don't access, change or delete other people's data**, and don't make purchases or trades on anyone else's behalf.
- Don't scrape or spam RoValra's API (see the [Terms of Use](https://www.rovalra.com/tou/)). One or two requests to show the issue is fineee
- Stop and report as soon as you've confirmed the issue

If you follow these rules and report privately,  your testing won't be treated as abuse.
