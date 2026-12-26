# Develop

Change the package, check it, and know where your file belongs. You need Node.js 24 or later, `make`, and a clone of this repository.

## Check that it works

1. **Install.** This runs `npm ci`, which never rewrites the lockfile as `npm install` can.

    ```sh
    make install
    ```

2. **Run the whole check**, the one to run before a commit: lint, tests, then [mutation](test.md#would-a-test-notice).

    ```sh
    make check
    ```

    Run it once before you edit anything. If it fails then, the problem is not your change.

## The commands

| Command         | What it does                                                                       |
| --------------- | ---------------------------------------------------------------------------------- |
| `make install`  | `npm ci`, once per change of the lockfile                                          |
| `make build`    | `typescript build`: writes both published entries into `dist/`                     |
| `make lint`     | Builds, then `typescript check`: types, lint, format, unused code, docs, packaging |
| `make fix`      | `typescript fix`: rewrites the derived files, formats, repairs what it can         |
| `make test`     | Builds, then runs the [specs](test.md)                                             |
| `make mutation` | Builds, then checks that the tests notice a broken line                            |
| `make check`    | `lint`, `test`, `mutation`, in that order                                          |

Lint and test build first because both read `dist/`, the package as it is published. Reports go to `.artifacts/`, which Git ignores.

## Where a new file goes

| You add                              | Put it in                                                                                           |
| ------------------------------------ | --------------------------------------------------------------------------------------------------- |
| An interface                         | `src/ports/<name>.port.ts`                                                                          |
| An adapter for an existing interface | `src/adapters/<signal>/<tool>-<signal>.adapter.ts`                                                  |
| A factory                            | `src/factories/create-<signal>.ts`                                                                  |
| Something apps can import            | An export in `src/index.ts`                                                                         |
| A new entry, such as `./register`    | `src/index.<entry>.ts`, and its line in the `exports` of `package.json`                             |
| A behaviour an app relies on         | A spec in `specs/cli/node/`                                                                         |
| A test of one module                 | `<folder>/__tests__/<module>.test.ts`, in the [rare cases](test.md#what-earns-a-test) that need one |

A signal is `logger`, `tracer` or `metrics`, as the folders are named.

## One file configures the tools

`studio.config.ts` says what this package is: a `library` on `node`, using the `@jterrazz/test` preset. [`@jterrazz/typescript`](https://github.com/jterrazz/package-typescript) derives every tool from it: build, types, lint, format, unused code, mutation.

Do not edit `oxlint.config.ts`, `oxfmt.config.ts`, `tsconfig.json` or `vitest.config.ts`. `make fix` writes them, and `make lint` refuses a manual change, so every repository keeps the same rules.

## Two versions are held above what a tool asks for

`overrides` in `package.json` lifts `semver` and `qs`. The tools we use here still ask for a version with a
known flaw. Remove a line once its tool has moved on:

| Line                 | Remove it when                                                          |
| -------------------- | ----------------------------------------------------------------------- |
| `dependency-cruiser` | `@jterrazz/typescript` brings `dependency-cruiser` 18.8 or later        |
| `typed-rest-client`  | Stryker, which runs the mutation, brings one that asks for a fixed `qs` |

`npm audit` still names `minimatch` 10. Only version 11 fixes it, and Stryker asks for 10. It reads only this
repository's own patterns, and none of it is in the published package.

## What a change owes

- **A new or changed export** also updates the [README](../../README.md), the page here that covers it, and `skills/studio-telemetry/`. None is generated, so nothing warns you when one goes stale.
- **A comment** says only what the code cannot, and starts with its kind: `invariant:`, `hazard:`, `outside:` or `value:`.
- **A public symbol** keeps a one-line description, shown on hover in an editor.

## Next

- [Test](test.md) shows how to prove your change the way a user would meet it.
- [Architecture](../concepts/architecture.md) explains why the folders are cut this way.
