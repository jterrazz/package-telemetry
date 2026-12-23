# Release

Publish a new version of `@jterrazz/telemetry` to npm. The maintainer does it by creating a GitHub Release; merging to `main` publishes nothing.

```text
merge to main
      │  checked, not published
      ▼
bump the version, rehearse
      │
      ▼
create the GitHub Release
      │  starts publish.yaml
      ▼
npm
```

## Merging is safe

Each push and pull request to `main` runs `.github/workflows/check.yaml`: build, lint, tests and mutation. A green `main` is ready to publish, and stays unpublished until someone decides.

## Publish a version

Steps 2 to 4 are the maintainer's.

1. **Merge the change**, and wait for a green `main`.
2. **Bump `version`** in `package.json` and the lockfile, on `main`.
3. **Rehearse.** This runs the check in Docker on Linux, as GitHub will. It exits 0 when you may go on.

    ```sh
    make rehearse
    ```

    A Mac can be green where Linux is not. [A rehearsal on Linux](https://github.com/jterrazz/package-typescript/blob/main/docs/reference/commands.md#a-rehearsal-on-linux) lists the differences it catches.

4. **Tag `vX.Y.Z` and create the GitHub Release.** That is the only action that publishes.
5. **The workflow does the rest.** `.github/workflows/publish.yaml` checks the package again, then publishes it with provenance: npm shows which commit and which workflow built it.

## Leave the version alone in a branch

Two open branches would both claim the same number, and npm accepts a number once. So the bump happens on `main`, at release time.

## Next

- [Test](test.md) explains what must be green before a release.
- [Develop](develop.md) lists the commands behind each check.
