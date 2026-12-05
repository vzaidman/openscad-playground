import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import worker from './worker.mjs';

test('a Draft 1 tab opened through a compressing proxy can save, but a stale tab cannot', async()=>{
  const key='design/slots/draft-1.scad', db=new Map([[key,'cube(1);']]);
  const digest=value=>createHash('md5').update(value).digest('hex');
  const env={DESIGN_EDITORS:'editor@example.test',BUCKET:{
    async get(k){if(!db.has(k))return null;const value=db.get(k),etag=digest(value);return {body:value,etag,httpEtag:'"'+etag+'"'};},
    async put(k,body,opts){if(opts?.onlyIf?.etagMatches && digest(db.get(k))!==opts.onlyIf.etagMatches)return null;
      db.set(k,await new Response(body).text());return this.get(k);}
  }};
  const revision='W/"'+digest(db.get(key))+'"';
  const save=(rev,text)=>worker.fetch(new Request('https://example.test/api/model?slot=draft-1',{method:'PUT',body:text,headers:{
    'Origin':'https://example.test','Content-Type':'text/plain','If-Match':rev,
    'oai-authenticated-user-id':'member','oai-authenticated-user-email':'editor@example.test'
  }}),env);
  assert.equal((await save(revision,'cube(2);')).status,204);
  assert.equal((await save(revision,'cube(3);')).status,412);
  assert.equal((await save('*','cube(4);')).status,428);
  assert.equal(db.get(key),'cube(2);');
});
