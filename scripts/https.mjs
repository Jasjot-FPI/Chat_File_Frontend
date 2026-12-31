import { X509Certificate } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:https';
import { networkInterfaces } from 'node:os';
import process from 'node:process';
import { generate } from 'selfsigned';

/*
 * Serves the running app on https:// for a demo on the local network, because browsers only allow the
 * microphone and camera on HTTPS and localhost. Start the backend and the frontend first.
 * Browsers show a warning once, because the certificate is made on this computer.
 */
const port = Number(process.env.HTTPS_PORT ?? 3443);
const frontendPort = Number(process.env.FRONTEND_PORT ?? 3000);
const backendPort = Number(process.env.BACKEND_PORT ?? 4000);

const addresses = Object.values(networkInterfaces()).flat()
  .filter((entry) => entry && entry.family === 'IPv4' && !entry.internal).map((entry) => entry.address);

/** Reuses the certificate, so the warning does not return, until it expires or the address of this computer changes. */
async function loadCertificate() {
  const files = ['certificates/key.pem', 'certificates/cert.pem'];
  try {
    const [key, cert] = files.map((file) => readFileSync(file, 'utf8'));
    const known = new X509Certificate(cert);
    if (new Date(known.validTo) > new Date() && addresses.every((address) => known.checkIP(address))) return { key, cert };
  } catch { /* There is none yet. */ }

  const notAfterDate = new Date();
  notAfterDate.setFullYear(notAfterDate.getFullYear() + 1);
  const altNames = [{ type: 2, value: 'localhost' }, ...['127.0.0.1', ...addresses].map((ip) => ({ type: 7, ip }))];
  const { private: key, cert } = await generate([{ name: 'commonName', value: 'Chat & Files demo' }], {
    keySize: 2048, algorithm: 'sha256', notAfterDate,
    extensions: [{ name: 'extKeyUsage', serverAuth: true }, { name: 'subjectAltName', altNames }],
  });
  mkdirSync('certificates', { recursive: true });
  [key, cert].forEach((content, index) => writeFileSync(files[index], content, { mode: 0o600 }));
  return { key, cert };
}

/** Live connections go straight to the backend; everything else goes to the frontend. */
function forward(incoming) {
  return request({
    host: '127.0.0.1',
    port: incoming.url.startsWith('/socket.io/') ? backendPort : frontendPort,
    method: incoming.method,
    path: incoming.url,
    headers: { ...incoming.headers, 'x-forwarded-proto': 'https', 'x-forwarded-host': incoming.headers.host },
  });
}

const server = createServer(await loadCertificate(), (incoming, outgoing) => {
  const target = forward(incoming);
  target.on('response', (response) => {
    outgoing.writeHead(response.statusCode, response.headers);
    response.pipe(outgoing);
  });
  target.on('error', () => {
    if (!outgoing.headersSent) outgoing.writeHead(502, { 'content-type': 'text/plain' });
    outgoing.end('The app is not running. Start the backend and the frontend first.');
  });
  outgoing.on('close', () => target.destroy());
  incoming.pipe(target);
});

server.on('upgrade', (incoming, socket, head) => {
  const target = forward(incoming);
  const stop = () => { socket.destroy(); target.destroy(); };
  target.on('upgrade', (response, upstream, upstreamHead) => {
    const headers = Object.entries(response.headers).map(([name, value]) => `${name}: ${value}`);
    socket.write(['HTTP/1.1 101 Switching Protocols', ...headers, '', ''].join('\r\n'));
    socket.write(upstreamHead);
    upstream.write(head);
    upstream.on('error', stop).on('close', stop);
    socket.on('close', () => upstream.destroy());
    upstream.pipe(socket).pipe(upstream);
  });
  target.on('response', stop).on('error', stop);
  socket.on('error', stop);
  target.end();
});

server.on('error', (error) => {
  console.error(error.code === 'EADDRINUSE' ? `Port ${port} is already in use.` : error.message);
  process.exitCode = 1;
});
server.listen(port, () => {
  console.log('Open one of these addresses:');
  for (const host of ['localhost', ...addresses]) console.log(`  https://${host}:${port}`);
});
