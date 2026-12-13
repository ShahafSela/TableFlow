import json
import os
import uuid
from datetime import datetime, timezone
from decimal import Decimal
import boto3
from boto3.dynamodb.conditions import Key
from botocore.exceptions import ClientError

dynamodb = boto3.resource("dynamodb")
dynamodb_client = boto3.client("dynamodb")
TABLE_NAME = os.environ["TABLE_NAME"]
table = dynamodb.Table(TABLE_NAME)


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


# Implements: F-01
def get_restaurant():
    res = table.get_item(Key={"PK": "RESTAURANT#MAIN", "SK": "CONFIG"})
    item = res.get("Item")
    if not item:
        return _response(
            200,
            {
                "name": "TableFlow Bistro",
                "openHour": "12:00",
                "closeHour": "23:00",
                "slotDurationMinutes": 90,
            },
        )
    return _response(
        200,
        {
            "name": item.get("name", "TableFlow Bistro"),
            "openHour": item.get("openHour", "12:00"),
            "closeHour": item.get("closeHour", "23:00"),
            "slotDurationMinutes": item.get("slotDurationMinutes", 90),
        },
    )


# Implements: F-02
def get_availability(query_params: dict):
    date_str = (query_params or {}).get("date")
    time_str = (query_params or {}).get("time")
    guests_raw = (query_params or {}).get("guests")

    if not date_str or not time_str or not guests_raw:
        return _response(400, {"message": "Missing required query parameters: date, time, guests"})

    try:
        datetime.strptime(date_str, "%Y-%m-%d")
        datetime.strptime(time_str, "%H:%M")
        guests = int(guests_raw)
        if guests <= 0:
            raise ValueError()
    except ValueError:
        return _response(400, {"message": "Invalid format for date (YYYY-MM-DD), time (HH:MM), or guests"})

    # 1. Fetch all active tables matching guest count
    tables_res = table.query(
        KeyConditionExpression=Key("PK").eq("RESTAURANT#MAIN") & Key("SK").begins_with("TABLE#")
    )
    matching_tables = [
        t
        for t in tables_res.get("Items", [])
        if t.get("isActive", True) and int(t.get("minSeats", 1)) <= guests <= int(t.get("maxSeats", 20))
    ]

    # 2. Fetch booked locks for the requested date & time slot
    locks_res = table.query(KeyConditionExpression=Key("PK").eq(f"LOCK#{date_str}#{time_str}"))
    locked_table_sks = {item["SK"] for item in locks_res.get("Items", [])}

    # 3. Filter out locked tables
    available_tables = [
        {
            "tableId": t["SK"].replace("TABLE#", ""),
            "tableNumber": t.get("tableNumber"),
            "minSeats": t.get("minSeats"),
            "maxSeats": t.get("maxSeats"),
        }
        for t in matching_tables
        if t["SK"] not in locked_table_sks
    ]

    return _response(
        200,
        {
            "date": date_str,
            "time": time_str,
            "guests": guests,
            "availableTables": available_tables,
        },
    )


# Implements: F-03
def create_reservation(event: dict):
    claims = (
        event.get("requestContext", {})
        .get("authorizer", {})
        .get("jwt", {})
        .get("claims", {})
    )
    user_id = claims.get("sub")
    user_email = claims.get("email", "")

    if not user_id:
        return _response(401, {"message": "Unauthorized: missing Cognito user claims"})

    try:
        body = json.loads(event.get("body") or "{}")
    except json.JSONDecodeError:
        return _response(400, {"message": "Invalid JSON body"})

    required = ["customerName", "phone", "date", "timeSlot", "guests", "tableId"]
    if any(not body.get(k) for k in required):
        return _response(400, {"message": f"Missing required fields: {', '.join(required)}"})

    date_str = body["date"]
    time_slot = body["timeSlot"]
    table_id = str(body["tableId"])
    guests = int(body["guests"])
    reservation_id = str(uuid.uuid4())[:8]
    created_at = datetime.now(timezone.utc).isoformat()

    try:
        dynamodb_client.transact_write_items(
            TransactItems=[
                {
                    "Put": {
                        "TableName": TABLE_NAME,
                        "Item": {
                            "PK": {"S": f"LOCK#{date_str}#{time_slot}"},
                            "SK": {"S": f"TABLE#{table_id}"},
                            "reservationId": {"S": reservation_id},
                            "status": {"S": "BOOKED"},
                        },
                        "ConditionExpression": "attribute_not_exists(PK)",
                    }
                },
                {
                    "Put": {
                        "TableName": TABLE_NAME,
                        "Item": {
                            "PK": {"S": f"RES#{reservation_id}"},
                            "SK": {"S": "METADATA"},
                            "reservationId": {"S": reservation_id},
                            "userId": {"S": user_id},
                            "customerName": {"S": body["customerName"]},
                            "customerEmail": {"S": body.get("customerEmail") or user_email},
                            "phone": {"S": body["phone"]},
                            "date": {"S": date_str},
                            "timeSlot": {"S": time_slot},
                            "guests": {"N": str(guests)},
                            "tableId": {"S": table_id},
                            "status": {"S": "CONFIRMED"},
                            "createdAt": {"S": created_at},
                            "GSI1PK": {"S": f"DATE#{date_str}"},
                            "GSI1SK": {"S": f"SLOT#{time_slot}#RES#{reservation_id}"},
                            "GSI2PK": {"S": f"USER#{user_id}"},
                            "GSI2SK": {"S": f"DATE#{date_str}#RES#{reservation_id}"},
                        },
                    }
                },
            ]
        )
    except ClientError as e:
        if e.response["Error"]["Code"] == "TransactionCanceledException":
            return _response(409, {"message": "Table is already booked for this date and time slot"})
        raise

    return _response(
        201,
        {
            "message": "Reservation confirmed",
            "reservationId": reservation_id,
            "date": date_str,
            "timeSlot": time_slot,
            "tableId": table_id,
            "guests": guests,
        },
    )


# Implements: F-01, F-02, F-03
def lambda_handler(event, context):
    http_ctx = event.get("requestContext", {}).get("http", {})
    method = http_ctx.get("method", "")
    path = event.get("rawPath", "")

    if method == "OPTIONS":
        return _response(200, {"message": "OK"})
    if method == "GET" and path == "/restaurant":
        return get_restaurant()
    if method == "GET" and path == "/availability":
        return get_availability(event.get("queryStringParameters"))
    if method == "POST" and path == "/reservations":
        return create_reservation(event)

    return _response(404, {"message": f"Route {method} {path} not found"})