// Portable pages must remain within Core V3 bounds and preserve the editor contents.
import {test} from 'node:test';import assert from 'node:assert/strict';import {packProject,projectName} from '../forge/pack.js';
test('packages three editors into one HTML file',()=>{const p=packProject({html:'<h1>Ghost</h1>',css:'body{color:green}',js:'console.log(1)'});assert.ok(p.source.includes('<h1>Ghost</h1>'));assert.ok(p.source.includes('body{color:green}'));assert.ok(p.source.includes('console.log(1)'));assert.equal(p.bytes,new TextEncoder().encode(p.source).length)});
test('enforces UTF-8 byte limit',()=>assert.throws(()=>packProject({html:'👻'.repeat(20000)})));
test('rejects closing script/style tags in editors',()=>{assert.throws(()=>packProject({js:'</script>'}));assert.throws(()=>packProject({css:'</STYLE >'}))});
test('sanitizes file names',()=>assert.equal(projectName('../test name'),'---test-name.html'));
