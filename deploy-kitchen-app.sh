#!/bin/bash
# Deploy paulwoods/kitchen-app:<version>. Kept here; installed on the droplet as ~/caddy/deploy-kitchen-app.sh,
# beside its docker-compose.yml. The only command the GitHub deploy key may run (its authorized_keys entry
# forces it), so the version arrives in SSH_ORIGINAL_COMMAND.
# Sets the kitchen-app image tag, recreates the container, commits the tag change here (not pushed),
# then checks the new container answers /api/projects. No rollback: a failure leaves it running and exits 1.
set -euo pipefail
cd "$(dirname "$0")"

version="${SSH_ORIGINAL_COMMAND:-${1:-}}"
if [[ ! "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "usage: deploy-kitchen-app.sh <major.minor.patch>" >&2
  exit 2
fi

sed -i -E "s|^(    image: paulwoods/kitchen-app:).*|\1$version|" docker-compose.yml
grep -q "image: paulwoods/kitchen-app:$version\$" docker-compose.yml

docker compose pull kitchen-app < /dev/null
docker compose up -d kitchen-app < /dev/null

git add docker-compose.yml
git diff --cached --quiet || git commit -q -m "kitchen-app $version"

for _ in $(seq 30); do
  if docker compose exec -T kitchen-app wget -q -O /dev/null http://localhost:8080/api/projects < /dev/null; then
    echo "kitchen-app $version is up."
    exit 0
  fi
  sleep 1
done
echo "kitchen-app $version did not answer /api/projects within 30 seconds; it is still running. Check: docker compose logs kitchen-app" >&2
exit 1
