import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import http from 'http';
import https from 'https';
import zlib from 'zlib';

// 自定义 CORS 代理插件
function corsProxyPlugin(): Plugin {
    return {
        name: 'cors-proxy',
        configureServer(server) {
            // 处理 OPTIONS 预检请求 - 必须放在前面
            server.middlewares.use('/cors-proxy', (req, res, next) => {
                // 添加 CORS 头
                res.setHeader('Access-Control-Allow-Origin', '*');
                res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
                res.setHeader('Access-Control-Allow-Headers', '*');

                if (req.method === 'OPTIONS') {
                    res.statusCode = 204;
                    res.end();
                    return;
                }
                next();
            });

            server.middlewares.use('/cors-proxy', (req, res) => {
                const urlParam = new URL(req.url || '', 'http://localhost').searchParams.get('url');
                if (!urlParam) {
                    res.statusCode = 400;
                    res.end(JSON.stringify({ error: 'Missing url parameter' }));
                    return;
                }

                try {
                    const targetUrl = new URL(decodeURIComponent(urlParam));
                    const isHttps = targetUrl.protocol === 'https:';
                    const httpModule = isHttps ? https : http;

                    // 构建转发请求的 headers
                    const headers: Record<string, string | string[] | undefined> = {};
                    for (const [key, value] of Object.entries(req.headers)) {
                        const lowerKey = key.toLowerCase();
                        if (lowerKey !== 'host' &&
                            lowerKey !== 'origin' &&
                            lowerKey !== 'referer' &&
                            lowerKey !== 'connection' &&
                            lowerKey !== 'accept-encoding' &&
                            value) {
                            headers[key] = value;
                        }
                    }
                    headers['host'] = targetUrl.host;
                    // 显式声明支持的压缩格式，确保我们能正确解压
                    headers['accept-encoding'] = 'gzip, deflate, br';

                    const proxyReq = httpModule.request(
                        {
                            hostname: targetUrl.hostname,
                            port: targetUrl.port || (isHttps ? 443 : 80),
                            path: targetUrl.pathname + targetUrl.search,
                            method: req.method,
                            headers,
                            timeout: 120000,
                        },
                        (proxyRes) => {
                            // 设置响应状态码
                            res.statusCode = proxyRes.statusCode || 500;

                            const contentEncoding = (proxyRes.headers['content-encoding'] || '').toLowerCase();
                            console.log('[CORS Proxy] Upstream status:', proxyRes.statusCode, '| Content-Type:', proxyRes.headers['content-type'], '| Content-Encoding:', contentEncoding || '(none)');

                            // 复制响应头（剥离 content-encoding 因为我们会解压后重新输出）
                            for (const [key, value] of Object.entries(proxyRes.headers)) {
                                const lowerKey = key.toLowerCase();
                                if (value && !['content-encoding', 'transfer-encoding', 'connection', 'content-length'].includes(lowerKey)) {
                                    res.setHeader(key, value);
                                }
                            }

                            // 确保 CORS 头存在
                            res.setHeader('Access-Control-Allow-Origin', '*');

                            // 根据 Content-Encoding 自动解压后再传输
                            // 这样浏览器端收到的始终是纯文本 / 未压缩数据
                            let stream: NodeJS.ReadableStream = proxyRes;

                            if (contentEncoding === 'gzip') {
                                console.log('[CORS Proxy] Decompressing gzip response');
                                const gunzip = zlib.createGunzip();
                                proxyRes.pipe(gunzip);
                                stream = gunzip;
                            } else if (contentEncoding === 'deflate') {
                                console.log('[CORS Proxy] Decompressing deflate response');
                                const inflate = zlib.createInflate();
                                proxyRes.pipe(inflate);
                                stream = inflate;
                            } else if (contentEncoding === 'br') {
                                console.log('[CORS Proxy] Decompressing brotli response');
                                const brotli = zlib.createBrotliDecompress();
                                proxyRes.pipe(brotli);
                                stream = brotli;
                            }

                            // 处理解压过程中的错误
                            stream.on('error', (err: Error) => {
                                console.error('[CORS Proxy] Decompression error:', err.message);
                                if (!res.headersSent) {
                                    res.statusCode = 502;
                                    res.end(JSON.stringify({ error: `Decompression error: ${err.message}` }));
                                }
                            });

                            // 管道传输解压后的响应
                            stream.pipe(res);
                        }
                    );

                    proxyReq.on('error', (error) => {
                        console.error('[CORS Proxy] Request error:', error.message);
                        if (!res.headersSent) {
                            res.statusCode = 502;
                            res.end(JSON.stringify({ error: `Proxy error: ${error.message}` }));
                        }
                    });

                    proxyReq.on('timeout', () => {
                        console.error('[CORS Proxy] Request timeout');
                        proxyReq.destroy();
                        if (!res.headersSent) {
                            res.statusCode = 504;
                            res.end(JSON.stringify({ error: 'Proxy timeout' }));
                        }
                    });

                    // 管道传输请求体
                    req.pipe(proxyReq);
                } catch (error: any) {
                    console.error('[CORS Proxy] Error:', error.message);
                    res.statusCode = 500;
                    res.end(JSON.stringify({ error: error.message }));
                }
            });
        }
    };
}

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      server: {
        port: 3000,
        host: 'localhost',
      },
      plugins: [react(), corsProxyPlugin()],
      define: {
        'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY)
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
