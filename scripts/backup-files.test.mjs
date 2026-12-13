// node --test scripts/backup-files.test.mjs
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { backupFolder } from './backup-files.mjs';

const SCRIPT = fileURLToPath(new URL('./backup-files.mjs', import.meta.url));
let root, source, dest;
const write = async (rel, text, date = new Date('2026-01-01T10:00:00Z')) => {
  const p = path.join(source, rel);
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, text);
  await fs.utimes(p, date, date);
};
const run = (day = 1, extra = {}) =>
  backupFolder({ source, dest, keepDays: 14, margin: 0, now: new Date(2026, 5, day, 3), ...extra });
const tree = async (dir) =>
  (await fs.readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []))
    .filter((e) => e.isFile())
    .map((e) => path.relative(dir, path.join(e.parentPath, e.name)).replaceAll('\\', '/'))
    .sort();
const current = () => tree(path.join(dest, 'actuel'));
const old = () => tree(path.join(dest, 'anciens'));
const read = (rel) => fs.readFile(path.join(dest, rel), 'utf8');

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'digomis-'));
  source = path.join(root, 'cloud');
  dest = path.join(root, 'copie', 'cloud');
  await write('users/u1/été à la mer.jpg', 'photo');
  await write('shared/doc.txt', 'version 1');
  await write('.trash/x/vieux.txt', 'corbeille');
  await fs.mkdir(path.join(source, 'shared/vide'));
});
afterEach(() => fs.rm(root, { recursive: true, force: true }));

test('copie tout, puis seulement les changements', async () => {
  assert.equal((await run()).copied, 3);
  assert.deepEqual(await current(), ['.trash/x/vieux.txt', 'shared/doc.txt', 'users/u1/été à la mer.jpg']);
  assert.ok((await fs.stat(path.join(dest, 'actuel/shared/vide'))).isDirectory());
  const again = await run(2);
  assert.deepEqual([again.copied, again.removed, again.errors], [0, 0, []]);
  assert.deepEqual(await old(), []);
});

test('un fichier remplacé ou supprimé est gardé 14 jours', async () => {
  await run(1);
  await write('shared/doc.txt', 'version 2', new Date('2026-02-01'));
  await fs.rm(path.join(source, 'users/u1/été à la mer.jpg'));
  await run(2);
  assert.equal(await read('actuel/shared/doc.txt'), 'version 2');
  assert.equal(await read('anciens/2026-06-02_03-00-00/shared/doc.txt'), 'version 1');
  assert.equal(await read('anciens/2026-06-02_03-00-00/users/u1/été à la mer.jpg'), 'photo');
  await run(15);
  assert.equal((await old()).length, 2);
  await run(17);
  assert.deepEqual(await old(), []);
  assert.equal(await read('actuel/shared/doc.txt'), 'version 2');
});

test('un fichier devient un dossier, et inversement', async () => {
  await run(1);
  await fs.rm(path.join(source, 'shared/doc.txt'));
  await write('shared/doc.txt/dedans.txt', 'a');
  await fs.rm(path.join(source, '.trash/x'), { recursive: true });
  await write('.trash/x', 'b');
  const r = await run(2);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(await current(), ['.trash/x', 'shared/doc.txt/dedans.txt', 'users/u1/été à la mer.jpg']);
  assert.equal((await old()).length, 2);
});

test('disque du Cloud débranché : la copie n’est pas touchée', async () => {
  await run(1);
  await fs.rm(source, { recursive: true });
  await assert.rejects(run(2), /vide ou introuvable/);
  await fs.mkdir(source);
  await assert.rejects(run(2), /vide ou introuvable/);
  assert.equal((await current()).length, 3);
});

test('disparition massive : copies gardées sans limite', async () => {
  for (let i = 0; i < 40; i++) await write(`shared/${i}.txt`, String(i));
  await run(1);
  for (let i = 0; i < 40; i++) await fs.rm(path.join(source, `shared/${i}.txt`));
  assert.match((await run(2)).suspicious, /_a-verifier$/);
  await run(30);
  assert.equal((await old()).length, 40);
});

test('pas assez de place : rien n’est modifié', async () => {
  await run(1);
  await write('shared/doc.txt', 'version 2', new Date('2026-02-01'));
  await assert.rejects(run(2, { margin: Number.MAX_SAFE_INTEGER }), /pas assez de place/);
  assert.equal(await read('actuel/shared/doc.txt'), 'version 1');
});

test('restes de copie nettoyés, envois en cours ignorés', async () => {
  await write('shared/.digomis-upload-ab12', 'moitié');
  await run(1);
  await fs.writeFile(path.join(dest, 'actuel/shared/.digomis-copie-99'), 'reste');
  await run(2);
  assert.equal((await current()).length, 3);
  assert.deepEqual(await old(), []);
});

test('refuse une copie dans le dossier d’origine', async () => {
  await assert.rejects(run(1, { dest: path.join(source, 'copie') }), /l'un dans l'autre/);
});

test('en ligne de commande : un dossier en échec n’empêche pas l’autre', async () => {
  const out = path.join(root, 'copie');
  const go = () => spawnSync(process.execPath, [SCRIPT, out, '14', `cloud=${source}`, `family=${path.join(root, 'absent')}`], { encoding: 'utf8' });
  const first = go();
  // Family sans aucun fichier : normal, pas une erreur.
  assert.equal(first.status, 0, first.stderr);
  assert.match(await fs.readFile(path.join(out, 'LISEZ-MOI.txt'), 'utf8'), /cloud : 3 fichiers/);
  await fs.rm(source, { recursive: true });
  assert.equal(go().status, 1);
  assert.match(await fs.readFile(path.join(out, 'LISEZ-MOI.txt'), 'utf8'), /cloud : ÉCHEC/);
});

test('dossier illisible : ses fichiers ne passent pas pour supprimés', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, async () => {
  await run(1);
  await fs.chmod(path.join(source, 'shared'), 0);
  const r = await run(2);
  await fs.chmod(path.join(source, 'shared'), 0o700);
  assert.equal(r.errors.length, 1);
  assert.equal((await current()).length, 3);
});
