// Bouwt de installer en publiceert hem als release op GitHub, zodat geïnstalleerde katten zichzelf updaten.
// Gebruik: eerst "version" in package.json ophogen, dan: npm run release
// Het GitHub-token komt uit de GitHub CLI (gh auth login); het staat nergens in de app of de repo.
const { execSync } = require('child_process');
const fs = require('fs');

const GH_CANDIDATES = ['gh', '"C:\Program Files\GitHub CLI\gh.exe"'];
let token = null;
for (const gh of GH_CANDIDATES) {
  try {
    token = execSync(`${gh} auth token`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    if (token) break;
  } catch { /* volgende proberen */ }
}
if (!token) {
  console.error('Geen GitHub-token gevonden. Log eerst in met: gh auth login');
  process.exit(1);
}

const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
console.log(`Release v${version} bouwen en publiceren...`);
execSync('npx electron-builder --win nsis --publish always', {
  stdio: 'inherit',
  env: { ...process.env, GH_TOKEN: token },
});
console.log(`Klaar: https://github.com/IngmarDeRuiter/kat-companion/releases/tag/v${version}`);
