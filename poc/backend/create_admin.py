
import os
import getpass

from app import create_app
from database import db
from models import User


def create_admin():
    app = create_app()

    with app.app_context():
        admin_email = os.environ.get("ADMIN_EMAIL", "").strip()

        if not admin_email:
            admin_email = input("Enter admin email: ").strip()

        if not admin_email:
            print("[Admin] Email is required.")
            return

        existing_admin = User.query.filter_by(
            email=admin_email
        ).first()

        if existing_admin:
            if existing_admin.role == "admin":
                print("[Admin] This admin account already exists.")
                return

            print(
                "[Admin] An account with this email already exists "
                "but is not an admin. No changes were made."
            )
            return

        admin_password = os.environ.get("ADMIN_PASSWORD")

        if not admin_password:
            admin_password = getpass.getpass(
                "Enter admin password: "
            )

        if not admin_password:
            print("[Admin] Password is required.")
            return

        admin = User(
            name="Admin",
            email=admin_email,
            role="admin"
        )

        admin.set_password(admin_password)

        db.session.add(admin)
        db.session.commit()

        print("[Admin] Admin account created successfully.")


if __name__ == "__main__":
    create_admin()
