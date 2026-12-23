# Migrate from @jterrazz/logger

Move a service to `@jterrazz/telemetry` by changing its import. The old logger lives here now, under the same names.

## Change the import

```diff
-import { type LoggerPort, PinoLoggerAdapter } from '@jterrazz/logger';
+import { type LoggerPort, PinoLoggerAdapter } from '@jterrazz/telemetry';
```

`LoggerPort`, `LoggerLevel`, `PinoLoggerAdapter` and `NoopLoggerAdapter` keep their names and shapes.

## Replace `prettyPrint`

`PinoLoggerAdapter` no longer takes that option, because colored lines have their own adapter, `PrettyLoggerAdapter`. Let the factory choose:

```ts
import { createLogger } from '@jterrazz/telemetry';

const logger = createLogger({ level: 'debug' });
```

You get JSON when `NODE_ENV` is `production`, and colored lines everywhere else.

## Next

- [Adapters](../reference/adapters.md#logs) shows what `createLogger()` chooses, and how to override it.
- [Trace a request](trace-a-request.md) is what you gain by moving: a log line that leads to its request.
