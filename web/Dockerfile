# Build from the repository root: docker build -f web/Dockerfile .
FROM node:22-slim AS site
WORKDIR /site
COPY web/site/package.json web/site/package-lock.json ./
RUN npm ci
COPY web/site ./
RUN npm run build

# The app itself, from app/, built for the browser. The demo is the same page.
FROM node:22-slim AS app
WORKDIR /app
COPY app/package.json app/package-lock.json ./
RUN npm ci --ignore-scripts
COPY app ./
RUN npm run build:web

FROM python:3.13-slim
WORKDIR /srv
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
COPY web/requirements.txt web/requirements.txt
RUN pip install --no-cache-dir -r web/requirements.txt
COPY LICENSE THIRD_PARTY_NOTICES.md ./
COPY src/__init__.py src/templates.py src/attachments.py src/
COPY web/__init__.py web/
COPY web/server web/server
COPY web/quality web/quality
COPY --from=site /site/dist web/site/dist
COPY --from=app /app/renderer/dist-web web/site/dist
ARG SEVAWELL_VERSION=
ENV SEVAWELL_VERSION=$SEVAWELL_VERSION
# A new volume takes its owner from this folder.
RUN install -d -o nobody -g nogroup -m 700 /data
ENV SEVAWELL_DATA_DIR=/data
USER nobody
EXPOSE 8000
# One worker on purpose: the daily limits and the studio's sign-ins live in its memory.
CMD ["uvicorn", "--factory", "web.server.app:create_app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*", "--no-access-log"]
