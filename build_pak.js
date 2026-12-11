// build_pak.js
const fs = require('fs');
const crypto = require('crypto');

// GitHub Secretsの前後空白・改行を除去して取得
const password = (process.env.PAK_PASSWORD || '').trim();
if (!password) {
  console.error('Error: PAK_PASSWORD is not set.');
  process.exit(1);
}

// 1. アセットファイルを読み込み、Base64データURIのマップを作成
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
    const b64 = fs.readFileSync(file).toString('base64');
    assetMap[file] = `data:${mime};base64,${b64}`;
  } else {
    console.warn(`Warning: Asset not found -> ${file}`);
  }
}

// 2. HTMLとJSの結合・アセットパスの置換
let html = fs.readFileSync('index.html', 'utf8');
let js = fs.readFileSync('flappy2048.js', 'utf8');

// JS内の画像・音声ファイル参照をData URIに置換
for (const [filename, dataUri] of Object.entries(assetMap)) {
  js = js.split(`"${filename}"`).join(`"${dataUri}"`);
  js = js.split(`'${filename}'`).join(`'${dataUri}'`);
}

// data: URL環境でのSecurityErrorを防ぐためlocalStorageをメモリ上のダミーに置換
const storageShim = `
const _memStorage = {};
const safeStorage = {
  getItem: (k) => _memStorage[k] || null,
  setItem: (k, v) => { _memStorage[k] = String(v); },
  removeItem: (k) => { delete _memStorage[k]; }
};
`;
js = storageShim + js.replace(/localStorage/g, 'safeStorage');

// index.htmlの外部JS読み込みをインライン化（HTML側の画像参照も置換）
for (const [filename, dataUri] of Object.entries(assetMap)) {
  html = html.split(filename).join(dataUri);
}
html = html.replace(
  /<script[^>]*src=["']flappy2048\.js["'][^>]*><\/script>/i,
  `<script>\n${js}\n</script>`
);

// 3. AES-256-GCM で暗号化
const salt = crypto.randomBytes(16);
const iv = crypto.randomBytes(12);
const key = crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256');

const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
const encrypted = Buffer.concat([cipher.update(html, 'utf8'), cipher.final()]);
const authTag = cipher.getAuthTag();

// バイナリフォーマット: [16バイト: salt] + [12バイト: iv] + [暗号文 + 16バイト: authTag]
const pakBuffer = Buffer.concat([salt, iv, encrypted, authTag]);

fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/min.pak.mod', pakBuffer);
console.log('Successfully built dist/min.pak.mod (' + pakBuffer.length + ' bytes)');
