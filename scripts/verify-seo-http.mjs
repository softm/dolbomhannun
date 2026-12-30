import {mkdir,writeFile} from 'node:fs/promises';
import {verifyPublishedSite} from './seo-library.mjs';

// Explicit production audit; never called by the ordinary build or unit tests.
await mkdir('verification/seo',{recursive:true});
try {
  const report=await verifyPublishedSite({base:'https://dolbomhannun.kr/',concurrency:1,timeoutMs:20000});
  await writeFile('verification/seo/http.json',JSON.stringify(report,null,2)+'\n');
  console.log('Published SEO:',JSON.stringify(report));
} catch(error) {
  await writeFile('verification/seo/http.json',JSON.stringify(error.report||{error:error.message},null,2)+'\n');
  throw error;
}
