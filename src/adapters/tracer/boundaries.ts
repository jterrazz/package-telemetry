import {
    context,
    propagation,
    ROOT_CONTEXT,
    SpanKind,
    SpanStatusCode,
    trace,
} from '@opentelemetry/api';
import type { Context, Span, SpanOptions } from '@opentelemetry/api';

async function run<T>(
    name: string,
    options: SpanOptions,
    parent: Context,
    perform: (span: Span) => Promise<T>,
): Promise<T> {
    return await trace
        .getTracer('@jterrazz/telemetry')
        .startActiveSpan(name, options, parent, async (span) => {
            try {
                return await perform(span);
            } catch (error) {
                span.setStatus({ code: SpanStatusCode.ERROR });
                throw error;
            } finally {
                span.end();
            }
        });
}

type HttpResult = { status: number };

async function http<T extends HttpResult>(
    method: string,
    kind: SpanKind,
    parent: Context,
    perform: () => Promise<T>,
): Promise<T> {
    return await run(
        method,
        { attributes: { 'http.request.method': method }, kind },
        parent,
        async (span) => {
            const response = await perform();
            span.setAttribute('http.response.status_code', response.status);
            if (response.status >= (kind === SpanKind.SERVER ? 500 : 400)) {
                span.setStatus({ code: SpanStatusCode.ERROR });
            }
            return response;
        },
    );
}

/** Extracts the remote parent and runs a request handler inside a server span. */
export async function traceHttpServer<T extends HttpResult>(
    request: Pick<Request, 'headers' | 'method'>,
    handle: () => Promise<T>,
): Promise<T> {
    const parent = propagation.extract(ROOT_CONTEXT, Object.fromEntries(request.headers));
    return await http(request.method, SpanKind.SERVER, parent, handle);
}

/** Supplies the outgoing trace headers to an HTTP transport inside a client span. */
export async function traceHttpClient<T extends HttpResult>(
    method: string,
    send: (headers: Record<string, string>) => Promise<T>,
): Promise<T> {
    return await http(method, SpanKind.CLIENT, context.active(), async () => {
        const headers: Record<string, string> = {};
        propagation.inject(context.active(), headers);
        return await send(headers);
    });
}

/** Sends a fetch request with a client span and W3C trace context. */
export async function tracedFetch(
    input: Request | string | URL,
    init?: RequestInit,
): Promise<Response> {
    const request = new Request(input, init);
    return await traceHttpClient(request.method, async (headers) => {
        for (const [key, value] of Object.entries(headers)) {
            request.headers.set(key, value);
        }
        return await fetch(request);
    });
}

/** Times a database operation by system and verb, keeping SQL and parameters out of the span. */
export async function traceDatabase<T>(
    system: string,
    operation: string,
    execute: () => Promise<T>,
): Promise<T> {
    return await run(
        operation,
        {
            attributes: { 'db.operation.name': operation, 'db.system.name': system },
            kind: SpanKind.CLIENT,
        },
        context.active(),
        execute,
    );
}
