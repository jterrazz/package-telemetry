# Your code never touches OpenTelemetry

Your app calls three interfaces, and a separate entry decides whether anything leaves the process. That split is why the same code runs in a test, on a laptop and in production.

## One log line, from your code to the collector

A shop's server logs `checkout.started` in production:

1. **Before the app**, Node loads `@jterrazz/telemetry/register`. It finds a collector in the environment and connects OpenTelemetry to it.
2. **The app calls `createLogger()`** and gets a `LoggerPort`: `debug`, `info`, `warn`, `error`, and `child`.
3. **`logger.info('checkout.started')`** writes one JSON line on stdout, where your platform already reads logs.
4. **The same line goes to OpenTelemetry**, which sends it to the collector in a batch.

```text
register (loaded first)
      │ connects the collector
      ▼
logger.info('checkout.started')
      │
      ├──▶ stdout, one JSON line
      │
      └──▶ OpenTelemetry
                │ in batches
                ▼
            collector
```

Now remove the collector's address. Step 1 prints that export is off, step 3 still happens, and step 4 is skipped. No line of the app changes.

## Four folders, one job each

| In `src/`    | What it holds                                                            | Who uses it                            |
| ------------ | ------------------------------------------------------------------------ | -------------------------------------- |
| `ports/`     | The interfaces: `LoggerPort`, `TracerPort`, `MetricsPort`                | Your code, as types                    |
| `adapters/`  | One class per tool: Pino, colored lines, OpenTelemetry, no-op            | The factories, or you, to wire by hand |
| `factories/` | `createLogger`, `createTracer`, `createMetrics`: they choose the adapter | Your app, where it starts              |
| `register/`  | The OpenTelemetry setup                                                  | `node --import`, before the app        |

Depend on a port in your services and create the logger where the app starts. A test can then hand the same service a `NoopLoggerAdapter`.

## Nothing connected is not an error

The OpenTelemetry adapters only call OpenTelemetry's API, which does nothing until a provider is registered. So `createTracer()` never asks whether telemetry is configured. Before registration, a span still runs your function, returns its value and rethrows its error. It just records nothing.

The answer is given once, by `registerTelemetry()` in `src/register/initialize.ts`:

| The environment says                       | What happens                      |
| ------------------------------------------ | --------------------------------- |
| No `OTEL_EXPORTER_OTLP_ENDPOINT`, or empty | One status line, nothing exported |
| `OTEL_SDK_DISABLED=true`                   | One status line, nothing exported |
| An endpoint                                | Logs, metrics and traces are sent |

A second call returns at once, so loading the entry twice is harmless.

## A trace survives an `await`

The register entry also installs Node's async storage, which remembers the current span across promises, and the W3C format, which carries a trace from one service to the next in HTTP headers. [Trace a request](../guides/trace-a-request.md) puts both to work.

You wrap each call yourself. Version 2 removed automatic instrumentation because it patched modules as they loaded, and Bun compiles a program into one file where they are already bundled.

## The compiler knows your metrics

You list your metrics and their attributes as a type. A misspelled name fails when you compile, instead of drawing an empty chart.

```ts
type ShopMetrics = TelemetryBaseMetrics & {
    'orders.placed': { channel: string };
};

const metrics = createMetrics<ShopMetrics>({ namespace: 'shop' });
metrics.counter('orders.placed', { attributes: { channel: 'web' } });
```

`TelemetryBaseMetrics` brings four names every service can share: `task.started`, `task.completed`, `task.failed` and `task.duration`. One dashboard then reads them all.

Write the list as a `type`, never an `interface`: an interface lacks the implicit index the constraint asks for, and does not compile.

## Two entries are published

| You import                     | Built from              | Formats          |
| ------------------------------ | ----------------------- | ---------------- |
| `@jterrazz/telemetry`          | `src/index.ts`          | ESM and CommonJS |
| `@jterrazz/telemetry/register` | `src/index.register.ts` | ESM only         |

They are apart so that a process which only needs the interfaces never loads the SDK. The second is ESM only because it awaits at its top level, which CommonJS cannot do.

## Next

- [Trace a request](../guides/trace-a-request.md) connects a log line to the request that caused it.
- [Adapters](../reference/adapters.md) lists the adapters and every variable that changes them.
