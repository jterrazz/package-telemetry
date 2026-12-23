# @jterrazz/telemetry

Logs, traces and metrics for a Node.js or Bun service, with one install and three
small interfaces. It speaks OpenTelemetry, so any collector that accepts OTLP can
receive them.

## Why it exists

A customer says a checkout was slow at 14:02. You have a log line, but not the
request it belongs to. You have a chart that rose, but not the database call
behind it. Each came from a different library, set up in a different way.

OpenTelemetry can join them, at the price of a dozen packages to wire in the
right order, and of its API spread through your code.

This package does the wiring once. Your code asks for a logger, a tracer and a
recorder. In production, a log line carries the id of the request it belongs to,
so you go from the line to the whole story.

## How it works

Your code calls three interfaces. A separate entry, loaded before your app,
connects them to a collector when the environment names one.

```text
your code
   │ logger · tracer · metrics
   ├──▶ stdout: the log lines
   ▼
OpenTelemetry
   │ if OTEL_EXPORTER_OTLP_ENDPOINT
   ▼
your collector
```

Without that variable, logs still reach stdout and the rest does nothing. So the
same code runs on a laptop, in a test and in production.

| You want | You call          | It returns    |
| -------- | ----------------- | ------------- |
| Logs     | `createLogger()`  | `LoggerPort`  |
| Traces   | `createTracer()`  | `TracerPort`  |
| Metrics  | `createMetrics()` | `MetricsPort` |

## Try it

You need Node.js 24 or later, and no collector.

```sh
npm install @jterrazz/telemetry
```

```js
// app.mjs
import { createLogger, createMetrics, createTracer } from '@jterrazz/telemetry';

const logger = createLogger();
const tracer = createTracer({ namespace: 'shop' });
const metrics = createMetrics({ namespace: 'shop' });

await tracer.span('checkout.run', async () => {
    logger.info('checkout.started', { cart: 3 });
    metrics.counter('orders.placed', { attributes: { channel: 'web' } });
});
```

`node app.mjs` prints a line made for your eyes, in color:

```text
INFO  [14:02:07]: checkout.started  cart=3
```

`NODE_ENV=production node app.mjs` prints one made for machines: a single line of
JSON, with the time, the process and the host beside these fields.

```text
{"level":"info", ...
 "meta":{"cart":3},
 "msg":"checkout.started"}
```

## Send it to a collector

Load the register entry before your app, and name the service and the collector:

```sh
OTEL_SERVICE_NAME=shop \
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318 \
node --import @jterrazz/telemetry/register app.mjs
```

```text
[Telemetry] Initialized { environment: 'development', serviceName: 'shop' }
```

A script that ends in a second must
[flush before it exits](docs/reference/adapters.md#a-short-process-must-flush),
or its last signals are lost.

## Find your way

| You want to                        | Read                                              |
| ---------------------------------- | ------------------------------------------------- |
| Follow one request across services | [Trace a request](docs/guides/trace-a-request.md) |
| Understand how it fits together    | [Architecture](docs/concepts/architecture.md)     |
| Look up an adapter or a variable   | [Adapters](docs/reference/adapters.md)            |
| Leave `@jterrazz/logger`           | [Migrate](docs/guides/migrate-from-logger.md)     |
| Change this package                | [Develop](docs/guides/develop.md)                 |
| See every page                     | [The map](docs/README.md)                         |

It replaces `@jterrazz/logger` and `@jterrazz/monitor`. A coding agent can start
from the [`studio-telemetry` skill](skills/studio-telemetry/SKILL.md).

## License

MIT
