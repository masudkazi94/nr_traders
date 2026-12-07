from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import sessionmaker, DeclarativeBase
from app.core.config import settings

engine = create_engine(
    settings.database_url,
    connect_args={"check_same_thread": False} if "sqlite" in settings.database_url else {},
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

class Base(DeclarativeBase):
    pass

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# Columns added over time. create_all() never alters existing tables, so we add any missing ones.
_NEW_COLUMNS = {
    "users":    [("vendor_id", "INTEGER")],
    "products": [("vendor_id", "INTEGER"), ("description", "TEXT"),
                 ("image_url", "VARCHAR"), ("details", "TEXT")],
    "orders":   [("delivery_address", "VARCHAR"), ("payment_method", "VARCHAR"),
                 ("order_note", "VARCHAR")],
}

def init_db():
    # import models so Base knows every table
    import app.models.user, app.models.vendor, app.models.product  # noqa
    import app.models.order, app.models.franchise  # noqa
    Base.metadata.create_all(bind=engine)
    insp = inspect(engine)
    with engine.begin() as conn:
        for table, cols in _NEW_COLUMNS.items():
            existing = {c["name"] for c in insp.get_columns(table)}
            for name, typ in cols:
                if name not in existing:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {typ}"))
