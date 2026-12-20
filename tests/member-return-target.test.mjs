import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accountReturnTarget } from '../members/return-target.mjs';
test('Departure Desk account journey returns to the appropriate local route',()=>{
 for(const [locale,route] of [['en','/departure-desk/'],['it','/it/strumenti/tabelloni-partenze/']]){
  assert.equal(accountReturnTarget(locale,new URLSearchParams('from=departure-desk')).returnTo,route);
  assert.equal(accountReturnTarget(locale,new URLSearchParams('from=departure-desk&venue=https://example.com')).returnTo,route);
  assert.equal(accountReturnTarget(locale,new URLSearchParams('from=departure-desk')).resumeTool,true);
 }
});
test('existing restaurant account return is preserved and arbitrary redirect targets are rejected',()=>{
 for(const [locale,directory,home] of [['en','/world-cuisines/','/'],['it','/it/cucine-del-mondo/','/it/']]){
  const target=query=>accountReturnTarget(locale,new URLSearchParams(query));
  assert.equal(target('venue=thai-restaurant').returnTo,directory+'?venue=thai-restaurant');
  assert.equal(target('venue=thai-restaurant').resumeTool,true);
  assert.equal(target('from=world-cuisines').returnTo,directory);
  assert.equal(target('from=world-cuisines').resumeTool,false);
  for(const query of ['from=https://example.com','venue=//example.com','returnTo=https://example.com','']){
   assert.equal(target(query).returnTo,home);
   assert.equal(target(query).resumeTool,false);
  }
 }
});
