#!/usr/bin/env python3
"""Build development-only platform candidates from BPLAN and a London CRS/TIPLOC crosswalk.

The crosswalk must already be vetted for Greater London (in_london=True).
BPLAN PLT records include sidings and operational platform IDs: NEVER promote
these candidates to the verified public platform list automatically.
"""
import argparse
import csv
import gzip
import json
import re
import zipfile
from collections import defaultdict
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path

PLATFORM = re.compile(r'(?:[0-9]{1,2}[A-Z]{0,2}|[A-Z]{1,2})\Z')
CRS = re.compile(r'[A-Z]{3}\Z')
TIPLOC = re.compile(r'[A-Z0-9]{1,7}\Z')


def parse_date(value):
    return datetime.strptime(value.strip(), '%d-%m-%Y %H:%M:%S').date()


@contextmanager
def open_pif(archive):
    """Stream a standalone PIF (.gz or .txt) or exactly one member of a ZIP."""
    archive = Path(archive)
    if archive.suffix.lower() == '.gz':
        with gzip.open(archive, 'rb') as stream:
            yield stream
    elif archive.suffix.lower() == '.txt':
        with archive.open('rb') as stream:
            yield stream
    else:
        with zipfile.ZipFile(archive) as z:
            members = [x for x in z.namelist() if x.endswith(('.txt.gz', '.txt'))]
            if len(members) != 1:
                raise ValueError('Expected exactly one PIF text file')
            with z.open(members[0]) as member:
                if members[0].endswith('.gz'):
                    with gzip.GzipFile(fileobj=member) as stream:
                        yield stream
                else:
                    yield member


def parse_pif(archive):
    """Read the header and applicable LOC/PLT records, without extracting paths."""
    with open_pif(archive) as stream:
        header = None
        locations = set()
        platforms = defaultdict(set)
        count = 0
        for raw in stream:
            row = raw.decode('cp1252').rstrip('\r\n').split('\t')
            typ = row[0]
            if typ == 'PIF':
                if header is not None:
                    raise ValueError('Duplicate PIF header')
                header = {k: parse_date(row[i]).isoformat() for k,i in [('validFrom',4),('validUntil',5),('generated',8)]}
                if header['validFrom'] > header['validUntil']:
                    raise ValueError('Invalid PIF date range')
            elif typ in ('LOC','PLT'):
                if header is None:
                    raise ValueError('Missing PIF header')
                if typ == 'PLT':
                    count += 1
                # Include records applicable anywhere in this extract's own period,
                # not records that merely exist in the file but had already expired.
                if row[1] != 'A' or not TIPLOC.fullmatch(row[2].strip()):
                    continue
                start, end = row[4].strip(), row[5].strip()
                if start and parse_date(start).isoformat() > header['validUntil']:
                    continue
                if end and parse_date(end).isoformat() < header['validFrom']:
                    continue
                code = row[2].strip()
                if typ == 'LOC':
                    locations.add(code)
                else:
                    platform = row[3].strip().upper()
                    if PLATFORM.fullmatch(platform):
                        platforms[code].add(platform)
        if header is None or count == 0:
            raise ValueError('Missing header or platform records')
    return header, locations, platforms, count

def build_review(archive, reference):
    header, locations, platforms, count = parse_pif(archive)
    merged = {}
    with open(reference, encoding='utf-8-sig', newline='') as f:
        for row in csv.DictReader(f):
            if row['in_london'].lower() != 'true':
                continue
            crs, tip, name = row['crs'].strip().upper(), row['tiploc'].strip().upper(), row['name'].strip()
            if not CRS.fullmatch(crs) or not TIPLOC.fullmatch(tip) or not name:
                continue
            station = merged.setdefault(crs, {'id': crs, 'name': name, 'platforms': [], 'referencePlatforms': set(), 'tiplocs': set()})
            station['tiplocs'].add(tip)
            if tip in locations:
                station['referencePlatforms'].update(platforms.get(tip, set()))
    if not merged:
        raise ValueError('No valid Greater London stations in crosswalk')
    key=lambda value: (int(m[0]) if (m:=re.match(r'^\d+',value)) else 1000, value)
    stations=[]
    for s in sorted(merged.values(),key=lambda x: x['id']):
        stations.append({**s,'referencePlatforms':sorted(s['referencePlatforms'],key=key),'tiplocs':sorted(s['tiplocs'])})
    return header, stations, count


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--bplan',required=True,type=Path)
    p.add_argument('--reference',required=True,type=Path)
    p.add_argument('--reference-source',required=True,help='Identify dated crosswalk provenance')
    p.add_argument('--output',required=True,type=Path)
    args=p.parse_args()
    header, stations, count = build_review(args.bplan,args.reference)
    # The public/private application may suggest these numbers for testing only.
    # Unmatched stations are retained but no platform is fabricated.
    source={**header,'referenceSource':args.reference_source,'status':'provisional','platformRecordsInExtract':count}
    public=[{k:v for k,v in x.items() if k!='tiplocs'} for x in stations]
    content='// Generated by scripts/build-departure-desk-platform-catalogue.py. Development-only reference.\n// NaPTAN/NPTG: Department for Transport, Open Government Licence (OGL).\n// BPLAN: Network Rail (owner-supplied RDM extract; check product terms before release).\n// BPLAN platform IDs may include non-passenger locations. Only live allocations or separately\n// verified physical identifiers belong in the confirmed `platforms` list.\n'
    content+='export const platformReference = Object.freeze('+json.dumps(source,ensure_ascii=False,separators=(',',':'))+');\n'
    content+='export const additionalPlatformStations = '+json.dumps(public,ensure_ascii=False,separators=(',',':'))+';\n'
    args.output.write_text(content,encoding='utf-8')
    print(json.dumps({'pif':header,'stationCount':len(stations),'stationsWithCandidates':sum(bool(s['referencePlatforms']) for s in stations),'distinctStationPlatformCandidates':sum(len(s['referencePlatforms']) for s in stations),'filePlatformRecords':count},indent=2))

if __name__=='__main__':
    main()
