#!/bin/sh
# Starts a local-only Firestore emulator for the made-up project demo-wedo. No sign-in, no live project.
# Uses tests/firebase.json, never the project's own firebase.json. Memory and CPU are capped for this PC.
S="C:/Users/shubh/AppData/Local/Temp/claude/s/903751170292/scratchpad"
cd "$(dirname "$0")" || exit 1
export JAVA_HOME="$(ls -d "$S"/java21/jdk-*-jre)"
export PATH="/c/Users/shubh/.tools/node-v22.23.3-win-x64:$(cygpath -u "$JAVA_HOME")/bin:$PATH"
export FIREBASE_EMULATORS_PATH="$S/emulators"
export FIREBASE_CLI_DISABLE_UPDATE_CHECK=1
export JAVA_TOOL_OPTIONS="-Xmx1g -XX:ActiveProcessorCount=2"
unset GOOGLE_APPLICATION_CREDENTIALS FIREBASE_TOKEN
exec node node_modules/firebase-tools/lib/bin/firebase.js emulators:start --project demo-wedo --only firestore
