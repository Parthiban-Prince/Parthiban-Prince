import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(await (await import('node:fs/promises')).readFile(resolve(here, 'config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('GITHUB_TOKEN is not set. Skipping GitHub data fetch; the renderer will use clearly labelled sample data.');
  process.exit(0);
}

const username = config.github.username;
const from = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString();
const to = new Date().toISOString();
const query = `query ProfileData($login:String!, $from:DateTime!, $to:DateTime!) {
  user(login:$login) {
    name login avatarUrl url followers { totalCount }
    contributionsCollection(from:$from, to:$to) {
      totalCommitContributions restrictedContributionsCount
      contributionCalendar { totalContributions weeks { contributionDays { date contributionCount color } } }
    }
    repositories(first:100, ownerAffiliations:OWNER, orderBy:{field:UPDATED_AT,direction:DESC}) {
      totalCount nodes { name url description stargazerCount primaryLanguage { name color } languages(first:10, orderBy:SIZE) { edges { size node { name color } } } }
    }
  }
  pullRequests: search(query:"author:${username} type:pr", type:ISSUE, first:1) { issueCount }
  issues: search(query:"author:${username} type:issue", type:ISSUE, first:1) { issueCount }
  recentCommits: search(query:"author:${username} type:commits", type:COMMIT, first:10) { nodes { ... on Commit { abbreviatedOid messageHeadline committedDate url } } }
}`;

const response = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'square-profile-cards' },
  body: JSON.stringify({ query, variables: { login: username, from, to } })
});
if (!response.ok) throw new Error(`GitHub GraphQL returned ${response.status}: ${await response.text()}`);
const payload = await response.json();
if (payload.errors?.length) throw new Error(payload.errors.map(e => e.message).join('\n'));
const u = payload.data.user;
if (!u) throw new Error(`GitHub user ${username} was not found or is not accessible.`);

const languageSizes = {};
for (const repo of u.repositories.nodes) for (const edge of repo.languages.edges) {
  languageSizes[edge.node.name] = (languageSizes[edge.node.name] || 0) + edge.size;
}
const languages = Object.entries(languageSizes).sort((a,b) => b[1]-a[1]).map(([name, bytes]) => ({ name, bytes, percent: 0 }));
const totalBytes = languages.reduce((sum, item) => sum + item.bytes, 0);
for (const item of languages) item.percent = totalBytes ? item.bytes / totalBytes * 100 : 0;
const contributions = u.contributionsCollection.contributionCalendar;
const days = contributions.weeks.flatMap(w => w.contributionDays);
let best = { length: 0, start: null, end: null }, run = { length: 0, start: null, end: null };
for (const day of days) {
  if (day.contributionCount > 0) {
    if (!run.length) run.start = day.date;
    run.length++; run.end = day.date;
    if (run.length > best.length) best = { ...run };
  } else run = { length: 0, start: null, end: null };
}
let current = 0;
for (let i = days.length - 1; i >= 0 && days[i].contributionCount > 0; i--) current++;
const data = {
  fetchedAt: new Date().toISOString(), source: 'github-graphql', sample: false,
  profile: { name: u.name, login: u.login, avatarUrl: u.avatarUrl, url: u.url, followers: u.followers.totalCount },
  stats: {
    commits: u.contributionsCollection.totalCommitContributions,
    pullRequests: payload.data.pullRequests.issueCount,
    issues: payload.data.issues.issueCount,
    stars: u.repositories.nodes.reduce((n,r) => n + r.stargazerCount, 0),
    repos: u.repositories.totalCount
  },
  contributions: { total: contributions.totalContributions, days, currentStreak: current, longestStreak: best },
  languages, repositories: u.repositories.nodes, recentCommits: payload.data.recentCommits.nodes
};
const output = resolve(here, 'data/github.json');
await mkdir(dirname(output), { recursive: true });
await writeFile(output, JSON.stringify(data, null, 2));
console.log(`Saved live GitHub profile data to ${output}`);
