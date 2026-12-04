#!/usr/bin/env bash
# Builds dist/jotex-tutor.zip for claude.ai (Customize > Skills > upload). The zip root is the skill folder.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -f dist/jotex-tutor.zip; mkdir -p dist
(cd plugin/skills && zip -qr ../../dist/jotex-tutor.zip jotex-tutor -x '*.DS_Store')
unzip -l dist/jotex-tutor.zip
