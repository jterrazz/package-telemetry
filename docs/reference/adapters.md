# Adapters

Every adapter, what the factories choose, and each option and variable that changes them. The values come from `src/`.

| Signal  | You call          | You get                                                              | For tests            |
| ------- | ----------------- | -------------------------------------------------------------------- | -------------------- |
| Logs    | `createLogger()`  | `PinoLoggerAdapter` or `PrettyLoggerAdapter`, in `OtelLoggerAdapter` | `NoopLoggerAdapter`  |
| Traces  | `createTracer()`  | `OtelTracerAdapter`                                                  | `NoopTracerAdapter`  |
| Metrics | `createMetrics()` | `OtelMetricsAdapter`                                                 | `NoopMetricsAdapter` |

Every adapter is exported too, for wiring by hand.

## Logs

| Option   | Default                                          | What it does                                                           |
| -------- | ------------------------------------------------ | ---------------------------------------------------------------------- |
| `level`  | `info`                                           | The lowest level printed: `debug`, `info`, `warn`, `error` or `silent` |
| `pretty` | `true` unless `NODE_ENV` is `production`         | Colored lines instead of JSON                                          |
| `otlp`   | `true` when `OTEL_EXPORTER_OTLP_ENDPOINT` is set | Also sends each line to the collector                                  |

`LoggerLevelSchema` is the [zod](https://zod.dev) schema of the five levels: use it to check one read from configuration. JSON lines all go to stdout. Colored ones send `error` to stderr.

> [!IMPORTANT]
> `level` filters what is printed, not what is sent. With a collector, a `debug` line reaches it even when the logger is at `info` or `silent`. Pass `otlp: false` to keep a logger away from it.

A collector stores flat values, so each field is flattened on the way:

| In your log                               | In the collector                  |
| ----------------------------------------- | --------------------------------- |
| A string, number or boolean               | The same value                    |
| An `Error` under `error`                  | `error.message` and `error.stack` |
| Any other object                          | Its JSON                          |
| A bigint                                  | Its digits, as text               |
| `null`, `undefined`, a function, a symbol | Left out                          |

## Traces and metrics

`createTracer` and `createMetrics` take the same two options:

| Option      | Default             | What it does                                                         |
| ----------- | ------------------- | -------------------------------------------------------------------- |
| `namespace` | None                | Goes before every name: `orders.placed` becomes `shop.orders.placed` |
| `name`      | `OTEL_SERVICE_NAME` | The name of the tracer or meter itself                               |

| Metric call                     | Use it for                                                               |
| ------------------------------- | ------------------------------------------------------------------------ |
| `counter(name, options)`        | Something that adds up. Adds `value`, 1 by default                       |
| `histogram(name, value)`        | A spread, such as a duration                                             |
| `gauge(name, value)`            | A level now, such as a queue's depth                                     |
| `observableGauge(name, sample)` | A level read once per export. A second one with the same name is ignored |

## Names

- **Lowercase, with dots**: `pipeline.run`, `orders.placed`.
- **Few different names.** Put an id or a URL in an attribute, since each new name is a new series to store.
- **No app name inside.** Say it once with `namespace`, and shared dashboards keep working.

## Boundary helpers

[Trace a request](../guides/trace-a-request.md) shows them together. Each one ends its span and rethrows the original error when your function fails.

| Helper                                      | You give it                                  | Marks an error              |
| ------------------------------------------- | -------------------------------------------- | --------------------------- |
| `traceHttpServer(request, handle)`          | A request with a `method` and Web `Headers`  | From status 500, or a throw |
| `traceHttpClient(method, send)`             | A function that receives the headers to send | From status 400, or a throw |
| `tracedFetch(input, init)`                  | What `fetch` takes                           | From status 400, or a throw |
| `traceDatabase(system, operation, execute)` | Labels such as `sqlite` and `SELECT`         | On a throw                  |

A server's 404 is the caller's mistake, so it is no error on the server's span. For the caller it is one.

- The HTTP helpers return your response as it is, and record its numeric `status`.
- `tracedFetch` ends its span when the response headers arrive, not when the body has been read. It leaves the global `fetch` alone.

## Environment variables

`@jterrazz/telemetry/register` reads these when it loads:

| Variable                             | Effect                                                                        |
| ------------------------------------ | ----------------------------------------------------------------------------- |
| `OTEL_EXPORTER_OTLP_ENDPOINT`        | The collector's address. Missing or empty: nothing is exported                |
| `OTEL_SDK_DISABLED=true`             | Turns export off, whatever the rest says                                      |
| `OTEL_SERVICE_NAME`                  | The service's name. `unknown-service` for logs and metrics without it         |
| `OTEL_RESOURCE_ATTRIBUTES`           | Its `deployment.environment` names the environment of logs and metrics        |
| `NODE_ENV`                           | The environment when that attribute is missing. Without either: `development` |
| `OTEL_EXPORTER_OTLP_TRACES_PROTOCOL` | `http/json` sends traces as JSON. Protobuf otherwise                          |
| `OTEL_EXPORTER_OTLP_PROTOCOL`        | The same, when the line above is not set. Logs and metrics are always JSON    |

OpenTelemetry reads the others itself. The useful ones:

- `OTEL_EXPORTER_OTLP_HEADERS`, as `Key=Value,Key2=Value2` with each value URL-encoded.
- `OTEL_EXPORTER_OTLP_{LOGS,METRICS,TRACES}_ENDPOINT`, and the same with `_HEADERS` or `_TIMEOUT`, for one signal.

What it prints tells you which case you are in:

| Line                                                                     | Meaning               |
| ------------------------------------------------------------------------ | --------------------- |
| `[Telemetry] Initialized { ... }`                                        | Export is on          |
| `[Telemetry] No OTEL_EXPORTER_OTLP_ENDPOINT configured, export disabled` | No collector named    |
| `[Telemetry] Disabled by OTEL_SDK_DISABLED`                              | Turned off on purpose |

### Name your service, or traces stand apart

Set both `OTEL_SERVICE_NAME` and a `deployment.environment` in `OTEL_RESOURCE_ATTRIBUTES`. Without them, traces follow OpenTelemetry's defaults, not this package's: the service is `unknown_service:node` rather than `unknown-service`, and no environment is given, since `NODE_ENV` is not read for them. Traces also carry the host and the system.

## A short process must flush

Logs leave in batches of up to one second, and metrics every fifteen seconds. The package sets no exit hook, so a job or a command that ends sooner loses what is still waiting. Flush before you exit:

```js
import { metrics, trace } from '@opentelemetry/api';
import { logs } from '@opentelemetry/api-logs';

await metrics.getMeterProvider().forceFlush?.();
await trace.getTracerProvider().getDelegate().forceFlush?.();
await logs.getLoggerProvider().forceFlush?.();
```

Keep the `?.`: with no collector configured, nothing is registered, `forceFlush` does not exist and calling it throws. Add `@opentelemetry/api` and `@opentelemetry/api-logs` to your own dependencies, since you import them here. In TypeScript, cast each provider: the API's types do not declare `forceFlush`.

## Where signals land

Wherever your collector sends them. There is no `/metrics` page to scrape: metrics are pushed like the rest. In the maintainer's own services, logs go to Loki, traces to VictoriaTraces and metrics to Prometheus, all read in Grafana.
