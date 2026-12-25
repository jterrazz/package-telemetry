# Constitution

What I, the maintainer, expect of @jterrazz/telemetry. Only I change this page: an agent may question it, never edit it.
When the code disagrees with it, the code is wrong.

An article marked _To confirm_ was understood from the project, and waits for my word.

## Why it exists

When something is slow or broken, I want to go from the symptom to the cause. This package gives every service the same way to tell its story.

## What I expect

1. **One install is enough.** A new service can be followed on its first day. _To confirm._
2. **It never breaks the service.** Without a collector, the code runs the same. _To confirm._

## What I refuse

3. **No secret and no personal data in a log.** What is written can be read by others. _To confirm._
4. **No vendor in the code.** It follows the common standard. _To confirm._

## Where it goes

5. **Quiet by default.** It records what helps an investigation, and no more. _To confirm._

## Where it stops

6. **It emits, it does not store.** Dashboards and alerts belong to the infrastructure. _To confirm._
