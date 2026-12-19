import '@jterrazz/telemetry/register';
import { createLogger, traceDatabase, traceHttpClient, traceHttpServer, tracedFetch } from '@jterrazz/telemetry';
import { trace } from '@opentelemetry/api';
import { logs } from '@opentelemetry/api-logs';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';

const server = createServer(async (req, res) => {
    const incoming = new Request('http://localhost/', { method: req.method, headers: req.headers });
    const result = await traceHttpServer(incoming, async () => {
        assert.equal(req.method, 'POST');
        assert.equal(req.headers['x-test'], 'preserved');
        assert.equal(trace.getActiveSpan().parentSpanContext.spanId, req.headers.traceparent.split('-')[2]);
        const found = await traceDatabase('sqlite', 'SELECT', async () => {
            await Promise.resolve();
            createLogger().info('lookup');
            return 42;
        });
        assert.equal(found, 42);
        return { status: 400 };
    });
    res.writeHead(result.status).end('bad request');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
try {
    const response = await tracedFetch('http://127.0.0.1:' + server.address().port, { method: 'POST', headers: { 'x-test': 'preserved' } });
    assert.equal(await response.text(), 'bad request');
} finally {
    server.close();
}
await traceHttpClient('GET', async () => ({ status: 399 }));
await traceHttpServer(new Request('http://localhost/'), async () => ({ status: 500 }));
await traceHttpServer(new Request('http://localhost/'), async () => ({ status: 499 }));
await assert.rejects(traceDatabase('postgresql', 'INSERT', async () => { throw new Error('conflict'); }), /conflict/);
await trace.getTracerProvider().getDelegate().forceFlush();
await logs.getLoggerProvider().forceFlush();
console.log('flushed');
