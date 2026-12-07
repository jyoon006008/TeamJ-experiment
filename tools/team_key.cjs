#!/usr/bin/env node
/* 팀 기록 암호 키 만들기 / 비밀번호 바꾸기 → app/teamkey.js 를 다시 쓴다.
 *
 *   node tools/team_key.cjs new <비밀번호>            새 키 (이전 키로 잠근 기록은 더 이상 열 수 없음. 처음 한 번만)
 *   node tools/team_key.cjs passwd <옛 비밀번호> <새 비밀번호>   같은 키, 비밀번호만 변경 (지난 기록도 그대로 열림)
 *
 * 구조: 기록은 공개키(RSA-OAEP)로 잠가 저장하므로 저장할 때는 비밀번호가 필요 없다.
 * 여는 열쇠(개인키)는 비밀번호로 잠가(PBKDF2 → AES-GCM) teamkey.js 에 둔다. 비밀번호 자체는 어디에도 저장하지 않는다.
 * 이미 비밀번호를 넣어 둔 컴퓨터는 열쇠를 기억하므로, 비밀번호를 바꿔도 그 컴퓨터에서는 계속 열린다('이 컴퓨터 잠그기'로 지움).
 */
const fs = require('node:fs'), path = require('node:path');
const { subtle } = globalThis.crypto;
const getRandomValues = (a) => globalThis.crypto.getRandomValues(a);
const OUT = path.join(__dirname, '..', 'app', 'teamkey.js');
const ITER = 310000;
const b64 = (u8) => Buffer.from(u8).toString('base64');
const unb64 = (s) => new Uint8Array(Buffer.from(s, 'base64'));
async function pwKey(pw, salt, iter) {
  const base = await subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function lockPriv(pkcs8, pw) {
  const salt = getRandomValues(new Uint8Array(16)), iv = getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, await pwKey(pw, salt, ITER), pkcs8));
  return { salt: b64(salt), iv: b64(iv), iter: ITER, ct: b64(ct) };
}
function write(pub, priv) {
  const body = `/* 팀 기록 암호 키 (tools/team_key.cjs 로 만듦). 공개키로 기록을 잠그고, 비밀번호로 잠긴 개인키로 연다. 비밀번호는 여기에 없다. */\nwindow.TEAMJ_KEY = ${JSON.stringify({ v: 1, pub, priv }, null, 1)};\n`;
  fs.writeFileSync(OUT, body);
  console.log('wrote', OUT);
}
(async () => {
  const [cmd, a, b] = process.argv.slice(2);
  if (cmd === 'new' && a) {
    const kp = await subtle.generateKey({ name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['encrypt', 'decrypt']);
    const pub = b64(new Uint8Array(await subtle.exportKey('spki', kp.publicKey)));
    const pkcs8 = new Uint8Array(await subtle.exportKey('pkcs8', kp.privateKey));
    write(pub, await lockPriv(pkcs8, a));
  } else if (cmd === 'passwd' && a && b) {
    const src = fs.readFileSync(OUT, 'utf8');
    const K = JSON.parse(src.slice(src.indexOf('{', src.indexOf('TEAMJ_KEY')), src.lastIndexOf('}') + 1));
    let pkcs8;
    try { pkcs8 = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: unb64(K.priv.iv) }, await pwKey(a, unb64(K.priv.salt), K.priv.iter), unb64(K.priv.ct))); }
    catch (_) { console.error('옛 비밀번호가 맞지 않습니다.'); process.exit(1); }
    write(K.pub, await lockPriv(pkcs8, b));
  } else {
    console.log('사용법: node tools/team_key.cjs new <비밀번호>  |  node tools/team_key.cjs passwd <옛> <새>');
    process.exit(1);
  }
})();
