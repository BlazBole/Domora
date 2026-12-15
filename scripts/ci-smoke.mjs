// Disposable GitHub runner only. Never run this against a user's installation.
import { mkdirSync, realpathSync, readFileSync, writeFileSync, chmodSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { parseEnv } from 'node:util';
import { spawnSync } from 'node:child_process';
import { instances, run } from './instance.mjs';
if (process.env.GITHUB_ACTIONS !== 'true' || process.env.CI !== 'true')
  throw new Error('To je preizkus samo za prazen GitHub Actions runner.');
if (existsSync('.env')) throw new Error('CI zahteva prazen checkout brez .env.');
const mode = process.argv[2],
  i = instances[mode];
if (!i) throw new Error('Izberi prod ali razvoj.');
run(process.execPath, ['scripts/setup.mjs', '--env', mode]);
if (mode === 'prod')
  writeFileSync(
    '.env',
    readFileSync('.env', 'utf8') + '\nSMTP_HOST=unused.example.test\nMAIL_FROM="Test <test@example.test>"\n',
  );
chmodSync('.env', 0o644); // Generated disposable test secrets, never production credentials.
const project = 'domora-ci-' + mode + '-' + randomBytes(6).toString('hex');
const serviceNames =
  mode === 'prod'
    ? ['app', 'migrate', 'storage-init', 'reset']
    : ['app', 'migrate', 'storage-init', 'migration', 'check'];
writeFileSync(
  '.ci-images.yaml',
  'services:\n' + serviceNames.map((s) => '  ' + s + ':\n    image: ' + project + ':app\n').join(''),
);
// The backup bind mount is outside the checkout. Avoid taking ownership of the runner's parent.
const backups = '../backups/domora-live';
if (mode === 'prod') {
  mkdirSync(backups, { recursive: true });
  run('sudo', ['chown', '1000:1000', realpathSync(backups)]);
} else run('sudo', ['chown', '-R', '1000:1000', process.cwd()]);
const args = ['compose', '-p', project, '-f', i.file, '-f', '.ci-images.yaml'];
const docker = (x) => run('docker', [...args, ...x]);
try {
  docker(['config', '--quiet']);
  docker(['pull', 'database', ...(mode === 'razvoj' ? ['mailpit'] : [])]);
  docker(['build', 'app', ...(mode === 'prod' ? ['backup'] : [])]);
  docker(['up', '-d', '--no-build', '--wait', '--wait-timeout', '360']);
  const env = parseEnv(readFileSync('.env', 'utf8'));
  const response = await fetch(env.APP_URL.replace('localhost', '127.0.0.1') + '/api/health');
  if (!response.ok) throw new Error('Health check failed.');
  const services = spawnSync('docker', [...args, 'config', '--services'], { encoding: 'utf8' }).stdout.split(
    '\n',
  );
  if (mode === 'razvoj') {
    if (services.includes('backup')) throw new Error('Development unexpectedly contains backups.');
    const mail = await fetch(env.DEV_MAIL_URL.replace('localhost', '127.0.0.1'));
    if (!mail.ok) throw new Error('Mailpit is not available.');
  } else {
    docker(['run', '--rm', '--no-deps', 'backup', '--once']);
    const files = spawnSync('sudo', ['find', backups, '-type', 'f', '-printf', '%P\\n'], {
      encoding: 'utf8',
    });
    if (files.status !== 0) throw new Error('Cannot inspect production backup directory.');
    const archives = files.stdout
      .split('\n')
      .filter((f) => /^\d{4}-\d{2}-\d{2}\/domora-.*\.tar\.gz$/.test(f));
    if (!archives.length) throw new Error('Production backup was not written to the expected host path.');
    const archive = backups + '/' + archives.sort().at(-1);
    const listing = spawnSync('sudo', ['tar', '-tzf', archive], { encoding: 'utf8' });
    if (
      listing.status !== 0 ||
      !['manifest.json', 'database.dump', 'uploads/'].every((name) =>
        listing.stdout.split('\n').includes(name),
      )
    )
      throw new Error('Incomplete backup archive.');
    console.log('Verified production archive structure.');
  }
} finally {
  spawnSync('docker', [...args, 'ps', '-a'], { stdio: 'inherit' });
  spawnSync('docker', [...args, 'logs', '--tail', '100'], { stdio: 'inherit' });
  // Unique disposable project on a fresh hosted runner; this never targets user machines.
  spawnSync('docker', [...args, 'down', '-v', '--remove-orphans'], { stdio: 'inherit' });
}
