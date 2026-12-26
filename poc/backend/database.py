
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import inspect, text

db = SQLAlchemy()


def init_db(app):
    db.init_app(app)

    with app.app_context():
        # Create database tables if they do not exist
        db.create_all()

        # Ensure required columns exist in both SQLite and PostgreSQL
        required_columns = {
            "enquiries": {
                "thread_key": "VARCHAR(255)"
            },
            "conversation_threads": {
                "thread_key": "VARCHAR(255)"
            },
            "email_logs": {
                "message_id": "VARCHAR(255)"
            }
        }

        inspector = inspect(db.engine)
        existing_tables = inspector.get_table_names()

        for table, columns in required_columns.items():

            if table not in existing_tables:
                continue

            existing_columns = {
                column["name"]
                for column in inspector.get_columns(table)
            }

            for column, column_type in columns.items():

                if column not in existing_columns:
                    statement = text(
                        f'ALTER TABLE "{table}" '
                        f'ADD COLUMN "{column}" {column_type}'
                    )

                    db.session.execute(statement)

                    print(
                        f"[Database] Added column "
                        f"{table}.{column}"
                    )

        db.session.commit()

        print("[Database] Database tables initialized.")
