# Build from the repository root: docker build -f web/Dockerfile .
FROM node:22-slim AS site
WORKDIR /site
COPY web/site/package.json web/site/package-lock.json ./
RUN npm ci
COPY web/site ./
# The home page plays the first sample session.
COPY web/server/samples.json /server/samples.json
RUN npm run build

FROM python:3.13-slim
WORKDIR /srv
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
COPY web/requirements.txt web/requirements.txt
RUN pip install --no-cache-dir -r web/requirements.txt
COPY LICENSE THIRD_PARTY_NOTICES.md ./
COPY src/__init__.py src/templates.py src/
COPY web/__init__.py web/
COPY web/server web/server
COPY web/quality web/quality
COPY --from=site /site/dist web/site/dist
ARG SEVAWELL_VERSION=
ENV SEVAWELL_VERSION=$SEVAWELL_VERSION
USER nobody
EXPOSE 8000
# One worker on purpose: the sign-in key and the daily limit live in its memory.
CMD ["uvicorn", "--factory", "web.server.app:create_app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*", "--no-access-log"]
