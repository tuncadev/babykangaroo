import copy
import hashlib
import sqlite3
import unittest
from datetime import datetime, timedelta, timezone
from uuid import UUID
from stage_snapshot import CATEGORIES, Rejected, fixture_db, publish, active_generation, eligible_lookup, eligible_page, review_settlement

NOW = datetime(2026, 12, 7, 9, tzinfo=timezone.utc)

def scan(number, minutes):
    groups = {}
    for i, cat in enumerate(CATEGORIES):
        r = {"id": i + 1, "ref": str(UUID(int=i+1)), "city_id": 1, "city_ref": str(UUID(int=100)),
             "category": cat, "country": "UA", "status": "Working", "receives": True,
             "per_parcel_g": 20000, "piece_evidence": "verified", "piece_source": "v1.maxWeightPlaceRecipient", "total_g": 20000,
             "total_evidence": "verified", "total_source": "legacy.TotalMaxWeightAllowed", "mm": [300, 600, 400]}
        groups[cat] = [{"page": 1, "last_page": 1, "per_page": 1, "total": 1,
                        "scope": {"country": "UA", "category": cat, "status": "Working", "prohibitedIssuance": False},
                        "rows": [r]}]
    capture = {"at": (NOW-timedelta(minutes=minutes)).isoformat(), "capture_id": str(number), "groups": groups}
    for cat in CATEGORIES: refresh_provenance(capture, cat)
    return capture

def row(scan, cat="PostBranch"):
    return scan["groups"][cat][0]["rows"][0]

def refresh_provenance(capture, cat="PostBranch"):
    r = row(capture, cat)
    identity = {"numeric_id": r["id"], "legacy_ref": r["ref"], "city_id": r["city_id"], "city_ref": r["city_ref"]}
    for kind, field in (("piece", "per_parcel_g"), ("total", "total_g")):
        if r[kind+"_evidence"] == "unknown":
            r[kind+"_provenance"] = None
            continue
        grams = r[field]
        r[kind+"_provenance"] = {"source": r[kind+"_source"], "origin": "direct-carrier-response",
            "observed_at": capture["at"], "capture_id": capture["capture_id"], "identity": identity.copy(),
            "raw_kg": f"{grams//1000}.{grams%1000:03}", "response_sha256": hashlib.sha256(
                f"fixture:{capture['capture_id']}:{kind}:{r['id']}".encode()).hexdigest()}

def setrow(capture, cat="PostBranch", **values):
    row(capture, cat).update(values)
    refresh_provenance(capture, cat)

class SnapshotTests(unittest.TestCase):
    def setUp(self):
        self.db = fixture_db()
        self.a, self.b = scan(1, 10), scan(2, 8)

    def tearDown(self):
        self.db.close()

    def publish(self, first, second, now):
        return publish(self.db, first, second, now, expected_generation=active_generation(self.db))

    def commit(self):
        return self.publish(self.a, self.b, NOW)

    def test_complete_receipt(self):
        r = self.commit()
        self.assertEqual(r["row_count"], 3)
        self.assertTrue(r["committed"])

    def test_quantities_unknown(self):
        for field in ("per_parcel_g","total_g"):
            with self.subTest(field=field):
                a, b = copy.deepcopy(self.a), copy.deepcopy(self.b)
                for d in (a,b): row(d)[field] = 0
                with self.assertRaisesRegex(Rejected, "unknown"): self.publish(a, b, NOW)

    def test_incomplete_page(self):
        self.b["groups"]["PostBranch"][0].update(total=2, last_page=2)
        with self.assertRaisesRegex(Rejected, "partial"): self.commit()

    def test_mismatched_scan_preserves_active(self):
        receipt = self.commit()
        a,b = scan(3, 6),scan(4,4)
        row(b)["mm"] = [500,500,500]
        with self.assertRaisesRegex(Rejected, "disagree"): self.publish(a, b, NOW)
        self.assertEqual(self.db.execute("SELECT digest FROM active").fetchone(), (receipt["digest"],))

    def test_duplicate_ref(self):
        row(self.b,"Postomat")["ref"] = row(self.b)["ref"]
        with self.assertRaisesRegex(Rejected, "duplicate"): self.commit()

    def test_receiving_false(self):
        row(self.b)["receives"] = False
        with self.assertRaisesRegex(Rejected, "receiving"): self.commit()

    def test_stale_and_future(self):
        for shift in (-4000, 1):
            with self.subTest(shift=shift):
                b=scan(2, -shift)
                with self.assertRaisesRegex(Rejected, "stale or future"): self.publish(self.a,b,NOW)

    def test_receipt_not_returned_on_failed_readback(self):
        receipt = self.commit()
        self.db.executescript("CREATE TRIGGER corrupt AFTER INSERT ON branch BEGIN UPDATE branch SET long_mm=1 WHERE digest=NEW.digest AND numeric_id=NEW.numeric_id; END;")
        a,b=scan(3,6),scan(4,4)
        for d in (a,b): row(d)["mm"]=[400,500,600]
        with self.assertRaisesRegex(Rejected,"readback"): self.publish(a,b,NOW)
        self.assertEqual(self.db.execute("SELECT digest FROM active").fetchone(), (receipt["digest"],))
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM snapshot").fetchone(), (1,))

    def test_replay(self):
        self.commit()
        with self.assertRaisesRegex(Rejected, "replayed"): self.commit()

    def test_new_capture_can_reaffirm_same_content(self):
        old = self.commit()
        r = self.publish(scan(3,6), scan(4,4), NOW)
        self.assertEqual(old["digest"], r["digest"])
        self.assertNotEqual(old["generation"], r["generation"])
        self.assertLess(old["checked_at"], r["checked_at"])
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM branch").fetchone(), (3,))

    def test_late_import_cannot_replace_a_newer_admission(self):
        self.commit()
        start = active_generation(self.db)
        older_a, older_b = scan(3, 7), scan(4, 6)
        newer_a, newer_b = scan(5, 5), scan(6, 4)
        for capture in (newer_a, newer_b):
            setrow(capture, total_g=25000)
        winner = publish(self.db, newer_a, newer_b, NOW, expected_generation=start)
        for a, b in ((older_a, older_b), (scan(7, 3), scan(8, 2))):
            with self.subTest(first=a["capture_id"]):
                with self.assertRaisesRegex(Rejected, "admission advanced"):
                    publish(self.db, a, b, NOW, expected_generation=start)
        readback = self.db.execute(
            "SELECT active.digest, active.generation, snapshot.checked_at FROM active JOIN snapshot USING(digest)"
        ).fetchone()
        self.assertEqual(readback, (winner["digest"], winner["generation"], winner["checked_at"]))
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM capture").fetchone(), (4,))
        self.assertEqual(self.lookup(1, total=25000), (1,))
        self.assertIsNone(self.lookup(1, total=25001))

    def test_previous_id_cannot_be_silently_reassigned(self):
        self.commit()
        a,b=scan(3,6),scan(4,4)
        for d in (a,b): setrow(d, ref=str(UUID(int=12)))
        with self.assertRaisesRegex(Rejected,"crosswalk changed"): self.publish(a,b,NOW)

    def test_reappearing_branch_cannot_reuse_either_half_of_historical_pair(self):
        self.commit()
        a, b = scan(3, 6), scan(4, 4)
        for capture in (a, b):
            setrow(capture, id=12, ref=str(UUID(int=12)))
        replacement = self.publish(a, b, NOW)
        self.assertIsNone(self.lookup(1))

        for change in ({"ref": str(UUID(int=21))}, {"id": 21}):
            with self.subTest(change=change):
                a, b = scan(5, 3), scan(6, 1)
                for capture in (a, b):
                    setrow(capture, **change)
                with self.assertRaisesRegex(Rejected, "crosswalk changed"):
                    self.publish(a, b, NOW)
                self.assertEqual(self.db.execute("SELECT digest FROM active").fetchone(),
                                 (replacement["digest"],))

        self.publish(scan(5, 3), scan(6, 1), NOW)
        self.assertEqual(self.lookup(1), (1,))

    def test_inactive_settlement_cannot_reuse_either_half_of_historical_pair(self):
        self.commit()
        a, b = scan(3, 6), scan(4, 5)
        for capture in (a, b):
            for category in CATEGORIES:
                setrow(capture, category, city_id=2, city_ref=str(UUID(int=200)))
        interim = self.publish(a, b, NOW)
        for city_id, ref in ((1, 300), (3, 100)):
            with self.subTest(city_id=city_id, ref=ref):
                a, b = scan(5, 4), scan(6, 3)
                for capture in (a, b):
                    for category in CATEGORIES:
                        setrow(capture, category, city_id=city_id, city_ref=str(UUID(int=ref)))
                with self.assertRaisesRegex(Rejected, "historical settlement crosswalk"):
                    self.publish(a, b, NOW)
                self.assertEqual(active_generation(self.db), interim["generation"])
                self.assertEqual(self.lookup(1, city=200), (1,))
        a, b = scan(7, 2), scan(8, 1)
        self.assertTrue(self.publish(a, b, NOW)["committed"])
        self.assertEqual(self.lookup(1), (1,))

    def test_conflicting_settlement_ref(self):
        row(self.b,"Postomat")["city_ref"]=str(UUID(int=120))
        with self.assertRaisesRegex(Rejected,"settlement crosswalk"): self.commit()

    def test_explicitly_held_rows_are_counted_and_hidden(self):
        for d in (self.a,self.b):
            for cat in ("PostBranch", "CargoBranch"):
                setrow(d,cat,total_g=None, total_evidence="unknown", total_source=None)
        r = self.commit()
        self.assertEqual((r["row_count"], r["eligible_count"], r["held_count"]), (3,1,2))
        self.assertEqual(self.lookup(3), (3,))
        self.assertIsNone(self.lookup(1))
        self.assertIsNone(self.lookup(2))

    def test_a_capture_with_only_held_rows_cannot_replace_active(self):
        active = self.commit()
        a,b=scan(3,6),scan(4,4)
        for d in (a,b):
            for cat in CATEGORIES: setrow(d,cat,total_g=None, total_evidence="unknown", total_source=None)
        with self.assertRaisesRegex(Rejected,"no verifiable"): self.publish(a,b,NOW)
        self.assertEqual(self.db.execute("SELECT digest FROM active").fetchone(), (active["digest"],))

    def test_unknown_cannot_use_a_positive_number_or_zero(self):
        row(self.b).update(total_g=0, total_evidence="unknown", total_source=None)
        with self.assertRaisesRegex(Rejected,"contradictory"): self.commit()

    def test_explicit_shipment_evidence_and_source_are_required(self):
        for change in ({"total_evidence": None}, {"total_source": None},
                       {"total_source": "v1.maxWeightPlaceRecipient"}):
            with self.subTest(change=change):
                a, b = copy.deepcopy(self.a), copy.deepcopy(self.b)
                row(a).update(change)
                row(b).update(change)
                with self.assertRaisesRegex(Rejected, "contradictory"):
                    self.publish(a, b, NOW)

    def test_complete_bounded_evidence_cannot_activate(self):
        cats = ("PostBranch", "CargoBranch")
        for capture in (self.a, self.b):
            del capture["groups"]["Postomat"]
            for cat in cats:
                capture["groups"][cat][0]["scope"]["settlement_id"] = 1
                setrow(capture, cat,total_g=None, total_evidence="unknown", total_source=None)
        receipt = review_settlement(self.a, self.b, settlement_id=1, categories=cats, now=NOW)
        self.assertEqual((receipt["row_count"], receipt["held_count"], receipt["committed"]), (2, 2, False))
        with self.assertRaises(Rejected):
            self.commit()
        self.assertIsNone(self.db.execute("SELECT digest FROM active").fetchone())
        row(self.b, "CargoBranch")["city_id"] = 2
        with self.assertRaisesRegex(Rejected, "outside the requested settlement"):
            review_settlement(self.a, self.b, settlement_id=1, categories=cats, now=NOW)

    def test_stale_field_cannot_hide_behind_fresh_identical_directory_capture(self):
        old = self.commit()
        a,b=scan(3,6),scan(4,4)
        row(b)["total_provenance"]["observed_at"] = (NOW - timedelta(hours=37)).isoformat()
        with self.assertRaisesRegex(Rejected, "stale or future total"):
            self.publish(a,b,NOW)
        self.assertEqual(active_generation(self.db), old["generation"])
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM cap_evidence").fetchone(), (6,))

    def test_each_cap_goes_stale_independently_even_when_snapshot_is_fresh(self):
        for kind in ("piece", "total"):
            with self.subTest(cap=kind):
                self.db.close(); self.db=fixture_db()
                a,b=copy.deepcopy(self.a),copy.deepcopy(self.b)
                for i,capture in enumerate((a,b)):
                    row(capture)[kind+"_provenance"]["observed_at"] = (NOW-timedelta(hours=35,minutes=59,seconds=30*(1-i))).isoformat()
                self.publish(a,b,NOW)
                self.assertEqual(self.lookup(1), (1,))
                self.assertIsNone(self.lookup(1, now=NOW+timedelta(minutes=2)))
                self.assertEqual(self.lookup(2, now=NOW+timedelta(minutes=2)), (2,))

    def test_cap_evidence_readback_corruption_rolls_back_complete_admission(self):
        active = self.commit()
        self.db.executescript("CREATE TRIGGER corrupt_cap AFTER INSERT ON cap_evidence WHEN NEW.numeric_id=1 BEGIN UPDATE cap_evidence SET piece_raw_kg='999' WHERE capture_id=NEW.capture_id AND numeric_id=1; END;")
        with self.assertRaisesRegex(Rejected,"cap provenance readback"):
            self.publish(scan(3,6),scan(4,4),NOW)
        self.assertEqual(active_generation(self.db),active["generation"])
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM cap_evidence").fetchone(),(6,))

    def test_offset_equivalent_instants_cannot_extend_expired_cap_freshness(self):
        receipt=self.commit()
        expiry=datetime.fromisoformat(receipt["checked_at"])+timedelta(hours=36)
        city=str(UUID(int=100))
        kwargs={"piece_g":20000,"total_g":20000,"dimensions_mm":(300,600,400)}
        for instant, expected in ((expiry-timedelta(minutes=1), (1,)), (expiry+timedelta(minutes=1), None)):
            for offset in (-2,0,2,5):
                with self.subTest(instant=instant, offset=offset):
                    local=instant.astimezone(timezone(timedelta(hours=offset)))
                    self.assertEqual(self.lookup(1,now=local),expected)
                    page=eligible_page(self.db,city,now=local,**kwargs)
                    self.assertEqual([rid for rid,_ in page["items"]], [1,2,3] if expected else [])

    def test_naive_reference_time_rejected_not_compared_lexically(self):
        naive=NOW.replace(tzinfo=None)
        with self.assertRaisesRegex(Rejected,"timezone-aware"): self.publish(self.a,self.b,naive)
        self.commit()
        with self.assertRaisesRegex(Rejected,"timezone-aware"): self.lookup(1,now=naive)
        with self.assertRaisesRegex(Rejected,"timezone-aware"):
            eligible_page(self.db,str(UUID(int=100)),piece_g=20000,total_g=20000,dimensions_mm=(300,600,400),now=naive)
        with self.assertRaisesRegex(Rejected,"timezone-aware"):
            review_settlement(self.a,self.b,settlement_id=1,categories=CATEGORIES,now=naive)

    def test_compound_pointer_rejects_unrelated_capture_even_if_fk_bypassed(self):
        first=self.commit()
        a,b=scan(3,6),scan(4,4)
        for capture in (a,b): setrow(capture,total_g=25000)
        second=self.publish(a,b,NOW)
        self.assertNotEqual(first["digest"],second["digest"])
        with self.assertRaises(sqlite3.IntegrityError):
            with self.db: self.db.execute("UPDATE active SET generation=? WHERE slot=1",(first["generation"],))
        self.assertEqual(active_generation(self.db),second["generation"])
        # Synthetic corrupt storage only: prove the read-side join does not trust the pointer.
        self.db.execute("PRAGMA foreign_keys=OFF")
        with self.db: self.db.execute("UPDATE active SET generation=? WHERE slot=1",(first["generation"],))
        with self.assertRaisesRegex(Rejected,"active admission pointer inconsistent"): active_generation(self.db)
        self.assertIsNone(self.lookup(1))
        page=eligible_page(self.db,str(UUID(int=100)),piece_g=20000,total_g=20000,dimensions_mm=(300,600,400),now=NOW)
        self.assertEqual(page["items"],[])

    def test_old_capture_same_digest_does_not_match_latest_snapshot_freshness(self):
        first=self.commit()
        second=self.publish(scan(3,6),scan(4,4),NOW)
        self.assertEqual(first["digest"],second["digest"])
        with self.db: self.db.execute("UPDATE active SET generation=? WHERE slot=1",(first["generation"],))
        with self.assertRaisesRegex(Rejected,"active admission pointer inconsistent"): active_generation(self.db)
        self.assertIsNone(self.lookup(1))

    def test_corrupt_normalized_or_evidence_mass_fails_lookup_and_page_closed(self):
        controls=(
            ("UPDATE branch SET per_parcel_g=30000 WHERE numeric_id=1",()),
            ("UPDATE branch SET total_g=30000 WHERE numeric_id=1",()),
            ("UPDATE cap_evidence SET piece_g=30000 WHERE numeric_id=1 AND capture_id='2'",()),
            ("UPDATE cap_evidence SET total_raw_kg='999' WHERE numeric_id=1 AND capture_id='2'",()),
            ("UPDATE cap_evidence SET piece_response_digest='invalid' WHERE numeric_id=1 AND capture_id='2'",()),
        )
        for query,params in controls:
            with self.subTest(query=query):
                self.db.close(); self.db=fixture_db(); self.commit()
                with self.db: self.db.execute(query,params)
                self.assertIsNone(self.lookup(1))
                self.assertEqual(self.lookup(2),(2,))
                page=eligible_page(self.db,str(UUID(int=100)),piece_g=20000,total_g=20000,dimensions_mm=(300,600,400),now=NOW)
                self.assertEqual([rid for rid,_ in page["items"]],[2,3])

    def test_same_observation_relabelled_as_second_capture_cannot_reaffirm(self):
        row(self.b)["piece_provenance"]["observed_at"] = row(self.a)["piece_provenance"]["observed_at"]
        with self.assertRaisesRegex(Rejected,"cap observations must be independent"):
            self.commit()

    def test_future_field_within_fresh_capture_rejected(self):
        row(self.b)["piece_provenance"]["observed_at"] = NOW.isoformat()
        with self.assertRaisesRegex(Rejected, "stale or future piece"):
            self.commit()

    def test_vendor_legacy_db_refresh_is_not_direct_cap_evidence(self):
        row(self.b)["total_provenance"]["origin"] = "legacy-plugin-db"
        with self.assertRaisesRegex(Rejected, "missing direct total"):
            self.commit()

    def test_conflicting_source_raw_value_and_capture_identity(self):
        for change, message in (
            ({"source":"legacy.TotalMaxWeightAllowed"}, "missing direct piece"),
            ({"raw_kg":"19.999"}, "conflicting piece raw"),
            ({"capture_id":"copied-old-response"}, "conflicting piece cap capture"),
            ({"identity":{"numeric_id":99}}, "conflicting piece cap capture"),
            ({"response_sha256":""}, "missing piece raw response digest"),
        ):
            with self.subTest(change=change):
                a,b=copy.deepcopy(self.a),copy.deepcopy(self.b)
                row(b)["piece_provenance"].update(change)
                with self.assertRaisesRegex(Rejected,message): self.publish(a,b,NOW)

    def test_explicit_unknown_parcel_cap_is_held_not_copied_from_total(self):
        for capture in (self.a,self.b):
            setrow(capture,per_parcel_g=None,piece_evidence="unknown",piece_source=None)
        result=self.commit()
        self.assertEqual((result["eligible_count"],result["held_count"]),(2,1))
        self.assertIsNone(self.lookup(1))
        self.assertEqual(self.lookup(2),(2,))

    def test_piece_and_total_are_independently_evaluated(self):
        for capture in (self.a,self.b):
            setrow(capture,per_parcel_g=20000,total_g=30000)
        self.commit()
        kwargs={"city_ref":str(UUID(int=100)),"legacy_ref":str(UUID(int=1)),"dimensions_mm":(300,600,400),"now":NOW}
        self.assertEqual(eligible_lookup(self.db,**kwargs,piece_g=20000,total_g=30000),(1,))
        self.assertIsNone(eligible_lookup(self.db,**kwargs,piece_g=20001,total_g=30000))
        self.assertIsNone(eligible_lookup(self.db,**kwargs,piece_g=20000,total_g=30001))
        with self.assertRaisesRegex(Rejected, "shipment mass smaller"):
            eligible_lookup(self.db,**kwargs,piece_g=20000,total_g=19000)

    def test_identical_content_receipt_uses_new_generation_cap_evidence(self):
        first=self.commit()
        second=self.publish(scan(3,6),scan(4,4),NOW)
        self.assertEqual(first["digest"],second["digest"])
        active=self.db.execute("SELECT cap_evidence.capture_id, piece_observed_at,total_observed_at FROM cap_evidence JOIN active ON active.generation=cap_evidence.capture_id WHERE cap_evidence.numeric_id=1").fetchone()
        self.assertEqual(active,("4",second["checked_at"],second["checked_at"]))
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM cap_evidence").fetchone(),(12,))

    def lookup(self, rid, city=100, dims=(300,600,400), total=20000, now=NOW):
        return eligible_lookup(self.db, str(UUID(int=city)), str(UUID(int=rid)), piece_g=20000, total_g=total, dimensions_mm=dims, now=now)

    def test_lookup_binds_current_city_and_receiving_limits(self):
        self.commit()
        self.assertEqual(self.lookup(1), (1,))
        self.assertIsNone(self.lookup(1, city=101))
        self.assertIsNone(self.lookup(1, dims=(300,601,400)))
        self.assertIsNone(self.lookup(1, total=20001))
        self.assertIsNone(self.lookup(1, now=NOW+timedelta(hours=36)))

    def test_picker_and_submit_recompute_after_active_generation_changes(self):
        self.commit()
        city = str(UUID(int=100))
        bounds = {"piece_g": 20000, "total_g": 20000, "dimensions_mm": (300, 600, 400), "now": NOW}
        old = eligible_page(self.db, city, size=2, **bounds)
        self.assertEqual([rid for rid, _ in old["items"]], [1, 2])
        self.assertTrue(old["has_more"])
        self.assertEqual([rid for rid, _ in eligible_page(self.db, city, size=2, cursor=old["next_cursor"], **bounds)["items"]], [3])
        with self.assertRaisesRegex(Rejected, "cursor for this selection"):
            eligible_page(self.db, str(UUID(int=120)), cursor=old["next_cursor"], **bounds)

        a, b = scan(3, 6), scan(4, 4)
        for capture in (a, b):
            setrow(capture, city_id=12, city_ref=str(UUID(int=120)))
        self.publish(a, b, NOW)

        with self.assertRaisesRegex(Rejected, "restart pagination"):
            eligible_page(self.db, city, size=2, cursor=old["next_cursor"], **bounds)
        new = eligible_page(self.db, city, size=2, **bounds)
        self.assertEqual([rid for rid, _ in new["items"]], [2, 3])
        self.assertFalse(new["has_more"])
        self.assertIsNone(self.lookup(1))
        self.assertEqual(self.lookup(1, city=120), (1,))
        self.assertEqual(self.lookup(2), (2,))

    def test_full_replacement_removes_old_identity(self):
        self.commit()
        a,b=scan(3,6),scan(4,4)
        for d in (a,b): setrow(d,id=12,ref=str(UUID(int=12)))
        self.publish(a,b,NOW)
        ids=self.db.execute("SELECT numeric_id FROM branch JOIN active USING(digest) ORDER BY numeric_id").fetchall()
        self.assertEqual(ids,[(2,),(3,),(12,)])

if __name__ == "__main__":
    unittest.main()
