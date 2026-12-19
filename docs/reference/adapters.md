# Adapters

Every port has one adapter per backend. The factories cover the common
path; every adapter is also exported for custom wiring.

| Pillar  | Adapters                                                                             |
| ------- | ------------------------------------------------------------------------------------ |
| Logs    | `PinoLoggerAdapter`, `PrettyLoggerAdapter`, `OtelLoggerAdapter`, `NoopLoggerAdapter` |
| Traces  | `OtelTracerAdapter`, `NoopTracerAdapter`                                             |
| Metrics | `OtelMetricsAdapter`, `NoopMetricsAdapter`                                           |

`createLogger()` picks `PrettyLoggerAdapter` or `PinoLoggerAdapter` from
`options.pretty` (default: `NODE_ENV !== 'production'`), then wraps it in
`OtelLoggerAdapter` when `options.otlp` or an OTLP endpoint is configured
(`src/factories/create-logger.ts`). `createTracer()` and `createMetrics()`
always return the OTel-backed adapter: the no-op behaviour comes from the
API layer itself, not from a factory branch
([Architecture](../concepts/architecture.md)).

The two sides of a dual-emitting logger do not filter alike. `level` is
handed to the pino or pretty adapter, so it decides what reaches stdout and
stderr only: `OtelLoggerAdapter` emits every line to the `LoggerProvider`,
so with the default `info`, or with `silent`, a `debug` line still reaches
Loki. Dual-emit follows the endpoint, not `NODE_ENV`: `otlp` defaults to
whether `OTEL_EXPORTER_OTLP_ENDPOINT` is set, and `otlp: false` or
`otlp: true` overrides it either way.

`OtelLoggerAdapter` exports each line's bindings and meta as flat
attributes, matching what pino writes on stdout: a primitive as it is, an
`Error` as `<key>.message` and `<key>.stack`, any other object as its JSON,
and a bigint as its digits wherever it sits. `undefined`, a function and a
symbol are left out, as pino leaves them out of the line; a `null` is left
out too, since an attribute holds none.

## Naming conventions

Metric and span names are lowercase `dot.case`, low cardinality
(`pipeline.run`, `articles.processed`). High-cardinality detail (ids, urls)
goes in attributes, never in names. The application domain is never part of
a name: it is injected once through the `namespace` option and prefixed at
emission (`{namespace}.{name}`, e.g. `signews.task.started`). Service
identity itself comes from `OTEL_SERVICE_NAME` / `OTEL_RESOURCE_ATTRIBUTES`
(OpenTelemetry semantic-convention resource attributes), injected by the
infrastructure rather than passed by the application.

## Environment variables

`registerTelemetry()` (`src/register/initialize.ts`) reads these itself:

| Variable                      | Effect                                                                                   |
| ----------------------------- | ---------------------------------------------------------------------------------------- |
| `OTEL_SDK_DISABLED=true`      | Hard kill switch: skips registration entirely                                            |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Collector endpoint; absent or empty = every export disabled                              |
| `OTEL_SERVICE_NAME`           | `service.name` on the logs and metrics resource (default `unknown-service`)              |
| `OTEL_RESOURCE_ATTRIBUTES`    | `deployment.environment` is parsed out of it for the logs and metrics resource           |
| `NODE_ENV`                    | The `deployment.environment` fallback when the attributes name none (then `development`) |

OpenTelemetry's exporters and SDK read the rest themselves, among them
`OTEL_EXPORTER_OTLP_HEADERS` (`Key=Value,Key2=Value2`, each value
URL-encoded), the per-signal `OTEL_EXPORTER_OTLP_{LOGS,METRICS,TRACES}_ENDPOINT`,
`_HEADERS` and `_TIMEOUT`, `OTEL_EXPORTER_OTLP_PROTOCOL`, and, for traces,
`OTEL_SERVICE_NAME` and `OTEL_RESOURCE_ATTRIBUTES` again.

The trace exporter sends HTTP protobuf by default. Set
`OTEL_EXPORTER_OTLP_TRACES_PROTOCOL=http/json` to select JSON. The signal
setting takes precedence over `OTEL_EXPORTER_OTLP_PROTOCOL`. Log and metric
exporters use HTTP JSON. The trace provider detects environment, host and OS.

The `unknown-service` default applies where the package names things itself:
the scope of every logger, meter and tracer the factories create, and the
logs and metrics resource. Traces take their resource from
the trace provider, which follows OpenTelemetry's defaults: with no
`OTEL_SERVICE_NAME` their `service.name` is `unknown_service:<argv0>`
(`unknown_service:node`), and with no `deployment.environment` in
`OTEL_RESOURCE_ATTRIBUTES` they carry no deployment: `NODE_ENV` is not read
for them (`specs/cli/node/defaults.spec.ts`). The app chart sets both
variables, so a deployed service's signals agree.

## Explicit spans

Import `@jterrazz/telemetry/register` first in a compiled entry. Version 2
removes automatic instrumentation and the module loader hooks it used.

- `traceHttpServer(request, handle)` accepts a method and Web Headers. It
  extracts W3C trace context, isolates unrelated requests and awaits the
  handler. A server response of 500 or higher marks an error.
- `traceHttpClient(method, send)` passes a record of propagation headers
  to the transport. Merge it into the outgoing headers. Both HTTP helpers
  return the original result, whose numeric `status` they record.
  A client response of 400 or higher marks an error.
- `tracedFetch(input, init)` wraps Web fetch through receipt of the response
  headers. Use it at the call site and keep the global fetch unchanged.
- `traceDatabase(system, operation, execute)` awaits the query and returns its
  result. Pass stable labels such as `sqlite` and `SELECT`. Keep SQL,
  parameters and URLs out of names.

Each helper ends the span on rejection and rethrows the original error.
Production JSON lines carry `trace_id` and `span_id` inside a span. The OTLP
record carries the same IDs in its trace context.

## Short-lived processes

`registerTelemetry()` sets no exit hook. Logs leave in batches of up to one
second, metrics on a fifteen-second period, so a process that ends on its
own (a job, a CLI) loses what it recorded last unless it flushes the global
providers before it exits, as the specs' consumers do (the API's provider
types declare no `forceFlush`; the SDK providers registered behind them
have it, so TypeScript narrows or casts to them):

```js
import { metrics, trace } from '@opentelemetry/api';
import { logs } from '@opentelemetry/api-logs';

await metrics.getMeterProvider().forceFlush();
await trace.getTracerProvider().getDelegate().forceFlush();
await logs.getLoggerProvider().forceFlush();
```

With no endpoint configured, `registerTelemetry()` prints one status line on
stdout (`[Telemetry] No OTEL_EXPORTER_OTLP_ENDPOINT configured, export
disabled`) and exports nothing; under `OTEL_SDK_DISABLED=true` the line is
`[Telemetry] Disabled by OTEL_SDK_DISABLED`.

## Where signals land

Signals land in Grafana: logs and traces flow to Loki and VictoriaTraces through the
cluster's otel-collector; metrics are remote-written to Prometheus; there
is no `/metrics` endpoint to scrape.

## Related

- [Architecture](../concepts/architecture.md): the ports these adapters implement, and why the OTel ones need no "is telemetry on" branch.
- [Develop](../guides/develop.md): where a new adapter goes.
- [Migrate from @jterrazz/logger](../guides/migrate-from-logger.md): the logger names this package kept.
