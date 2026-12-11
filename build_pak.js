// build_pak.js
const fs = require('fs');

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

// 2. HTMLとJSの結合・アセットパスの置換
let html = fs.readFileSync('index.html', 'utf8');
let js = fs.readFileSync('flappy2048.js', 'utf8');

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

for (const [filename, dataUri] of Object.entries(assetMap)) {
  html = html.split(filename).join(dataUri);
}
html = html.replace(
  /<script[^>]*src=["']flappy2048\.js["'][^>]*><\/script>/i,
  `<script>\n${js}\n</script>`
);

// 3. そのまま単一ファイルとして出力（暗号化なし）
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/min.pak.mod', html, 'utf8');
console.log('Successfully built dist/min.pak.mod (' + Buffer.byteLength(html, 'utf8') + ' bytes)');
