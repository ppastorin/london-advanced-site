"""Standalone validation: python -m unittest discover -s tests -p test_departure_desk_bplan.py"""
import csv
import gzip
import importlib.util
import tempfile
import unittest
import zipfile
from pathlib import Path

SPEC=importlib.util.spec_from_file_location('bplan',Path(__file__).resolve().parents[1]/'scripts/build-departure-desk-platform-catalogue.py')
BPLAN=importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(BPLAN)


class PlatformImport(unittest.TestCase):
    def test_multiple_tiplocs_date_eligibility_and_provisional_status(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)
            rows=[
                'PIF\t1\tCENTRE\tNR\t02-06-2024 00:00:00\t14-12-2024 23:59:59\tI\tD\t24-05-2024 19:00:46\t1',
                'LOC\tA\tCLPHMJM\tClapham Junction (M)\t01-01-1995 00:00:00\t',
                'LOC\tA\tCLPHMJC\tClapham Junction (C)\t01-01-1995 00:00:00\t',
                'PLT\tA\tCLPHMJM\t11\t01-01-1995 00:00:00\t',
                'PLT\tA\tCLPHMJC\t12\t01-01-1995 00:00:00\t',
                'PLT\tA\tCLPHMJC\t12\t01-01-1995 00:00:00\t',
                'PLT\tA\tCLPHMJC\t13\t01-01-1995 00:00:00\t01-01-2000 00:00:00',
                'PLT\tA\tCLPHMJC\t14\t01-01-2025 00:00:00\t',
                'PLT\tA\tCLPHMJC\t15F\t01-01-1995 00:00:00\t',
                'PLT\tA\tUNKNOWN\t16\t01-01-1995 00:00:00\t',
                'PIT\tPLT\t7\t0\t0',
            ]
            with zipfile.ZipFile(path/'pif.zip','w') as z:
                z.writestr('folder/BPLAN.txt.gz',gzip.compress(('\n'.join(rows)+'\n').encode('cp1252')))
            with open(path/'ref.csv','w',newline='') as f:
                w=csv.writer(f);w.writerow(['tiploc','crs','name','in_london']);w.writerows([
                    ['CLPHMJM','CLJ','Clapham Junction','True'],['CLPHMJC','CLJ','Clapham Junction','True'],
                    ['NOTHERE','XXX','No match','True'],['UNKNOWN','MAN','Non-London','False']])
            header,stations,count=BPLAN.build_review(path/'pif.zip',path/'ref.csv')
            self.assertEqual(header['generated'],'2024-05-24')
            self.assertEqual(count,7)
            self.assertEqual([x['id'] for x in stations],['CLJ','XXX'])
            self.assertEqual(stations[0]['platforms'],[])
            self.assertEqual(stations[0]['referencePlatforms'],['11','12','15F'])
            self.assertEqual(stations[1]['referencePlatforms'],[])
            (path/'pif.txt.gz').write_bytes(gzip.compress(('\n'.join(rows)+'\n').encode('cp1252')))
            gzip_header,gzip_stations,gzip_count=BPLAN.build_review(path/'pif.txt.gz',path/'ref.csv')
            self.assertEqual((gzip_header,gzip_stations,gzip_count),(header,stations,count))


if __name__=='__main__':
    unittest.main()
