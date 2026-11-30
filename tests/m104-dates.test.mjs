import test from 'node:test';
import assert from 'node:assert/strict';
import {clinicalDateLabel, eventDate, compareClinicalEvents} from '../src/utils/clinicalDate.js';
for (const timezone of ['UTC','America/Cuiaba','Pacific/Auckland']) {
  test(`civil dates: ${timezone}`, () => {
    process.env.TZ=timezone;
    for(let day=20;day<=24;day++) assert.equal(clinicalDateLabel(`2026-11-${day}`),`${day}/11/2026`);
  });
}
test('assistential order and deterministic tie; audit preserved',()=>{
 const events=[{id:1,data:'2026-11-29T20:00:00Z',data_assistencial:'2026-11-20'}, {id:2,data:'2026-11-29T20:00:00Z',data_assistencial:'2026-11-24'}];
 assert.equal(events.sort(compareClinicalEvents)[0].id,2);
 assert.equal(eventDate(events[0]),'2026-11-24');
 assert.equal(events[0].data,'2026-11-29T20:00:00Z');
 assert.equal(clinicalDateLabel(null),'Não informada');
 assert.equal(compareClinicalEvents({...events[0],id:3},events[0]),-1);
});
