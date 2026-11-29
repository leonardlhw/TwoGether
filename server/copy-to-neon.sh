#!/bin/sh
# Copies your local TwoGether data (server/data/) into the database in server/.env (e.g. Neon).
# Stop the server first. Your local data is only read, never changed.
set -e
cd "$(dirname "$0")"
./mvnw -q -DskipTests compile dependency:build-classpath -Dmdep.outputFile=target/classpath.txt
java -cp "target/classes:$(cat target/classpath.txt)" app.twogether.tools.CopyLocalData
