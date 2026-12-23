# Test

Prove a change on the package a user really installs. Each spec packs the tarball npm would publish, drops it into a small project, runs it with `node`, and reads what it prints and sends.

```sh
make test
```

It builds, then runs the specs your change reaches. If nothing changed since they last passed, it runs none.

> [!IMPORTANT]
> The specs read `dist/`, not `src/`. If you run `npx vitest` yourself after an edit, run `make build` first, or you test the previous version.

## Why the tarball

A test that imports `src/` passes even when the published package is broken: a file missing from the tarball, or a dependency nobody declared. Here the project gets the tarball and its declared dependencies, never this repository's whole `node_modules`. What would fail for a user fails for you.

## What each spec proves

They live in `specs/cli/node/`, and share the project in `__fixtures__/consumer/`.

| Spec                   | Proves                                                                                                                                       |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `subpaths.spec.ts`     | ESM and CommonJS expose the same names, and the register entry starts only once                                                              |
| `declarations.spec.ts` | A typed list of metrics compiles, and an unknown metric or attribute does not                                                                |
| `logs.spec.ts`         | JSON in production, colors elsewhere, how each value prints, what each level drops                                                           |
| `register.spec.ts`     | Nothing is sent without an endpoint or with the kill switch. With a collector, every signal arrives, except from a logger with `otlp: false` |
| `defaults.spec.ts`     | Traces use protobuf by default, and the names each signal takes when you give none                                                           |
| `boundaries.spec.ts`   | A request, its query and its log line share one trace, and which statuses are errors                                                         |
| `noop.spec.ts`         | Without a collector nothing throws, and a span still runs your function                                                                      |

`cli.specification.ts` runs them in production mode, in UTC, and clears every `OTEL_*` variable of your shell, which would change the results. `NODE_OPTIONS` is the one it leaves: mutation uses it to see which lines ran.

## The pretend collector

`register`, `defaults` and `boundaries` start a small collector on a free local port (`__setup__/collector.ts`). It keeps what a dashboard would read: each log with its severity, each metric with its points, each span with its status, and the service they came from. The specs ask for JSON with `OTEL_EXPORTER_OTLP_PROTOCOL=http/json` so they can read it, except the one that proves protobuf is the default.

The test project flushes, then prints `flushed`, and the spec waits for that word. Without it, the process would end with its last batch unsent.

## When the expected output changes

If you meant to change it, rewrite the expected values, in the spec or under `__expected__/`:

```sh
make build
TEST_UPDATE=1 npx vitest run specs/cli/node/logs.spec.ts
```

This writes every value as it came, even those that differ at each run. Put these markers back by hand:

| Value                         | Marker       |
| ----------------------------- | ------------ |
| `time` and `pid` in JSON logs | `{{int}}`    |
| `hostname` in JSON logs       | `{{string}}` |
| The collector's port          | `{{port}}`   |
| The clock in colored logs     | `[{{time}}]` |

Then read the diff. Each changed line is a behaviour your users will see change.

## Would a test notice?

`make mutation` answers that. Stryker breaks the lines you changed, one at a time, rebuilds, and runs the specs. If a broken line passes every spec that runs it, the check fails: that line could break tomorrow in silence.

| To measure     | Run                                        |
| -------------- | ------------------------------------------ |
| Your change    | `make mutation`                            |
| A whole branch | `npx typescript mutation --since <commit>` |
| Every source   | The command below                          |

```sh
npx typescript mutation --mutate "$(ls src/*.ts src/*/*.ts src/*/*/*.ts | sed 's/$/:1-400/' | paste -sd, -)"
```

A few changes make no difference a user could see, such as the timing of a log batch. They are declared in the code, beside the line, with their reason.

## Try it as a program compiled by Bun

No spec covers this, so do it by hand, with Bun 1.5 and a collector on port 4318:

1. Install the tarball and its dependencies in an empty folder, with `boundaries.mjs` from `__fixtures__/consumer/`.
2. Compile it, then run it:

    ```sh
    bun build --compile --trim --bytecode --format=esm boundaries.mjs --outfile sample
    NODE_ENV=production OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318 ./sample
    ```

3. Take the `trace_id` of the JSON log line and find it in your trace store. You see a client `POST`, the server's `POST` under it, and a `SELECT` under that.

## What earns a test

A behaviour an app relies on gets a spec here. A test of one module is kept only for a pure algorithm with many edge cases, or a failure no real run can cause honestly. No module here has either, so there is no module test today.

## Next

- [Architecture](../concepts/architecture.md) explains why nothing breaks without a collector.
- [Release](release.md) shows how a proven change reaches npm.
