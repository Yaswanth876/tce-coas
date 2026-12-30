#!/bin/sh
set -eu
umask 077
if ! mountpoint -q /var/data; then
  echo "Refusing to start without a volume mounted at /var/data" >&2
  exit 1
fi
if [ "$(id -u)" = 0 ]; then
  chown node:node /var/data
  chmod 700 /var/data
  exec gosu node "$@"
fi
exec "$@"
