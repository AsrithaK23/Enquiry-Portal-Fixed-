
import os

from flask import Flask
from flask_cors import CORS
from dotenv import load_dotenv

from database import init_db
from routes.enquiries import enquiries_bp
from routes.dashboard import dashboard_bp
from routes.auth import auth_bp
from routes.chatbot import chat_bp
from routes.email_webhook import email_bp
from routes.automation import automation_bp


def create_app():
    # Load environment variables from .env during local development
    load_dotenv()

    app = Flask(__name__)

    # Database configuration
    BASE_DIR = os.path.abspath(os.path.dirname(__file__))
    database_url = os.environ.get("DATABASE_URL", "").strip()

    if database_url:
        # Convert PostgreSQL URLs to use the psycopg v3 driver
        if database_url.startswith("postgres://"):
            database_url = database_url.replace(
                "postgres://",
                "postgresql+psycopg://",
                1
            )

        elif database_url.startswith("postgresql://"):
            database_url = database_url.replace(
                "postgresql://",
                "postgresql+psycopg://",
                1
            )

        app.config["SQLALCHEMY_DATABASE_URI"] = database_url

    else:
        # Local development uses SQLite
        app.config["SQLALCHEMY_DATABASE_URI"] = (
            "sqlite:///" + os.path.join(BASE_DIR, "database.db")
        )

    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

    # CORS configuration
    frontend_url = os.environ.get("FRONTEND_URL", "").strip()

    allowed_origins = (
        [frontend_url.rstrip("/")]
        if frontend_url
        else "*"
    )

    CORS(
        app,
        resources={
            r"/api/*": {
                "origins": allowed_origins
            }
        }
    )

    # Initialize database
    init_db(app)

    # Register API blueprints
    app.register_blueprint(auth_bp)
    app.register_blueprint(enquiries_bp)
    app.register_blueprint(dashboard_bp)
    app.register_blueprint(chat_bp)
    app.register_blueprint(email_bp)
    app.register_blueprint(automation_bp)

    # Health-check endpoint
    @app.route("/")
    def health():
        return {
            "status": "Smart Enquiry Portal API running"
        }, 200

    return app


if __name__ == "__main__":
    app = create_app()

    # Create local admin account if one does not already exist
    with app.app_context():
        from models import User
        from database import db

        if User.query.filter_by(role="admin").count() == 0:
            admin_email = os.environ.get(
                "ADMIN_EMAIL",
                "admin@portal.com"
            )

            admin_password = os.environ.get("ADMIN_PASSWORD")

            if not admin_password:
                print(
                    "[Admin] No ADMIN_PASSWORD configured. "
                    "Default admin was not created."
                )
            else:
                admin = User(
                    name="Admin",
                    email=admin_email,
                    role="admin"
                )

                admin.set_password(admin_password)

                db.session.add(admin)
                db.session.commit()

                print(
                    f"[Admin] Admin account created: {admin_email}"
                )

        else:
            print("[Admin] An admin account already exists.")

    print("[Server] Backend running at http://localhost:5000")

    app.run(
        host="0.0.0.0",
        debug=os.environ.get("FLASK_DEBUG", "false").lower() == "true",
        port=int(os.environ.get("PORT", 5000))
    )
