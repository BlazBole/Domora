import { readdir, rm, rmdir } from 'node:fs/promises';
import path from 'node:path';

const archiveName = /^domora-[\w.-]+\.tar\.gz$/;
export function localDay(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Ljubljana', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const get = type => parts.find(p => p.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

// Touch only our archives, never unrelated files or symbolic links.
export async function pruneDaily(root, { keep = 15, protect = '' } = {}) {
  const days = [];
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^\d{4}-\d{2}-\d{2}$/.test(entry.name)) continue;
    const files = (await readdir(path.join(root, entry.name), { withFileTypes: true }))
      .filter(f => f.isFile() && archiveName.test(f.name)).map(f => f.name).sort().reverse();
    if (files.length) days.push({ name: entry.name, files });
  }
  days.sort((a, b) => b.name.localeCompare(a.name));
  for (const [index, day] of days.entries()) {
    for (const [fileIndex, file] of day.files.entries()) {
      const relative = `${day.name}/${file}`;
      if ((index < keep && fileIndex === 0) || relative === protect) continue;
      await rm(path.join(root, day.name, file));
    }
    await rmdir(path.join(root, day.name)).catch(error => {
      if (!['ENOTEMPTY', 'EEXIST'].includes(error.code)) throw error;
    });
  }
}
