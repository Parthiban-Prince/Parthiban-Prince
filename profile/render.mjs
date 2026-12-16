import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const config = JSON.parse(await readFile(resolve(here, 'config.json'), 'utf8'));
const outDir = resolve(here, 'cards');
await mkdir(outDir, { recursive: true });
let github = null;
try { github = JSON.parse(await readFile(resolve(here, 'data/github.json'), 'utf8')); } catch {}
const sample = !github;
const data = github || {
  sample: true,
  stats: { commits: 128, pullRequests: 9, issues: 6, stars: 14, repos: 12 },
  languages: [{name:'JavaScript',percent:54},{name:'Python',percent:24},{name:'HTML',percent:10},{name:'CSS',percent:8},{name:'C++',percent:4}],
  contributions: { total: 386, currentStreak: 3, longestStreak: { length: 12, start: '2026-03-02', end: '2026-03-13' }, days: [] },
  profile: { followers: 0 }
};
const esc = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;');
const light = config.colors.light, dark = config.colors.dark;
const fontPath = resolve(root, 'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2');
let fontBase64 = '';
try {
  let font = await readFile(fontPath);
  try {
    const mod = await import('subset-font');
    const subset = mod.default || mod.subsetFont || mod;
    if (typeof subset === 'function') font = await subset(font, [...new Set('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,;:!?-_/()[]{}<>#@+→·'.split(''))].join(''));
  } catch (e) { console.warn('subset-font unavailable; embedding the supplied JetBrains Mono WOFF2 unchanged:', e.message); }
  fontBase64 = font.toString('base64');
} catch { console.warn('JetBrains Mono font package is not installed; SVGs use a monospace fallback until npm ci is run.'); }
let iconPack = {};
try { iconPack = await import('simple-icons'); } catch { console.warn('simple-icons unavailable; using compact custom line icons.'); }

const svgStart = (w,h,c) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Profile card"><defs><style>${fontBase64 ? `@font-face{font-family:JetBrains;src:url(data:font/woff2;base64,${fontBase64}) format('woff2');font-weight:400}` : ''}*{box-sizing:border-box}.mono{font-family:JetBrains,'JetBrains Mono',monospace}.sq{animation:squareCycle 12s infinite;animation-delay:var(--d,0s);transform-box:fill-box;transform-origin:center}@keyframes squareCycle{0%,63%{opacity:1;transform:scale(1)}70%,78%{opacity:0;transform:scale(.5)}96%,100%{opacity:1;transform:scale(1)}}.streak{animation:streakCycle 12s infinite;animation-delay:var(--d,0s)}@keyframes streakCycle{0%,63%{opacity:1;filter:none}70%,78%{opacity:0}96%,100%{opacity:1;filter:brightness(1.35)}}.flip{animation:flip 12s infinite;animation-delay:var(--d,0s);transform-box:fill-box;transform-origin:center}@keyframes flip{0%,64%{transform:rotateY(0)}70%,78%{transform:rotateY(90deg)}96%,100%{transform:rotateY(0)}}.sweep{animation:sweep 12s ease-in-out infinite}@keyframes sweep{0%,70%{transform:translateX(-500px);opacity:0}78%{opacity:.5}92%,100%{transform:translateX(1500px);opacity:0}}@media(prefers-reduced-motion:reduce){.sq,.flip,.sweep{animation:none!important;opacity:1!important;transform:none!important}}</style><clipPath id="clip"><rect x="0" y="0" width="${w}" height="${h}" rx="18"/></clipPath><linearGradient id="shine"><stop stop-color="${c.squares[4]}" stop-opacity="0"/><stop offset=".5" stop-color="${c.squares[4]}" stop-opacity=".42"/><stop offset="1" stop-color="${c.squares[4]}" stop-opacity="0"/></linearGradient></defs><g clip-path="url(#clip)"><rect width="${w}" height="${h}" rx="18" fill="${c.card}"/><rect x=".75" y=".75" width="${w-1.5}" height="${h-1.5}" rx="17.25" fill="none" stroke="${c.border}" stroke-width="1.5"/>`;
const endSvg = `</g></svg>`;
const text = (x,y,t,size=16,fill='TEXT',weight=400,extra='') => `<text class="mono" x="${x}" y="${y}" font-size="${size}" fill="${fill==='TEXT'?'var(--text)':fill}" font-weight="${weight}" ${extra}>${esc(t)}</text>`;
const colorsCss = c => `<style>:root{--text:${c.text};--muted:${c.muted}}</style>`;
const square = (x,y,size,fill,delay=0,cls='sq',rx=2) => `<rect class="${cls}" x="${x}" y="${y}" width="${size}" height="${size}" rx="${rx}" fill="${fill}" style="--d:${delay.toFixed(3)}s"/>`;
const label = (x,y,t,c) => text(x,y,t,10,c.muted,500,'letter-spacing="1.4"');
const cardShell = (w,h,c,content) => svgStart(w,h,c)+colorsCss(c)+content+endSvg;
const fmt = n => Number(n||0).toLocaleString('en-US');
const sampleTag = (c,w=1280) => sample ? `<rect x="${w-150}" y="24" width="124" height="25" rx="6" fill="${c.squares[1]}"/><text class="mono" x="${w-88}" y="41" font-size="10" fill="${c.text}" text-anchor="middle">SAMPLE DATA</text>` : '';
const save = async (name, c, svg) => writeFile(resolve(outDir, `${name}-${c===light?'light':'dark'}.svg`), svg);

async function makeFace(c) {
  const shades = c.squares;
  try {
    const sharp = (await import('sharp')).default;
    const response = await fetch(config.photo, { headers: { 'User-Agent':'profile-card-renderer' } });
    if (!response.ok) throw new Error(`avatar HTTP ${response.status}`);
    const buffer = Buffer.from(await response.arrayBuffer());
    const { data: pixels, info } = await sharp(buffer).resize(40,40,{fit:'cover',position:'centre'}).removeAlpha().raw().toBuffer({resolveWithObject:true});
    let markup = '';
    for (let y=0;y<40;y++) for (let x=0;x<40;x++) {
      const i=(y*40+x)*info.channels, r=pixels[i],g=pixels[i+1],b=pixels[i+2];
      const lum=(.2126*r+.7152*g+.0722*b)/255;
      const saturation=Math.max(r,g,b)-Math.min(r,g,b);
      const empty=lum>.83 && saturation<45;
      const level=Math.max(0,Math.min(4,Math.round((1-lum)*5)));
      markup += square(x*7.2,y*7.2,6.3,empty?c.card:shades[level],(y*40+x)*.002);
    }
    return markup;
  } catch (e) {
    console.warn(`Could not process profile photo (${e.message}); using a square-built silhouette.`);
    let m='';
    for(let y=0;y<40;y++) for(let x=0;x<40;x++) {
      const head=((x-20)**2+(y-13)**2<95), body=(y>22 && y<39 && Math.abs(x-20)<(y-18)*1.15);
      m+=square(x*7.2,y*7.2,6.3,head||body?shades[(x+y)%5]:c.card,(y*40+x)*.002);
    }
    return m;
  }
}

function pixelName(name, x0, y0, cell, c) {
  const glyphs={P:['11110','10001','10001','11110','10000','10000','10000'],A:['01110','10001','10001','11111','10001','10001','10001'],R:['11110','10001','10001','11110','10100','10010','10001'],T:['11111','00100','00100','00100','00100','00100','00100'],H:['10001','10001','10001','11111','10001','10001','10001'],I:['11111','00100','00100','00100','00100','00100','11111'],B:['11110','10001','10001','11110','10001','10001','11110'],N:['10001','11001','10101','10011','10001','10001','10001']};
  let s=''; const gap=1;
  for(let row=0;row<7;row++) for(let ci=0;ci<name.length;ci++) for(let col=0;col<5;col++) {
    const on=(glyphs[name[ci]]||glyphs.P)[row][col]==='1';
    const x=x0+ci*6*(cell+gap)+col*(cell+gap), y=y0+row*(cell+gap);
    const fill=on?c.squares[3]:c.squares[0];
    s+=square(x,y,cell,fill,(ci*5+col+row*name.length)*.025,'sq',1.5);
  }
  return s;
}

async function header(c) {
  const face=await makeFace(c); let bg='';
  for(let y=0;y<10;y++) for(let x=0;x<36;x++) bg+=square(500+x*19,y*19+35,14,c.squares[(x*7+y*3)%5],(x+y*36)*.003,'sq',2);
  const name=pixelName(config.name.toUpperCase().slice(0,8),535,75,9,c);
  const content=`${text(40,45,'// HELLO, WORLD',13,c.muted,500,'letter-spacing="2"')}${text(40,80,'${config.github.username}',12,c.muted)}<rect x="40" y="112" width="294" height="294" rx="15" fill="${c.border}"/><g transform="translate(47 119)">${face}</g><rect x="500" y="35" width="700" height="190" rx="12" fill="${c.card}" opacity=".22"/>${bg}${name}<rect class="sweep" x="500" y="30" width="190" height="210" fill="url(#shine)"/>${text(500,280,config.role,19,c.text,500)}${text(500,322,'⌖  '+config.location,15,c.muted)}${label(500,375,'OPEN SOURCE  /  BUILD IN PUBLIC',c)}${sampleTag(c)}`;
  return cardShell(1280,420,c,content);
}

function about(c) {
  const lines=config.about; let s=`${text(34,42,'$ git log --graph --oneline',16,c.text,600)}${label(34,70,'RECENT COMMITS',c)}`;
  lines.forEach((item,i)=>{
    const y=112+i*65, hash=createHash('sha1').update(item.message).digest('hex').slice(0,7);
    s+=`<path d="M48 ${y-19} V${y+24}" stroke="${c.squares[2]}" stroke-width="2" fill="none"/>${square(42,y-7,12,c.squares[3],i*.13,'sq',2)}${text(76,y,hash,13,c.squares[3],600)}${text(155,y,item.message+(i===0?'  (HEAD -> main)':''),15,c.text,400)}${text(1160,y,item.date,12,c.muted,400,'text-anchor="end"')}`;
  });
  return cardShell(1280,365,c,s);
}

const iconMap={JavaScript:'javascript',TypeScript:'typescript',React:'react', 'Tailwind CSS':'tailwindcss', 'Node.js':'nodedotjs', Express:'express',MongoDB:'mongodb',PostgreSQL:'postgresql',Python:'python',NumPy:'numpy',Pandas:'pandas','scikit-learn':'scikitlearn',OpenCV:'opencv',Git:'git',Vite:'vite', 'C++':'cplusplus',Instagram:'instagram',GitHub:'github',LinkedIn:'linkedin',Email:'gmail'};
function logo(name,c,x,y,size=25) {
  const key=iconMap[name]; const icon=key&&iconPack[`si${key[0].toUpperCase()}${key.slice(1)}`];
  if(icon?.path) return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path fill="${c.text}" d="${icon.path}"/></svg>`;
  return `<g transform="translate(${x} ${y})" fill="none" stroke="${c.text}" stroke-width="1.8"><rect x="2" y="2" width="20" height="20" rx="5"/><path d="M7 12h10M12 7v10"/></g>`;
}
function stack(c) {
  let s=`${text(32,38,'// STACK',15,c.text,600)}${label(32,62,'TOOLS I BUILD WITH',c)}`;
  config.stack.forEach((name,i)=>{
    const col=i%8,row=Math.floor(i/8),x=28+col*155,y=82+row*112;
    s+=`<g class="flip" style="--d:${i*.09}s"><rect x="${x}" y="${y}" width="137" height="88" rx="9" fill="${c.card}" stroke="${c.border}"/>${logo(name,c,x+56,y+13,25)}${text(x+68.5,y+69,name,11,c.text,500,'text-anchor="middle"')}</g>`;
  });
  return cardShell(1280,315,c,s);
}
function stats(c) {
  const values=[['COMMITS',data.stats.commits],['PULL REQUESTS',data.stats.pullRequests],['ISSUES',data.stats.issues],['STARS',data.stats.stars],['REPOS',data.stats.repos]];
  const max=Math.max(1,...values.map(v=>v[1])); let s=`${text(26,37,'// GITHUB STATS',14,c.text,600)}${sampleTag(c,630)}`;
  values.forEach(([name,val],i)=>{
    const x=26+i*116, h=35+Math.log1p(val)/Math.log1p(max)*105, y=205-h;
    const blocks=Math.max(1,Math.ceil(h/12));
    for(let b=0;b<blocks;b++) s+=square(x+13,y+h-(b+1)*12,76, c.squares[Math.min(4,Math.floor((b/blocks)*5))],(i*blocks+b)*.035,'sq',2);
    s+=text(x+51,y-10,fmt(val),18,c.text,600,'text-anchor="middle"')+text(x+51,231,name,9,c.muted,500,'text-anchor="middle"');
  });
  return cardShell(630,260,c,s);
}
function languages(c) {
  const langs=data.languages.slice(0,5); const total=langs.reduce((n,l)=>n+l.percent,0)||1;
  const squares=[]; langs.forEach((l,i)=>{ const count=Math.round(l.percent/total*100); for(let n=0;n<count;n++) squares.push(i); });
  while(squares.length<100) squares.push(-1); squares.length=100;
  let s=`${text(26,37,'// LANGUAGES',14,c.text,600)}${sampleTag(c,630)}`;
  for(let i=0;i<100;i++) s+=square(27+(i%10)*18,56+Math.floor(i/10)*18,14,squares[i]<0?c.squares[0]:c.squares[Math.min(4,1+squares[i])],i*.012,'sq',2);
  langs.forEach((l,i)=>{ const x=236+(i%2)*178,y=79+Math.floor(i/2)*45; s+=`<rect x="${x}" y="${y-9}" width="9" height="9" rx="2" fill="${c.squares[Math.min(4,i+1)]}"/>${text(x+16,y,l.name,10,c.text)}${text(x+160,y,`${Math.round(l.percent)}%`,10,c.muted,400,'text-anchor="end"')}`; });
  return cardShell(630,260,c,s);
}
function streak(c) {
  let days=data.contributions.days;
  if(!days.length) days=Array.from({length:364},(_,i)=>({date:new Date(Date.now()-(363-i)*86400000).toISOString().slice(0,10),contributionCount:((i*17+Math.floor(i/7)*11)%9===0)?1+(i%5):0}));
  const max=Math.max(1,...days.map(d=>d.contributionCount));
  const startX=32,startY=76,cell=12,gap=3; let s=`${text(32,38,'// CONTRIBUTION STREAK',15,c.text,600)}${sampleTag(c)}`;
  days.slice(-364).forEach((d,i)=>{
    const inLongest=data.contributions.longestStreak.start && d.date>=data.contributions.longestStreak.start && d.date<=data.contributions.longestStreak.end;
    const level=inLongest?4:(d.contributionCount?Math.min(4,Math.ceil(d.contributionCount/max*5)):0);
    s+=square(startX+Math.floor(i/7)*(cell+gap),startY+(i%7)*(cell+gap),cell,c.squares[level],inLongest?i*.01:i*.002,inLongest?'sq streak':'sq',2);
  });
  const sx=900;
  s+=label(sx,90,'TOTAL CONTRIBUTIONS',c)+text(sx,123,fmt(data.contributions.total),29,c.text,600);
  s+=label(sx,165,'CURRENT STREAK',c)+text(sx,196,`${data.contributions.currentStreak} days`,21,c.text,600);
  s+=label(sx,238,'LONGEST STREAK · YEAR',c)+text(sx,269,`${data.contributions.longestStreak.length} days`,21,c.text,600);
  s+=text(sx,304,`${data.contributions.longestStreak.start||'—'} → ${data.contributions.longestStreak.end||'—'}`,11,c.muted);
  return cardShell(1280,350,c,s);
}
function project(c,p,i) {
  let s=`${text(25,42,p.name,18,c.text,600)}${text(25,76,p.description,11,c.muted,400)}${text(25,106,p.language.toUpperCase(),10,c.squares[3],600)}`;
  p.tags.forEach((tag,j)=>{const x=25+j*118;s+=`<rect x="${x}" y="125" width="${Math.min(108,tag.length*7+20)}" height="25" rx="5" fill="${c.squares[0]}"/>${text(x+10,142,tag,10,c.text)}`;});
  for(let j=0;j<8;j++) for(let k=0;k<3;k++) s+=square(550+j*8,25+k*8,5,c.squares[(j+k+i)%5],(j+k)*.04,'sq',1);
  return cardShell(630,175,c,s);
}
function projectHeading(c) { return cardShell(1280,90,c,`${text(30,43,'// SELECTED PROJECTS',17,c.text,600)}${text(30,67,'A few things I have built, shipped and explored.',12,c.muted)}`); }
function linkCard(c,item) {
  return cardShell(290,84,c,`${logo(item.label,c,24,28,26)}${text(68,50,item.label,14,c.text,600)}${text(260,49,'↗',15,c.muted,400,'text-anchor="end"')}`);
}
function footer(c) {
  let s=`${text(30,44,'$ git push origin main',14,c.text,500)}`;
  for(let i=0;i<40;i++) s+=square(30+i*23,66,15,c.squares[Math.min(4,Math.floor(i/8))],i*.035,'sq',2);
  s+=text(30,119,'✓  Everything up-to-date',13,c.muted,500);
  return cardShell(1280,150,c,s);
}

const cards=[];
for(const c of [light,dark]) {
  const h=await header(c); await save('header',c,h); cards.push(['header',1280,420,'Profile header for Parthiban']);
  const a=about(c); await save('about',c,a); cards.push(['about',1280,365,'About me commit log']);
  const st=stack(c); await save('stack',c,st); cards.push(['stack',1280,315,'Technology stack']);
  const ss=stats(c); await save('stats',c,ss); cards.push(['stats',630,260,'GitHub statistics']);
  const lg=languages(c); await save('languages',c,lg); cards.push(['languages',630,260,'Programming language breakdown']);
  const sk=streak(c); await save('streak',c,sk); cards.push(['streak',1280,350,'Contribution calendar and streak']);
  const ph=projectHeading(c); await save('projects-heading',c,ph); cards.push(['projects-heading',1280,90,'Selected projects']);
  config.projects.forEach(async()=>{});
  for(let i=0;i<config.projects.length;i++){const p=project(c,config.projects[i],i);await save(`project-${i+1}`,c,p);cards.push([`project-${i+1}`,630,175,`${config.projects[i].name} project`]);}
  for(let i=0;i<config.links.length;i++){const p=linkCard(c,config.links[i]);await save(`link-${i+1}`,c,p);cards.push([`link-${i+1}`,290,84,`${config.links[i].label} link`]);}
  const f=footer(c);await save('footer',c,f);cards.push(['footer',1280,150,'Git push status']);
}

const img=(id,alt,w)=>`<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${id}-dark.svg"><img src="profile/cards/${id}-light.svg" alt="${esc(alt)}" width="${w}" style="max-width:100%;height:auto;display:block"></picture>`;
const anchor=(url,body)=>url?`<a href="${esc(url)}">${body}</a>`:body;
const sections=[];
sections.push(img('header','Parthiban — Full-stack developer based in Chennai, India',1280));
sections.push(img('about','About me shown as a git commit log',1280));
sections.push(img('stack','Technology stack shown as animated square tiles',1280));
sections.push(`<div align="center">${img('stats','GitHub commits, pull requests, issues, stars and repositories',630)}${img('languages','Programming language distribution',630)}</div>`);
sections.push(img('streak','Yearly contribution graph and streak statistics',1280));
sections.push(img('projects-heading','Selected projects',1280));
for(let i=0;i<config.projects.length;i++) sections.push(`<a href="${esc(config.projects[i].url)}"><picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/project-${i+1}-dark.svg"><img src="profile/cards/project-${i+1}-light.svg" alt="${esc(config.projects[i].name)} — ${esc(config.projects[i].description)}" width="630" style="max-width:49%;height:auto;display:inline-block"></picture></a>`);
sections.push('<div align="center">'+config.links.map((l,i)=>anchor(l.url,`<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/link-${i+1}-dark.svg"><img src="profile/cards/link-${i+1}-light.svg" alt="${esc(l.label)}" width="290" style="max-width:23%;height:auto;display:inline-block"></picture>`)).join(' ')+'</div>');
sections.push(img('footer','Git push completed — Everything up-to-date',1280));
const readme=`<!-- Generated by profile/render.mjs. Edit profile/config.json, not this file. -->\n${sections.join('\n\n')}\n`;
await writeFile(resolve(root,'README.md'),readme);

const preview=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Profile cards preview</title><style>*{box-sizing:border-box}body{margin:0;padding:32px;background:#e8e8e8;font:14px system-ui;color:#222}.wrap{max-width:1280px;margin:auto}.theme{padding:24px;border-radius:18px;margin:24px 0;background:#fff}.theme.dark{background:#090909;color:#eee}.theme h2{font:600 13px ui-monospace,monospace;letter-spacing:2px;margin:0 0 18px}.card{margin:12px 0}.pair{display:grid;grid-template-columns:1fr 1fr;gap:14px}.pair img{width:100%}.links{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.card img{width:100%;height:auto;display:block}@media(max-width:700px){body{padding:10px}.pair{grid-template-columns:1fr}.links{grid-template-columns:repeat(2,1fr)}}</style></head><body><main class="wrap"><h1>GitHub profile cards</h1><p>Local preview · README width 1280px · light and dark variants</p>${['light','dark'].map(theme=>`<section class="theme ${theme}"><h2>${theme.toUpperCase()} MODE</h2><div class="card"><img src="profile/cards/header-${theme}.svg" alt="Profile header"></div><div class="card"><img src="profile/cards/about-${theme}.svg" alt="About"></div><div class="card"><img src="profile/cards/stack-${theme}.svg" alt="Stack"></div><div class="pair"><div class="card"><img src="profile/cards/stats-${theme}.svg" alt="Stats"></div><div class="card"><img src="profile/cards/languages-${theme}.svg" alt="Languages"></div></div><div class="card"><img src="profile/cards/streak-${theme}.svg" alt="Streak"></div><div class="card"><img src="profile/cards/projects-heading-${theme}.svg" alt="Projects"></div><div class="pair">${config.projects.map((_,i)=>`<div class="card"><img src="profile/cards/project-${i+1}-${theme}.svg" alt="Project ${i+1}"></div>`).join('')}</div><div class="links">${config.links.map((_,i)=>`<div class="card"><img src="profile/cards/link-${i+1}-${theme}.svg" alt="Link ${i+1}"></div>`).join('')}</div><div class="card"><img src="profile/cards/footer-${theme}.svg" alt="Footer"></div></section>`).join('')}</main></body></html>`;
await writeFile(resolve(root,'preview.html'),preview);
console.log(`Rendered ${cards.length/2} cards in light and dark themes. README.md and preview.html generated.`);
console.log(sample ? 'Sample data labels added to stats, languages and streak cards.' : `Live GitHub data fetched at ${github.fetchedAt}.`);
