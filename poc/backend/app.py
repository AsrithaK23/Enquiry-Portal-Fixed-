
import os
import hmac

from flask import Flask, request, jsonify
from flask_cors import CORS
from dotenv import load_dotenv

from database import init_db, db
from models import User

from routes.enquiries import enquiries_bp
from routes.dashboard import dashboard_bp
from routes.auth import auth_bp
from routes.chatbot import chat_bp
from routes.email_webhook import email_bp
from routes.automation import automation_bp


def create_app():

    # Load environment variables
    load_dotenv()

    app = Flask(__name__)

    # ----------------------------------
    # Database configuration
    # ----------------------------------

    BASE_DIR = os.path.abspath(os.path.dirname(__file__))
    database_url = os.environ.get("DATABASE_URL", "").strip()

    if database_url:

        # Support PostgreSQL using psycopg v3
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
            "sqlite:///" + os.path.join(BASE_DIR, "database.db")
        )

    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

    # ----------------------------------
    # CORS configuration
    # ----------------------------------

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
    # Health check
    # ----------------------------------

    @app.route("/")
    def health():
        return {
            "status": "Smart Enquiry Portal API running"
        }, 200

    # ----------------------------------
    # TEMPORARY ADMIN SETUP ENDPOINT
    # ----------------------------------

    @app.route("/api/setup/create-admin", methods=["POST"])
    def setup_create_admin():

        setup_key = os.environ.get("ADMIN_SETUP_KEY", "")
        provided_key = request.headers.get("X-Setup-Key", "")

        if not setup_key or not hmac.compare_digest(
            setup_key,
            provided_key
        ):
            return jsonify({
                "error": "Unauthorised"
            }), 401

        admin_email = os.environ.get(
            "ADMIN_EMAIL", ""
        ).strip().lower()

        admin_password = os.environ.get(
            "ADMIN_PASSWORD", ""
        )

        if not admin_email or not admin_password:
            return jsonify({
                "error": "Admin credentials are not configured."
            }), 500

        existing_user = User.query.filter_by(
            email=admin_email
        ).first()

        if existing_user:

            if existing_user.role == "admin":
                return jsonify({
                    "message": "Admin account already exists."
                }), 200

            return jsonify({
                "error": "This email already belongs to a non-admin account."
            }), 409

        admin = User(
            name="Admin",
            email=admin_email,
            role="admin"
        )

        admin.set_password(admin_password)

        try:
            db.session.add(admin)
            db.session.commit()

        except Exception:
            db.session.rollback()
            app.logger.exception("Admin account creation failed")

            return jsonify({
                "error": "Admin account creation failed."
            }), 500

        return jsonify({
            "message": "Admin account created successfully."
        }), 201

    return app


# ----------------------------------
# Local development
# ----------------------------------

if __name__ == "__main__":

    app = create_app()

    print("[Server] Backend running at http://localhost:5000")

    app.run(
        host="0.0.0.0",
        debug=os.environ.get(
            "FLASK_DEBUG", "false"
        ).lower() == "true",
        port=int(os.environ.get("PORT", 5000))
    )
