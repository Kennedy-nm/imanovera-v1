// 14a safeFetch.ts
// Server-only. Reads a public web page for the product importer, refusing anything that points at private networks (SSRF protection).
import {lookup} from 'node:dns/promises';
import {isIP} from 'node:net';

function isPrivateIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 0 || a === 10 || a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return isPrivateIp(v.slice(7));
  return v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe8') || v.startsWith('fe9') || v.startsWith('fea') || v.startsWith('feb') || v.startsWith('ff');
}

async function checkUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('That web address does not look right.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Only http and https addresses are allowed.');
  if (url.username || url.password) throw new Error('Web addresses with a login are not allowed.');
  if (url.port && url.port !== '80' && url.port !== '443') throw new Error('That web address port is not allowed.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('That web address is not allowed.');
  }
  const addresses = isIP(host) ? [{address: host}] : await lookup(host, {all: true}).catch(() => []);
  if (addresses.length === 0) throw new Error('We could not find that website.');
  if (addresses.some((a) => isPrivateIp(a.address))) throw new Error('That web address is not allowed.');
  return url;
}

function htmlToText(html: string): string {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '';
  const meta = /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i.exec(html)?.[1] ?? '';
  const body = html
    .replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/(p|div|li|h[1-6]|section|br|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
  return `Title: ${title.trim()}\nDescription: ${meta.trim()}\n${body}`.slice(0, 12000);
}

// Returns the readable text of a public page. Throws an error with a message that is safe to show to the person.
export async function fetchPublicPage(rawUrl: string): Promise<string> {
  let url = await checkUrl(rawUrl);
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
      headers: {'User-Agent': 'ImanoveraBot/1.0 (+https://imanovera.com)', Accept: 'text/html'},
    }).catch(() => null);
    if (!res) throw new Error('We could not open that website.');
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get('location');
      if (!next) throw new Error('We could not open that website.');
      url = await checkUrl(new URL(next, url).toString());
      continue;
    }
    if (!res.ok) throw new Error('That website did not let us read it.');
    const type = res.headers.get('content-type') ?? '';
    if (!type.includes('text/html') && !type.includes('text/plain')) throw new Error('That address is not a web page.');
    const reader = res.body?.getReader();
    if (!reader) throw new Error('We could not read that website.');
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < 1_000_000) {
      const {done, value} = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      size += value.length;
    }
    await reader.cancel().catch(() => {});
    return htmlToText(Buffer.concat(chunks).toString('utf8'));
  }
  throw new Error('That website redirected too many times.');
}
