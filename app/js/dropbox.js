// Dropbox-Anbindung direkt aus dem Browser: OAuth 2 mit PKCE (ohne Server, ohne App-Secret).
// Gespeichert wird eine Datei im App-Ordner der Dropbox des Nutzers.

import { DROPBOX_APP_KEY } from './config.js';

const AUTH_KEY = 'tagwerk:dropbox:auth';
const PKCE_KEY = 'tagwerk:dropbox:pkce';
const FILE_PATH = '/tagwerk.json';
const API = 'https://api.dropboxapi.com';
const CONTENT = 'https://content.dropboxapi.com';

export class DropboxError extends Error {
  constructor(message, extra = {}) {
    super(message);
    Object.assign(this, extra);
  }
}

function readJSON(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function writeJSON(key, value) {
  if (value == null) localStorage.removeItem(key);
  else localStorage.setItem(key, JSON.stringify(value));
}

export const isConfigured = () => typeof DROPBOX_APP_KEY === 'string' && DROPBOX_APP_KEY.trim() !== '';
export const getAuth = () => readJSON(AUTH_KEY);
export const isConnected = () => isConfigured() && !!getAuth()?.refreshToken;
/** Immer die Ordner-Adresse (…/tagwerk/), auch wenn die Seite als …/index.html geöffnet wurde. */
export const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, '');

export function updateAuth(patch) {
  const auth = getAuth();
  if (auth) writeJSON(AUTH_KEY, { ...auth, ...patch });
}

// ---------- PKCE ----------

function base64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomString(byteCount) {
  const bytes = new Uint8Array(byteCount);
  crypto.getRandomValues(bytes);
  return base64url(bytes);
}

export async function pkceChallenge(verifier) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(digest));
}

/**
 * Adresse der Dropbox-Anmeldung. `manual`: ohne Weiterleitung – Dropbox zeigt einen Code an,
 * den man in Lebenswerk einfügt (Ausweg, falls die Weiterleitung in einer installierten App scheitert).
 */
export async function authUrl({ manual = false } = {}) {
  const verifier = randomString(48);
  const state = randomString(16);
  writeJSON(PKCE_KEY, { verifier, state, manual, created: Date.now() });
  const params = new URLSearchParams({
    client_id: DROPBOX_APP_KEY,
    response_type: 'code',
    code_challenge: await pkceChallenge(verifier),
    code_challenge_method: 'S256',
    token_access_type: 'offline',
  });
  if (!manual) {
    params.set('redirect_uri', redirectUri());
    params.set('state', state);
  }
  return `https://www.dropbox.com/oauth2/authorize?${params}`;
}

/** Liefert die Parameter, wenn die Seite gerade von der Dropbox-Anmeldung zurückkommt. */
export function pendingRedirect() {
  const q = new URLSearchParams(location.search);
  return q.has('code') || q.has('error') ? q : null;
}

export async function completeRedirect(q) {
  if (q.get('error')) {
    throw new DropboxError(q.get('error_description') || q.get('error'), {
      cancelled: q.get('error') === 'access_denied',
    });
  }
  const pkce = readJSON(PKCE_KEY);
  if (!pkce || pkce.manual || pkce.state !== q.get('state')) throw new DropboxError('state mismatch');
  await exchangeCode(q.get('code'), pkce.verifier, true);
}

export async function completeManual(code) {
  const pkce = readJSON(PKCE_KEY);
  if (!pkce?.manual) throw new DropboxError('no pending sign-in');
  await exchangeCode(code.trim(), pkce.verifier, false);
}

async function exchangeCode(code, verifier, withRedirect) {
  const body = new URLSearchParams({
    code,
    grant_type: 'authorization_code',
    client_id: DROPBOX_APP_KEY,
    code_verifier: verifier,
  });
  if (withRedirect) body.set('redirect_uri', redirectUri());
  const res = await fetch(`${API}/oauth2/token`, { method: 'POST', body });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.refresh_token) {
    throw new DropboxError(json.error_description || json.error || `HTTP ${res.status}`, { status: res.status });
  }
  writeJSON(PKCE_KEY, null);
  writeJSON(AUTH_KEY, {
    refreshToken: json.refresh_token,
    accessToken: json.access_token,
    expiresAt: Date.now() + (json.expires_in - 60) * 1000,
    accountId: json.account_id,
  });
}

async function accessToken(force = false) {
  const auth = getAuth();
  if (!auth?.refreshToken) throw new DropboxError('not connected', { auth: true });
  if (!force && auth.accessToken && auth.expiresAt > Date.now()) return auth.accessToken;
  const res = await fetch(`${API}/oauth2/token`, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: auth.refreshToken,
      client_id: DROPBOX_APP_KEY,
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 400 || res.status === 401) {
      // Zugriff wurde in Dropbox widerrufen oder ist abgelaufen.
      writeJSON(AUTH_KEY, null);
      throw new DropboxError('expired', { auth: true });
    }
    throw new DropboxError(json.error_description || `HTTP ${res.status}`, { status: res.status });
  }
  const next = { ...auth, accessToken: json.access_token, expiresAt: Date.now() + (json.expires_in - 60) * 1000 };
  writeJSON(AUTH_KEY, next);
  return next.accessToken;
}

/** Dropbox-API-Arg muss reines ASCII sein. */
const asciiJSON = (value) =>
  JSON.stringify(value).replace(/[\u007f-￿]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

async function call(url, { arg, body, contentType } = {}, retry = true) {
  const headers = { Authorization: `Bearer ${await accessToken()}` };
  if (arg !== undefined) headers['Dropbox-API-Arg'] = asciiJSON(arg);
  if (contentType) headers['Content-Type'] = contentType;
  const res = await fetch(url, { method: 'POST', headers, body });
  if (res.status === 401 && retry) {
    await accessToken(true);
    return call(url, { arg, body, contentType }, false);
  }
  return res;
}

async function errorFrom(res) {
  const text = await res.text().catch(() => '');
  let summary = '';
  try {
    summary = JSON.parse(text).error_summary || '';
  } catch {
    summary = text.slice(0, 200);
  }
  return new DropboxError(summary || `HTTP ${res.status}`, { status: res.status, summary });
}

/** @returns {Promise<null | { text: string, rev: string }>} */
export async function downloadFile() {
  const res = await call(`${CONTENT}/2/files/download`, { arg: { path: FILE_PATH } });
  if (res.status === 409) {
    const err = await errorFrom(res);
    if (err.summary.startsWith('path/not_found')) return null;
    throw err;
  }
  if (!res.ok) throw await errorFrom(res);
  const text = await res.text();
  let rev = null;
  try {
    rev = JSON.parse(res.headers.get('Dropbox-API-Result') || 'null')?.rev ?? null;
  } catch {
    rev = null;
  }
  if (!rev) {
    const meta = await call(`${API}/2/files/get_metadata`, {
      body: JSON.stringify({ path: FILE_PATH }),
      contentType: 'application/json',
    });
    if (!meta.ok) throw await errorFrom(meta);
    rev = (await meta.json()).rev;
  }
  return { text, rev };
}

/** Lädt hoch; wirft `conflict: true`, wenn die Datei inzwischen von einem anderen Gerät geändert wurde. */
/** Aktuelle Revision der Datei (null, wenn es sie noch nicht gibt) – günstig, ohne Inhalt. */
export async function remoteRev() {
  const res = await call(`${API}/2/files/get_metadata`, {
    body: JSON.stringify({ path: FILE_PATH }),
    contentType: 'application/json',
  });
  if (res.status === 409) {
    const err = await errorFrom(res);
    if (err.summary.startsWith('path/not_found')) return null;
    throw err;
  }
  if (!res.ok) throw await errorFrom(res);
  return (await res.json()).rev ?? null;
}

export async function uploadFile(text, rev) {
  const mode = rev ? { '.tag': 'update', update: rev } : { '.tag': 'add' };
  const res = await call(`${CONTENT}/2/files/upload`, {
    arg: { path: FILE_PATH, mode, autorename: false, mute: true },
    body: text,
    contentType: 'application/octet-stream',
  });
  if (res.status === 409) {
    const err = await errorFrom(res);
    if (err.summary.includes('conflict')) err.conflict = true;
    throw err;
  }
  if (!res.ok) throw await errorFrom(res);
  return (await res.json()).rev;
}

export async function fetchAccountName() {
  const res = await call(`${API}/2/users/get_current_account`);
  if (!res.ok) return null;
  const json = await res.json();
  return json.name?.display_name || json.email || null;
}

export async function disconnect() {
  try {
    await call(`${API}/2/auth/token/revoke`);
  } catch {
    // offline oder bereits ungültig – lokal trotzdem trennen
  }
  writeJSON(AUTH_KEY, null);
  writeJSON(PKCE_KEY, null);
}
