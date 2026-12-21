import test from 'node:test';
import assert from 'node:assert/strict';
import {clientSections,sectionForPanel} from '../app/intelligence/navigation.mjs';
import {reportTemplates} from '../app/core/reports.mjs';

test('the client sections cover every existing workspace panel once',()=>{
  assert.deepEqual(clientSections.map(section=>section.label),['Today','Journey','GUIDE','Progress','Coach']);
  const panels=clientSections.flatMap(section=>section.panels);
  assert.equal(panels.length,new Set(panels).size);
  assert.equal(panels.length,16);
  assert.equal(sectionForPanel('fuel').key,'journey');
  assert.equal(sectionForPanel('bio').key,'progress');
});

test('all report templates stay within the timeline window and exclude internal case records',()=>{
  assert.equal(Object.keys(reportTemplates).length,8);
  for(const template of Object.values(reportTemplates)){
    assert.ok(template.days>=1&&template.days<=180);
    assert.ok(template.sources.length);
    assert.ok(!template.sources.includes('core_case_items'));
  }
  assert.deepEqual(reportTemplates.bio.sources,['bio_observations','bio_monitoring']);
  assert.deepEqual(reportTemplates.fuel.sources,['fuel_entries']);
});
