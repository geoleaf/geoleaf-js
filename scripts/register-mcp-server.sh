#!/usr/bin/env bash
# Registers packages/mcp/server.json with the official MCP registry.
#
# Run by .github/workflows/mcp-registry.yml, never from a workstation: the entry lives under
# io.github.geoleaf/*, and only the repository's OIDC token proves the organisation to the registry.
# Publish the npm package first: the registry reads the name and the version back from its tarball.
#
# The version AND the digest of mcp-publisher are pinned, because the binary runs with an identity
# token. Raise both together; the digest is in registry_<version>_checksums.txt of that release.
set -euo pipefail

VERSION="1.8.39"
SHA256="df2520b60945e54538e966cd5f62c35e0cfea254a6b460043adf6cda3582bd29"

cd "$(dirname "${BASH_SOURCE[0]}")/../packages/mcp"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

curl -fsSL -o "$work/mcp-publisher.tar.gz" \
    "https://github.com/modelcontextprotocol/registry/releases/download/v${VERSION}/mcp-publisher_linux_amd64.tar.gz"
echo "${SHA256}  ${work}/mcp-publisher.tar.gz" | sha256sum -c -
tar -xzf "$work/mcp-publisher.tar.gz" -C "$work" mcp-publisher

"$work/mcp-publisher" validate
"$work/mcp-publisher" login github-oidc
"$work/mcp-publisher" publish
