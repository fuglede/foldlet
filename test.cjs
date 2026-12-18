const assert=require('node:assert/strict');
const wasm=new WebAssembly.Module(require('node:fs').readFileSync(__dirname+'/dist/pdf.wasm'));
const pdf=new WebAssembly.Instance(wasm).exports;
for(let n=1;n<=1500;n++){
  const padded=Math.ceil(n/4)*4;
  for(let rtl=0;rtl<=1;rtl++){
    assert(pdf.init(n,374173,561260,rtl)>0);
    for(let i=0;i<padded/2;i++){
      const front=pdf.pageAt(i,(i+1+rtl)%2);
      const back=pdf.pageAt(i,(i+rtl)%2);
      assert.equal(front,i);
      assert.equal(back,padded-1-i);
    }
  }
}
console.log('Verified sheet order for 1–1500 pages in both binding directions.');
