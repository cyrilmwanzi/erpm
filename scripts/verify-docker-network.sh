#!/usr/bin/env bash
# =============================================================================
# Scace Docker Networking & Multi-Server Connectivity Smoke Test
# =============================================================================
# Verifies:
#   1. Docker Compose manifest syntax/interpolation (when `docker` CLI is present)
#   2. Same-host Docker bridge network (`scace-network`) health across services
#   3. Multi-server public/reverse-proxy endpoints (Traefik / Dokploy / Coolify):
#        - `/api/v1/health` and `/healthz` reachability
#        - `/runtime-config.json` never leaks internal Docker hostnames to browsers
#        - CORS preflight (`OPTIONS`) headers for configured frontend origins
#
# Usage:
#   ./scripts/verify-docker-network.sh                    # validate compose files + auto-check local/env URLs
#   ./scripts/verify-docker-network.sh --mode compose     # validate compose manifests only
#   ./scripts/verify-docker-network.sh --mode same-host   # verify containers on SCACE_NETWORK
#   ./scripts/verify-docker-network.sh --mode multi-server \
#     --api https://api.scace.io \
#     --app https://app.scace.io \
#     --auth https://auth.scace.io \
#     --docs https://docs.scace.io \
#     --pos https://pos.scace.io \
#     --production https://production.scace.io
#
# Environment variables (overridden by CLI flags):
#   SCACE_NETWORK        Docker network name (default: scace-network)
#   VERIFY_API_URL       Public API base URL
#   VERIFY_APP_URL       Public ERP App base URL
#   VERIFY_AUTH_URL      Public Auth portal base URL
#   VERIFY_DOCS_URL      Public Docs portal base URL
#   VERIFY_POS_URL       Public POS Web base URL
#   VERIFY_PRODUCTION_URL Public Production Web base URL
#   VERIFY_TIMEOUT       curl timeout in seconds (default: 8)
# =============================================================================

set -euo pipefail

MODE="auto"
SCACE_NETWORK="${SCACE_NETWORK:-scace-network}"
VERIFY_API_URL="${VERIFY_API_URL:-}"
VERIFY_APP_URL="${VERIFY_APP_URL:-}"
VERIFY_AUTH_URL="${VERIFY_AUTH_URL:-}"
VERIFY_DOCS_URL="${VERIFY_DOCS_URL:-}"
VERIFY_POS_URL="${VERIFY_POS_URL:-}"
VERIFY_PRODUCTION_URL="${VERIFY_PRODUCTION_URL:-}"
VERIFY_TIMEOUT="${VERIFY_TIMEOUT:-8}"
CHECK_CUSTOMERMATES="false"

PASS_COUNT=0
FAIL_COUNT=0
SKIP_COUNT=0

log_pass() {
  PASS_COUNT=$((PASS_COUNT + 1))
  printf '  [PASS] %s\n' "$1"
}

log_fail() {
  FAIL_COUNT=$((FAIL_COUNT + 1))
  printf '  [FAIL] %s\n' "$1" >&2
}

log_skip() {
  SKIP_COUNT=$((SKIP_COUNT + 1))
  printf '  [SKIP] %s\n' "$1"
}

usage() {
  sed -n '2,33p' "$0" | sed 's/^# \{0,1\}//'
  exit 0
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --mode)
      MODE="${2:-}"
      shift 2
      ;;
    --network)
      SCACE_NETWORK="${2:-}"
      shift 2
      ;;
    --api)
      VERIFY_API_URL="${2:-}"
      shift 2
      ;;
    --app)
      VERIFY_APP_URL="${2:-}"
      shift 2
      ;;
    --auth)
      VERIFY_AUTH_URL="${2:-}"
      shift 2
      ;;
    --docs)
      VERIFY_DOCS_URL="${2:-}"
      shift 2
      ;;
    --pos)
      VERIFY_POS_URL="${2:-}"
      shift 2
      ;;
    --production)
      VERIFY_PRODUCTION_URL="${2:-}"
      shift 2
      ;;
    --customermates)
      CHECK_CUSTOMERMATES="true"
      shift
      ;;
    --timeout)
      VERIFY_TIMEOUT="${2:-8}"
      shift 2
      ;;
    -h|--help)
      usage
      ;;
    *)
      printf 'Unknown argument: %s\n' "$1" >&2
      usage
      ;;
  esac
done

strip_trailing_slash() {
  local val="$1"
  printf '%s' "${val%/}"
}

is_internal_docker_url() {
  local url="$1"
  node -e '
    const raw = process.argv[1];
    try {
      const host = new URL(raw).hostname.toLowerCase();
      const internalHosts = new Set([
        "api", "scace-api", "auth", "scace-auth", "app", "scace-app",
        "docs", "scace-docs", "pos", "scace-pos", "production", "scace-production",
        "postgres", "redis", "rustfs", "temporal", "customermates", "scace-customermates"
      ]);
      const isInternal =
        internalHosts.has(host) ||
        host.endsWith(".internal") ||
        host.endsWith(".local") ||
        (!host.includes(".") && host !== "localhost" && !host.includes(":"));
      process.exit(isInternal ? 0 : 1);
    } catch {
      process.exit(1);
    }
  ' "$url"
}

validate_compose_manifests() {
  printf '\n==> Validating Docker Compose manifests\n'
  if ! command -v docker >/dev/null 2>&1; then
    log_skip "docker CLI not installed; skipping docker compose config checks"
    return
  fi

  local files=(
    "docker/docker-compose.infra.yml"
    "docker/docker-compose.api.yml"
    "docker/docker-compose.app.yml"
    "docker/docker-compose.auth.yml"
    "docker/docker-compose.docs.yml"
    "docker/docker-compose.pos.yml"
    "docker/docker-compose.production.yml"
    "docker/docker-compose.full.yml"
  )

  for file in "${files[@]}"; do
    if [[ ! -f "$file" ]]; then
      log_fail "Missing compose file: $file"
      continue
    fi
    if docker compose -f "$file" config --quiet >/dev/null 2>&1; then
      log_pass "$file"
    else
      log_fail "$file failed docker compose config"
    fi
  done
}

verify_same_host_network() {
  printf '\n==> Verifying same-host Docker network (%s)\n' "$SCACE_NETWORK"
  if ! command -v docker >/dev/null 2>&1; then
    log_skip "docker CLI not installed; skipping same-host container checks"
    return
  fi

  if ! docker network inspect "$SCACE_NETWORK" >/dev/null 2>&1; then
    log_fail "Docker network '$SCACE_NETWORK' does not exist (create with: docker network create $SCACE_NETWORK)"
    return
  fi
  log_pass "Docker network '$SCACE_NETWORK' exists"

  local checks=(
    "api|http://api:3000/api/v1/health"
    "auth|http://auth:3001/healthz"
    "docs|http://docs:3000/healthz"
    "pos|http://pos:3000/healthz"
    "production|http://production:3000/healthz"
    "app|http://app:3000/healthz"
  )

  if [[ "$CHECK_CUSTOMERMATES" == "true" ]]; then
    checks+=("customermates|http://customermates:4000")
  fi

  for entry in "${checks[@]}"; do
    local name="${entry%%|*}"
    local url="${entry#*|}"
    if docker run --rm --network "$SCACE_NETWORK" curlimages/curl:8.11.1 \
      -fsS --max-time "$VERIFY_TIMEOUT" "$url" >/dev/null 2>&1; then
      log_pass "$name reachable at $url"
    else
      log_fail "$name unreachable at $url on $SCACE_NETWORK"
    fi
  done
}

check_http_ok() {
  local label="$1"
  local url="$2"
  local status
  status="$(curl -sS -o /dev/null -w '%{http_code}' --max-time "$VERIFY_TIMEOUT" "$url" || true)"
  if [[ "$status" =~ ^2[0-9][0-9]$ ]]; then
    log_pass "$label ($url -> HTTP $status)"
    return 0
  fi
  log_fail "$label ($url -> HTTP ${status:-ERR})"
  return 1
}

check_runtime_config() {
  local label="$1"
  local base_url="$2"
  local rc_url="${base_url}/runtime-config.json"
  local body
  body="$(curl -fsS --max-time "$VERIFY_TIMEOUT" "$rc_url" || true)"
  if [[ -z "$body" ]]; then
    log_fail "$label runtime-config unreachable ($rc_url)"
    return
  fi

  if ! command -v node >/dev/null 2>&1; then
    log_skip "$label runtime-config JSON check skipped (node CLI unavailable)"
    return
  fi

  local api_url public_api_url
  api_url="$(node -e 'const d = JSON.parse(process.argv[1]); console.log(d.apiUrl || "");' "$body" 2>/dev/null || true)"
  public_api_url="$(node -e 'const d = JSON.parse(process.argv[1]); console.log(d.publicApiUrl || "");' "$body" 2>/dev/null || true)"

  if [[ -n "$api_url" ]] && is_internal_docker_url "$api_url"; then
    log_fail "$label leaks internal apiUrl in /runtime-config.json: $api_url"
    return
  fi
  if [[ -n "$public_api_url" ]] && is_internal_docker_url "$public_api_url"; then
    log_fail "$label leaks internal publicApiUrl in /runtime-config.json: $public_api_url"
    return
  fi
  log_pass "$label runtime-config clean (apiUrl=${api_url:-<unset>}, publicApiUrl=${public_api_url:-<unset>})"
}

check_cors_preflight() {
  local api_base="$1"
  local origin="$2"
  local label="$3"
  local headers
  headers="$(curl -sS -D - -o /dev/null --max-time "$VERIFY_TIMEOUT" \
    -X OPTIONS "${api_base}/api/v1/health" \
    -H "Origin: ${origin}" \
    -H "Access-Control-Request-Method: GET" \
    -H "Access-Control-Request-Headers: Content-Type, Authorization" || true)"

  local allow_origin
  allow_origin="$(printf '%s\n' "$headers" | tr -d '\r' | awk 'tolower($1)=="access-control-allow-origin:" {print $2; exit}')"
  if [[ "$allow_origin" == "$origin" ]]; then
    log_pass "CORS preflight allows $label ($origin)"
  else
    log_fail "CORS preflight did NOT allow $label ($origin -> Allow-Origin: ${allow_origin:-<missing>})"
  fi
}

verify_multi_server() {
  printf '\n==> Verifying multi-server / reverse-proxy endpoints\n'

  local api_base=""
  if [[ -n "$VERIFY_API_URL" ]]; then
    api_base="$(strip_trailing_slash "$VERIFY_API_URL")"
    check_http_ok "API health" "${api_base}/api/v1/health"
  else
    log_skip "VERIFY_API_URL not set; skipping API health & CORS checks"
  fi

  local apps=(
    "ERP App|${VERIFY_APP_URL}"
    "Auth Portal|${VERIFY_AUTH_URL}"
    "Docs Portal|${VERIFY_DOCS_URL}"
    "POS Web|${VERIFY_POS_URL}"
    "Production Web|${VERIFY_PRODUCTION_URL}"
  )

  for entry in "${apps[@]}"; do
    local label="${entry%%|*}"
    local raw_url="${entry#*|}"
    if [[ -z "$raw_url" ]]; then
      continue
    fi
    local base_url
    base_url="$(strip_trailing_slash "$raw_url")"
    check_http_ok "$label healthz" "${base_url}/healthz"
    check_runtime_config "$label" "$base_url"
    if [[ -n "$api_base" ]]; then
      check_cors_preflight "$api_base" "$base_url" "$label"
    fi
  done
}

case "$MODE" in
  compose)
    validate_compose_manifests
    ;;
  same-host)
    verify_same_host_network
    ;;
  multi-server)
    verify_multi_server
    ;;
  auto)
    validate_compose_manifests
    if [[ -n "$VERIFY_API_URL$VERIFY_APP_URL$VERIFY_AUTH_URL$VERIFY_DOCS_URL$VERIFY_POS_URL$VERIFY_PRODUCTION_URL" ]]; then
      verify_multi_server
    else
      log_skip "No VERIFY_*_URL flags provided; pass --mode multi-server --api ... --app ... to test live endpoints"
    fi
    ;;
  *)
    printf 'Invalid --mode: %s (expected: auto, compose, same-host, multi-server)\n' "$MODE" >&2
    exit 2
    ;;
esac

printf '\nSummary: %d passed, %d failed, %d skipped\n' "$PASS_COUNT" "$FAIL_COUNT" "$SKIP_COUNT"
if [[ "$FAIL_COUNT" -gt 0 ]]; then
  exit 1
fi
