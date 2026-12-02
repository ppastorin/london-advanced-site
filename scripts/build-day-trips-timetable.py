"""Turn a pinned GB Transit rail GTFS archive and curated buses into reviewable day-trip plans."""
import argparse
import csv
import hashlib
import itertools
import json
import math
from collections import defaultdict
from datetime import date, timedelta
from io import TextIOWrapper
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1] / "content/day-trips"
TERMINALS = ("BFR", "CHX", "CST", "EUS", "FST", "KGX", "LBG", "LST",
             "MOG", "MYB", "PAD", "STP", "VIC", "WAT")
CODE_ALIAS = {"SPX": "STP"}
WEEKDAYS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")


def read_rows(archive, name):
    with archive.open(f"{name}.txt") as stream:
        yield from csv.DictReader(TextIOWrapper(stream, encoding="utf-8-sig"))


def minutes(value):
    hour, minute, *seconds = map(int, value.split(":"))
    return hour * 60 + minute + (seconds[0] / 60 if seconds else 0)


def day_key(value):
    return date.fromisoformat(value).strftime("%Y%m%d")


def is_bus(leg):
    return leg[4] != "rail"


def duration(legs):
    return legs[-1][3] - legs[0][2]


def routes_for_day(archive, pairs, days):
    stops = {}
    stop_codes = {}
    for row in read_rows(archive, "stops"):
        raw = row["stop_code"]
        code = CODE_ALIAS.get(raw, raw)
        if code:
            stop_codes[row["stop_id"]] = code
        if code and raw == code and row["location_type"] == "1":
            stops[code] = {
                "id": code, "naptan": row["stop_id"], "name": row["stop_name"],
                "point": [round(float(row[axis]), 5) for axis in ("stop_lon", "stop_lat")]
            }

    transfer_minutes = defaultdict(lambda: 8)
    for row in read_rows(archive, "transfers"):
        if row["from_stop_id"] == row["to_stop_id"] and row["transfer_type"] == "2":
            code = stop_codes.get(row["from_stop_id"])
            if code and row["min_transfer_time"]:
                transfer_minutes[code] = max(transfer_minutes[code], math.ceil(int(row["min_transfer_time"]) / 60))

    services = {r["service_id"]: r for r in read_rows(archive, "calendar")}
    exceptions = {(r["service_id"], r["date"]): r["exception_type"]
                  for r in read_rows(archive, "calendar_dates")}
    active_days = {}
    for service_id, row in services.items():
        active_days[service_id] = [
            i for i, day in enumerate(days)
            if (exceptions.get((service_id, day_key(day)), "0") == "1"
                or (exceptions.get((service_id, day_key(day)), "0") == "0"
                    and row["start_date"] <= day_key(day) <= row["end_date"]
                    and row[WEEKDAYS[date.fromisoformat(day).weekday()]] == "1"))
        ]
    # Exception-only services can have no row in calendar.txt.
    for i, day in enumerate(days):
        key = day_key(day)
        for service_id in {service for service, d in exceptions if d == key} - services.keys():
            if exceptions[service_id, key] == "1":
                active_days.setdefault(service_id, []).append(i)

    operators = {row["route_id"]: (row["route_long_name"], "rail" if row["route_type"] == "2" else "replacement")
                 for row in read_rows(archive, "routes") if row["route_type"] in {"2", "714"}}
    trips = {row["trip_id"]: (active_days.get(row["service_id"], []), *operators[row["route_id"]])
             for row in read_rows(archive, "trips") if row["route_id"] in operators}
    result = [defaultdict(set) for _ in days]
    # GB Transit writes contiguous stop_times records per trip, ordered by stop_sequence.
    for trip_id, rows in itertools.groupby(read_rows(archive, "stop_times"), key=lambda r: r["trip_id"]):
        trip = trips.get(trip_id)
        if not trip or not trip[0]:
            continue
        indexes, operator, mode = trip
        calls = [(stop_codes.get(r["stop_id"]), r) for r in rows]
        boarding = []
        for j, (code, row) in enumerate(calls):
            if code in pairs:
                arr = math.ceil(minutes(row["arrival_time"]))
                if arr <= 1410 and row["drop_off_type"] == "0":
                    for i, origin, dep in boarding:
                        if code in pairs[origin] and 0 < arr - dep <= 240:
                            via = tuple(dict.fromkeys(s for s, _ in calls[i+1:j] if s in stops and s not in (origin, code)))
                            leg = (origin, code, dep, arr, mode, operator, via)
                            for k in indexes:
                                result[k][origin, code].add(leg)
                dep = math.floor(minutes(row["departure_time"]))
                if 450 <= dep <= 1230 and row["pickup_type"] == "0":
                    boarding.append((j, code, dep))
    return stops, result, transfer_minutes


def insert_buses(stops, connections, days, buses, transfers):
    for bus in buses:
        code, rail = bus["stop"]["id"], bus["gateway"]
        stops[code] = bus["stop"]
        stops.update(bus.get("boardingStops", {}))
        for pair in ((rail, code), (code, rail)):
            transfers[pair] = bus.get("transferMinutes", 12)
        for day, pairs in zip(days, connections, strict=True):
            if not bus["from"] <= day <= bus["until"] or day in bus["excluded"]:
                continue
            profiles = [bus["dates"][day]] if day in bus.get("dates", {}) else bus["profiles"]
            for profile in profiles:
                if "days" in profile and date.fromisoformat(day).weekday() not in profile["days"]:
                    continue
                if "dates" in profile and day not in profile["dates"]:
                    continue
                for key, origin, end in (("out", rail, code), ("back", code, rail)):
                    for dep, arr in profile[key]:
                        leg = (origin, end, int(minutes(dep)), int(minutes(arr)),
                               "bus", f'{bus["operator"]} {bus["route"]}', ())
                        if "boardAt" in bus:
                            leg = (*leg, tuple(bus["boardAt"][key]))
                        pairs[origin, end].add(leg)


def path_legs(pairs, path, transfer_minutes, previous=()):
    if len(path) == 1:
        yield previous
        return
    for leg in pairs[path[0], path[1]]:
        if previous:
            last = previous[-1]
            change = max(12 if is_bus(last) or is_bus(leg) else 8, transfer_minutes[path[0]],
                         transfer_minutes.get(last[:2], 0), transfer_minutes.get(leg[:2], 0))
            if not change <= leg[2] - last[3] <= 100:
                continue
        yield from path_legs(pairs, path[1:], transfer_minutes, (*previous, leg))


def journeys(pairs, start, end, paths, transfer_minutes, reverse=False):
    for via in paths:
        itinerary = (start, *(reversed(via) if reverse else via), end)
        if len(set(itinerary)) == len(itinerary):
            yield from path_legs(pairs, itinerary, transfer_minutes)


def plan(pairs, origin, stops, access, visit_times, transfer_minutes):
    first, last = stops[0], stops[-1]
    outbound = [legs for legs in journeys(pairs, origin, first, access[0], transfer_minutes)
                if 480 <= legs[0][2] <= 660 and legs[-1][3] <= 810 and duration(legs) <= 180]
    if not outbound:
        return []
    returns = sorted(
        (legs for legs in journeys(pairs, last, origin, access[-1], transfer_minutes, reverse=True)
         if 900 <= legs[0][2] <= 1230 and legs[-1][3] <= 1410 and duration(legs) <= 240),
        key=lambda legs: (legs[0][2] < 990, legs[0][2], legs[-1][3], len(legs), legs)
    )
    if not returns:
        return []
    options = {}
    for out in outbound:
        local = ()
        ready = out[-1][3] + visit_times[0]
        if first != last:
            local = min(
                (legs for legs in journeys(pairs, first, last, [()], transfer_minutes) if legs[0][2] >= ready
                 and legs[0][2] - ready <= 100 and duration(legs) <= 40),
                key=lambda legs: (legs[-1][3], legs), default=()
            )
            if not local:
                continue
            ready = local[-1][3] + visit_times[1]
        usable = [back for back in returns if back[0][2] >= ready]
        if not usable:
            continue
        if not any(map(is_bus, out + local)):
            rail_back = next((r for r in usable if not any(map(is_bus, r))), None)
        else:
            rail_back = None
        for back in {usable[0], rail_back} - {None}:
            with_bus = any(map(is_bus, out + local + back))
            score = (duration(out), len(out), out[-1][3], duration(back), out, local, back)
            if with_bus not in options or score < options[with_bus][0]:
                options[with_bus] = score, (out, local, back)
    return [options[key][1] for key in sorted(options)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--release", required=True, help="Immutable release URL for the input archive")
    parser.add_argument("--from", dest="from_date", required=True, type=date.fromisoformat)
    args = parser.parse_args()
    catalogue = json.loads((ROOT / "catalogue.json").read_text())
    visited = {destination for trip in catalogue["trips"] for destination in trip["visits"]}
    for destination in catalogue["destinations"]:
        if destination["id"] not in visited:
            catalogue["trips"].append({"id": destination["id"], "visits": [destination["id"]]})
    buses = json.loads((ROOT / "buses.json").read_text())
    destinations = {d["id"]: d["access"] for d in catalogue["destinations"]}
    local_buses = {b["stop"]["id"]: b for b in buses}
    candidates = []
    pairs = defaultdict(set)
    used_codes = set(TERMINALS)

    def add_pair(a, b):
        pairs[a].add(b)
        pairs[b].add(a)
        used_codes.update((a, b))

    for trip in catalogue["trips"]:
        access = [destinations[d] for d in trip["visits"]]
        if any(a["status"] == "review" for a in access):
            continue
        stops = [a["stop"] for a in access]
        vias = []
        for a in access:
            paths = [tuple(path) for path in a["paths"]] if "paths" in a else [(), *((code,) for code in a["via"])]
            if "paths" not in a and a["stop"] in local_buses:
                bus = local_buses[a["stop"]]
                paths.extend((via, bus["gateway"]) for via in bus.get("railVia", []))
            vias.append(paths)
        candidates.append((trip["id"], stops, vias, trip.get("minVisitMinutes", [180])))
        for i in {0, len(stops)-1}:
            for terminal in TERMINALS:
                for via in vias[i]:
                    for a, b in itertools.pairwise((terminal, *via, stops[i])):
                        if a != b:
                            add_pair(a, b)
        if len(stops) == 2:
            add_pair(*stops)

    with ZipFile(args.archive) as archive:
        info, = read_rows(archive, "feed_info")
        start = date.fromisoformat(info["feed_start_date"])
        end = date.fromisoformat(info["feed_end_date"])
        if not start <= args.from_date <= end:
            parser.error("The first date must be inside the feed window.")
        days = [(args.from_date + timedelta(days=i)).isoformat()
                for i in range((end - args.from_date).days + 1)]
        stops, by_day, transfers = routes_for_day(archive, pairs, days)

    insert_buses(stops, by_day, days, buses, transfers)
    if used_codes - stops.keys():
        parser.error(f"Unknown stations: {sorted(used_codes - stops.keys())}")
    providers = {b["stop"]["id"]: {"source": b["source"], "tickets": b.get("tickets"),
                 "service": f'{b["operator"]} {b["route"]}'} for b in buses}
    # A locality can have different services from different rail gateways.
    providers.update({f'{b["gateway"]}:{b["stop"]["id"]}': {
        "source": b["source"], "tickets": b.get("tickets"),
        "service": f'{b["operator"]} {b["route"]}'} for b in buses})
    legs = []
    leg_ids = {}
    profiles = []
    profile_ids = {}
    date_profiles = {}

    def encode(leg):
        if leg not in leg_ids:
            leg_ids[leg] = len(legs)
            legs.append(leg)
        return leg_ids[leg]

    for day, connections in zip(days, by_day, strict=True):
        plans = {}
        for trip_id, trip_stops, vias, visit_times in candidates:
            options = [
                [[encode(leg) for leg in stage] for stage in option]
                for origin in TERMINALS
                for option in plan(connections, origin, trip_stops, vias, visit_times, transfers)
            ]
            if options:
                plans[trip_id] = options
        key = json.dumps(plans, separators=(",", ":"))
        if key not in profile_ids:
            profile_ids[key] = len(profiles)
            profiles.append(plans)
        date_profiles[day] = profile_ids[key]

    for leg in legs:
        used_codes.update((leg[0], leg[1], *leg[6]))
        if len(leg) > 7:
            used_codes.update(leg[7])
    with args.archive.open("rb") as stream:
        checksum = hashlib.file_digest(stream, "sha256").hexdigest()
    payload = {
        "schemaVersion": 1, "source": {"url": args.release, "sha256": checksum,
        "feedStart": start.isoformat(), "feedEnd": end.isoformat()},
        "terminals": TERMINALS, "stops": {k: stops[k] for k in sorted(used_codes)},
        "busProviders": providers, "legs": legs, "profiles": profiles, "dates": date_profiles
    }
    (ROOT / "timetable.json").write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"{len(days)} dates, {len(profiles)} daily profiles, {len(legs)} legs, {len(candidates)} candidate trips")


if __name__ == "__main__":
    main()
