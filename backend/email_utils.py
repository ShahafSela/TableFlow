# Implements: F-04, F-05 (shared SES helpers for the notification and reminder workers)
import os

import boto3

ses = boto3.client("sesv2")


# Implements: F-04, F-05
def send_email(to_address: str, subject: str, body: str):
    sender = os.environ["SENDER_EMAIL"]
    params = {
        "FromEmailAddress": sender,
        "ReplyToAddresses": [sender],
        "Destination": {"ToAddresses": [to_address]},
        "Content": {
            "Simple": {
                "Subject": {"Data": subject, "Charset": "UTF-8"},
                "Body": {"Text": {"Data": body, "Charset": "UTF-8"}},
            }
        },
    }

    config_set = os.environ.get("SES_CONFIG_SET")
    if config_set:
        params["ConfigurationSetName"] = config_set

    ses.send_email(**params)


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