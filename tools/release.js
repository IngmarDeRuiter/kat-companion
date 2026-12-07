// Bouwt de installer en publiceert hem als release op GitHub, zodat geïnstalleerde katten zichzelf updaten.
// Gebruik: eerst "version" in package.json ophogen, dan: npm run release
// Het GitHub-token komt uit de GitHub CLI (gh auth login); het staat nergens in de app of de repo.
const { execSync, execFileSync } = require('child_process');
const fs = require('fs');

const GH_CANDIDATES = ['gh', 'C:/Program Files/GitHub CLI/gh.exe'];
let token = null;
let GH = null;
for (const gh of GH_CANDIDATES) {
  try {
    token = execFileSync(gh, ['auth', 'token'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    if (token) { GH = gh; break; }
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

// Eerst zelf een concept-release aanmaken. electron-builder uploadt bestanden tegelijk en maakt anders
// per bestand een eigen release aan (gebeurd bij v1.0.0: twee releases met dezelfde tag).
execFileSync(GH, ['release', 'create', tag, '--draft', '--title', version, '--notes', `Versie ${version}`], { stdio: 'inherit' });

console.log(`Release ${tag} bouwen en uploaden...`);
execSync('npx electron-builder --win nsis --publish always -c.publish.releaseType=draft', {
  stdio: 'inherit',
  env: { ...process.env, GH_TOKEN: token },
});

// Controleren dat alles erin staat, dan pas publiceren (geïnstalleerde katten zien hem vanaf nu).
const assets = JSON.parse(execFileSync(GH, ['release', 'view', tag, '--json', 'assets']).toString())
  .assets.map((a) => a.name);
const needed = [`Kat-Setup-${version}.exe`, `Kat-Setup-${version}.exe.blockmap`, 'latest.yml'];
const missing = needed.filter((n) => !assets.includes(n));
if (missing.length) {
  console.error(`Release blijft concept, er ontbreekt: ${missing.join(', ')}`);
  process.exit(1);
}
execFileSync(GH, ['release', 'edit', tag, '--draft=false', '--latest'], { stdio: 'inherit' });
console.log(`Klaar: https://github.com/IngmarDeRuiter/kat-companion/releases/tag/${tag}`);
