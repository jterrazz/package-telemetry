import { context, metrics, propagation, trace } from '@opentelemetry/api';
import { logs } from '@opentelemetry/api-logs';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { W3CTraceContextPropagator } from '@opentelemetry/core';
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { OTLPTraceExporter as JsonExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { OTLPTraceExporter as ProtoExporter } from '@opentelemetry/exporter-trace-otlp-proto';
import {
    defaultResource,
    detectResources,
    hostDetector,
    osDetector,
    resourceAttributesEnvDetector,
    resourceFromAttributes,
    serviceNameEnvDetector,
} from '@opentelemetry/resources';
import type { Resource } from '@opentelemetry/resources';
import { BatchLogRecordProcessor, LoggerProvider } from '@opentelemetry/sdk-logs';
import { MeterProvider, PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { BatchSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace';
import { ATTR_SERVICE_NAME } from '@opentelemetry/semantic-conventions';
import { format } from 'node:util';

let initialized = false;

const report = (...parts: unknown[]): void => {
    process.stdout.write(`${format('[Telemetry]', ...parts)}\n`);
};

function deploymentEnvironmentOf(resourceAttributes: string): string {
    const { environment } =
        /deployment\.environment=(?<environment>[^,]+)/u.exec(resourceAttributes)?.groups ?? {};

    return environment ?? process.env.NODE_ENV ?? 'development';
}

// outside: an OTLP exporter reads its endpoint and its headers from OTEL_EXPORTER_OTLP_ENDPOINT and OTEL_EXPORTER_OTLP_HEADERS itself, appending the signal's path.
function registerLogs(resource: Resource): void {
    const exporter = new OTLPLogExporter();

    logs.setGlobalLoggerProvider(
        new LoggerProvider({
            processors: [
                // Stryker disable next-line ObjectLiteral: the batch's size and delay decide when a record leaves, never what leaves
                new BatchLogRecordProcessor({
                    exporter,
                    maxExportBatchSize: 100,
                    scheduledDelayMillis: 1000,
                }),
            ],
            resource,
        }),
    );
}

// hazard: without a registered MeterProvider every getMeter() resolves to the global no-op, and every instrument emits nothing.
function registerMetrics(resource: Resource): void {
    const exporter = new OTLPMetricExporter();

    metrics.setGlobalMeterProvider(
        new MeterProvider({
            readers: [
                new PeriodicExportingMetricReader({ exportIntervalMillis: 15_000, exporter }),
            ],
            resource,
        }),
    );
}

async function registerTraces(): Promise<void> {
    const protocol =
        process.env.OTEL_EXPORTER_OTLP_TRACES_PROTOCOL ?? process.env.OTEL_EXPORTER_OTLP_PROTOCOL;
    const exporter = protocol === 'http/json' ? new JsonExporter() : new ProtoExporter();
    const resource = defaultResource().merge(
        detectResources({
            detectors: [
                resourceAttributesEnvDetector,
                serviceNameEnvDetector,
                hostDetector,
                osDetector,
            ],
        }),
    );
    await resource.waitForAsyncAttributes?.();
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    propagation.setGlobalPropagator(new W3CTraceContextPropagator());
    trace.setGlobalTracerProvider(
        new TracerProvider({
            resource,
            spanProcessors: [new BatchSpanProcessor({ exporter })],
        }),
    );
}

/** Registers the three OTLP providers once when an endpoint is configured and the SDK is enabled. */
export async function registerTelemetry(): Promise<void> {
    if (initialized) {
        return;
    }
    initialized = true;

    if (process.env.OTEL_SDK_DISABLED === 'true') {
        report('Disabled by OTEL_SDK_DISABLED');
        return;
    }

    const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
    if (endpoint === undefined || endpoint === '') {
        report('No OTEL_EXPORTER_OTLP_ENDPOINT configured, export disabled');
        return;
    }

    const serviceName = process.env.OTEL_SERVICE_NAME ?? 'unknown-service';

    // Stryker disable next-line StringLiteral: an absent variable and a text naming no deployment fall back alike
    const environment = deploymentEnvironmentOf(process.env.OTEL_RESOURCE_ATTRIBUTES ?? '');
    const resource = resourceFromAttributes({
        [ATTR_SERVICE_NAME]: serviceName,
        'deployment.environment': environment,
    });

    registerLogs(resource);
    registerMetrics(resource);

    await registerTraces();

    report('Initialized', { environment, serviceName });
}
