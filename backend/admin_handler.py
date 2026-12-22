import json
import os
from datetime import datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

import boto3
from botocore.exceptions import ClientError

dynamodb = boto3.resource("dynamodb")
dynamodb_client = boto3.client("dynamodb")
TABLE_NAME = os.environ["TABLE_NAME"]
table = dynamodb.Table(TABLE_NAME)
ISRAEL_TZ = ZoneInfo("Asia/Jerusalem")


class DecimalEncoder(json.JSONEncoder):
    def default(self, obj):
        if isinstance(obj, Decimal):
            return int(obj) if obj % 1 == 0 else float(obj)
        return super().default(obj)


def _response(status_code: int, body: dict):
    return {
        "statusCode": status_code,
        "headers": {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "Content-Type,Authorization",
            "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
        },
        "body": json.dumps(body, cls=DecimalEncoder),
    }


def normalize_restaurant_id(raw_id: str | None) -> str:
    return (raw_id).strip().upper()


def is_manager(event) -> bool:
    claims = (
        event.get("requestContext", {})
        .get("authorizer", {})
        .get("jwt", {})
        .get("claims", {})
    )
    groups = claims.get("cognito:groups", "")

    return "Managers" in groups


# Implements: F-05, F-09 (Admin update restaurant config)
def update_restaurant(event):
    body = json.loads(event.get("body") or "{}")
    restaurant_id = normalize_restaurant_id(body.get("restaurantId"))

    name = body.get("name")
    open_hour = body.get("openHour")
    close_hour = body.get("closeHour")
    slot_duration = body.get("slotDurationMinutes", 90)
    reminder_hours = body.get("reminderHoursBefore", 3)

    if not name or not open_hour or not close_hour:
        return _response(400, {"message": "Missing required fields: name, openHour, closeHour"})

    try:
        datetime.strptime(open_hour, "%H:%M")
        datetime.strptime(close_hour, "%H:%M")
        slot_duration = int(slot_duration)
        if slot_duration <= 0 or slot_duration % 15 != 0:
            raise ValueError()
        reminder_hours = int(reminder_hours)
        if not 1 <= reminder_hours <= 72:
            raise ValueError()
    except (ValueError, TypeError):
        return _response(
            400,
            {"message": "Invalid openHour/closeHour (HH:MM), slotDurationMinutes (multiple of 15), or reminderHoursBefore (1-72)"},
        )

    table.put_item(
        Item={
            "PK": f"RESTAURANT#{restaurant_id}",
            "SK": "CONFIG",
            "name": name,
            "openHour": open_hour,
            "closeHour": close_hour,
            "slotDurationMinutes": slot_duration,
            "reminderHoursBefore": reminder_hours,
        }
    )
    return _response(200, {"message": "Restaurant updated", "restaurantId": restaurant_id})


# Implements: F-09 (Admin create tables)
def create_table(event):
    body = json.loads(event.get("body") or "{}")
    restaurant_id = normalize_restaurant_id(body.get("restaurantId"))
    table_id = str(body.get("tableId", "")).strip()

    if not table_id:
        return _response(400, {"message": "Missing required field: tableId"})

    try:
        table_number = int(body["tableNumber"])
        min_seats = int(body["minSeats"])
        max_seats = int(body["maxSeats"])
        if min_seats <= 0 or max_seats < min_seats:
            raise ValueError()
    except (KeyError, ValueError):
        return _response(
            400,
            {"message": "Invalid tableNumber, minSeats, or maxSeats (ensure 0 < minSeats <= maxSeats)"},
        )

    try:
        table.put_item(
            Item={
                "PK": f"RESTAURANT#{restaurant_id}",
                "SK": f"TABLE#{table_id}",
                "tableNumber": table_number,
                "minSeats": min_seats,
                "maxSeats": max_seats,
                "isActive": True,
            },
            ConditionExpression="attribute_not_exists(PK)",
        )
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            return _response(
                409,
                {"message": f"Table '{table_id}' already exists in restaurant '{restaurant_id}'"},
            )
        raise

    return _response(201, {"message": "Table created", "restaurantId": restaurant_id, "tableId": table_id})


# Implements: F-09 (Admin update table / toggle isActive)
# Implements: F-09 (Admin update, deactivate, or delete table)
def update_table(event, table_id: str):
    body = json.loads(event.get("body") or "{}")
    restaurant_id = normalize_restaurant_id(body.get("restaurantId"))

    # delete by tableId: {"restaurantId": "MAIN","delete": true}
    if body.get("delete") is True:
        try:
            table.delete_item(
                Key={
                    "PK": f"RESTAURANT#{restaurant_id}",
                    "SK": f"TABLE#{table_id}",
                },
                ConditionExpression="attribute_exists(PK)",
            )
        except ClientError as e:
            if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
                return _response(
                    404,
                    {"message": f"Table '{table_id}' not found in restaurant '{restaurant_id}'"},
                )
            raise

        return _response(
            200,
            {"message": "Table deleted", "restaurantId": restaurant_id, "tableId": table_id},
        )

    # עדכון רגיל או השבתה רכה (isActive: false)
    try:
        table_number = int(body["tableNumber"])
        min_seats = int(body["minSeats"])
        max_seats = int(body["maxSeats"])
        is_active = bool(body.get("isActive", True))
        if min_seats <= 0 or max_seats < min_seats:
            raise ValueError()
    except (KeyError, ValueError):
        return _response(400, {"message": "Invalid tableNumber, minSeats, maxSeats, or isActive"})

    try:
        table.put_item(
            Item={
                "PK": f"RESTAURANT#{restaurant_id}",
                "SK": f"TABLE#{table_id}",
                "tableNumber": table_number,
                "minSeats": min_seats,
                "maxSeats": max_seats,
                "isActive": is_active,
            },
            ConditionExpression="attribute_exists(PK)",
        )
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            return _response(
                404,
                {"message": f"Table '{table_id}' not found in restaurant '{restaurant_id}'"},
            )
        raise

    return _response(200, {"message": "Table updated", "restaurantId": restaurant_id, "tableId": table_id})


# Implements: F-011 No-Show table release after 15 minutes
def mark_reservation_no_show(event, reservation_id: str):
    resp = dynamodb_client.get_item(
        TableName=TABLE_NAME,
        Key={
            "PK": {"S": f"RES#{reservation_id}"},
            "SK": {"S": "METADATA"},
        },
    )
    item = resp.get("Item")
    if not item:
        return _response(404, {"message": "Reservation not found"})

    current_status = item["status"]["S"]
    if current_status != "CONFIRMED":
        return _response(409, {"message": f"Cannot mark as no-show from status {current_status}"})

    restaurant_id = item.get("restaurantId", {}).get("S", "MAIN")
    date_str = item["date"]["S"]
    time_slot = item["timeSlot"]["S"]
    table_id = item["tableId"]["S"]
    locked_slots = [s["S"] for s in item.get("lockedSlots", {}).get("L", [])]

    reservation_dt = datetime.strptime(f"{date_str} {time_slot}", "%Y-%m-%d %H:%M").replace(tzinfo=ISRAEL_TZ)
    now_dt = datetime.now(ISRAEL_TZ)

    if now_dt < reservation_dt + timedelta(minutes=15):
        return _response(400, {"message": "Cannot mark as no-show before 15 minutes have passed"})

    transact_items = [
        {
            "Update": {
                "TableName": TABLE_NAME,
                "Key": {
                    "PK": {"S": f"RES#{reservation_id}"},
                    "SK": {"S": "METADATA"},
                },
                "UpdateExpression": "SET #s = :no_show, noShowAt = :now",
                "ConditionExpression": "#s = :confirmed",
                "ExpressionAttributeNames": {"#s": "status"},
                "ExpressionAttributeValues": {
                    ":no_show": {"S": "NO_SHOW"},
                    ":confirmed": {"S": "CONFIRMED"},
                    ":now": {"S": now_dt.isoformat()},
                },
            }
        }
    ]

    for slot in locked_slots:
        transact_items.append({
            "Delete": {
                "TableName": TABLE_NAME,
                "Key": {
                    "PK": {"S": f"LOCK#{restaurant_id}#{date_str}#{slot}"},
                    "SK": {"S": f"TABLE#{table_id}"},
                },
            }
        })

    try:
        dynamodb_client.transact_write_items(TransactItems=transact_items)
    except ClientError as e:
        if e.response["Error"]["Code"] == "TransactionCanceledException":
            return _response(409, {"message": "Reservation status was already changed"})
        raise

    return _response(
        200,
        {
            "message": "Reservation marked as NO_SHOW and table locks released",
            "reservationId": reservation_id,
            "restaurantId": restaurant_id,
            "releasedSlots": locked_slots,
        },
    )


def lambda_handler(event, context):
    http_ctx = event.get("requestContext", {}).get("http", {})
    method = http_ctx.get("method", "")
    path = event.get("rawPath", "")
    path_params = event.get("pathParameters") or {}

    if method == "OPTIONS":
        return _response(200, {"message": "OK"})

    # בדיקת הרשאת מנהל מרכזית לכל נתיבי ה-Lambda הזו
    if not is_manager(event):
        return _response(403, {"message": "Forbidden: Managers only"})

    if method == "PUT" and path == "/admin/restaurant":
        return update_restaurant(event)
    if method == "POST" and path == "/admin/tables":
        return create_table(event)
    if method == "PUT" and path.startswith("/admin/tables/") and path_params.get("tableId"):
        return update_table(event, path_params["tableId"])
    if method == "POST" and path.startswith("/admin/reservations/") and path.endswith("/no-show") and path_params.get("reservationId"):
        return mark_reservation_no_show(event, path_params["reservationId"])

    return _response(404, {"message": f"Route {method} {path} not found"})