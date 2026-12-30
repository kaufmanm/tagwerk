import { canonical, merge, sanitize } from './model.js';

/**
 * Ein Sync-Durchlauf: entfernten Stand laden, mit dem lokalen zusammenführen, lokal übernehmen
 * und – falls sich etwas geändert hat – hochladen. Hat ein anderes Gerät die Datei inzwischen
 * geändert (Konflikt), beginnt der Durchlauf neu. Unabhängig vom Speicherdienst testbar.
 *
 * download(): Promise<null | { text, rev }>
 * upload(text, rev | null): Promise<rev>; wirft bei Konflikt einen Fehler mit `conflict: true`.
 * prepare(local, remoteState): lokaler Stand vor dem Zusammenführen (z. B. ohne unberührte Beispiele).
 * Ergebnis: { uploaded, rev } – rev = Revision der Datei nach dem Durchlauf.
 */
export async function syncOnce({ download, upload, getState, setState, prepare = (s) => s, maxAttempts = 4 }) {
  for (let attempt = 1; ; attempt++) {
    const remote = await download();
    let remoteState = null;
    if (remote) {
      try {
        remoteState = sanitize(JSON.parse(remote.text));
      } catch {
        const err = new Error('remote-invalid');
        err.invalidRemote = true;
        throw err;
      }
    }

    // Kein await zwischen Lesen und Schreiben: lokale Änderungen gehen nicht verloren.
    const local = getState();
    const merged = remoteState ? merge(prepare(local, remoteState), remoteState) : local;
    if (canonical(merged) !== canonical(local)) setState(merged);

    if (remoteState && canonical(merged) === canonical(remoteState)) return { uploaded: false, rev: remote.rev };
    try {
      const rev = await upload(JSON.stringify(merged), remote?.rev ?? null);
      return { uploaded: true, rev };
    } catch (err) {
      if (err?.conflict && attempt < maxAttempts) continue;
      throw err;
    }
  }
}
