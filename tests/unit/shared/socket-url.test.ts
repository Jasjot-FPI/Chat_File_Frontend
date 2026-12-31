import { expect, test } from 'vitest';
import { socketUrl } from '../../../utils/socket-url';

const http = { origin: 'http://localhost:3000', protocol: 'http:' };
const https = { origin: 'https://192.168.1.5:3443', protocol: 'https:' };

test('uses the configured address, except an insecure one on a secure page', () => {
  expect(socketUrl('http://localhost:4000', http)).toBe('http://localhost:4000');
  expect(socketUrl('', http)).toBe(http.origin);
  expect(socketUrl('http://localhost:4000', https)).toBe(https.origin);
  expect(socketUrl('https://api.example.test', https)).toBe('https://api.example.test');
});
