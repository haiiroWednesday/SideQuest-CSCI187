#!/usr/bin/env python3
"""Refresh the separate campus bus layer from an official VTA GTFS ZIP.
Run from app/: python3 scripts/import-vta-stops.py [local-gtfs.zip]
The default downloads https://gtfs.vta.org/gtfs_vta.zip.
Never modifies the pedestrian graph or invents boarding access.
"""
import csv
import datetime
import io
import json
import math
import pathlib
import sys
import urllib.request
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
MAP = ROOT / "public" / "map"
URL = "https://gtfs.vta.org/gtfs_vta.zip"
TARGET = MAP / "bus-stops.json"

def project(lat, lon):
    t = math.radians(24)
    x = (lon + 121.946) * math.cos(math.radians(37.349)) * 111320
    y = (lat - 37.3425) * 110574
    return ((x * math.cos(t) + y * math.sin(t) - 400) * 10,
            (960 + x * math.sin(t) - y * math.cos(t)) * 10)

def collect(archive, bounds, old, checked):
    def rows(name):
        with archive.open(name + ".txt") as file:
            yield from csv.DictReader(io.TextIOWrapper(file, encoding="utf-8-sig", newline=""))

    routes = {r["route_id"]: r["route_short_name"] or r["route_long_name"]
              for r in rows("routes")
              if r["route_type"] == "3" or 700 <= int(r["route_type"]) < 800}
    trip_route = {t["trip_id"]: routes[t["route_id"]]
                  for t in rows("trips") if t["route_id"] in routes}
    stops = {}
    for s in rows("stops"):
        if s.get("location_type", "") not in ("", "0"):
            continue
        try:
            lat, lon = float(s["stop_lat"]), float(s["stop_lon"])
        except (ValueError, TypeError):
            continue
        x, y = project(lat, lon)
        if not (0 <= x <= bounds["w"] and 0 <= y <= bounds["h"]):
            continue
        sid, name = s["stop_id"], s["stop_name"]
        if not sid or not name:
            continue
        direction = s.get("stop_desc", "").strip().title()
        if direction not in ("Northbound", "Southbound", "Eastbound", "Westbound"):
            direction = ""
        stops[sid] = dict(id="vta:" + sid, name=name, direction=direction,
                          code=s.get("stop_code", ""), lat=lat, lon=lon,
                          routes=set(), source=URL)
    for t in rows("stop_times"):
        if t["stop_id"] in stops and t["trip_id"] in trip_route:
            stops[t["stop_id"]]["routes"].add(trip_route[t["trip_id"]])
    prior = {s["code"]: s for s in old.get("stops", []) if s.get("closed") and s.get("code")}
    result = []
    for s in stops.values():
        if not s["routes"]:
            continue
        s["routes"] = sorted(s["routes"])
        if s["code"] in prior:
            p = prior[s["code"]]
            s.update(closed=True, notice=p["notice"] + " (Previously recorded; verify current alert.)")
        result.append(s)
    if not result:
        raise ValueError("No bus boarding points in the map extent; existing snapshot unchanged")
    return dict(checked=checked, source="Official VTA GTFS schedule; all bus boarding points "
                "within the map extent represented in the feed. Not live service.",
                complete=True, stops=sorted(result, key=lambda s: (s["name"], s["id"])))

def main():
    source = pathlib.Path(sys.argv[1]).read_bytes() if len(sys.argv) > 1 else urllib.request.urlopen(URL, timeout=60).read()
    bounds = json.loads((MAP / "data.json").read_text())
    old = json.loads(TARGET.read_text()) if TARGET.exists() else {}
    with zipfile.ZipFile(io.BytesIO(source)) as archive:
        new = collect(archive, bounds, old, datetime.date.today().isoformat())
    tmp = TARGET.with_suffix(".tmp")
    tmp.write_text(json.dumps(new, indent=2) + "\n")
    tmp.replace(TARGET)
    print(f"Imported {len(new['stops'])} bus boarding points. Review changes before committing.")

if __name__ == "__main__":
    main()
