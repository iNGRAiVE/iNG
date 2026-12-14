// No SOL is required to exercise the publication envelope.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicationMessage,validatePublication} from '../lib/publication.js';
const now=1700000000000;
const p={owner:'A'.repeat(44),signature:'B'.repeat(88),category:'source',previous:'C'.repeat(88),expires:now+1000};
test('binds all publication fields',()=>{assert.equal(validatePublication(p,now),p);for(const k of Object.keys(p)){assert.notEqual(publicationMessage(p),publicationMessage({...p,[k]:'changed'}))}});
test('rejects expired consent',()=>assert.throws(()=>validatePublication({...p,expires:now-1},now)));
test('rejects a self-linked revision',()=>assert.throws(()=>validatePublication({...p,previous:p.signature},now)));
test('rejects invalid category',()=>assert.throws(()=>validatePublication({...p,category:'unknown'},now)));
test('rejects revisions of non-source artifacts',()=>assert.throws(()=>validatePublication({...p,category:'game'},now)));
