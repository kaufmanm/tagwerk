import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../app/js/model.js';
import { syncOnce } from '../app/js/sync-core.js';

/** Simulierte Dropbox-Datei mit Revisionsnummer (wie files/upload mit mode "update"). */
function fakeRemote() {
  const remote = { text: null, rev: null, uploads: 0, beforeUpload: null };
  remote.download = async () => (remote.text === null ? null : { text: remote.text, rev: remote.rev });
  remote.upload = async (text, rev) => {
    if (remote.beforeUpload) {
      const hook = remote.beforeUpload;
      remote.beforeUpload = null;
      await hook();
    }
    if (rev !== remote.rev) throw Object.assign(new Error('path/conflict/file/'), { conflict: true });
    remote.uploads++;
    remote.text = text;
    remote.rev = `r${remote.uploads}`;
    return remote.rev;
  };
  return remote;
}

function device(state = M.emptyState()) {
  const d = { state };
  d.getState = () => d.state;
  d.setState = (s) => {
    d.state = s;
  };
  return d;
}

const sync = (dev, remote) =>
  syncOnce({ download: remote.download, upload: remote.upload, getState: dev.getState, setState: dev.setState });

test('zwei Geräte gleichen Gewohnheiten, Haken und Löschungen ab', async () => {
  const remote = fakeRemote();
  const a = device();
  const b = device();

  a.state = M.addHabit(a.state, { id: 'h1', name: 'Lesen', categoryId: 'learning' }, 10);
  const first = await sync(a, remote);
  assert.equal(first.uploaded, true);
  assert.equal(first.rev, remote.rev, 'liefert die neue Revision der Datei');

  b.state = M.addHabit(b.state, { id: 'h2', name: 'Laufen', categoryId: 'fitness' }, 20);
  await sync(b, remote);
  assert.deepEqual(M.activeHabits(b.state).map((h) => h.id).sort(), ['h1', 'h2']);

  b.state = M.setCheck(b.state, 'h1', '2026-12-12', true, 30);
  b.state = M.setHabitDeleted(b.state, 'h2', true, 31);
  await sync(b, remote);

  await sync(a, remote);
  assert.equal(M.isChecked(a.state, 'h1', '2026-12-12'), true);
  assert.deepEqual(M.activeHabits(a.state).map((h) => h.id), ['h1']);
  assert.equal(M.canonical(a.state), M.canonical(b.state));

  const uploads = remote.uploads;
  assert.deepEqual(await sync(a, remote), { uploaded: false, rev: remote.rev }, 'nichts Neues: kein Upload');
  assert.equal(remote.uploads, uploads);
});

test('Konflikt: anderes Gerät lädt dazwischen hoch, nichts geht verloren', async () => {
  const remote = fakeRemote();
  const a = device(M.addHabit(M.emptyState(), { id: 'h1', name: 'A', categoryId: 'health' }, 10));
  const b = device(M.addHabit(M.emptyState(), { id: 'h2', name: 'B', categoryId: 'health' }, 11));
  await sync(a, remote);
  await sync(b, remote);

  a.state = M.setCheck(a.state, 'h1', '2026-12-10', true, 40);
  b.state = M.setCheck(b.state, 'h2', '2026-12-10', true, 41);
  remote.beforeUpload = () => sync(b, remote); // B schreibt zwischen A's Download und Upload
  await sync(a, remote);

  await sync(b, remote);
  for (const dev of [a, b]) {
    assert.equal(M.isChecked(dev.state, 'h1', '2026-12-10'), true);
    assert.equal(M.isChecked(dev.state, 'h2', '2026-12-10'), true);
  }
  assert.equal(M.canonical(a.state), M.canonical(b.state));
});

test('„Alle Daten löschen“ auf einem Gerät leert auch das andere', async () => {
  const remote = fakeRemote();
  const a = device(M.addHabit(M.emptyState(), { id: 'h1', name: 'A', categoryId: 'health' }, 10));
  const b = device();
  await sync(a, remote);
  await sync(b, remote);
  assert.equal(M.activeHabits(b.state).length, 1);

  b.state = M.resetAll(500);
  await sync(b, remote);
  await sync(a, remote);
  assert.equal(M.activeHabits(a.state).length, 0);
});

test('beschädigte Datei in der Dropbox wird nicht überschrieben', async () => {
  const remote = fakeRemote();
  remote.text = '{kaputt';
  remote.rev = 'r0';
  const a = device(M.addHabit(M.emptyState(), { id: 'h1', name: 'A', categoryId: 'health' }, 10));
  await assert.rejects(sync(a, remote), (err) => err.invalidRemote === true);
  assert.equal(remote.text, '{kaputt');
});
