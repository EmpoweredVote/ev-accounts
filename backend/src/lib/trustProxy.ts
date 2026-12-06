/**
 * Express `trust proxy` for the production path: visitor -> Cloudflare -> Render's proxy -> this app.
 *
 * WHY: with `trust proxy` = 1, req.ip was the right-most X-Forwarded-For entry — the Cloudflare EDGE that carried
 * the request, not the visitor. Cloudflare spreads one visitor over many edges, so every rate limiter keyed on
 * req.ip restarted its count almost every request. Measured in production on 2026-12-04: 12 identical code checks
 * from one machine, `ratelimit-remaining` still 9 and `ratelimit-reset` a fresh 900 on the 12th.
 *
 * WHAT IT TRUSTS:
 *   - hop 0, the socket peer, whatever its address: that is Render's proxy (exactly what `1` trusted before);
 *   - any hop inside Cloudflare's published ranges.
 * req.ip is then the first address, reading right to left, that is neither: the visitor.
 *
 * WHY NOT `trust proxy` = 2: anyone can reach the service on its onrender.com host without Cloudflare, send
 * `X-Forwarded-For: <any address>`, and `2` would hand them that address. Here a forged entry is only believed if
 * a Cloudflare edge sits after it, which a request that skips Cloudflare cannot arrange.
 *
 * IF CLOUDFLARE ADDS A RANGE: requests through the new range key on the edge again — today's behaviour, not worse.
 * Source: https://www.cloudflare.com/ips-v4 and /ips-v6, read 2026-12-04.
 */
import { BlockList, isIPv4, isIPv6 } from 'node:net';

export const CLOUDFLARE_RANGES: readonly string[] = [
  '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18',
  '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17',
  '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
  '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32',
  '2a06:98c0::/29', '2c0f:f248::/32',
];

const cloudflare = new BlockList();
for (const range of CLOUDFLARE_RANGES) {
  const [net, bits] = range.split('/') as [string, string];
  cloudflare.addSubnet(net, Number(bits), range.includes(':') ? 'ipv6' : 'ipv4');
}

/** True when the address is inside a Cloudflare range. Accepts IPv4-mapped IPv6 (::ffff:a.b.c.d). */
export function isCloudflareAddress(addr: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(addr);
  const a = mapped ? mapped[1]! : addr;
  if (isIPv4(a)) return cloudflare.check(a, 'ipv4');
  if (isIPv6(a)) return cloudflare.check(a, 'ipv6');
  return false;
}

/** For `app.set('trust proxy', trustProxy)`. Express calls it per hop, right to left, `i` = 0 for the socket peer. */
export function trustProxy(addr: string, i: number): boolean {
  return i === 0 || isCloudflareAddress(addr);
}
