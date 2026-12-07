// Bouwt de installer en publiceert hem als release op GitHub, zodat geïnstalleerde katten zichzelf updaten.
// Gebruik: eerst "version" in package.json ophogen, dan: npm run release
// Het GitHub-token komt uit de GitHub CLI (gh auth login); het staat nergens in de app of de repo.
const { execSync, execFileSync } = require('child_process');
const fs = require('fs');

const GH_CANDIDATES = ['gh', 'C:/Program Files/GitHub CLI/gh.exe'];
let token = null;
for (const gh of GH_CANDIDATES) {
  try {
    token = execFileSync(gh, ['auth', 'token'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    if (token) break;
  } catch { /* volgende proberen */ }
}
if (!token) {
  console.error('Geen GitHub-token gevonden. Log eerst in met: gh auth login');
  process.exit(1);
}

const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const tag = `v${version}`;

// Werkmap moet schoon zijn: een release hoort bij gecommitte code.
if (execSync('git status --porcelain').toString().trim()) {
  console.error('Er zijn nog niet-gecommitte wijzigingen. Eerst committen en pushen.');
  process.exit(1);
}
// Tag aanmaken en pushen (GitHub vereist een bestaande tag voor een gepubliceerde release).
const tags = execSync('git tag').toString().split('\n').map((t) => t.trim());
if (tags.includes(tag)) {
  console.error(`Tag ${tag} bestaat al. Hoog eerst "version" in package.json op.`);
  process.exit(1);
}
execSync('git push', { stdio: 'inherit' });
execSync(`git tag ${tag}`);
execSync(`git push origin ${tag}`, { stdio: 'inherit' });

console.log(`Release ${tag} bouwen en publiceren...`);
execSync('npx electron-builder --win nsis --publish always', {
  stdio: 'inherit',
  env: { ...process.env, GH_TOKEN: token },
});
console.log(`Klaar: https://github.com/IngmarDeRuiter/kat-companion/releases/tag/v${version}`);
