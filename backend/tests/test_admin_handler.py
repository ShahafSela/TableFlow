# Tests: F-07, F-08, F-09
"""Run from the repository root: python -m unittest discover -s backend/tests"""
import json
import os
import sys
import unittest
from decimal import Decimal
from pathlib import Path
from unittest.mock import patch

# Dummy credentials so the tests never load the developer's AWS profile
os.environ.update(
    TABLE_NAME="TableFlowData-test",
    AWS_DEFAULT_REGION="eu-north-1",
    AWS_ACCESS_KEY_ID="test",
    AWS_SECRET_ACCESS_KEY="test",
)
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import admin_handler  # noqa: E402

CONFIG = {"openHour": "12:00", "closeHour": "22:00", "slotDurationMinutes": Decimal(90)}


def table_item(table_id, number, active=True):
    return {
        "PK": "RESTAURANT#MAIN",
        "SK": f"TABLE#{table_id}",
        "tableNumber": Decimal(number),
        "minSeats": Decimal(2),
        "maxSeats": Decimal(4),
        "isActive": active,
    }


def reservation(res_id, day, time_slot="18:00", table_id="1", status="CONFIRMED", blocks=6):
    return {
        "PK": f"RES#{res_id}",
        "SK": "METADATA",
        "GSI2PK": "USER#sub-1",
        "restaurantId": "MAIN",
        "customerName": "Dana",
        "customerEmail": "dana@example.com",
        "phone": "0501234567",
        "date": day,
        "timeSlot": time_slot,
        "tableId": table_id,
        "guests": Decimal(2),
        "status": status,
        "lockedSlots": ["x"] * blocks,
        "scheduleName": "internal",
    }


class FakeTable:
    def __init__(self, config=CONFIG, tables=(), by_date=None, page_size=100):
        self.config = config
        self.tables = list(tables)
        self.by_date = by_date or {}
        self.page_size = page_size
        self.queries = []

    def get_item(self, Key):
        return {"Item": self.config} if self.config else {}

    def query(self, **query):
        self.queries.append(query)
        if query.get("IndexName") == "DateIndex":
            key = query["KeyConditionExpression"].get_expression()["values"][1]
            items = self.by_date.get(key, [])
        else:
            items = self.tables
        start = query.get("ExclusiveStartKey", 0)
        page = {"Items": items[start:start + self.page_size]}
        if start + self.page_size < len(items):
            page["LastEvaluatedKey"] = start + self.page_size
        return page


def call(path, params=None, groups="[Managers]", method="GET", fake=None):
    claims = {} if groups is None else {"cognito:groups": groups}
    event = {
        "rawPath": path,
        "queryStringParameters": params,
        "requestContext": {"http": {"method": method}, "authorizer": {"jwt": {"claims": claims}}},
    }
    with patch.object(admin_handler, "table", fake or FakeTable()):
        response = admin_handler.lambda_handler(event, None)
    return response["statusCode"], json.loads(response["body"])


class ManagerCheckTest(unittest.TestCase):
    def status(self, groups):
        return call("/admin/tables", {"restaurantId": "MAIN"}, groups=groups)[0]

    def test_accepts_the_string_form(self):
        for groups in ("[Managers]", "[Customers Managers]", "[Managers Customers]", "Managers", "Customers,Managers"):
            with self.subTest(groups=groups):
                self.assertEqual(self.status(groups), 200)

    def test_accepts_the_list_form(self):
        for groups in (["Managers"], ["Customers", "Managers"]):
            with self.subTest(groups=groups):
                self.assertEqual(self.status(groups), 200)

    def test_refuses_everyone_else(self):
        refused = (
            None, "", "[]", [], "[Customers]", ["Customers"],
            "[NotManagers]", ["NotManagers"], "[Managers-old]", ["Managers-old"], "[managers]",
        )
        for groups in refused:
            with self.subTest(groups=groups):
                self.assertEqual(self.status(groups), 403)

    def test_refuses_before_reading_any_data(self):
        for path in ("/admin/tables", "/admin/reservations"):
            fake = FakeTable()
            self.assertEqual(call(path, {"restaurantId": "MAIN"}, groups="[Customers]", fake=fake)[0], 403)
            self.assertEqual(fake.queries, [])


class ListTablesTest(unittest.TestCase):
    def test_returns_every_table_sorted_across_pages(self):
        fake = FakeTable(tables=[table_item("b", 2, active=False), table_item("a", 1)], page_size=1)
        status, body = call("/admin/tables", {"restaurantId": "main"}, fake=fake)
        self.assertEqual(status, 200)
        self.assertEqual(
            body["tables"],
            [
                {"tableId": "a", "tableNumber": 1, "minSeats": 2, "maxSeats": 4, "isActive": True},
                {"tableId": "b", "tableNumber": 2, "minSeats": 2, "maxSeats": 4, "isActive": False},
            ],
        )

    def test_requires_restaurant_id(self):
        self.assertEqual(call("/admin/tables")[0], 400)


class ListReservationsTest(unittest.TestCase):
    def get(self, start="2026-12-30", end="2027-01-01", fake=None):
        return call("/admin/reservations", {"restaurantId": "MAIN", "from": start, "to": end}, fake=fake)

    def test_queries_the_date_index_once_per_date(self):
        fake = FakeTable()
        self.assertEqual(self.get(fake=fake)[0], 200)
        keys = [
            q["KeyConditionExpression"].get_expression()["values"][1]
            for q in fake.queries if q.get("IndexName") == "DateIndex"
        ]
        self.assertEqual(keys, ["DATE#MAIN#2026-12-30", "DATE#MAIN#2026-12-31", "DATE#MAIN#2027-01-01"])

    def test_returns_all_pages_without_internal_attributes(self):
        day = "2026-12-30"
        items = [reservation("r1", day), reservation("r2", day, "20:15", status="CANCELLED")]
        fake = FakeTable(by_date={f"DATE#MAIN#{day}": items}, page_size=1)
        _, body = self.get(day, day, fake)
        self.assertEqual([r["reservationId"] for r in body["reservations"]], ["r1", "r2"])
        first = body["reservations"][0]
        self.assertEqual(first["userId"], "sub-1")
        self.assertEqual(first["guests"], 2)
        for hidden in ("PK", "SK", "GSI2PK", "lockedSlots", "scheduleName"):
            self.assertNotIn(hidden, first)

    def test_occupancy_is_booked_time_on_active_tables(self):
        # 2 active tables x 10 open hours = 1200 table-minutes; 3 live bookings of 90 = 270
        day = "2026-12-30"
        items = [
            reservation("r1", day),
            reservation("r2", day, "20:15", "2"),
            reservation("r3", day, "12:00", "2", status="CHECKED_IN"),
            reservation("r4", day, status="CANCELLED"),
            reservation("r5", day, status="NO_SHOW"),
        ]
        fake = FakeTable(
            tables=[table_item("1", 1), table_item("2", 2), table_item("3", 3, active=False)],
            by_date={f"DATE#MAIN#{day}": items},
        )
        _, body = self.get(day, "2026-12-31", fake)
        self.assertEqual(
            body["occupancy"],
            [
                {"date": day, "bookedTables": 3, "activeTables": 2, "percent": 22},
                {"date": "2026-12-31", "bookedTables": 0, "activeTables": 2, "percent": 0},
            ],
        )

    def test_occupancy_is_zero_without_active_tables(self):
        day = "2026-12-30"
        fake = FakeTable(by_date={f"DATE#MAIN#{day}": [reservation("r1", day)]})
        self.assertEqual(self.get(day, day, fake)[1]["occupancy"][0]["percent"], 0)

    def test_validates_the_range_before_querying(self):
        bad = [
            (None, "2026-12-30"), ("2026-12-30", None), ("30/12/2026", "2026-12-30"),
            ("20261230", "2026-12-30"), ("2026-02-30", "2026-03-01"),
            ("2026-12-31", "2026-12-30"), ("2026-01-01", "2026-04-03"),
        ]
        for start, end in bad:
            with self.subTest(start=start, end=end):
                fake = FakeTable()
                self.assertEqual(self.get(start, end, fake)[0], 400)
                self.assertEqual(fake.queries, [])

    def test_accepts_the_longest_range(self):
        self.assertEqual(self.get("2026-01-01", "2026-04-02")[0], 200)

    def test_unknown_restaurant(self):
        self.assertEqual(self.get(fake=FakeTable(config=None))[0], 404)


if __name__ == "__main__":
    unittest.main()
