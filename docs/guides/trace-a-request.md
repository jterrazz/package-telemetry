# Trace a request

Follow one request through your server, the service it calls and its database, then jump to it from a log line. You wrap three calls.

## Before you start

- The [register entry](../../README.md#send-it-to-a-collector) loads before your app. In a program compiled by Bun, make `import '@jterrazz/telemetry/register'` the first import instead.
- An OTLP collector receives the traces.

## Wrap each boundary once

A boundary is a place where the work leaves your code. This handler has three: the request coming in, a call going out, and a query.

```ts
import { createLogger, traceDatabase, tracedFetch, traceHttpServer } from '@jterrazz/telemetry';

const logger = createLogger();

export async function handle(request: Request) {
    return await traceHttpServer(request, async () => {
        const answer = await tracedFetch('https://stock.example/items');
        const items = await answer.text();
        await traceDatabase('sqlite', 'INSERT', async () => save(items));
        logger.info('stock.saved');
        return new Response('Saved');
    });
}
```

1. **`traceHttpServer`** reads the trace the caller sent in its headers and continues it. With none, it starts a new one.
2. **`tracedFetch`** is `fetch`, plus the header that lets the next service continue the trace.
3. **`traceDatabase`** times the query under the two labels you give it.

The trace then reads like this:

```text
GET            your server
├── GET        the stock service
└── INSERT     sqlite
```

## Go from a log line to the trace

In production, a line written inside a span carries its ids:

```text
{"level":"info", ...
 "span_id":"f2c593833c592ba1",
 "trace_id":"0af7651916cd43dd8448eb211c80319c",
 "msg":"stock.saved"}
```

Search your trace store for that `trace_id`: it is the request that wrote the line.

## Time a step of your own

For work that is not a call, open a span around it:

```ts
const tracer = createTracer({ namespace: 'shop' });

await tracer.span('checkout.run', async () => {
    tracer.setAttribute('cart.paid', true);
    tracer.event('cart.priced', { items: 3 });
});
```

If the function throws, the span records the error and throws it again. Your own handling does not change.

## Use another HTTP client

`traceHttpClient(method, send)` hands you the headers to add. Return a response with a numeric `status`:

```ts
await traceHttpClient('GET', async (headers) => client.get(url, { headers }));
```

## Keep names short and safe

Pass `sqlite` and `INSERT`, never the SQL, its values or a URL. A name with an id in it creates one series per id, and a query can hold personal data.

## Next

- [Adapters](../reference/adapters.md#boundary-helpers) says exactly when each helper marks an error.
- [Architecture](../concepts/architecture.md) explains why nothing is traced automatically.
