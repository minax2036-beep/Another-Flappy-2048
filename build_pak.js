// build_pak.js
const fs = require('fs');
const crypto = require('crypto');

const password = (process.env.PAK_PASSWORD || '').trim();
if (!password) {
  console.error('Error: PAK_PASSWORD is not set.');
  process.exit(1);
}

// 1. アセット読み込み
const assets = [
  'clicktostart.png', 'gameover.png', 'ground.png',
  'logo.png', 'playagain.png', 'soundoff.png',
  'wing.png', 'wingfill.png',
  'coin.wav', 'flap.wav', 'punch.wav'
];

const assetMap = {};
for (const file of assets) {
  if (fs.existsSync(file)) {
    const ext = file.split('.').pop();
    const mime = ext === 'png' ? 'image/png' : 'audio/wav';
    assetMap[file] = `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
  }
}

// 2. HTMLとJSの結合・置換
let html = fs.readFileSync('index.html', 'utf8');
let js = fs.readFileSync('flappy2048.js', 'utf8');

for (const [filename, dataUri] of Object.entries(assetMap)) {
  js = js.split(`"${filename}"`).join(`"${dataUri}"`);
  js = js.split(`'${filename}'`).join(`'${dataUri}'`);
}

const storageShim = `
const _memStorage = {};
const safeStorage = {
  getItem: (k) => _memStorage[k] || null,
  setItem: (k, v) => { _memStorage[k] = String(v); },
  removeItem: (k) => { delete _memStorage[k]; }
};
`;
js = storageShim + js.replace(/localStorage/g, 'safeStorage');

for (const [filename, dataUri] of Object.entries(assetMap)) {
  html = html.split(filename).join(dataUri);
}
html = html.replace(
  /<script[^>]*src=["']flappy2048\.js["'][^>]*><\/script>/i,
  `<script>\n${js}\n</script>`
);

// 3. 純JS互換のSHA-256ストリーム暗号で暗号化
const plainBuf = Buffer.from(html, 'utf8');
const salt = crypto.randomBytes(16);
const key = crypto.pbkdf2Sync(password, salt, 10000, 32, 'sha256');

// パスワード検証用ハッシュ (32B)
const verifier = crypto.createHash('sha256').update(Buffer.concat([key, Buffer.from('verify')])).digest();

// SHA-256カウンターモードで暗号化
const cipherBuf = Buffer.alloc(plainBuf.length);
const blocks = Math.ceil(plainBuf.length / 32);
for (let i = 0; i < blocks; i++) {
  const ctr = Buffer.alloc(4);
  ctr.writeUInt32BE(i, 0);
  const stream = crypto.createHash('sha256').update(Buffer.concat([key, ctr])).digest();
  for (let j = 0; j < 32 && i * 32 + j < plainBuf.length; j++) {
    cipherBuf[i * 32 + j] = plainBuf[i * 32 + j] ^ stream[j];
  }
}

// フォーマット: [16B: salt] + [32B: verifier] + [暗号文]
const pakBuffer = Buffer.concat([salt, verifier, cipherBuf]);

fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/min.pak.mod', pakBuffer);
console.log('Successfully built dist/min.pak.mod (' + pakBuffer.length + ' bytes)');
