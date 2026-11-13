import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseEnv } from 'node:util';
import { fileURLToPath } from 'node:url';

export const repository = 'https://github.com/BlazBole/Domora.git';
function git(root, args, optional = false) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    if (optional) return null;
    throw new Error((result.stderr || result.stdout || 'Git ukaz ni uspel.').trim());
  }
  return result.stdout.trim();
}
const normal = value => path.resolve(value).toLowerCase();
const privateFile = file => file !== '.env.example' && (
  /(^|\/)\.env(?:\.|$)/.test(file) ||
  /(^|\/)(?:backups|uploads|node_modules|\.next)\//.test(file) ||
  /(^|\/)\.domora-instance\.json$/.test(file)
);

export function patchFile(file, input) {
  let output = input;
  const replace = (a, b) => { output = output.split(a).join(b); };
  if (file === 'scripts/instance.mjs') {
    replace("branch:'prod'", "branch:'main'");
    replace("branch:'razvoj'", "branch:'develop'");
    if (!output.includes("branch:'main'") || !output.includes("branch:'develop'")) {
      throw new Error('Nepričakovana oblika instance.mjs; datotek nismo prepisali.');
    }
  } else if (file === 'scripts/setup-worktrees.mjs') {
    for (const [from, to] of [
      ["../Domora-razvoj", "../Domora"],
      ["['init','-b','prod']", "['init','-b','main']"],
      ["branch!=='prod'", "branch!=='main'"],
      ["branch==='razvoj'", "branch==='develop'"],
      ["refs/heads/prod", "refs/heads/main"],
      ["['switch','-c','prod']", "['switch','-c','main']"],
      ["refs/heads/razvoj", "refs/heads/develop"],
      ["['branch','razvoj']", "['branch','develop']"],
      ["['branch','--show-current'])!=='razvoj'", "['branch','--show-current'])!=='develop'"],
      ["['worktree','add',target,'razvoj']", "['worktree','add',target,'develop']"],
      ["Veja prod že obstaja", "Veja main že obstaja"],
      ["Veja razvoj še nima nove konfiguracije. Najprej vanjo združi vejo prod.", "Veja develop še nima nove konfiguracije. Najprej vanjo združi vejo main."],
      ["(prod)\\nRazvoj:", "(main)\\nRazvoj:"],
      ["(razvoj)\\nUstvarjeni", "(develop)\\nUstvarjeni"],
    ]) replace(from, to);
    // Track files omitted by the original 1.2 setup, without changing runtime secrets.
    const match = output.match(/export const trackedPaths=\[(.*?)\];/s);
    if (!match) throw new Error('Nepričakovan seznam trackedPaths.');
    let entries = [...match[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
    for (const entry of ['prisma.config.ts', 'tests', 'GIT-MAIN-DEVELOP.md', 'NAVODILA-BACKUPS.md']) {
      if (!entries.includes(entry)) entries.push(entry);
    }
    const list = [...new Set(entries)].sort().map(entry => `'${entry}'`).join(',');
    output = output.replace(match[0], `export const trackedPaths=[${list}];`);
    if (!output.includes("['branch','develop']") || !output.includes("branch!=='main'")) {
      throw new Error('Nepričakovana oblika setup-worktrees.mjs.');
    }
  } else if (file === 'scripts/promote.mjs') {
    replace('../Domora-razvoj', '../Domora');
    replace('Merge tested razvoj into prod', 'Merge tested develop into main');
    replace('git push origin prod', 'git push origin main');
  } else if (file === '.github/workflows/ci.yml') {
    replace('branches: [razvoj, prod]', 'branches: [develop, main]');
  } else if (file === 'tests/environments.test.mjs') {
    replace("assert.equal(git(prod,['branch','--show-current']),'prod')", "assert.equal(git(prod,['branch','--show-current']),'main')");
    replace("assert.equal(git(dev,['branch','--show-current']),'razvoj')", "assert.equal(git(dev,['branch','--show-current']),'develop')");
  }
  return output;
}

export function prepareGithub(prod = process.cwd()) {
  prod = fs.realpathSync(prod);
  if (path.basename(prod).toLowerCase() !== 'domora-live') {
    throw new Error('Zaženi iz produkcijske mape Domora-live.');
  }
  const dev = fs.realpathSync(path.resolve(prod, '../Domora'));
  const roots = [{ root: prod, old: 'prod', target: 'main', env: 'production' },
    { root: dev, old: 'razvoj', target: 'develop', env: 'development' }];
  const common = git(prod, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
  const remote = git(prod, ['remote', 'get-url', 'origin'], true);
  if (remote !== null && remote !== repository) {
    throw new Error('Origin že kaže drugam. Obstoječega naslova nismo spremenili.');
  }
  const history = git(prod, ['log', '--all', '--pretty=format:', '--name-only']);
  for (const item of roots) {
    if (normal(git(item.root, ['rev-parse', '--show-toplevel'])) !== normal(item.root) ||
        normal(git(item.root, ['rev-parse', '--path-format=absolute', '--git-common-dir'])) !== normal(common)) {
      throw new Error('Mapi nista delovni drevesi istega repozitorija.');
    }
    const env = parseEnv(fs.readFileSync(path.join(item.root, '.env'), 'utf8'));
    if (env.DOMORA_ENV !== item.env) throw new Error('Oznaka okolja ni pravilna: ' + item.root);
    item.current = git(item.root, ['branch', '--show-current']);
    if (![item.old, item.target].includes(item.current)) throw new Error('Nepričakovana veja: ' + item.current);
    if (item.current !== item.target && git(prod, ['show-ref', '--verify', 'refs/heads/' + item.target], true) !== null) {
      throw new Error('Lokalna veja ' + item.target + ' že obstaja. Nobene veje nismo prepisali.');
    }
    const paths = [history, git(item.root, ['ls-files'])].join('\n').split('\n');
    if (paths.some(privateFile)) throw new Error('Zgodovina ali indeks vsebuje zasebne/runtime datoteke. Pred pushom je potreben pregled.');
    for (const file of ['.env', '.domora-instance.json', 'backups/test.tar.gz', 'uploads/test.pdf']) {
      if (git(item.root, ['check-ignore', file], true) === null) {
        throw new Error('Datoteka ni izključena iz Git-a: ' + file);
      }
    }
  }
  const files = ['scripts/instance.mjs', 'scripts/setup-worktrees.mjs', 'scripts/promote.mjs',
    '.github/workflows/ci.yml', 'tests/environments.test.mjs'];
  const plan = [];
  for (const item of roots) {
    for (const file of files) {
      const location = path.join(item.root, file);
      // Tests were omitted from the old Git setup. Copy only missing originals;
      // never overwrite existing development work.
      const origin = fs.existsSync(location) ? location : path.join(prod, file);
      if (!fs.existsSync(origin)) {
        if (file.startsWith('tests/')) continue;
        throw new Error('Manjka datoteka: ' + location);
      }
      plan.push({ location, content: patchFile(file, fs.readFileSync(origin, 'utf8')) });
    }
    const sourceTests = path.join(prod, 'tests');
    if (fs.existsSync(sourceTests)) {
      for (const file of fs.readdirSync(sourceTests)) {
        const source = path.join(sourceTests, file), location = path.join(item.root, 'tests', file);
        if (fs.statSync(source).isFile() && !fs.existsSync(location) && !plan.some(p => p.location === location)) {
          plan.push({ location, content: fs.readFileSync(source) });
        }
      }
    }
  }
  for (const item of roots) {
    if (item.current !== item.target) git(item.root, ['branch', '-m', item.target]);
  }
  for (const entry of plan) {
    fs.mkdirSync(path.dirname(entry.location), { recursive: true });
    fs.writeFileSync(entry.location, entry.content);
  }
  if (remote === null) git(prod, ['remote', 'add', 'origin', repository]);
  console.log('Produkcija: ' + prod + ' [main]');
  console.log('Razvoj: ' + dev + ' [develop]');
  console.log('Origin: ' + repository);
  console.log('Datoteke so pripravljene. Commit, merge in push še niso bili izvedeni.');
  console.log('Ukazi za okolji ostajajo prod in razvoj; podatki in .env so ohranjeni.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { prepareGithub(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
