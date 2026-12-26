
import os
import getpass

from app import create_app
from database import db
from models import User


def create_admin():
    app = create_app()

    with app.app_context():
        admin_email = os.environ.get(
            "ADMIN_EMAIL", ""
        ).strip().lower()

        if not admin_email:
            admin_email = input(
                "Enter admin email: "
            ).strip().lower()

        if not admin_email:
            print("[Admin] Email is required.")
            return

        admin_password = os.environ.get("ADMIN_PASSWORD")

        if not admin_password:
            admin_password = getpass.getpass(
                "Enter new admin password: "
            )

        if not admin_password:
            print("[Admin] Password is required.")
            return

        existing_user = User.query.filter_by(
            email=admin_email
        ).first()

        if existing_user:
            if existing_user.role != "admin":
                print(
                    "[Admin] This email belongs to a "
                    "non-admin account. No changes made."
                )
                return

            # Reset the existing admin password
            existing_user.set_password(admin_password)

            db.session.commit()

            print(
                "[Admin] Existing admin password "
                "updated successfully."
            )

        else:
            # Create a new admin if one does not exist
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
