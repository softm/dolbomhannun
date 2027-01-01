/** SOFTM-PHOTO-ORIGINAL START 날짜:20270101 : 급여 확인과 목록·상세·보고서 사진 선택 회귀 */
import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import {sortDetailPhotos} from '../care-detail-content.mjs'
import {reportHtml} from '../care-detail-report.mjs'
import {photoModel} from '../new/model.mjs'
const id='24215000294'
const base='https://www.longtermcare.or.kr/npbs/attachfile/'
const cover={title:'외부사진',thumbnailUrl:base+'sendFileThumbnailTop.web?keyValue=ST001003914',url:base+'sendFile.web?keyValue=ST001003914&fileOrd=GT001028584'}
function loader(data){
 const context=vm.createContext({URL,Response,CareWebConfig:{dataBase:'https://example.test/data/'},fetch:async()=>Response.json(data)})
 context.window=context
 vm.runInContext(readFileSync('nhis-static-data.js','utf8'),context)
 return context.NhisStaticData
}
test('급여가 다르면 같은 기관도 숨기고 게시판이 일치하거나 별도 확인된 급여만 제공',async()=>{
 const data={id,serviceCode:'B01',institutionTypeCode:'B01',photos:[cover]}
 const api=loader({...data,verifiedServiceCodes:['B03'],byService:{B04:{...data,serviceCode:'B04',institutionTypeCode:'B04',photos:[]}}})
 assert.equal((await api.photos(id,'B01')).photos[0].url,cover.url)
 assert.equal((await api.photos(id,'B03')).institutionTypeCode,'B03')
 assert.equal((await api.photos(id,'B01')).institutionTypeCode,'B01')
 assert.equal((await api.photos(id,'B02')).count,null)
 assert.equal((await api.photos(id,'B04')).photos.length,0)
 assert.equal((await loader(data).photos(id,'B03')).photos.length,0)
 await assert.rejects(loader({...data,institutionId:'14119001017'}).photos(id,'B01'),/불일치/)
})
test('공단 상세와 보고서에는 원본을 사용하고 원본 대기 중에는 축소판을 유지',()=>{
 assert.equal(photoModel(cover).url,cover.url)
 assert.equal(photoModel({...cover,url:''}).url,cover.thumbnailUrl)
 assert.equal(sortDetailPhotos([{title:'행사'},cover])[0],cover)
 const direct={isInstitutionCover:true,title:'기관 지정'}
 assert.equal(sortDetailPhotos([cover,direct])[0],direct)
 const html=reportHtml({n:'효드림요양원'},{photos:[cover]},{source:'nhis'})
 assert.match(html,/sendFile.web\?keyValue=ST001003914&amp;fileOrd=GT001028584/)
 assert.doesNotMatch(html,/sendFileThumbnailTop/)
})
/** SOFTM-PHOTO-ORIGINAL END */
