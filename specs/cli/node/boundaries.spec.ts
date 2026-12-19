import { directory, file, text } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { cli } from '../cli.specification.js';
import { startCollector } from './__setup__/collector.js';
import { installPacked } from './__setup__/packed.js';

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
            .prepare(installPacked)
            .exec('boundaries.mjs', { timeout: 20_000, waitFor: 'flushed' });

        // Then - the JSON and OTLP logs share the active span and the collector sees the status of each operation
        expect(result.exitCode).toBe(0);
        const line = result.stdout.raw;
        const spanId = /"span_id":"(?<id>[a-f0-9]{16})"/u.exec(line)?.groups?.id;
        const traceId = /"trace_id":"(?<id>[a-f0-9]{32})"/u.exec(line)?.groups?.id;
        expect(spanId).toBeDefined();
        expect(traceId).toBeDefined();
        expect(collector.collected().logs).toMatchObject([{ spanId, traceId }]);
        const spans = JSON.stringify(collector.collected().spans, null, 4);
        expect(text(spans)).toMatch(file('./__expected__/boundaries.txt'));
    });
});
