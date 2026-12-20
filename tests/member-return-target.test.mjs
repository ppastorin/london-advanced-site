import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accountReturnTarget } from '../members/return-target.mjs';
test('Departure Desk account journey returns to the appropriate local route',()=>{
 for(const [locale,route] of [['en','/departure-desk/'],['it','/it/strumenti/tabelloni-partenze/']]){
  assert.equal(accountReturnTarget(locale,new URLSearchParams('from=departure-desk')).returnTo,route);
  assert.equal(accountReturnTarget(locale,new URLSearchParams('from=departure-desk&venue=https://example.com')).returnTo,route);
 }
});
test('existing restaurant account return is preserved and arbitrary redirect targets are rejected',()=>{
 assert.equal(accountReturnTarget('en',new URLSearchParams('venue=thai-restaurant')).returnTo,'/world-cuisines/?venue=thai-restaurant');
 assert.equal(accountReturnTarget('it',new URLSearchParams('venue=thai-restaurant')).returnTo,'/it/cucine-del-mondo/?venue=thai-restaurant');
 for(const query of ['from=https://example.com','venue=//example.com','returnTo=https://example.com',''])assert.equal(accountReturnTarget('en',new URLSearchParams(query)).returnTo,'/world-cuisines/');
});
