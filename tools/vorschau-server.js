// Local preview server for the guide: serves the project folder on port 8123.
// Start: node tools/vorschau-server.js  (or double-click "Vorschau starten.cmd")
// Other devices in the same Wi-Fi can open the address shown below, if the Windows firewall allows it.
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');

const root = path.resolve(__dirname, '..');
const port = 8123;
const types = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2',
    '.webmanifest': 'application/manifest+json', '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8'
};

http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p === '/') { res.writeHead(302, { Location: '/v2/' }); return res.end(); }
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(root, path.normalize(p));
    if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, buf) => {
        if (err) { res.writeHead(404); return res.end('Nicht gefunden'); }
        res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(buf);
    });
}).listen(port, () => {
    console.log(`Vorschau läuft: http://localhost:${port}/v2/`);
    for (const nets of Object.values(os.networkInterfaces()))
        for (const n of nets) if (n.family === 'IPv4' && !n.internal) console.log(`Im gleichen WLAN:  http://${n.address}:${port}/v2/`);
    console.log('Beenden mit Strg+C oder durch Schließen dieses Fensters.');
});
