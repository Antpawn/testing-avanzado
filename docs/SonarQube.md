# SonarQube (opcional)

El pipeline ya aplica las reglas de SonarJS (las mismas que usa SonarQube para JavaScript) mediante ESLint,
por eso funciona sin servidor. Para enviar además el análisis a un servidor SonarQube:

1. Levantar SonarQube Community con Docker:
   `docker run -d --name sonarqube -p 9000:9000 sonarqube:community`
2. Entrar a http://localhost:9000 (usuario y contraseña iniciales: admin / admin), crear el proyecto
   `testing-avanzado` y generar un token.
3. Instalar el escáner: `npm i -D sonarqube-scanner`
4. Definir las variables y ejecutar el pipeline:
   - Windows (PowerShell): `$env:SONAR_HOST_URL="http://localhost:9000"; $env:SONAR_TOKEN="<token>"; npm run pipeline`
   - Linux/macOS: `SONAR_HOST_URL=http://localhost:9000 SONAR_TOKEN=<token> npm run pipeline`

La etapa 1 del pipeline detecta las variables y ejecuta el escáner con `sonar-project.properties`
(incluye la cobertura `resultados/cobertura/lcov.info`).
