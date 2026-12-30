import json
import os
import re
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

import boto3
from boto3.dynamodb.conditions import Key
from botocore.exceptions import ClientError

from reservation_utils import (
    ISRAEL_TZ,
    delete_reminder,
    get_interval_slots,
    lock_key,
    schedule_reminder,
    validate_booking_time,
)

dynamodb = boto3.resource("dynamodb")
dynamodb_client = boto3.client("dynamodb")
TABLE_NAME = os.environ["TABLE_NAME"]
table = dynamodb.Table(TABLE_NAME)
# The Tables screen asks for today + 60 days
MAX_RANGE_DAYS = 92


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


# Implements: F-07
def is_manager(event) -> bool:
    claims = (
        event.get("requestContext", {})
        .get("authorizer", {})
        .get("jwt", {})
        .get("claims", {})
    )
    # HTTP API passes the groups claim as a string such as "[Managers Customers]"
    groups = claims.get("cognito:groups") or []
    if isinstance(groups, str):
        groups = re.split(r"[\s,]+", groups.strip("[]"))
    return "Managers" in groups


# Implements: F-08, F-09
def query_all(**query) -> list[dict]:
    items = []
    while True:
        page = table.query(**query)
        items.extend(page.get("Items", []))
        if "LastEvaluatedKey" not in page:
            return items
        query["ExclusiveStartKey"] = page["LastEvaluatedKey"]


# Implements: F-08, F-09
def get_table_items(restaurant_id: str) -> list[dict]:
    return query_all(
        KeyConditionExpression=Key("PK").eq(f"RESTAURANT#{restaurant_id}") & Key("SK").begins_with("TABLE#")
    )


# Implements: F-09 (Admin list tables, including inactive ones)
def list_tables(event):
    restaurant_id = str((event.get("queryStringParameters") or {}).get("restaurantId", "")).strip().upper()
    if not restaurant_id:
        return _response(400, {"message": "Missing required query parameter: restaurantId"})

    tables = [
        {
            "tableId": item["SK"].removeprefix("TABLE#"),
            "tableNumber": item.get("tableNumber"),
            "minSeats": item.get("minSeats"),
            "maxSeats": item.get("maxSeats"),
            "isActive": item.get("isActive", True),
        }
        for item in get_table_items(restaurant_id)
    ]
    tables.sort(key=lambda t: (t["tableNumber"] or 0, t["tableId"]))
    return _response(200, {"tables": tables})


# Implements: F-08
def parse_date(value) -> date | None:
    """Strict YYYY-MM-DD, because the index key is built from the same text."""
    try:
        parsed = date.fromisoformat(value)
    except (ValueError, TypeError):
        return None
    return parsed if parsed.isoformat() == value else None


# Implements: F-08
def minutes_of_day(value: str) -> int:
    parsed = datetime.strptime(value, "%H:%M")
    return parsed.hour * 60 + parsed.minute


# Implements: F-08
def reservation_view(item: dict) -> dict:
    fields = ("restaurantId", "customerName", "customerEmail", "phone", "date",
              "timeSlot", "tableId", "guests", "status", "createdAt")
    return {
        "reservationId": item["PK"].removeprefix("RES#"),
        "userId": item.get("GSI2PK", "").removeprefix("USER#"),
        **{f: item[f] for f in fields if f in item},
    }


# Implements: F-08 (reservations and daily occupancy for a date range)
def list_reservations(event):
    params = event.get("queryStringParameters") or {}
    restaurant_id = str(params.get("restaurantId", "")).strip().upper()
    if not restaurant_id or not params.get("from") or not params.get("to"):
        return _response(400, {"message": "Missing required query parameters: restaurantId, from, to"})

    first = parse_date(params["from"])
    last = parse_date(params["to"])
    if not first or not last:
        return _response(400, {"message": "from and to must be dates in YYYY-MM-DD format"})
    days = (last - first).days + 1
    if days < 1:
        return _response(400, {"message": "from must not be after to"})
    if days > MAX_RANGE_DAYS:
        return _response(400, {"message": f"Date range cannot exceed {MAX_RANGE_DAYS} days"})

    config = table.get_item(
        Key={"PK": f"RESTAURANT#{restaurant_id}", "SK": "CONFIG"}
    ).get("Item")
    if not config:
        return _response(404, {"message": f"Restaurant '{restaurant_id}' not found"})

    open_minutes = minutes_of_day(config.get("closeHour", "23:00")) - minutes_of_day(config.get("openHour", "12:00"))
    duration_minutes = int(config.get("slotDurationMinutes", 90))
    active_ids = {
        t["SK"].removeprefix("TABLE#") for t in get_table_items(restaurant_id) if t.get("isActive", True)
    }
    # Occupancy is measured on today's active tables and opening hours, also for past dates
    capacity_minutes = len(active_ids) * max(open_minutes, 0)

    reservations = []
    occupancy = []
    for offset in range(days):
        date_str = (first + timedelta(days=offset)).isoformat()
        items = query_all(
            IndexName="DateIndex",
            KeyConditionExpression=Key("GSI1PK").eq(f"DATE#{restaurant_id}#{date_str}"),
        )
        reservations.extend(reservation_view(i) for i in items)

        booked = [i for i in items if i.get("status") not in ("CANCELLED", "NO_SHOW")]
        booked_minutes = sum(
            len(i["lockedSlots"]) * 15 if i.get("lockedSlots") else duration_minutes
            for i in booked
            if i.get("tableId") in active_ids
        )
        occupancy.append({
            "date": date_str,
            "bookedTables": len(booked),
            "activeTables": len(active_ids),
            "percent": min(100, round(booked_minutes * 100 / capacity_minutes)) if capacity_minutes else 0,
        })

    return _response(200, {"reservations": reservations, "occupancy": occupancy})


# Implements: F-10
def release_locks(item: dict, keys: list[tuple[str, str]] | None = None) -> list[dict]:
    if keys is None:
        keys = [
            lock_key(item["restaurantId"], item["date"], slot, item["tableId"])
            for slot in item.get("lockedSlots", [])
        ]
    return [{"Delete": {"TableName": TABLE_NAME, "Key": {"PK": {"S": pk}, "SK": {"S": sk}}}} for pk, sk in keys]


# Implements: F-10
def reservation_update(item: dict, assignments: dict) -> dict:
    """Update that fails if the reservation was changed after we read it."""
    reservation_id = item["PK"].removeprefix("RES#")
    names = {"#status": "status", "#date": "date", "#time": "timeSlot", "#table": "tableId"}
    values = {
        ":old_status": {"S": item["status"]},
        ":old_date": {"S": item["date"]},
        ":old_time": {"S": item["timeSlot"]},
        ":old_table": {"S": item["tableId"]},
    }
    sets = []
    for index, (field, value) in enumerate(assignments.items()):
        names[f"#f{index}"] = field
        values[f":v{index}"] = value
        sets.append(f"#f{index} = :v{index}")
    return {
        "Update": {
            "TableName": TABLE_NAME,
            "Key": {"PK": {"S": f"RES#{reservation_id}"}, "SK": {"S": "METADATA"}},
            "UpdateExpression": "SET " + ", ".join(sets),
            "ConditionExpression": (
                "#status = :old_status AND #date = :old_date AND #time = :old_time AND #table = :old_table"
            ),
            "ExpressionAttributeNames": names,
            "ExpressionAttributeValues": values,
        }
    }


# Implements: F-10
def write_change(transact_items: list[dict], new_locks: int = 0):
    """Returns an error response, or None when the transaction was committed."""
    try:
        dynamodb_client.transact_write_items(TransactItems=transact_items)
    except ClientError as e:
        if e.response["Error"]["Code"] != "TransactionCanceledException":
            raise
        reasons = e.response.get("CancellationReasons", [])
        # The new locks are first in the transaction
        if any(r.get("Code") == "ConditionalCheckFailed" for r in reasons[:new_locks]):
            return _response(409, {"message": "Table is already booked during this time window"})
        return _response(409, {"message": "Reservation was changed meanwhile, please reload"})
    return None


# Implements: F-10
def check_in(item: dict):
    if item["status"] != "CONFIRMED":
        return _response(409, {"message": f"Cannot check in from status {item['status']}"})
    if item["date"] != datetime.now(ISRAEL_TZ).date().isoformat():
        return _response(409, {"message": "Guests can only be checked in on the day of the reservation"})

    error = write_change([reservation_update(item, {
        "status": {"S": "CHECKED_IN"},
        "checkedInAt": {"S": datetime.now(timezone.utc).isoformat()},
    })])
    if error:
        return error
    delete_reminder(item.get("scheduleName"))
    return _response(200, reservation_view({**item, "status": "CHECKED_IN"}))


# Implements: F-10
def cancel_as_manager(item: dict):
    if item["status"] != "CONFIRMED":
        return _response(409, {"message": f"Cannot cancel from status {item['status']}"})

    update = reservation_update(item, {
        "status": {"S": "CANCELLED"},
        "cancelledAt": {"S": datetime.now(timezone.utc).isoformat()},
    })
    error = write_change([update, *release_locks(item)])
    if error:
        return error
    delete_reminder(item.get("scheduleName"))
    return _response(200, reservation_view({**item, "status": "CANCELLED"}))


# Implements: F-05, F-10
def edit_as_manager(item: dict, body: dict):
    if item["status"] not in ("CONFIRMED", "CHECKED_IN"):
        return _response(409, {"message": f"Reservation cannot be changed from status {item['status']}"})

    editable = ("date", "timeSlot", "guests", "tableId", "customerName", "phone")
    changes = {f: body[f] for f in editable if f in body}
    if not changes:
        return _response(400, {"message": f"Nothing to update. Editable fields: {', '.join(editable)}"})
    if any(v is None or not str(v).strip() for v in changes.values()):
        return _response(400, {"message": "Updated fields must not be empty"})
    try:
        guests = int(changes.get("guests", item["guests"]))
        if guests <= 0:
            raise ValueError()
    except (ValueError, TypeError):
        return _response(400, {"message": "guests must be a positive integer"})

    reservation_id = item["PK"].removeprefix("RES#")
    restaurant_id = item["restaurantId"]
    date_str = str(changes.get("date", item["date"]))
    time_slot = str(changes.get("timeSlot", item["timeSlot"]))
    table_id = str(changes.get("tableId", item["tableId"]))
    customer_name = str(changes.get("customerName", item["customerName"])).strip()
    phone = str(changes.get("phone", item["phone"])).strip()

    rescheduled = (date_str, time_slot) != (item["date"], item["timeSlot"])
    moved = rescheduled or table_id != item["tableId"]
    if rescheduled and item["status"] == "CHECKED_IN":
        return _response(409, {"message": "The guest has arrived, so the date and time cannot be changed"})

    old_slots = item.get("lockedSlots", [])
    new_slots = old_slots
    config = {}
    # A booking that keeps its time may have started already, so only a new time is validated
    if rescheduled:
        config = table.get_item(Key={"PK": f"RESTAURANT#{restaurant_id}", "SK": "CONFIG"}).get("Item")
        if not config:
            return _response(404, {"message": f"Restaurant '{restaurant_id}' not found"})
        duration_minutes = int(config.get("slotDurationMinutes", 90))
        error_msg = validate_booking_time(
            date_str,
            time_slot,
            config.get("openHour", "12:00"),
            config.get("closeHour", "23:00"),
            duration_minutes,
        )
        if error_msg:
            return _response(400, {"message": error_msg})
        new_slots = get_interval_slots(time_slot, duration_minutes=duration_minutes, step_minutes=15)

    if moved or guests != int(item["guests"]):
        table_item = table.get_item(
            Key={"PK": f"RESTAURANT#{restaurant_id}", "SK": f"TABLE#{table_id}"}
        ).get("Item")
        if not table_item:
            return _response(404, {"message": f"Table '{table_id}' not found in restaurant '{restaurant_id}'"})
        if moved and not table_item.get("isActive", True):
            return _response(409, {"message": f"Table '{table_id}' is not available for booking"})
        min_seats = int(table_item.get("minSeats", 0))
        max_seats = int(table_item.get("maxSeats", 0))
        if not (min_seats <= guests <= max_seats):
            return _response(400, {"message": f"Table '{table_id}' seats {min_seats}–{max_seats}, but {guests} guests were requested"})

    # A transaction may touch each item once, so locks kept by the booking are left alone
    old_keys = [lock_key(restaurant_id, item["date"], s, item["tableId"]) for s in old_slots]
    new_keys = [lock_key(restaurant_id, date_str, s, table_id) for s in new_slots]
    added = [k for k in new_keys if k not in old_keys]
    removed = [k for k in old_keys if k not in new_keys]

    transact_items = [
        {
            "Put": {
                "TableName": TABLE_NAME,
                "Item": {"PK": {"S": pk}, "SK": {"S": sk}},
                "ConditionExpression": "attribute_not_exists(PK)",
            }
        }
        for pk, sk in added
    ]
    transact_items += release_locks(item, removed)
    transact_items.append(reservation_update(item, {
        "date": {"S": date_str},
        "timeSlot": {"S": time_slot},
        "tableId": {"S": table_id},
        "guests": {"N": str(guests)},
        "customerName": {"S": customer_name},
        "phone": {"S": phone},
        "lockedSlots": {"L": [{"S": s} for s in new_slots]},
        "GSI1PK": {"S": f"DATE#{restaurant_id}#{date_str}"},
        "GSI1SK": {"S": f"SLOT#{time_slot}#RES#{reservation_id}"},
        "GSI2SK": {"S": f"DATE#{date_str}#RES#{reservation_id}"},
    }))
    error = write_change(transact_items, len(added))
    if error:
        return error

    if rescheduled:
        schedule_name = item.get("scheduleName") or f"reminder-{reservation_id}"
        delete_reminder(schedule_name)
        schedule_reminder(
            reservation_id,
            schedule_name,
            date_str,
            time_slot,
            int(config.get("reminderHoursBefore", 3)),
        )

    return _response(200, reservation_view({
        **item,
        "date": date_str,
        "timeSlot": time_slot,
        "tableId": table_id,
        "guests": guests,
        "customerName": customer_name,
        "phone": phone,
    }))


# Implements: F-10 (manager check-in, edit and cancel)
def patch_reservation(event, reservation_id: str):
    try:
        body = json.loads(event.get("body") or "{}")
    except ValueError:
        body = None
    if not isinstance(body, dict):
        return _response(400, {"message": "Request body must be a JSON object"})
    action = body.get("action")
    if action not in ("CHECK_IN", "CANCEL", "UPDATE"):
        return _response(400, {"message": "action must be CHECK_IN, CANCEL or UPDATE"})

    item = table.get_item(
        Key={"PK": f"RES#{reservation_id}", "SK": "METADATA"},
        ConsistentRead=True,
    ).get("Item")
    if not item:
        return _response(404, {"message": "Reservation not found"})

    if action == "CHECK_IN":
        return check_in(item)
    if action == "CANCEL":
        return cancel_as_manager(item)
    return edit_as_manager(item, body)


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

    if method == "GET" and path == "/admin/reservations":
        return list_reservations(event)
    if method == "GET" and path == "/admin/tables":
        return list_tables(event)
    if method == "PUT" and path == "/admin/restaurant":
        return update_restaurant(event)
    if method == "POST" and path == "/admin/tables":
        return create_table(event)
    if method == "PUT" and path.startswith("/admin/tables/") and path_params.get("tableId"):
        return update_table(event, path_params["tableId"])
    if method == "POST" and path.startswith("/admin/reservations/") and path.endswith("/no-show") and path_params.get("reservationId"):
        return mark_reservation_no_show(event, path_params["reservationId"])

    if method == "PATCH" and path.startswith("/admin/reservations/") and path_params.get("reservationId"):
        return patch_reservation(event, path_params["reservationId"])

    return _response(404, {"message": f"Route {method} {path} not found"})