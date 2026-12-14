import assert from 'node:assert/strict';
import {fresh, move, trayCount, summary} from '../plates-bags-model.js';

for (let total=1;total<=36;total++) {
  for (let n=2;n<=9;n++) {
    for (const mode of (n<=6 ? ['share','measure'] : ['measure'])) {
      const s = fresh(mode,total,n);
      const q=Math.floor(total/n),r=total%n;
      for (let i=0;i<(mode==='share'?n:q);i++)
        for (let j=0;j<(mode==='share'?q:n);j++) assert.equal(move(s,-1,i),true);
      assert.equal(trayCount(s),r);
      const result=summary(s);
      // The current visual task does not announce a finished zero quotient.
      if(q>0) assert.equal(result.text,`${total} ÷ ${n} = ${q}${r ? ' r ' + r : ''}`);
      if (q>0 && mode==='measure') assert.equal(move(s,-1,0),false);
      if (q>0) { assert.equal(move(s,0,-1),true);assert.equal(trayCount(s),r+1); }
    }
  }
}
console.log('PASS Plates & Bags: conservation, capacity, quotient and remainder across supported values');
