import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin, ViteDevServer } from 'vite';

function readRequestBody(req: IncomingMessage): Promise<string> {
    return new Promise((resolve, reject) => {
        const chunks: Buffer[] = [];
        req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
        req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        req.on('error', reject);
    });
}

const API_ALIASES: Record<string, { file: string; query: Record<string, string> }> = {
    'repeated-questions-jobs': { file: 'repeated-questions', query: { action: 'jobs' } },
    'repeated-questions-process': { file: 'repeated-questions', query: { action: 'process' } },
    'next-exam': { file: 'paystack-initialize', query: { nextExam: '1' } },
    'paystack-gift': { file: 'paystack-initialize', query: { gift: '1' } },
    'growth': { file: 'paystack-initialize', query: { growth: '1' } },
    'admin-user-metrics': { file: 'admin-user-directory', query: { action: 'metrics' } },
};

function createApiResponse(res: ServerResponse) {
    let statusCode = 200;
    const apiRes = {
        status(code: number) {
            statusCode = code;
            return apiRes;
        },
        setHeader(name: string, value: string) {
            res.setHeader(name, value);
            return apiRes;
        },
        flushHeaders() {
            res.statusCode = statusCode;
            if (typeof res.flushHeaders === 'function') res.flushHeaders();
        },
        write(chunk: string) {
            if (!res.headersSent) res.statusCode = statusCode;
            return res.write(chunk);
        },
        end(chunk?: string) {
            if (!res.headersSent) res.statusCode = statusCode;
            res.end(chunk);
        },
        json(data: unknown) {
            if (res.writableEnded) return apiRes;
            res.statusCode = statusCode;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(data));
            return apiRes;
        },
    };
    return apiRes;
}

export function vercelApiDevPlugin(): Plugin {
    return {
        name: 'vercel-api-dev',
        apply: 'serve',
        configureServer(server: ViteDevServer) {
            server.middlewares.use(async (req, res, next) => {
                const shareMatch = (req.url || '').split('?')[0].match(/^\/share\/([^/]+)$/);
                if (shareMatch) {
                    req.url = `/api/send-push?paper=${encodeURIComponent(decodeURIComponent(shareMatch[1]))}`;
                }
                const url = req.url?.split('?')[0] || '';
                if (!url.startsWith('/api/')) {
                    next();
                    return;
                }

                const requestedName = url.slice('/api/'.length).replace(/\/$/, '');
                if (!requestedName || requestedName.includes('..') || requestedName.startsWith('_') || requestedName.includes('\\')) {
                    res.statusCode = 404;
                    res.setHeader('Content-Type', 'application/json');
                    res.end(JSON.stringify({ error: 'Not found' }));
                    return;
                }

                const alias = API_ALIASES[requestedName];
                const name = alias?.file || requestedName;
                const filePath = path.resolve(process.cwd(), 'api', `${name}.ts`);
                if (!fs.existsSync(filePath)) {
                    res.statusCode = 404;
                    res.setHeader('Content-Type', 'application/json');
                    res.end(JSON.stringify({ error: 'Not found' }));
                    return;
                }

                try {
                    const raw = await readRequestBody(req);
                    const contentType = String(req.headers['content-type'] || '');
                    let body: unknown = raw;
                    if (contentType.includes('application/json')) {
                        try {
                            body = raw ? JSON.parse(raw) : {};
                        } catch {
                            body = {};
                        }
                    }

                    const search = req.url?.includes('?') ? req.url.slice(req.url.indexOf('?') + 1) : '';
                    const query = {
                        ...alias?.query,
                        ...Object.fromEntries(new URLSearchParams(search)),
                    };
                    const headers: Record<string, string> = {};
                    for (const [key, value] of Object.entries(req.headers)) {
                        if (typeof value === 'string') headers[key] = value;
                        else if (Array.isArray(value) && value[0]) headers[key] = value[0];
                    }

                    const mod = await server.ssrLoadModule(filePath);
                    const handler = mod.default;
                    if (typeof handler !== 'function') {
                        throw new Error('Invalid API handler');
                    }

                    await handler(
                        { method: req.method, headers, body, query, url: req.url },
                        createApiResponse(res)
                    );

                    if (!res.writableEnded) {
                        res.statusCode = 204;
                        res.end();
                    }
                } catch (error: any) {
                    console.error(`[api] ${name}:`, error);
                    if (!res.writableEnded) {
                        res.statusCode = 500;
                        res.setHeader('Content-Type', 'application/json');
                        res.end(JSON.stringify({ error: error?.message || 'Could not complete this request.' }));
                    }
                }
            });
        },
    };
}
