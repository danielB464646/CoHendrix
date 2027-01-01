"""Alembic runs this file. The server passes its connection; the command line has none."""

from alembic import context
from sqlalchemy import Connection, create_engine

from cohendrix.config import get_settings
from cohendrix.run_store import metadata


def migrate(connection: Connection) -> None:
    context.configure(connection=connection, target_metadata=metadata)
    with context.begin_transaction():
        context.run_migrations()


if (given := context.config.attributes.get("connection")) is not None:
    migrate(given)
else:
    with create_engine(get_settings().database_url).begin() as opened:
        migrate(opened)
