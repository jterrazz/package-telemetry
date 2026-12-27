import { directory, packed } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { cli } from '../cli.specification.js';
import { startCollector } from './__setup__/collector.js';

describe('boundaries', () => {
    test('an HTTP exchange carries the parent to the database and the log', async () => {
        // Given - a local HTTP server making a database call and a client fetching its answer
        await using collector = await startCollector();
        const result = await cli
            .fixture(directory('./__fixtures__/consumer/'))
            .env({
                OTEL_EXPORTER_OTLP_ENDPOINT: collector.url,
                OTEL_EXPORTER_OTLP_PROTOCOL: 'http/json',
            })
            .link('@jterrazz/telemetry', packed())
            .exec('boundaries.mjs', { timeout: 20_000, waitFor: 'flushed' });

        // Then - the JSON and OTLP logs share the active span and the collector sees the status of each operation
        expect(result.exitCode).toBe(0);
        const line = result.stdout.raw;
        const spanId = /"span_id":"(?<id>[a-f0-9]{16})"/u.exec(line)?.groups?.id;
        const traceId = /"trace_id":"(?<id>[a-f0-9]{32})"/u.exec(line)?.groups?.id;
        expect(spanId).toBeDefined();
        expect(traceId).toBeDefined();
        expect(collector.collected().logs).toMatchObject([{ spanId, traceId }]);
        const span = { events: [], scope: '@jterrazz/telemetry' };
        expect(collector.collected().spans).toStrictEqual([
            {
                ...span,
                attributes: { 'db.operation.name': 'SELECT', 'db.system.name': 'sqlite' },
                kind: 3,
                name: 'SELECT',
                status: {},
            },
            {
                ...span,
                attributes: { 'http.request.method': 'POST', 'http.response.status_code': 400 },
                kind: 2,
                name: 'POST',
                status: {},
            },
            {
                ...span,
                attributes: { 'http.request.method': 'POST', 'http.response.status_code': 400 },
                kind: 3,
                name: 'POST',
                status: { code: 2 },
            },
            {
                ...span,
                attributes: { 'http.request.method': 'GET', 'http.response.status_code': 399 },
                kind: 3,
                name: 'GET',
                status: {},
            },
            {
                ...span,
                attributes: { 'http.request.method': 'GET', 'http.response.status_code': 500 },
                kind: 2,
                name: 'GET',
                status: { code: 2 },
            },
            {
                ...span,
                attributes: { 'http.request.method': 'GET', 'http.response.status_code': 499 },
                kind: 2,
                name: 'GET',
                status: {},
            },
            {
                ...span,
                attributes: { 'db.operation.name': 'INSERT', 'db.system.name': 'postgresql' },
                kind: 3,
                name: 'INSERT',
                status: { code: 2 },
            },
        ]);
    });
});
