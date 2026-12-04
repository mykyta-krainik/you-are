import type { FastifyRequest } from 'fastify';

/**
 * The client IP used for per-IP rate limits. With `header` set (env `CLIENT_IP_HEADER`, see
 * DEPLOY.md) it is the left-most address in that header, which the proxy in front of the API
 * must overwrite rather than pass through; otherwise it is the socket address.
 */
export function clientIpResolver(header: string | null) {
  return (request: FastifyRequest): string => {
    if (header) {
      const raw = request.headers[header];
      const first = (Array.isArray(raw) ? raw[0] : raw)?.split(',')[0]?.trim();
      if (first) return first;
    }
    return request.ip;
  };
}
