from pathlib import Path
import sqlparse
from django.db import connection

path = Path("api/account_admin_fnction/announcements/sql/climate_lifecycle_schema.sql")
sql = path.read_text(encoding="utf-8-sig")

statements = [
    sqlparse.format(s, strip_comments=True).strip()
    for s in sqlparse.split(sql)
]
statements = [s for s in statements if s]

assert len(statements) == 2
assert all(s.upper().startswith("CREATE TABLE") for s in statements)
assert "climate_regional_datasets" in statements[0]
assert "climate_cds_jobs" in statements[1]

with connection.cursor() as cursor:
    for statement in statements:
        cursor.execute(statement)

tables = set(connection.introspection.table_names())
for name in ["climate_regional_datasets", "climate_cds_jobs"]:
    print(name, "CREATED" if name in tables else "MISSING")
