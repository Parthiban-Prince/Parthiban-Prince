# GitHub profile cards — setup

## Requirements

- Node.js 20.9+ (Node 22 recommended)
- npm
- A GitHub personal access token with read access to public profile data (only needed for live data)

## Build locally

```bash
npm install
npm run fetch
npm run render
npm run preview
```

Open http://localhost:4173. The preview page shows both themes at a 1280px README width.

If `GITHUB_TOKEN` is not set, `npm run fetch` exits successfully and the stats, language and streak cards use visibly labelled sample data. To fetch live data in PowerShell:

```powershell
$env:GITHUB_TOKEN = "YOUR_TOKEN"
npm run fetch
npm run render
```

Use a fine-grained token with read-only access where possible. Do not commit the token.

## Personalize later

Edit only `profile/config.json` for your name, role, location, photo URL, about lines, stack, project cards, social links and colours. Instagram is intentionally left blank until you add your profile URL. Then run:

```bash
npm run render
```

The generated `README.md` and `profile/cards/` are the files to copy into your profile repository. Do not edit generated card SVGs by hand.

## GitHub Actions

The workflow runs daily, manually, and on relevant pushes under `profile/`. It uses the repository's built-in `GITHUB_TOKEN` and commits generated README/cards only when they change. It never pushes source changes on your behalf outside the workflow's generated files.
