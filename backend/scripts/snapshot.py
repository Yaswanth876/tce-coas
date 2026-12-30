"""SQLite online backup plus immutable files. Restore only to a new directory."""
import hashlib
import json
import os
import re
import shutil
import sqlite3
import sys
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

TABLES = (("files", "file_path", "uploads"), ("reports", "report_file_path", "outputs"))


def require(condition):
    if not condition:
        raise ValueError()


def digest(path):
    with path.open("rb") as data:
        return hashlib.file_digest(data, "sha256").hexdigest()


def check_db(conn):
    require(conn.execute("PRAGMA integrity_check").fetchall() == [("ok",)])
    require(not conn.execute("PRAGMA foreign_key_check").fetchone())


def item(directory, name):
    require(re.fullmatch(r"[\w.-]+\.xlsx?", name, re.I))
    path = directory / name
    require(not path.is_symlink() and path.is_file() and path.resolve().parent == directory)
    return path


def snapshot(destination, database, uploads, outputs):
    sources = {"uploads": uploads.resolve(), "outputs": outputs.resolve()}
    require(destination.is_absolute())
    require(all(not destination.resolve().is_relative_to(d) for d in sources.values()))
    destination.mkdir(mode=0o700, parents=True, exist_ok=True)
    name = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ-") + uuid4().hex
    out = destination / name
    out.mkdir(mode=0o700)
    target = out / "attainment.db"
    with closing(sqlite3.connect(database.resolve().as_uri() + "?mode=ro", uri=True)) as source:
        with closing(sqlite3.connect(target)) as copy:
            source.backup(copy)
            check_db(copy)
            manifest = {}
            for table, field, kind in TABLES:
                (out / kind).mkdir()
                for (location,) in copy.execute(f"SELECT {field} FROM {table}"):
                    original = Path(location)
                    require(original.parent == sources[kind])
                    source_file = item(sources[kind], original.name)
                    replica = out / kind / original.name
                    shutil.copyfile(source_file, replica)
                    manifest[kind + "/" + original.name] = digest(replica)
    manifest["attainment.db"] = digest(target)
    # A snapshot is complete only once the manifest is published.
    (out / "pending").write_text(json.dumps(manifest))
    (out / "pending").rename(out / "manifest.json")
    print(json.dumps({"status": "ok", "snapshot": name}))


def restore(source, target):
    require(target.is_absolute() and not target.exists())
    manifest = json.loads((source / "manifest.json").read_text())
    database = source / "attainment.db"
    require(not database.is_symlink() and digest(database) == manifest["attainment.db"])
    target.mkdir(mode=0o700)
    restored = target / "attainment.db"
    shutil.copyfile(database, restored)
    with closing(sqlite3.connect(restored)) as conn, conn:
        check_db(conn)
        for table, field, kind in TABLES:
            directory = target / kind
            directory.mkdir()
            for record_id, location in conn.execute(f"SELECT id, {field} FROM {table}").fetchall():
                name = location.replace("\\", "/").split("/")[-1]
                original = item(source.resolve() / kind, name)
                require(digest(original) == manifest[kind + "/" + name])
                copied = directory / name
                shutil.copyfile(original, copied)
                conn.execute(f"UPDATE {table} SET {field}=? WHERE id=?", (str(copied), record_id))
        check_db(conn)
    print(json.dumps({"status": "ok"}))


if __name__ == "__main__":
    os.umask(0o077)
    try:
        operation = {"backup": snapshot, "restore": restore}[sys.argv[1]]
        operation(*map(Path, sys.argv[2:]))
    except Exception:
        print(json.dumps({"status": "failed"}))
        sys.exit(1)
