// Workers entry point. The Pages routes share the same two handlers.
import { onRequestPost as redeem } from './functions/api/redeem.js';
import { onRequestPost as generate } from './functions/api/generate.js';

export default {
  async fetch(request, env) {
    const {pathname} = new URL(request.url);
    if (pathname === '/api/redeem' || pathname === '/api/generate') {
      if (request.method !== 'POST') return new Response(null, {status:405, headers:{Allow:'POST'}});
      return (pathname === '/api/redeem' ? redeem : generate)({request, env});
    }
    return env.ASSETS.fetch(request);
  }
};
