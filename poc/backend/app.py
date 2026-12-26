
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


# Load environment variables
load_dotenv()


def create_app():

    app = Flask(__name__)

    # ----------------------------------
    # Database configuration
    # ----------------------------------

    BASE_DIR = os.path.abspath(os.path.dirname(__file__))

    database_url = os.environ.get(
        "DATABASE_URL", ""
    ).strip()

    if database_url:

        # Support PostgreSQL with psycopg v3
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

        # Local development database
        app.config["SQLALCHEMY_DATABASE_URI"] = (
            "sqlite:///" + os.path.join(
                BASE_DIR, "database.db"
            )
        )

    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

    # Check database connection before using pooled connections
    app.config["SQLALCHEMY_ENGINE_OPTIONS"] = {
        "pool_pre_ping": True
    }

    # ----------------------------------
    # CORS configuration
    # ----------------------------------

    # Add production frontend URLs in Render.
    # Multiple URLs can be separated by commas.

    frontend_urls = os.environ.get(
        "FRONTEND_URLS",
        os.environ.get("FRONTEND_URL", "")
    )

    allowed_origins = [
        url.strip().rstrip("/")
        for url in frontend_urls.split(",")
        if url.strip()
    ]

    # Cloudflare production frontend
    production_frontend = (
        "https://smart-enquiry-portal.pages.dev"
    )

    if production_frontend not in allowed_origins:
        allowed_origins.append(production_frontend)

    # Local development frontend
    allowed_origins.extend([
        "http://localhost:3000",
        "http://127.0.0.1:3000"
    ])

    # Remove duplicate origins
    allowed_origins = list(set(allowed_origins))

    CORS(
        app,
        resources={
            r"/api/*": {
                "origins": allowed_origins,
                "methods": [
                    "GET",
                    "POST",
                    "PUT",
                    "PATCH",
                    "DELETE",
                    "OPTIONS"
                ],
                "allow_headers": [
                    "Content-Type",
                    "Authorization"
                ]
            }
        }
    )

    print("[CORS] Allowed origins:", allowed_origins)

    # ----------------------------------
    # Initialize database
    # ----------------------------------

    init_db(app)

    # ----------------------------------
    # Register API blueprints
    # ----------------------------------

    app.register_blueprint(auth_bp)
    app.register_blueprint(enquiries_bp)
    app.register_blueprint(dashboard_bp)
    app.register_blueprint(chat_bp)
    app.register_blueprint(email_bp)
    app.register_blueprint(automation_bp)

    # ----------------------------------
    # Health-check endpoint
    # ----------------------------------

    @app.route("/")
    def health():
        return {
            "status": "Smart Enquiry Portal API running"
        }, 200

    return app


# ----------------------------------
# Local development
# ----------------------------------

if __name__ == "__main__":

    app = create_app()

    print(
        "[Server] Backend running at "
        "http://localhost:5000"
    )

    app.run(
        host="0.0.0.0",
        debug=os.environ.get(
            "FLASK_DEBUG", "false"
        ).lower() == "true",
        port=int(os.environ.get("PORT", 5000))
    )
