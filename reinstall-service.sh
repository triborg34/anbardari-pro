#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
node scripts/service.mjs uninstall
node scripts/service.mjs install "$@"
