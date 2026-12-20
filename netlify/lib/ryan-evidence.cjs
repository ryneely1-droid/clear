'use strict';
/* CF-28 compatibility adapter: shared engine, same public exports. */
const reference=require('../../clearfork-reference.js');
if(reference.build!=='12QW'||reference.apiVersion!==1||reference.contractId!=="cf-reference-engine-b1a9c96fc1aa27cc5f441f40876637d0e26abefe2ded73a5295cd7643c4c17f8"||typeof reference.createEngine!=='function')throw new Error('CF28_REFERENCE_MODULE_INCOMPATIBLE: use the complete matched 12QW checkpoint');
module.exports=reference.createEngine();
