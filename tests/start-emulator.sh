#!/bin/sh
# Starts a local-only Firestore emulator for the made-up project demo-wedo. No sign-in, no live project.
# Uses tests/firebase.json, never the project's own firebase.json. Memory and CPU are capped for this PC.
# Needs Java 21 or newer: set EMULATOR_JAVA_HOME, or the newest JDK in C:\Program Files\Java is used.
cd "$(dirname "$0")" || exit 1
JAVA_HOME="${EMULATOR_JAVA_HOME:-$(ls -d "/c/Program Files/Java/"jdk-* | sort -V | tail -1)}"
export JAVA_HOME
export PATH="/c/Users/shubh/.tools/node-v22.23.3-win-x64:$(cygpath -u "$JAVA_HOME")/bin:$PATH"
export FIREBASE_CLI_DISABLE_UPDATE_CHECK=1
export JAVA_TOOL_OPTIONS="-Xmx1g -XX:ActiveProcessorCount=2"
unset GOOGLE_APPLICATION_CREDENTIALS FIREBASE_TOKEN
exec node node_modules/firebase-tools/lib/bin/firebase.js emulators:start --project demo-wedo --only firestore
