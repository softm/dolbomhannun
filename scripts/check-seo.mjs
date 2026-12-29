import {fileURLToPath} from 'node:url';
import {verifyStaticSite} from './seo-library.mjs';
const result=await verifyStaticSite({out:fileURLToPath(new URL('../',import.meta.url)),base:'https://dolbomhannun.kr/'});
console.log('SEO indexability:',result.pages,'canonical pages;',result.sitemaps,'sitemaps');
