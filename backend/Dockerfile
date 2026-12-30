FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 python3-venv libreoffice-calc fonts-liberation ca-certificates \
    util-linux gosu tini make g++ libsqlite3-dev \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm_config_build_from_source=true npm_config_sqlite=/usr npm_config_nodedir=/usr/local npm ci --omit=dev --no-audit --no-fund \
    && node -e "require('sqlite3'); require('bcrypt')"

ENV NODE_ENV=production PYTHON_BIN=/opt/venv/bin/python PYTHON_STAGE_DIR=/app \
    SOFFICE_BIN=/usr/bin/libreoffice HOME=/home/node \
    SQLITE_DB_PATH=/var/data/attainment.db UPLOADS_DIR=/var/data/uploads OUTPUTS_DIR=/var/data/outputs
COPY requirements.txt ./
RUN python3 -m venv /opt/venv && "$PYTHON_BIN" -m pip install --no-cache-dir -r requirements.txt \
    && "$PYTHON_BIN" -m pip check && "$PYTHON_BIN" -c "import pandas,openpyxl,xlrd,defusedxml" \
    && gosu node libreoffice --headless --version

COPY . .
RUN test -f data/blank.xlsx && test ! -e data/template.xlsx && test ! -e .env && test ! -e attainment.db \
    && chmod 755 entrypoint.sh && mkdir -p /var/data
EXPOSE 5000
ENTRYPOINT ["tini", "--", "/app/entrypoint.sh"]
CMD ["node", "server.js"]
