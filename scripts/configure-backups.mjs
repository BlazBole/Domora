import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { parseEnv } from 'node:util';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function configure(root = process.cwd()) {
  root = path.resolve(root);
  if (path.basename(root).toLowerCase() !== 'domora-live') {
    throw new Error('Ukaz zaženi iz produkcijske mape Domora-live.');
  }
  const env = parseEnv(readFileSync(path.join(root, '.env'), 'utf8'));
  if (env.DOMORA_ENV !== 'production') throw new Error('To ni produkcijska .env.');
  const composePath = path.join(root, 'compose.yaml');
  const original = readFileSync(composePath, 'utf8');
  if (!/^name:\s*domora\s*$/m.test(original)) throw new Error('Pričakovana je konfiguracija projekta domora.');
  const mount = /^(\s*-\s*)(?:\.\/backups|\.\.\/backups\/domora-live):\/data\/backups(:ro)?[ \t]*\r?$/gm;
  const matches = [...original.matchAll(mount)];
  if (matches.length !== 2 || matches.filter(m => m[2] === ':ro').length !== 1) {
    throw new Error('Pričakovani sta dve povezavi map za backup in restore. compose.yaml ni bil spremenjen.');
  }
  const compose = original.replace(mount, (_, prefix, readonly = '') =>
    `${prefix}../backups/domora-live:/data/backups${readonly}`);
  const setupPath = path.join(root, 'scripts/setup.mjs');
  let setup;
  if (existsSync(setupPath)) {
    setup = readFileSync(setupPath, 'utf8');
    const old = "mkdirSync('backups',{recursive:true})";
    const updated = "mkdirSync(path.resolve('..','backups','domora-live'),{recursive:true})";
    if (!setup.includes(old) && !setup.includes(updated)) {
      throw new Error('Nepričakovana različica setup.mjs. Konfiguracija ni bila spremenjena.');
    }
    setup = setup.replace(old, updated);
  }
  const destination = path.resolve(root, '../backups/domora-live');
  mkdirSync(destination, { recursive: true });
  writeFileSync(composePath, compose);
  if (setup !== undefined) writeFileSync(setupPath, setup);
  console.log('Produkcijske kopije:', destination);
  console.log('Hramba: zadnjih 15 dni s kopijo, ena kopija na dan.');
  console.log('Stare kopije v Domora-live/backups ostanejo ohranjene.');
  return destination;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) configure();
