# Evaluation preview · formal release blocked

0.1.0-alpha.1 uses local-preview as a development identifier. The [public download](https://circuitpilot.vercel.app/#download) is the 162,031-byte evaluation archive with SHA-256 `5e3968d07a6075c13b22b7e9b8e86019b908970033dd055d18b7d487feeb8de9`. The [project repository](https://github.com/jwrhw7tueydwtt7575g/CircuitPilot) hosts documentation. There is no registry release. Before a formal release the owner must confirm a publisher, repository, issue tracker and license. Review dependencies, outstanding advisories, and all acceptance failures. Rebuild after metadata changes, inspect the exact archive, verify checksum, install it into a confirmed fresh test profile, and repeat TEST_REPORT.md. Retain the prior verified VSIX for rollback.

Capture checklist in a synthetic profile only. Record Hello World, Blink panel in both themes, stale edit rejection, approved diff, CLI build hash, stopped run and removal after restart. Redact file paths and serial identifiers. Local screenshots stay under artifacts until privacy review.

The manual draft workflow builds a private workflow artifact for review only. After separate explicit approval, create a GitHub draft with that tested archive and SHA-256, verify the downloaded bytes and obtain approval for publication. No Open VSX route verified. No store credentials or namespace supplied.

## Candidate upstream work

Start with a minimal documentation change describing supported external plugin discovery and host API version checks. Separately propose versioned capability discovery for the ArduinoContext bridge, including selected board options and monitor ownership events. Supply isolated tests for unavailable services and port release. Keep AI logic, credentials and package management outside the IDE repository. No upstream submission planned without approval.

## Unpublished circuit build

The robustness build at `artifacts/circuitpilot.vsix` is 174,217 bytes, SHA-256 `ca9934543a6ce2602b7bb8c6beaa881bc03edd723fc3e3b2b8b0c923a2142a6b`. It has not been released. Rebuilding may change the archive digest.

The retained baseline at `artifacts/robust/original/circuitpilot.vsix` with diagrams and provider selection is 169,261 bytes, SHA-256 `dd87c63f6d467143b45975fe09b3188e51e0435bf49d725628d4d6f902b1dad2`. It shares the public version label. Keep the archives distinct.

## Local evaluation build

The 2026-12-19 Ubuntu build with pasted Arduino IDE errors is retained at `artifacts/circuits/previous/circuitpilot.vsix`, **162,031 bytes**, SHA-256 `5e3968d07a6075c13b22b7e9b8e86019b908970033dd055d18b7d487feeb8de9`. Run `node scripts/inspect.mjs --check` in the matching source workspace. See [verification scope](TEST_REPORT.md#pasted-arduino-ide-errors). The public download matches this archive byte for byte.

## Earlier portability preview

The 2026-12-19 Ubuntu portability build is retained at `artifacts/ide-errors/previous/circuitpilot.vsix`, 160,583 bytes, SHA-256 `067fad5bc23faf390c6c4c457fd3bfea5f5220c13a8441572114285fd488ccbc`. Check the retained bytes with `(cd artifacts/ide-errors/previous && sha256sum -c circuitpilot.vsix.sha256)`. VSIX metadata may vary across packaging runs. Verify the exact artifact again after any rebuild.

This earlier archive reports `local-preview` and `0.1.0-alpha.1`. The [Linux gate and IDE smoke test](TEST_REPORT.md#cross-platform-verification) passed. Native Windows, macOS and hosted CI remain NOT_RUN. Formal release stays BLOCKED.

## Previous public preview · rollback

The Dec 18 Ubuntu build of 0.1.0-alpha.1 is retained at `artifacts/crossos/previous/circuitpilot.vsix` (158,001 bytes). Check the companion file in place before copying.

```sh
(cd artifacts/crossos/previous && sha256sum -c circuitpilot.vsix.sha256)
```

SHA-256 `6c87ef0f4c57c1f599e1fa0dcf1a5b3270955148ac597c9384f7be81623dbf3b`. Only this byte sequence identifies this preview. Earlier builds used the same version. Use [the Linux removal and cache steps](COMPATIBILITY.md) when changing versions. The indicator for a successful simulation is a three-line UART assertion, with optional timing from the separate helper. Physical LED, port and sensor behavior remain unverified.

The VSIX includes Zod under its MIT notice. The local timing probe links against libsimavr 1.6 (Ubuntu package 1.6+dfsg-3build2, GPL-3+). Keep it external and review source and binary distribution obligations before distributing any helper. No simulator, CLI, IDE or model is bundled. Eight npm advisories remain, one low and seven moderate. Audit and license inventory are local evidence, not distribution clearance.
