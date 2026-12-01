#!/usr/bin/env bash
# Pull-based deployment. The server asks the registry which image the release
# tag points to, proves that image was built by this repository's workflow
# from the release branch, and only then runs it. Nothing outside the server
# holds a credential for it: GitHub publishes, the server decides.
#
# This script is installed on the server by an administrator and is never
# replaced by a deployment. The Compose files and Caddyfile it installs come
# from inside the verified image, so they are covered by the same proof.
set -euo pipefail
umask 077

conf="${1:-/etc/safe-tx-lens/pull-deploy.conf}"
# shellcheck source=/dev/null
. "$conf"
: "${APP_DIR:?}" "${DOMAIN:?}" "${IMAGE_REPO:?}" "${IMAGE_TAG:?}" "${SOURCE_REPO:?}" "${SIGNER_WORKFLOW:?}" "${SOURCE_REF:?}"
HEALTH_SERVICE="${HEALTH_SERVICE:-app}"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-120}"
CONFIG_IN_IMAGE="${CONFIG_IN_IMAGE:-/app/deploy}"
# The server is shared: other services' CI uses the system gh. The deployer
# takes its own copy from GH_BIN so the system one is never upgraded for it.
GH_BIN="${GH_BIN:-gh}"

log() { printf '%s %s\n' "$(date -u +%FT%TZ)" "$*"; }
die() { log "ERROR: $*" >&2; exit 1; }

cd "$APP_DIR"

# 1. Which image does the release tag point to right now?
registry="${IMAGE_REPO%%/*}"
repository="${IMAGE_REPO#*/}"
token="$(curl -fsS --max-time 20 "https://$registry/token?scope=repository:$repository:pull" | jq -er .token)" || die 'registry token request failed'
digest="$(curl -fsSI --max-time 20 \
  -H "Authorization: Bearer $token" \
  -H 'Accept: application/vnd.oci.image.index.v1+json' \
  -H 'Accept: application/vnd.docker.distribution.manifest.list.v2+json' \
  -H 'Accept: application/vnd.oci.image.manifest.v1+json' \
  -H 'Accept: application/vnd.docker.distribution.manifest.v2+json' \
  "https://$registry/v2/$repository/manifests/$IMAGE_TAG" | tr -d '\r' | awk 'tolower($1) == "docker-content-digest:" { print $2 }')" || die 'registry manifest request failed'
[[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]] || die 'registry returned no usable digest'
image="$IMAGE_REPO@$digest"

current="$(sed -n 's/^IMAGE=//p' .env 2>/dev/null || true)"
[[ "$image" == "$current" ]] && exit 0
# An image that already failed its health check is not retried every run.
if grep -qxF "$digest" rejected-digests 2>/dev/null; then exit 0; fi
log "new image $image (running: ${current:-none})"

# 2. Prove where it came from. A failure here deploys nothing; it is retried
# on the next run because the proof service may only be unreachable.
# The proof tool refuses to run without a GitHub login, even for a public
# repository. GH_TOKEN_FILE may hold a token with no permissions at all.
if [[ -n "${GH_TOKEN_FILE:-}" ]]; then GH_TOKEN="$(cat "$GH_TOKEN_FILE")"; export GH_TOKEN; fi
verify_provenance() {
  "$GH_BIN" attestation verify "oci://$image" \
    --bundle-from-oci \
    --repo "$SOURCE_REPO" \
    --signer-workflow "$SOURCE_REPO/$SIGNER_WORKFLOW" \
    --source-ref "$SOURCE_REF" \
    --deny-self-hosted-runners >/dev/null
}
verify_provenance || die "REFUSED $digest: no valid proof that $SOURCE_REPO built it from $SOURCE_REF"
log "provenance verified: $SOURCE_REPO $SIGNER_WORKFLOW at $SOURCE_REF"

# 3. Fetch it and take the deployment files from inside it.
docker pull --quiet "$image" >/dev/null
stage="$(mktemp -d "$APP_DIR/.stage.XXXXXX")"
container=''
cleanup() { [[ -n "$container" ]] && docker rm -f "$container" >/dev/null 2>&1; rm -rf "$stage"; }
trap cleanup EXIT
container="$(docker create "$image")"
docker cp "$container:$CONFIG_IN_IMAGE/." "$stage/"
docker rm -f "$container" >/dev/null; container=''

files=(compose.yaml Caddyfile)
compose=(-f compose.yaml)
{
  printf 'DOMAIN=%s\nIMAGE=%s\n' "$DOMAIN" "$image"
  if [[ "${TENDERLY_ENABLED:-false}" == true ]]; then
    [[ "${TENDERLY_ACCOUNT:-}" =~ ^[a-zA-Z0-9_-]+$ && "${TENDERLY_PROJECT:-}" =~ ^[a-zA-Z0-9_-]+$ ]] || die 'TENDERLY_ACCOUNT and TENDERLY_PROJECT are not set'
    printf 'TENDERLY_ACCOUNT=%s\nTENDERLY_PROJECT=%s\n' "$TENDERLY_ACCOUNT" "$TENDERLY_PROJECT"
  fi
} > "$stage/.env"
for option in tenderly etherscan oklink; do
  flag="$(printf %s "$option" | tr a-z A-Z)_ENABLED"
  [[ "${!flag:-false}" == true ]] || continue
  key="$option-api-key"; [[ "$option" == tenderly ]] && key=tenderly-access-key
  test -s "$key" || die "$flag is true but $APP_DIR/$key is missing"
  files+=("compose.$option.yaml"); compose+=(-f "compose.$option.yaml")
done
test -s safe-api-key || die "$APP_DIR/safe-api-key is missing"
for file in "${files[@]}"; do test -s "$stage/$file" || die "the image does not contain $CONFIG_IN_IMAGE/$file"; done

# 4. Refuse a configuration that does not even parse, before touching anything.
staged=(); for file in "${compose[@]}"; do [[ "$file" == -f ]] && staged+=(-f) || staged+=("$stage/$file"); done
docker compose --project-directory "$APP_DIR" --env-file "$stage/.env" "${staged[@]}" config --quiet || die 'the new Compose configuration is invalid'
mkdir -p sites
docker run --rm -e "DOMAIN=$DOMAIN" -v "$stage/Caddyfile:/etc/caddy/Caddyfile:ro" -v "$APP_DIR/sites:/etc/caddy/sites:ro" caddy:2-alpine caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 || die 'the new Caddyfile is invalid'

# 5. Switch, wait for health, and go back if the new version does not come up.
rm -rf previous; mkdir previous
for file in .env compose.yaml compose.tenderly.yaml compose.etherscan.yaml compose.oklink.yaml Caddyfile; do [[ -f "$file" ]] && cp -p "$file" previous/; done
start() {
  docker compose --env-file .env "${compose[@]}" up -d --remove-orphans --quiet-pull >/dev/null 2>&1 || return 1
  local waited=0 id status
  while (( waited < HEALTH_TIMEOUT )); do
    id="$(docker compose --env-file .env "${compose[@]}" ps -q "$HEALTH_SERVICE" 2>/dev/null || true)"
    status="$([[ -n "$id" ]] && docker inspect --format '{{.State.Health.Status}}' "$id" 2>/dev/null || true)"
    [[ "$status" == healthy ]] && break
    sleep 3; waited=$((waited + 3))
  done
  [[ "$status" == healthy ]] || return 1
  # A changed Caddyfile is a bind mount: without a reload the running config
  # silently drifts from the file on disk.
  docker compose --env-file .env "${compose[@]}" exec -T caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1
}
for file in "${files[@]}" .env; do install -m 600 "$stage/$file" "$file"; done
chmod 644 "${files[@]}"
if start; then
  log "DEPLOYED $image"
  exit 0
fi
log "new version did not become healthy; restoring the previous one" >&2
printf '%s\n' "$digest" >> rejected-digests
if [[ -f previous/.env ]]; then
  cp -p previous/* previous/.env .
  compose=(-f compose.yaml); for option in tenderly etherscan oklink; do flag="$(printf %s "$option" | tr a-z A-Z)_ENABLED"; [[ "${!flag:-false}" == true && -f "compose.$option.yaml" ]] && compose+=(-f "compose.$option.yaml"); done
  start && die "ROLLED BACK to $(sed -n 's/^IMAGE=//p' .env); $digest is marked as rejected"
fi
die "ROLLBACK FAILED after $digest; the service needs attention"
