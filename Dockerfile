# One image that holds the whole app: the Java server, with the web app inside it.

# 1. Build the web app.
FROM node:24-alpine AS web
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
RUN useradd --system --uid 10001 twogether && mkdir /app/data && chown twogether /app/data
COPY --from=server /server/target/twogether-server-*.jar app.jar
USER twogether
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]
