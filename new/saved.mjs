// The old workspace is a read-only source. Only this preview's keys are writable.
import {api,refreshSession,isAdminPreviewWindow} from '../care-member-api.mjs'
import {TYPES,readSavedBaskets} from '../care-workspace.mjs?v=read-only-1'
import {types,type,code} from './profile.mjs?v=20261231'

export function collectionStorage(owner,category,kind){
  if(owner===undefined)throw Error('로그인 상태를 확인한 뒤 다시 시도해 주세요.')
  const prefix=owner?'dolbom:new:member:v1:'+encodeURIComponent(owner)+':':'dolbom:new:v1:'
  const name=prefix+(category==='daycare'?'':category+':')+kind
  const storage=owner?sessionStorage:localStorage
  return {
    read(){
      const ids=JSON.parse(storage.getItem(name)||'[]')
      if(!Array.isArray(ids))throw Error('저장한 목록을 확인할 수 없습니다.')
      return new Set(ids.filter(id=>typeof id==='string'&&id.startsWith(category+':')))
    },
    write(ids){storage.setItem(name,JSON.stringify([...ids]))}
  }
}

export function planAddition(previous,selection,kind){
  const next=new Set([...previous,...selection])
  if(kind==='compared'&&next.size>3)throw Error('비교함은 최대 3곳입니다. 선택을 줄여 주세요.')
  return next
}

function identify(session){
  if(isAdminPreviewWindow())return undefined
  if(session===null)return ''
  if(!session?.user?.id||session.user.onboarding&&session.user.onboarding!=='complete')return undefined
  return String(session.user.id)
}

export function mountSavedImport({onOwner,onImported,notify}){
  const dialog=document.getElementById('importSaved')
  const category=dialog.querySelector('select'),list=dialog.querySelector('ul')
  const info=dialog.querySelector('[role=status]'),heading=dialog.querySelector('p')
  const targets=[...dialog.querySelectorAll('[data-into]')]
  const selected=new Set()
  let owner,request=0,source,loading=true
  function message(text){info.textContent=text}
  function controls(){
    category.disabled=loading
    for(const b of targets)b.disabled=loading||!selected.size
  }
  function reset(){
    request++;source=null;selected.clear();loading=true
    category.replaceChildren();list.replaceChildren();heading.textContent='';message('');controls()
  }
  function change(next){
    if(owner===next)return
    const previous=owner
    owner=next
    reset();dialog.close()
    onOwner(next,previous)
  }
  async function verify(){
    try{change(identify(await refreshSession()))}
    catch{change(undefined)}
    return owner
  }
  // Session events can also come from a different member screen in the same tab.
  window.addEventListener('care:session',event=>change(identify(event.detail)))
  const recheck=()=>{if(!document.hidden)void verify()}
  window.addEventListener('pageshow',recheck)
  window.addEventListener('focus',recheck)
  window.addEventListener('online',recheck)
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)dialog.close()
    else recheck()
  })
  window.addEventListener('storage',event=>{
    if(!event.key||event.key.startsWith('careCompare')||event.key.startsWith('careSavedState')){
      if(dialog.open)dialog.close()
      recheck()
    }
  })
  dialog.addEventListener('close',()=>{if(!dialog.open)reset()})

  function status(){
    message(selected.size?'선택한 기관 '+selected.size+'곳':'추가할 기관을 선택하세요.')
    controls()
  }
  async function render(){
    const ticket=++request,t=category.value
    const ids=source[t]||[]
    selected.clear();list.replaceChildren();loading=true;controls()
    message('기관을 확인하고 있습니다.')
    try{
      const catalog=await CareData.category(t)
      if(ticket!==request||!dialog.open)return
      const byId=new Map(catalog.map(r=>[String(r.i),r]))
      const favorites=collectionStorage(owner,t,'favorite').read()
      const compared=collectionStorage(owner,t,'compared').read()
      for(const id of ids){
        const row=byId.get(id)
        if(!row)continue
        const key=t+':'+code(row)+':'+row.i
        const item=document.createElement('li'),label=document.createElement('label')
        const input=document.createElement('input'),body=document.createElement('span')
        const address=document.createElement('small'),badges=document.createElement('small')
        input.type='checkbox';input.value=key;input.disabled=favorites.has(key)&&compared.has(key)
        input.onchange=()=>{if(input.checked)selected.add(key);else selected.delete(key);status()}
        address.textContent=row.a||'주소 미확인'
        badges.textContent=[favorites.has(key)&&'즐겨찾기 등록됨',compared.has(key)&&'비교함 등록됨'].filter(Boolean).join(' · ')
        body.append(row.n,address,badges);label.append(input,body);item.append(label);list.append(item)
      }
      const missing=ids.length-list.childElementCount
      heading.textContent=(owner?'회원 보관함':'비회원 · 이 기기')+' · '+list.childElementCount+'곳'+(missing?' · 공개 목록 미확인 '+missing+'곳':'')
      loading=false;status()
      if(!list.childElementCount)message('현재 공개 목록에서 확인할 수 있는 기관이 없습니다.')
      list.scrollTop=0
    }catch{
      if(ticket===request){loading=false;controls();message('기관 자료와 브라우저 저장소를 확인해 주세요.')}
    }
  }
  async function open(){
    for(const id of ['saved','menuPanel'])document.getElementById(id).close()
    if(await verify()===undefined)return notify('계정 상태를 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.')
    const account=owner
    reset();dialog.showModal()
    const ticket=request
    message('담은 기관을 불러오고 있습니다.')
    try{
      const data=account?await api('/api/me/workspace'):null
      if(ticket!==request||!dialog.open)return
      if(account&&(!data||!Object.hasOwn(data,'workspace')))throw Error('회원 보관함 확인 실패')
      if(account&&await verify()!==account)return
      if(ticket!==request||!dialog.open)return
      source=readSavedBaskets(account,data?.workspace)
      const available=TYPES.filter(t=>source[t].length)
      if(!available.length){
        heading.textContent=account?'회원 보관함':'비회원 · 이 기기'
        category.add(new Option('담은 기관 없음',''))
        return message('기존에 담은 기관이 없습니다.')
      }
      for(const t of available)category.add(new Option(types[t]+' · '+source[t].length+'곳',t))
      if(available.includes(type))category.value=type
      await render()
    }catch(e){
      if(ticket!==request)return
      if(e.status===401)change(undefined)
      if(dialog.open)message('담은 기관을 불러올 수 없습니다. 다시 열어 주세요.')
      else notify('로그인 상태를 다시 확인해 주세요.')
    }
  }
  category.onchange=render
  for(const button of targets)button.onclick=async()=>{
    if(loading||!selected.size)return
    const ticket=request,t=category.value,kind=button.dataset.into
    const picked=[...selected]
    loading=true;controls()
    list.inert=true
    try{
      await verify()
      if(ticket!==request||!dialog.open||owner===undefined)return
      const target=collectionStorage(owner,t,kind)
      const previous=target.read(),next=planAddition(previous,picked,kind)
      const added=next.size-previous.size
      if(!added)return message('선택한 기관이 모두 등록되어 있습니다.')
      target.write(next)
      onImported(t,kind,next)
      await render()
      if(dialog.open)message((kind==='favorite'?'즐겨찾기':'비교함')+'에 '+added+'곳을 추가했습니다.'+
        (t!==type?' 상단 메뉴에서 해당 기관 유형으로 전환해 확인하세요.':''))
    }catch(e){if(dialog.open)message(e.message)}
    finally{list.inert=false;if(ticket===request){loading=false;controls()}}
  }
  document.getElementById('openImport').onclick=open
  return {open,verify,get owner(){return owner}}
}
