import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {prepareCatalogue} from '../day-trips/catalogue.mjs';
import {catalogueIndex, searchTrips} from '../day-trips/engine.mjs';
const catalogue = JSON.parse(await readFile('content/day-trips/catalogue.json', 'utf8'));
const timetable = JSON.parse(await readFile('content/day-trips/timetable.json', 'utf8'));
test('new Studio destinations receive a trip but no invented timetable results', () => {
  const input = structuredClone(catalogue);
  input.destinations.push({id:'test-place',name:'Test place',point:[-0.61,50.99],themes:['heritage'],sourceRows:[],access:{status:'review'},website:'https://example.com/'});
  const output = prepareCatalogue(input);
  assert.deepEqual(output.trips.at(-1), {id:'test-place',visits:['test-place']});
  assert.equal(searchTrips(catalogueIndex(output), timetable, {date:'2026-12-02',minutes:180}).some(trip => trip.id === 'test-place'), false);
  assert.equal(input.trips.length, catalogue.trips.length);
});
test('catalogue validation blocks duplicate IDs and broken destination references', () => {
  const duplicate = structuredClone(catalogue);
  duplicate.destinations.push(duplicate.destinations[0]);
  assert.throws(() => prepareCatalogue(duplicate), /duplicate ID/);
  const broken = structuredClone(catalogue);
  broken.pois[0].destination = 'missing';
  assert.throws(() => prepareCatalogue(broken), /Unknown destination/);
});
test('Studio catalogue exposes editable content and preserves transport and provenance', async () => {
  const config = await readFile('studio/config.yml','utf8');
  assert.match(config, /name: day_trips/);
  assert.match(config, /file: content\/day-trips\/catalogue.json/);
  assert.match(config, /name: access, widget: hidden, default: \{status: review\}/);
  assert.match(config, /name: sourceRows, widget: hidden/);
});
