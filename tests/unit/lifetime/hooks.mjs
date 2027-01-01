// Every tab of a browser has modules of its own: the ?tab= of the page that imports goes along to all it imports.
export async function resolve(name, ctx, next) { const r = await next(name, ctx), tab = /\?tab=[^&]+/.exec(ctx.parentURL ?? '')?.[0]; return tab && r.url.startsWith('file:') && !r.url.includes('?') ? { ...r, url: r.url + tab } : r; }
