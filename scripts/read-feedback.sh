#!/usr/bin/env bash
# Prints the latest JoTeX feedback. Needs the FEEDBACK_TOKEN secret you set on the Worker.
# Usage: FEEDBACK_TOKEN=... scripts/read-feedback.sh [limit]     (or it asks for the token)
set -euo pipefail
URL="${JOTEX_URL:-https://jotex.jonas4.workers.dev}"
if [ -z "${FEEDBACK_TOKEN:-}" ]; then read -rsp "Feedback token: " FEEDBACK_TOKEN; echo; fi
curl -fsS -H "Authorization: Bearer $FEEDBACK_TOKEN" "$URL/api/feedback?limit=${1:-50}" | node -e '
let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{for(const f of JSON.parse(s)){
console.log(`\n[${f.date.slice(0,16).replace("T"," ")}] ${f.kind.toUpperCase()} via ${f.source}${f.email?" from "+f.email:""}  (${f.id})`);
console.log(f.message);if(f.context)console.log("  context:",JSON.stringify(f.context));if(f.pad)console.log("  pad attached:",f.pad.length,"chars");}})'
