# Implements: F-04, F-05 (shared Gmail SMTP helpers for the notification and reminder workers)
import os
import smtplib
from email.message import EmailMessage


# Implements: F-04, F-05
def send_email(to_address: str, subject: str, body: str):
    sender = os.environ["SMTP_EMAIL"]
    app_password = os.environ["SMTP_APP_PASSWORD"]

    msg = EmailMessage()
    msg["From"] = f"TableFlow <{sender}>"
    msg["Reply-To"] = sender
    msg["To"] = to_address
    msg["Subject"] = subject
    msg.set_content(body, charset="utf-8")

    with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=15) as server:
        server.login(sender, app_password)
        server.send_message(msg)


# Implements: F-04, F-05
def restaurant_name(table, restaurant_id: str) -> str:
    item = table.get_item(
        Key={"PK": f"RESTAURANT#{restaurant_id}", "SK": "CONFIG"}
    ).get("Item")
    return (item or {}).get("name", restaurant_id)


# Implements: F-04, F-05
def reservation_details(reservation: dict, name: str) -> str:
    frontend_url = os.environ.get("FRONTEND_URL", "").rstrip("/")
    manage_line = (
        f"View or manage your reservation: {frontend_url}/my-reservations"
        if frontend_url
        else "Sign in to TableFlow to view or manage your reservations."
    )

    return (
        f"Restaurant: {name}\n"
        f"Date: {reservation['date']}\n"
        f"Time: {reservation['timeSlot']}\n"
        f"Table: {reservation.get('tableId', 'N/A')}\n"
        f"Guests: {reservation['guests']}\n"
        f"Reservation ID: {reservation['reservationId']}\n\n"
        f"{manage_line}"
    )