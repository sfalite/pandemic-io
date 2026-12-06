# Verification notes

Run `npm run test` at the project root to let the current modd.io SDK check cross-engine determinism and sim hook behavior. Run `npm run play` to launch the SDK's browser play test.

Static checks in the package build verify the original JSON parses and its 61 × 57 layer arrays match their declared dimensions. The hosted modd.io SDK test has not been run in this environment because the SDK packages cannot be installed without network access.
