#!/usr/bin/env bash
# Build KeepPace.app (macOS) or the plain binary (Linux) with an optional bundled Google Desktop OAuth client.
#   scripts/build-app.sh [path/to/client_secret.json]
# Without an argument, PERSONAL_HEALTH_GOOGLE_OAUTH_CLIENT_JSON from the environment is used.
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ $# -ge 1 ]]; then
  PERSONAL_HEALTH_GOOGLE_OAUTH_CLIENT_JSON="$(cat "$1")"
fi
if [[ -n "${PERSONAL_HEALTH_GOOGLE_OAUTH_CLIENT_JSON:-}" ]]; then
  PERSONAL_HEALTH_GOOGLE_OAUTH_CLIENT_JSON="$(node -e '
    const c = JSON.parse(process.argv[1]).installed || {};
    if (typeof c.client_id !== "string" || !c.client_id.trim() ||
        typeof c.client_secret !== "string" || !c.client_secret.trim()) {
      console.error("Expected a Google Desktop app OAuth client with client_id and client_secret.");
      process.exit(1);
    }
    process.stdout.write(JSON.stringify({ installed: { client_id: c.client_id, client_secret: c.client_secret } }));
  ' "$PERSONAL_HEALTH_GOOGLE_OAUTH_CLIENT_JSON")"
  export PERSONAL_HEALTH_GOOGLE_OAUTH_CLIENT_JSON
else
  echo "warning: no Google OAuth client bundled; users must supply .private/ghealth/client_secret.json" >&2
fi

if [[ "$(uname)" == Darwin ]]; then
  npx tauri build --bundles app
  ls -d src-tauri/target/release/bundle/macos/*.app
else
  npx tauri build --no-bundle -- --bin keeppace
  ls src-tauri/target/release/keeppace
fi
