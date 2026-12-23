# Documentation map

Every page of the manual, by what you came to do. To install the package and see a first line, start with the [README](../README.md).

## Do something

- [Trace a request](guides/trace-a-request.md): follow one request through a server, an outgoing call and a database.
- [Migrate from @jterrazz/logger](guides/migrate-from-logger.md): move a service off the old logger, usually by changing one import.
- [Develop](guides/develop.md): change the package, and know where a new file goes.
- [Test](guides/test.md): prove the change on the package as a user installs it.
- [Release](guides/release.md): publish a version to npm.

## Understand

- [Architecture](concepts/architecture.md): one log line followed from your code to a collector, and why nothing breaks without one.

## Look up

- [Adapters](reference/adapters.md): every adapter, option, environment variable and naming rule.

## Decisions

- [`decisions/`](decisions/) will hold the choices this package makes alone. None is recorded yet, only the template. A decision that spans several repositories is recorded where they meet, not here.
