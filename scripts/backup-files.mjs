// Copie des fichiers de Digomis (Cloud, justificatifs de Family), lancée par backup.sh :
//
//   node scripts/backup-files.mjs DESTINATION JOURS nom=DOSSIER [nom=DOSSIER…]
//
//   DESTINATION/<nom>/actuel/…           copie à l'identique (seuls les changements sont recopiés)
//   DESTINATION/<nom>/anciens/<date>/…   ce qui a été supprimé ou remplacé ce jour-là,
//                                        gardé JOURS jours
//
// Ne modifie jamais les dossiers d'origine. Fonctionne sur ext4, NTFS et exFAT.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TMP = '.digomis-copie-';
const UPLOAD_TMP = '.digomis-upload-'; // envois en cours du Cloud (UPLOAD_TMP_PREFIX)
const GIB = 1024 ** 3;
const size = (n) => (n >= GIB ? `${(n / GIB).toFixed(1)} Go` : `${Math.ceil(n / 1024 ** 2)} Mo`);
const pad = (n) => String(n).padStart(2, '0');
const stampOf = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
const inside = (child, parent) => {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
};

/** Fichiers (chemin relatif → taille et date) et dossiers sous `root`. Liens symboliques ignorés. */
async function walk(root) {
  const files = new Map();
  const dirs = new Set();
  const errors = [];
  const visit = async (rel) => {
    let entries;
    try {
      entries = await fs.readdir(path.join(root, rel), { withFileTypes: true });
    } catch (err) {
      if (err.code !== 'ENOENT') errors.push(`${rel || root} : ${err.message}`);
      return;
    }
    for (const e of entries) {
      const child = path.join(rel, e.name);
      if (e.isDirectory()) {
        dirs.add(child);
        await visit(child);
      } else if (e.isFile()) {
        try {
          const st = await fs.lstat(path.join(root, child));
          files.set(child, { size: st.size, mtimeMs: st.mtimeMs });
        } catch (err) {
          if (err.code !== 'ENOENT') errors.push(`${child} : ${err.message}`);
        }
      }
    }
  };
  await visit('');
  return { files, dirs, errors };
}

async function nearestExisting(p) {
  for (;;) {
    const st = await fs.stat(p).catch(() => null);
    if (st || path.dirname(p) === p) return { path: p, st };
    p = path.dirname(p);
  }
}

/** Un disque débranché laisse un dossier vide sur le disque système : ne pas le remplir. */
export async function assertDiskPresent(dest) {
  if (!/^\/(mnt|media|run\/media)\//.test(dest)) return;
  const [target, system] = [await nearestExisting(dest), await fs.stat('/')];
  if (target.st?.dev === system.dev) {
    throw new Error(`le disque de sauvegarde n'est pas branché (ou pas monté) : ${dest}`);
  }
}

async function purgeOld(oldRoot, keepDays, now) {
  const limit = stampOf(new Date(now.getTime() - keepDays * 24 * 3600 * 1000));
  for (const name of await fs.readdir(oldRoot).catch(() => [])) {
    // Les dossiers « …_a-verifier » ne correspondent pas : jamais effacés tout seuls.
    if (/^\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d$/.test(name) && name < limit) {
      await fs.rm(path.join(oldRoot, name), { recursive: true, force: true });
    }
  }
}

/** Met à jour la copie d'un dossier. `margin` : place à laisser libre sur le disque. */
export async function backupFolder({ source, dest, keepDays, now = new Date(), margin = 5 * GIB }) {
  const current = path.join(dest, 'actuel');
  const oldRoot = path.join(dest, 'anciens');
  if (inside(path.resolve(dest), path.resolve(source)) || inside(path.resolve(source), path.resolve(dest))) {
    throw new Error(`la sauvegarde et le dossier d'origine sont l'un dans l'autre : ${source} et ${dest}`);
  }

  const src = await walk(source);
  const dst = await walk(current);
  // Dossier d'origine absent ou totalement vide : disque débranché, pas un ménage.
  if (src.files.size === 0 && src.dirs.size === 0) {
    if (src.errors.length) throw new Error(`dossier illisible : ${src.errors[0]}`);
    if (dst.files.size) throw new Error(`${source} est vide ou introuvable (disque débranché ?) : copie précédente gardée`);
    return { copied: 0, bytes: 0, removed: 0, total: 0, errors: [], suspicious: null };
  }
  const errors = [...src.errors, ...dst.errors];

  for (const rel of src.files.keys()) if (path.basename(rel).startsWith(UPLOAD_TMP)) src.files.delete(rel);
  // Restes d'une sauvegarde interrompue.
  for (const rel of dst.files.keys()) {
    if (!path.basename(rel).startsWith(TMP)) continue;
    await fs.rm(path.join(current, rel), { force: true });
    dst.files.delete(rel);
  }

  // 2 s de tolérance : précision des dates en FAT / exFAT.
  const changed = [...src.files].filter(([rel, f]) => {
    const old = dst.files.get(rel);
    return !old || old.size !== f.size || Math.abs(old.mtimeMs - f.mtimeMs) > 2000;
  });
  // Un dossier illisible ferait croire que ses fichiers ont été supprimés.
  const gone = src.errors.length ? [] : [...dst.files.keys()].filter((rel) => !src.files.has(rel));

  await purgeOld(oldRoot, keepDays, now);
  await fs.mkdir(current, { recursive: true, mode: 0o700 });

  const needed = changed.reduce((sum, [, f]) => sum + f.size, 0);
  const disk = await fs.statfs(current);
  const free = disk.bavail * disk.bsize;
  if (needed > 0 && needed + margin > free) {
    throw new Error(
      `pas assez de place dans ${dest} : ${size(needed)} à copier, ${size(free)} libres ` +
        `(${size(margin)} doivent le rester). Indiquez un autre disque dans FILES_BACKUP_DIR`,
    );
  }

  // Plus de la moitié des fichiers disparus d'un coup : gardés jusqu'à vérification.
  const suspicious = gone.length >= 20 && gone.length > dst.files.size / 2;
  const oldDir = path.join(oldRoot, stampOf(now) + (suspicious ? '_a-verifier' : ''));
  const setAside = async (rel) => {
    const target = path.join(oldDir, rel);
    await fs.mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
    await fs.rename(path.join(current, rel), target);
  };

  let removed = 0;
  for (const rel of gone) {
    try {
      await setAside(rel);
      removed++;
    } catch (err) {
      errors.push(`${rel} : ${err.message}`);
    }
  }
  if (!src.errors.length) {
    // Les plus profonds d'abord ; rmdir refuse de toute façon un dossier non vide.
    for (const rel of [...dst.dirs].filter((d) => !src.dirs.has(d)).sort((a, b) => b.length - a.length)) {
      await fs.rmdir(path.join(current, rel)).catch(() => {});
    }
  }
  for (const rel of src.dirs) {
    await fs.mkdir(path.join(current, rel), { recursive: true, mode: 0o700 }).catch((err) => errors.push(`${rel} : ${err.message}`));
  }

  let copied = 0;
  let bytes = 0;
  for (const [rel, f] of changed) {
    const target = path.join(current, rel);
    const tmp = path.join(path.dirname(target), `${TMP}${process.pid}`);
    try {
      await fs.copyFile(path.join(source, rel), tmp);
      await fs.chmod(tmp, 0o600).catch(() => {});
      // Date lue AVANT la copie : un fichier modifié pendant la copie sera repris la fois suivante.
      await fs.utimes(tmp, new Date(), new Date(f.mtimeMs));
      if (dst.files.has(rel)) await setAside(rel);
      else if (await fs.lstat(target).catch(() => null)) {
        throw new Error('un fichier du même nom (aux majuscules près) est déjà copié, ce disque ne les distingue pas');
      }
      await fs.rename(tmp, target);
      copied++;
      bytes += f.size;
    } catch (err) {
      await fs.rm(tmp, { force: true }).catch(() => {});
      // Disparu entre-temps (déplacé, supprimé) : la prochaine sauvegarde s'en occupe.
      const vanished = err.code === 'ENOENT' && !(await fs.lstat(path.join(source, rel)).catch(() => null));
      if (!vanished) errors.push(`${rel} : ${err.message}`);
    }
  }
  return { copied, bytes, removed, total: src.files.size, errors, suspicious: suspicious ? oldDir : null };
}

async function main([dest, days, ...folders]) {
  if (!dest || !/^\d+$/.test(days ?? '') || !folders.length) {
    console.error('Usage : node backup-files.mjs DESTINATION JOURS nom=DOSSIER…');
    return 2;
  }
  process.umask(0o077); // fichiers privés : lisibles par root seulement
  await assertDiskPresent(dest);
  await fs.mkdir(dest, { recursive: true });

  let failed = false;
  const report = [];
  for (const folder of folders) {
    const name = folder.slice(0, folder.indexOf('='));
    const source = folder.slice(name.length + 1);
    try {
      const r = await backupFolder({ source, dest: path.join(dest, name), keepDays: Number(days) });
      const line = `${name} : ${r.total} fichiers, ${r.copied} copiés (${size(r.bytes)}), ${r.removed} supprimés ou déplacés`;
      console.log(`  ${line}`);
      report.push(line);
      if (r.suspicious) {
        console.error(`  [!] ${name} : plus de la moitié des fichiers ont disparu du dossier d'origine. Leur copie est gardée sans limite dans ${r.suspicious}`);
      }
      if (r.errors.length) {
        failed = true;
        report.push(`${name} : ${r.errors.length} ERREUR(S)`);
        for (const e of r.errors.slice(0, 20)) console.error(`  [!] ${name} : ${e}`);
        if (r.errors.length > 20) console.error(`  [!] … et ${r.errors.length - 20} autres erreurs`);
      }
    } catch (err) {
      failed = true;
      console.error(`  [!] ${name} : ${err.message}`);
      report.push(`${name} : ÉCHEC, ${err.message}`);
    }
  }
  await fs.writeFile(
    path.join(dest, 'LISEZ-MOI.txt'),
    `Sauvegarde des fichiers de Digomis

Dernier passage : ${stampOf(new Date())}
${report.join('\n')}

  <nom>/actuel/          copie à l'identique
  <nom>/anciens/<date>/  fichiers supprimés ou remplacés ce jour-là, gardés ${days} jours

Pour récupérer des fichiers : docs/install-zorin.md, « Restaurer une sauvegarde ».
`,
  );
  return failed ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2)).catch((err) => {
    console.error(`  [!] ${err.message}`);
    return 1;
  });
}
