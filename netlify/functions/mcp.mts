// The connector for Claude, a stateless MCP server with one tool. Claude calls it from Anthropic's
// servers, so many people share an address and the rate limit is set for all of them together.
import { createMcpHandler } from '@modelcontextprotocol/server';
import type { Config } from '@netlify/functions';
import { CONNECTOR_LIMITS } from '../../src/config.ts';
import { connectorServer } from '../lib/connector.ts';

export default async (req: Request): Promise<Response> => {
  const { origin } = new URL(req.url);
  const handler = createMcpHandler(() => connectorServer(origin), {
    responseMode: 'json',
    maxRequestBodySize: CONNECTOR_LIMITS.requestBytes,
  });
  return handler.fetch(req);
};

export const config: Config = {
  path: '/mcp',
  // Netlify reads this without running the file, so the numbers are written out.
  rateLimit: { windowSize: 60, windowLimit: 120, aggregateBy: ['ip', 'domain'] },
};
