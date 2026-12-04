# One image that holds the whole app: the Java server, with the web app inside it.

# 1. Build the web app.
FROM node:26-alpine AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

# 2. Build the Java server, putting the web app in its static files.
FROM eclipse-temurin:21-jdk AS server
WORKDIR /server
COPY server/.mvn .mvn
COPY server/mvnw server/pom.xml ./
RUN ./mvnw -B -q dependency:go-offline
COPY server/src src
COPY --from=web /web/dist src/main/resources/static
RUN ./mvnw -B -q -DskipTests package

# 3. Run it.
FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd --system --uid 10001 twogether
COPY --from=server /server/target/twogether-server-*.jar twogether.jar
# Faster start (it matters on the free plan's small CPU): unpack the jar, start the app once to record
# which classes it loads (a class-data-sharing archive), and reuse that record on every real start.
RUN java -Djarmode=tools -jar twogether.jar extract --destination app && rm twogether.jar \
    && cd app && (java -XX:+UseSerialGC -XX:ArchiveClassesAtExit=app.jsa -Dspring.context.exit=onRefresh -jar twogether.jar > /dev/null || true) \
    && rm -rf data && mkdir data && chown twogether data
WORKDIR /app/app
USER twogether
EXPOSE 8080
# Stay well inside the free plan's 512 MB (going over gets the server killed and restarted):
# a smaller heap, the lightest garbage collector, and caps on class metadata and compiled code.
ENTRYPOINT ["java", "-XX:SharedArchiveFile=app.jsa", "-XX:MaxRAMPercentage=55", "-XX:+UseSerialGC", "-XX:MaxMetaspaceSize=160m", "-XX:ReservedCodeCacheSize=64m", "-Xss512k", "-jar", "twogether.jar"]
